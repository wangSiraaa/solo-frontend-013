import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { analyzeHar } from './analyze-har.js';

const ROOT = resolve(import.meta.dirname, '..');
const EVIDENCE_DIR = join(ROOT, 'evidence');
const PORT = Number(process.env.ACCEPT_PORT || 4173);
const BASE = `http://127.0.0.1:${PORT}`;
const HAR_PATH = join(EVIDENCE_DIR, 'network-waterfall.har');
const STATE_FILE = join(EVIDENCE_DIR, 'accept-state.json');
const W7 = '2026-10-26'; // week containing the New York fall-back
const FAR_WEEK = '2026-11-30'; // week 12

// The container has no root package manager in this session; the acceptance run
// can use libraries downloaded into /tmp/chrome-libs. On a normal machine the
// Playwright browser dependencies are already available.
const extraLibDirs = ['/tmp/chrome-libs/root/usr/lib/aarch64-linux-gnu', '/tmp/chrome-libs/root/lib/aarch64-linux-gnu']
  .filter((dir) => existsSync(dir));
if (extraLibDirs.length) {
  process.env.LD_LIBRARY_PATH = `${extraLibDirs.join(':')}${process.env.LD_LIBRARY_PATH ? `:${process.env.LD_LIBRARY_PATH}` : ''}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJson(path, options = {}) {
  const response = await fetch(BASE + path, options);
  const text = await response.text();
  let payload;
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { raw: text }; }
  if (!response.ok || payload.ok === false) {
    const error = new Error(payload?.error?.message || `HTTP ${response.status} for ${path}`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

const report = {
  startedAt: new Date().toISOString(),
  environment: {
    node: process.version,
    platform: process.platform + '/' + process.arch,
    playwright: (await import('playwright/package.json', { with: { type: 'json' } })).default.version,
    baseUrl: BASE,
  },
  checks: [],
  metrics: {},
  artifacts: {},
  phases: {},
  fatal: null,
};

function check(id, title, passed, details = null) {
  const record = { id, title, passed: Boolean(passed), details, at: new Date().toISOString() };
  report.checks.push(record);
  if (!passed) console.error(`✗ ${id}: ${title}`, details ?? '');
  else console.log(`✓ ${id}: ${title}`);
  return record;
}

function assertCheck(id, title, condition, details = null) {
  check(id, title, condition, details);
  if (!condition) throw new Error(`${id}: ${title}`);
}

async function activeInfo(page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    const rect = active?.getBoundingClientRect?.();
    return {
      tag: active?.tagName || null,
      id: active?.id || null,
      slotId: active?.dataset?.slotId || null,
      roomId: active?.dataset?.roomId || null,
      roomButton: active?.dataset?.roomButton || null,
      text: (active?.textContent || '').trim().slice(0, 120),
      rect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
    };
  });
}

async function controlRects(page) {
  return page.evaluate(() => {
    const pick = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    };
    return { back: pick('#back-btn'), search: pick('#catalog-search'), header: pick('[data-app-header]') };
  });
}

function movementBetween(before, after) {
  const pairs = ['back', 'search'];
  const result = {};
  for (const key of pairs) {
    const a = before[key];
    const b = after[key];
    result[key] = {
      dx: b.x - a.x,
      dy: b.y - a.y,
      maxAxis: Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)),
      distance: Math.hypot(b.x - a.x, b.y - a.y),
    };
  }
  result.maxDistance = Math.max(...pairs.map((key) => result[key].distance));
  result.maxAxis = Math.max(...pairs.map((key) => result[key].maxAxis));
  return result;
}

async function waitCalendarReady(page, slotId = null) {
  await page.waitForFunction(() => window.__calendarController?.getState?.().dataLoaded === true, { timeout: 20000 });
  if (slotId) {
    await page.waitForSelector(`.slot-button[data-slot-id="${slotId}"]`, { timeout: 15000 });
  }
}

async function screenshot(page, name) {
  const path = join(EVIDENCE_DIR, name);
  await page.screenshot({ path, fullPage: false }).catch((error) => console.warn('screenshot failed', name, error.message));
  report.artifacts[name] = path;
}

async function writeReport() {
  report.finishedAt = new Date().toISOString();
  const passed = report.checks.filter((item) => item.passed).length;
  report.summary = {
    checksTotal: report.checks.length,
    checksPassed: passed,
    checksFailed: report.checks.length - passed,
    success: report.checks.every((item) => item.passed) && !report.fatal,
  };
  await writeFile(join(EVIDENCE_DIR, 'acceptance-result.json'), JSON.stringify(report, null, 2));

  const markdown = [
    '# 校园排练预约站 · 浏览器验收报告',
    '',
    `开始：${report.startedAt}`,
    `结束：${report.finishedAt}`,
    `浏览器：${report.environment.browserVersion || 'Playwright Chromium'}`,
    `结果：${report.summary.success ? 'PASS' : 'FAIL'}（${report.summary.checksPassed}/${report.summary.checksTotal} 项检查通过）`,
    '',
    '## 检查项',
    '',
    '| 结果 | ID | 检查 | 细节 |',
    '|---|---|---|---|',
    ...report.checks.map((item) => `| ${item.passed ? '✅' : '❌'} | \`${item.id}\` | ${item.title} | ${item.details ? '`' + JSON.stringify(item.details).slice(0, 500) + '`' : ''} |`),
    '',
    '## 关键证据',
    '',
    `- Chrome HAR 网络瀑布：\`evidence/network-waterfall.har\``,
    `- HAR 摘要：\`evidence/waterfall-summary.md\` / \`evidence/har-summary.json\``,
    `- 机器可读结果：\`evidence/acceptance-result.json\``,
    `- 冷目录预算：\`evidence/cold-directory-budget.json\``,
    `- 响应式八次切换：\`evidence/responsive-toggles.json\``,
    `- 窄屏键盘与纯键盘提交：\`evidence/keyboard-narrow-390.json\` / \`evidence/keyboard-booking.json\``,
    `- 两次重名时段：\`evidence/duplicate-bookings.json\``,
    `- 两人争订：\`evidence/race-result.json\``,
    `- 值班台核对：\`evidence/desk-verification.json\``,
    `- 内存往返：\`evidence/memory.json\``,
    `- 请求范围：\`evidence/request-ranges.json\``,
    '',
  ].join('\n');
  await writeFile(join(EVIDENCE_DIR, 'acceptance-report.md'), markdown);
}

async function main() {
  await mkdir(EVIDENCE_DIR, { recursive: true });
  rmSync(STATE_FILE, { force: true });
  rmSync(HAR_PATH, { force: true });

  const serverLogs = [];
  const server = spawn(process.execPath, [join(ROOT, 'server', 'server.js')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', STATE_FILE: STATE_FILE, BOOKING_DELAY_MS: '140' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (chunk) => serverLogs.push(chunk.toString()));
  server.stderr.on('data', (chunk) => serverLogs.push(chunk.toString()));
  server.on('exit', (code) => { serverLogs.push(`server exited code=${code}`); });

  let browser = null;
  let context = null;

  try {
    const deadline = Date.now() + 20000;
    let healthy = false;
    while (Date.now() < deadline) {
      try {
        const health = await fetchJson('/api/health');
        if (health.ok) { healthy = true; break; }
      } catch { await sleep(150); }
    }
    assertCheck('server-health', '本地预约服务器启动并响应 /api/health', healthy, { port: PORT });

    // Deterministic catalog facts used by the browser scenario.
    const directory = await fetchJson('/api/buildings');
    const b1w7 = await fetchJson(`/api/calendar?buildingId=B1&week=${W7}`);
    const b2w1 = await fetchJson('/api/calendar?buildingId=B2&week=2026-09-14');
    const b3w1 = await fetchJson('/api/calendar?buildingId=B3&week=2026-09-14');
    const b4w12 = await fetchJson(`/api/calendar?buildingId=B4&week=${FAR_WEEK}`);

    const dup1 = b1w7.catalog.slots.find((slot) => slot.kind === 'dst-repeat' && slot.duplicateIndex === 1);
    const dup2 = b1w7.catalog.slots.find((slot) => slot.kind === 'dst-repeat' && slot.duplicateIndex === 2);
    const crossDay = b2w1.catalog.slots.find((slot) => slot.kind === 'cross-day');
    const b1R05Target = b1w7.catalog.slots
      .filter((slot) => slot.roomId === 'B1-R05')
      .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc))[0];
    const b1R03Target = b1w7.catalog.slots.find((slot) => slot.roomId === 'B1-R03' && slot.date === W7 && slot.wallStart === '08:00');
    const staleReleaseSlot = b3w1.catalog.slots.find((slot) => slot.roomId === 'B3-R02' && slot.date === '2026-09-14' && slot.wallStart === '08:00');
    const raceSlot = b4w12.catalog.slots.find((slot) => slot.roomId === 'B4-R01' && slot.date === FAR_WEEK && slot.wallStart === '08:00');
    const farSlot = b4w12.catalog.slots.find((slot) => slot.roomId === 'B4-R02' && slot.date === FAR_WEEK && slot.wallStart === '08:00');

    assertCheck('catalog-scale', '目录至少 18 个房间且连续 12 周、4 栋楼宇',
      directory.directory.roomCount >= 18 && directory.directory.semester.weeks === 12 && directory.directory.buildings.length >= 4,
      { rooms: directory.directory.roomCount, weeks: directory.directory.semester.weeks, buildings: directory.directory.buildings.length });
    assertCheck('catalog-duplicate-wall-time', '同一楼宇存在两个墙钟相同但 UTC 瞬间/时区不同的合法时段',
      dup1 && dup2 && dup1.wallKey === dup2.wallKey && dup1.wallStart === dup2.wallStart &&
      dup1.startUtc !== dup2.startUtc && dup1.offsetMinutes !== dup2.offsetMinutes &&
      dup1.startUtc === '2026-11-01T05:00:00.000Z' && dup2.startUtc === '2026-11-01T06:00:00.000Z',
      { dup1, dup2 });
    check('catalog-cross-day', '同一份数据包含跨日时段', Boolean(crossDay && crossDay.endDate !== crossDay.date && crossDay.wallEnd === '00:30'), crossDay);
    check('catalog-far-week', '第 12 周远周目录存在且仅返回目标楼宇', b4w12.catalog.week.index === 12 && b4w12.catalog.building.id === 'B4' && b4w12.catalog.rooms.length === 5,
      { week: b4w12.catalog.week, building: b4w12.catalog.building.id, slots: b4w12.catalog.slots.length });

    // A selected handoff receipt is paired with the direct far-week deep link.
    const farBooking = await fetchJson('/api/reservations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slotId: farSlot.id, reviewerName: '远周交接员', reviewerId: 'far-reviewer' }),
    });
    const farCode = farBooking.reservation.code;
    await fetchJson(`/api/reservations/${farCode}/handoff`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ actor: '远周交接员' }) });

    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--expose-gc', '--enable-precise-memory-info', '--disable-background-timer-throttling'],
    });
    const browserVersion = browser.version();
    report.environment.browserVersion = browserVersion;

    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'zh-CN',
      timezoneId: 'America/New_York',
      recordHar: { path: HAR_PATH, content: 'embed', mode: 'full' },
    });

    const network = [];
    const requestEntries = new Map();
    let phase = 'boot';
    const setPhase = (name) => { phase = name; console.log(`\n=== PHASE ${name} ===`); };
    context.on('request', (request) => {
      const entry = {
        id: `req-${network.length + 1}`,
        phase,
        method: request.method(),
        url: request.url(),
        resourceType: request.resourceType(),
        startedAt: new Date().toISOString(),
        status: null,
        failed: null,
      };
      network.push(entry);
      requestEntries.set(request, entry);
    });
    context.on('response', async (response) => {
      const entry = requestEntries.get(response.request());
      if (!entry) return;
      entry.status = response.status();
      try {
        entry.contentType = response.headers()['content-type'] || '';
        entry.contentLength = Number(response.headers()['content-length'] || 0);
      } catch { /* headers unavailable */ }
    });
    context.on('requestfailed', (request) => {
      const entry = requestEntries.get(request);
      if (entry) entry.failed = request.failure()?.errorText || 'failed';
    });

    const page = await context.newPage();

    // 1) Cold directory: only building browsing for the first three seconds.
    setPhase('cold-directory');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-building-card="B1"]', { timeout: 15000 });
    const coldStart = Date.now();
    await sleep(350);
    await page.mouse.wheel(0, 520);
    await sleep(450);
    await page.fill('#catalog-search', 'B1');
    await sleep(450);
    await page.fill('#catalog-search', 'Arlen');
    await sleep(450);
    await page.fill('#catalog-search', '');
    await page.evaluate(() => window.scrollTo(0, 0));
    const coldElapsed = Date.now() - coldStart;
    await sleep(Math.max(0, 3000 - coldElapsed));

    const coldBudget = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource')
        .filter((entry) => entry.initiatorType === 'script' || /\.m?js(?:\?|$)/.test(entry.name));
      return resources.map((entry) => ({
        name: entry.name,
        file: entry.name.split('/').pop().split('?')[0],
        decodedBodySize: entry.decodedBodySize,
        encodedBodySize: entry.encodedBodySize,
        transferSize: entry.transferSize,
        durationMs: Math.round(entry.duration),
      }));
    });
    const coldScriptBytes = coldBudget.reduce((sum, item) => sum + item.decodedBodySize, 0);
    const coldApiPaths = network.filter((entry) => entry.phase === 'cold-directory' && entry.url.includes('/api/')).map((entry) => new URL(entry.url).pathname);
    const coldLoadedCalendarEditor = coldBudget.some((item) => item.file.includes('calendar.js')) ||
      network.some((entry) => entry.phase === 'cold-directory' && entry.url.includes('calendar.js'));
    await writeFile(join(EVIDENCE_DIR, 'cold-directory-budget.json'), JSON.stringify({ elapsedMs: 3000, scriptBytesDecoded: coldScriptBytes, limitBytes: 144 * 1024, scripts: coldBudget, apiPaths: coldApiPaths }, null, 2));
    check('cold-script-budget', '前三秒已加载脚本解压合计至多 144 KiB', coldScriptBytes <= 144 * 1024, { bytes: coldScriptBytes, kiB: Number((coldScriptBytes / 1024).toFixed(2)), scripts: coldBudget.map((s) => [s.file, s.decodedBodySize]) });
    check('cold-no-calendar-far-data', '仅翻看楼宇时未加载日历编辑资源或日历/远周数据', !coldLoadedCalendarEditor && !coldApiPaths.includes('/api/calendar'), { coldApiPaths, calendarEditorLoaded: coldLoadedCalendarEditor });
    await screenshot(page, '01-cold-directory-1440.png');

    // 2) Header/search positional stability at wide width.
    setPhase('position-wide');
    await page.evaluate(() => window.scrollTo(0, 0));
    const wideHomeRects = await controlRects(page);
    await Promise.all([
      page.waitForResponse((response) => response.url().includes('/api/calendar') && response.url().includes('buildingId=B1'), { timeout: 15000 }),
      page.click('[data-open-building="B1"]'),
    ]);
    await waitCalendarReady(page);
    const wideCalendarRects = await controlRects(page);
    const wideMovement = movementBetween(wideHomeRects, wideCalendarRects);
    report.metrics.wideHeaderMovement = wideMovement;
    check('header-stable-1440', '1440×900 下打开长楼宇名日历后返回按钮与搜索框移动 ≤8 CSS px', wideMovement.maxDistance <= 8, wideMovement);
    await screenshot(page, '02-calendar-long-name-1440.png');

    // 3) Narrow positional check and keyboard-to-last-room identity consistency.
    setPhase('position-narrow');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-building-card="B1"]');
    const narrowHomeRects = await controlRects(page);
    await Promise.all([
      page.waitForResponse((response) => response.url().includes('/api/calendar') && response.url().includes('buildingId=B1'), { timeout: 15000 }),
      page.click('[data-open-building="B1"]'),
    ]);
    await waitCalendarReady(page);
    const narrowCalendarRects = await controlRects(page);
    const narrowMovement = movementBetween(narrowHomeRects, narrowCalendarRects);
    report.metrics.narrowHeaderMovement = narrowMovement;
    check('header-stable-390', '390×844 下打开长楼宇名日历后返回按钮与搜索框移动 ≤8 CSS px', narrowMovement.maxDistance <= 8, narrowMovement);

    setPhase('responsive-audit');
    const keyboardUrl = `${BASE}/#/calendar/B1?week=${W7}&room=B1-R05&slot=${encodeURIComponent(b1R05Target.id)}&reviewer=${encodeURIComponent('键盘评审-赵')}`;
    await page.goto(keyboardUrl, { waitUntil: 'networkidle' });
    await waitCalendarReady(page, b1R05Target.id);
    await page.focus('[data-room-button="B1-R01"]');
    for (let index = 0; index < 4; index++) await page.keyboard.press('ArrowDown');
    let active = await activeInfo(page);
    check('keyboard-room-arrow', '窄屏方向键可滚动并选择尚未展开的最后房间 B1-R05', active.roomButton === 'B1-R05', active);

    let tabActive = active;
    for (let index = 0; index < 16 && !(tabActive.slotId === b1R05Target.id && tabActive.roomId === 'B1-R05'); index++) {
      await page.keyboard.press('Tab');
      tabActive = await activeInfo(page);
    }
    check('keyboard-tab-to-slot', '键盘 Tab 可到达 B1-R05 的首个时段按钮', tabActive.slotId === b1R05Target.id && tabActive.roomId === 'B1-R05', tabActive);
    await page.keyboard.press('Enter');
    await page.waitForFunction((expectedSlot) => document.getElementById('selection-panel')?.dataset.selectedSlotId === expectedSlot, b1R05Target.id, { timeout: 10000 });
    const narrowSelection = await page.evaluate(() => ({
      panelRoom: document.getElementById('selection-panel')?.dataset.selectedRoomId,
      panelSlot: document.getElementById('selection-panel')?.dataset.selectedSlotId,
      controller: window.__calendarController?.getSelection(),
    }));
    const narrowFocusAfterEnter = await activeInfo(page);
    const keyboardNarrowEvidence = {
      target: { roomId: 'B1-R05', slotId: b1R05Target.id },
      focusAfterEnter: narrowFocusAfterEnter,
      panel: narrowSelection,
      match: narrowSelection.panelRoom === 'B1-R05' && narrowSelection.panelSlot === b1R05Target.id &&
        narrowFocusAfterEnter.slotId === b1R05Target.id && narrowFocusAfterEnter.roomId === 'B1-R05',
    };
    await writeFile(join(EVIDENCE_DIR, 'keyboard-narrow-390.json'), JSON.stringify(keyboardNarrowEvidence, null, 2));
    check('keyboard-submit-identity-390', '390×844 键盘读到的房间与当前焦点、选择面板和提交身份一致', keyboardNarrowEvidence.match, keyboardNarrowEvidence);
    await screenshot(page, '03-keyboard-last-room-390.png');

    // Eight mid-stream width switches with focus/visible-entry audits.
    const toggles = [];
    for (let index = 1; index <= 8; index++) {
      const width = index % 2 === 1 ? 1440 : 390;
      const height = width === 1440 ? 900 : 844;
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await sleep(120);
      const audit = await page.evaluate((expected) => {
        const activeElement = document.activeElement;
        const rect = activeElement?.getBoundingClientRect?.();
        const panel = document.getElementById('selection-panel');
        const roomButtons = Array.from(document.querySelectorAll('[data-room-button]')).map((element) => {
          const r = element.getBoundingClientRect();
          return { id: element.dataset.roomButton, width: r.width, height: r.height, inViewport: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth };
        });
        const slotButtons = Array.from(document.querySelectorAll('.slot-button')).map((element) => {
          const r = element.getBoundingClientRect();
          return { id: element.dataset.slotId, status: element.dataset.status, width: r.width, height: r.height, inViewport: r.top >= 0 && r.bottom <= innerHeight };
        });
        return {
          width: innerWidth,
          height: innerHeight,
          scrollWidth: document.documentElement.scrollWidth,
          scrollHeight: document.documentElement.scrollHeight,
          focusedSlot: activeElement?.dataset?.slotId || null,
          focusedRoom: activeElement?.dataset?.roomId || null,
          focusVisible: activeElement ? activeElement.checkVisibility?.() !== false : false,
          focusRect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
          panelRoom: panel?.dataset.selectedRoomId || null,
          panelSlot: panel?.dataset.selectedSlotId || null,
          roomCount: roomButtons.length,
          roomNonZero: roomButtons.filter((item) => item.width > 0 && item.height > 0).length,
          roomInViewport: roomButtons.filter((item) => item.inViewport).length,
          slotCount: slotButtons.length,
          slotNonZero: slotButtons.filter((item) => item.width > 0 && item.height > 0).length,
          slotInViewport: slotButtons.filter((item) => item.inViewport).length,
          expected,
        };
      }, { roomId: 'B1-R05', slotId: b1R05Target.id });
      const passed = audit.focusedSlot === b1R05Target.id && audit.focusedRoom === 'B1-R05' &&
        audit.panelSlot === b1R05Target.id && audit.panelRoom === 'B1-R05' && audit.focusVisible &&
        audit.roomCount === 5 && audit.roomNonZero === 5 && audit.slotCount === 38 && audit.slotNonZero === 38 &&
        audit.scrollWidth <= audit.width + 1;
      toggles.push({ index, viewport: { width, height }, passed, audit });
      check(`responsive-toggle-${index}-${width}`, `第 ${index} 次窄宽切换（${width}×${height}）焦点/选择/可见表项一致`, passed, {
        focus: { slot: audit.focusedSlot, room: audit.focusedRoom }, panel: { room: audit.panelRoom, slot: audit.panelSlot },
        counts: { rooms: `${audit.roomNonZero}/${audit.roomCount}`, slots: `${audit.slotNonZero}/${audit.slotCount}`, visibleSlots: audit.slotInViewport },
        scrollWidth: audit.scrollWidth,
      });
      if (index === 1 || index === 8) await screenshot(page, `04-toggle-${index}-${width}.png`);
    }
    await writeFile(join(EVIDENCE_DIR, 'responsive-toggles.json'), JSON.stringify(toggles, null, 2));
    assertCheck('responsive-eight-toggles', '八次窄宽切换全部保持视图、焦点和提交身份一致', toggles.every((item) => item.passed), { count: toggles.length });

    // Wide-width keyboard retest after the toggle loop.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload({ waitUntil: 'networkidle' });
    await waitCalendarReady(page, b1R05Target.id);
    await page.focus('[data-room-button="B1-R01"]');
    for (let index = 0; index < 4; index++) await page.keyboard.press('ArrowDown');
    let wideTab = await activeInfo(page);
    for (let index = 0; index < 16 && !(wideTab.slotId === b1R05Target.id && wideTab.roomId === 'B1-R05'); index++) {
      await page.keyboard.press('Tab');
      wideTab = await activeInfo(page);
    }
    await page.keyboard.press('Enter');
    await page.waitForFunction((expectedSlot) => document.getElementById('selection-panel')?.dataset.selectedSlotId === expectedSlot, b1R05Target.id);
    const wideKeyboard = await page.evaluate(() => ({
      panelRoom: document.getElementById('selection-panel')?.dataset.selectedRoomId,
      panelSlot: document.getElementById('selection-panel')?.dataset.selectedSlotId,
    }));
    check('keyboard-identity-1440', '1440×900 键盘导航到最后房间时段后身份一致', wideTab.slotId === b1R05Target.id && wideKeyboard.panelSlot === b1R05Target.id, { wideTab, wideKeyboard });
    await screenshot(page, '05-keyboard-last-room-1440.png');

    // Continue entirely with the keyboard: Tab to the confirm button and Enter.
    let confirmFocus = null;
    for (let index = 0; index < 90; index++) {
      const info = await activeInfo(page);
      if (info.id === 'confirm-booking') {
        confirmFocus = info;
        break;
      }
      await page.keyboard.press('Tab');
    }
    check('keyboard-focus-confirm', '键盘可从当前时段继续 Tab 到提交按钮，焦点身份未被响应式重排改变', Boolean(confirmFocus), confirmFocus);
    const keyboardPostPromise = page.waitForResponse(
      (response) => response.url().endsWith('/api/reservations') && response.request().method() === 'POST',
      { timeout: 20000 },
    );
    await page.keyboard.press('Enter');
    const keyboardPost = await keyboardPostPromise;
    const keyboardBookingBody = await keyboardPost.json();
    await page.waitForSelector('[data-receipt-code]', { timeout: 20000 });
    const keyboardCode = await page.getAttribute('[data-receipt-code]', 'data-receipt-code');
    const keyboardReceipt = await fetchJson(`/api/receipts/${keyboardCode}`);
    const keyboardBookingEvidence = {
      reviewer: '键盘评审-赵',
      expectedRoomId: 'B1-R05',
      expectedSlotId: b1R05Target.id,
      focusOnConfirm: confirmFocus,
      httpStatus: keyboardPost.status(),
      code: keyboardCode,
      receipt: {
        roomId: keyboardReceipt.receipt.roomId,
        slotId: keyboardReceipt.receipt.slotId,
        roomName: keyboardReceipt.receipt.slot.roomName,
        wallIdentity: keyboardReceipt.wallIdentity,
        timezone: keyboardReceipt.slot.timeZone,
        startUtc: keyboardReceipt.slot.startUtc,
        verified: keyboardReceipt.verified,
      },
    };
    await writeFile(join(EVIDENCE_DIR, 'keyboard-booking.json'), JSON.stringify(keyboardBookingEvidence, null, 2));
    check('keyboard-actual-submission', '键盘滚动选择的 B1-R05 时段经键盘提交后，凭条房间/slotId/时区与焦点一致',
      keyboardPost.status() === 201 && keyboardCode === keyboardBookingBody.reservation.code &&
      keyboardReceipt.receipt.roomId === 'B1-R05' && keyboardReceipt.receipt.slotId === b1R05Target.id &&
      keyboardReceipt.receipt.reviewer.name === '键盘评审-赵' && keyboardReceipt.slot.timeZone === 'America/New_York' &&
      keyboardReceipt.verified === true,
      keyboardBookingEvidence);
    report.metrics.keyboardBookingCode = keyboardCode;
    await screenshot(page, '05b-keyboard-submission-receipt-1440.png');

    // 4) Direct jump to the final/far week with only target building + linked receipt.
    setPhase('direct-far-week');
    const farPage = await context.newPage();
    await farPage.setViewportSize({ width: 1440, height: 900 });
    const farUrl = `${BASE}/#/calendar/B4?week=${FAR_WEEK}&room=${farSlot.roomId}&slot=${encodeURIComponent(farSlot.id)}&receipt=${farCode}&reviewer=${encodeURIComponent('远周交接员')}`;
    await farPage.goto(farUrl, { waitUntil: 'networkidle' });
    await waitCalendarReady(farPage, farSlot.id);
    await farPage.waitForSelector(`[data-linked-receipt="${farCode}"]`, { timeout: 15000 });
    const farState = await farPage.evaluate(() => window.__calendarController.getState());
    const farApi = network.filter((entry) => entry.phase === 'direct-far-week' && entry.url.startsWith(BASE) && entry.url.includes('/api/'))
      .map((entry) => `${entry.method} ${new URL(entry.url).pathname}`);
    check('direct-far-request-scope', '直跳第 12 周只读取 B4 目标周日历与所选凭条，不读目录/其他周',
      farState.buildingId === 'B4' && farState.weekStart === FAR_WEEK &&
      farApi.includes(`GET /api/calendar`) && farApi.includes(`GET /api/receipts/${farCode}`) &&
      !farApi.some((item) => item.includes('/api/buildings')) && farApi.filter((item) => item.includes('/api/calendar')).length === 1,
      { farApi, farState });
    await screenshot(farPage, '06-direct-far-week-with-receipt.png');
    await farPage.close().catch(() => {});

    // 5) Book both legal duplicate wall-time slots through the reviewer UI.
    setPhase('first-available');
    const dup1Url = `${BASE}/#/calendar/B1?week=${W7}&room=B1-R01&slot=${encodeURIComponent(dup1.id)}&reviewer=${encodeURIComponent('评审员-林一')}`;
    await page.goto(dup1Url, { waitUntil: 'networkidle' });
    await waitCalendarReady(page, dup1.id);
    await page.waitForFunction(() => document.querySelector('#reviewer-name')?.value === '评审员-林一');
    await page.waitForSelector('[data-testid="confirm-booking"]:not([disabled])');
    const firstPostPromise = page.waitForResponse((response) => response.url().endsWith('/api/reservations') && response.request().method() === 'POST', { timeout: 20000 });
    await page.click('[data-testid="confirm-booking"]');
    const firstPost = await firstPostPromise;
    const firstBookingBody = await firstPost.json();
    await page.waitForSelector('[data-receipt-code]', { timeout: 20000 });
    const code1 = await page.getAttribute('[data-receipt-code]', 'data-receipt-code');
    const receipt1 = await fetchJson(`/api/receipts/${code1}`);
    assertCheck('duplicate-1-booked', '第一次同名 01:00（EDT/-04:00, 05:00Z）办理成功并生成凭条',
      firstPost.status() === 201 && code1 === firstBookingBody.reservation.code &&
      receipt1.slot.id === dup1.id && receipt1.slot.startUtc === '2026-11-01T05:00:00.000Z' &&
      receipt1.slot.offsetMinutes === -240 && receipt1.verified === true,
      { httpStatus: firstPost.status(), code: code1, slot: receipt1.slot });
    await Promise.all([
      page.waitForResponse((response) => response.url().includes(`/api/reservations/${code1}/handoff`), { timeout: 15000 }),
      page.click('[data-testid="handoff-button"]'),
    ]);
    await page.waitForFunction((code) => window.__receiptController?.getPayload?.()?.receipt?.handoff?.status === 'handed', code1, { timeout: 10000 });
    await screenshot(page, '07-duplicate-first-edt-receipt.png');

    setPhase('duplicate-second');
    const dupPage = await context.newPage();
    await dupPage.setViewportSize({ width: 390, height: 844 });
    const dup2Url = `${BASE}/#/calendar/B1?week=${W7}&room=B1-R01&slot=${encodeURIComponent(dup2.id)}&reviewer=${encodeURIComponent('评审员-周岚')}`;
    await dupPage.goto(dup2Url, { waitUntil: 'networkidle' });
    await waitCalendarReady(dupPage, dup2.id);
    await dupPage.waitForFunction(() => document.querySelector('#reviewer-name')?.value === '评审员-周岚');
    await dupPage.waitForSelector('[data-testid="confirm-booking"]:not([disabled])');
    const secondPostPromise = dupPage.waitForResponse((response) => response.url().endsWith('/api/reservations') && response.request().method() === 'POST', { timeout: 20000 });
    await dupPage.click('[data-testid="confirm-booking"]');
    const secondPost = await secondPostPromise;
    const secondBookingBody = await secondPost.json();
    await dupPage.waitForSelector('[data-receipt-code]', { timeout: 20000 });
    const code2 = await dupPage.getAttribute('[data-receipt-code]', 'data-receipt-code');
    const receipt2 = await fetchJson(`/api/receipts/${code2}`);
    assertCheck('duplicate-2-booked', '第二次同名 01:00（EST/-05:00, 06:00Z）办理成功，且与第一张凭条身份不同',
      secondPost.status() === 201 && code2 !== code1 && receipt2.slot.id === dup2.id &&
      receipt2.slot.wallKey === receipt1.slot.wallKey && receipt2.slot.wallStart === receipt1.slot.wallStart &&
      receipt2.slot.startUtc === '2026-11-01T06:00:00.000Z' && receipt2.slot.offsetMinutes === -300 && receipt2.verified === true,
      { httpStatus: secondPost.status(), code: code2, slot: receipt2.slot, sameWallKey: receipt2.slot.wallKey === receipt1.slot.wallKey });
    await Promise.all([
      dupPage.waitForResponse((response) => response.url().includes(`/api/reservations/${code2}/handoff`), { timeout: 15000 }),
      dupPage.click('[data-testid="handoff-button"]'),
    ]);
    await dupPage.waitForFunction((code) => window.__receiptController?.getPayload?.()?.receipt?.handoff?.status === 'handed', code2, { timeout: 10000 });
    await screenshot(dupPage, '08-duplicate-second-est-receipt-390.png');
    await writeFile(join(EVIDENCE_DIR, 'duplicate-bookings.json'), JSON.stringify({
      duplicateWall: { wallKey: dup1.wallKey, wallStart: dup1.wallStart, wallEnd: dup1.wallEnd, samePrintedWallTime: true },
      first: { code: code1, reviewer: receipt1.receipt.reviewer.name, slotId: dup1.id, startUtc: dup1.startUtc, endUtc: dup1.endUtc, offsetMinutes: dup1.offsetMinutes, tzAbbr: dup1.tzAbbr, timezone: dup1.timeZone, handoff: 'handed' },
      second: { code: code2, reviewer: receipt2.receipt.reviewer.name, slotId: dup2.id, startUtc: dup2.startUtc, endUtc: dup2.endUtc, offsetMinutes: dup2.offsetMinutes, tzAbbr: dup2.tzAbbr, timezone: dup2.timeZone, handoff: 'handed' },
    }, null, 2));

    // Browser back from the second receipt to its exact calendar identity.
    setPhase('browser-back');
    await dupPage.click('a[href^="#/calendar/B1"]');
    await dupPage.waitForFunction((expectedSlot) => window.__calendarController?.getSelection?.().slotId === expectedSlot, dup2.id, { timeout: 10000 });
    await dupPage.goBack();
    await dupPage.waitForSelector(`[data-receipt-code="${code2}"]`, { timeout: 15000 });
    const backReceiptSlot = await dupPage.getAttribute('[data-receipt-code]', 'data-slot-id');
    check('browser-back-identity', '浏览器回退从日历返回凭条后仍核对到同一重名时段 slotId', backReceiptSlot === dup2.id, { code2, backReceiptSlot });

    // Warm return to an already-loaded route/module graph.
    setPhase('warm-return');
    const warmPage = await context.newPage();
    await warmPage.setViewportSize({ width: 1440, height: 900 });
    await warmPage.goto(dup1Url, { waitUntil: 'networkidle' });
    await waitCalendarReady(warmPage, dup1.id);
    await warmPage.waitForSelector(`.slot-button[data-slot-id="${dup1.id}"][data-status="booked"]`);
    await screenshot(warmPage, '09-warm-return-booked-duplicate.png');
    await warmPage.close().catch(() => {});

    // 6) Stale in-flight snapshots after release / adjacent-room maintenance.
    setPhase('stale-state');
    const staleReleaseBooking = await fetchJson('/api/reservations', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slotId: staleReleaseSlot.id, reviewerName: '迟复测试员', reviewerId: 'stale-release-reviewer' }),
    });
    const staleCode = staleReleaseBooking.reservation.code;
    const staleReleasePage = await context.newPage();
    await staleReleasePage.setViewportSize({ width: 1440, height: 900 });
    const staleReleaseUrl = `${BASE}/#/calendar/B3?week=2026-09-14&room=B3-R02&slot=${encodeURIComponent(staleReleaseSlot.id)}`;
    await staleReleasePage.goto(staleReleaseUrl, { waitUntil: 'networkidle' });
    await waitCalendarReady(staleReleasePage, staleReleaseSlot.id);
    await staleReleasePage.waitForSelector('[data-testid="release-selected"]');

    let releaseRouteUsed = false;
    let resolveOldSnapshotFetched;
    const oldSnapshotFetched = new Promise((resolve) => { resolveOldSnapshotFetched = resolve; });
    await staleReleasePage.route(/\/api\/calendar\?.*buildingId=B3/, async (route) => {
      if (releaseRouteUsed) { await route.continue(); return; }
      releaseRouteUsed = true;
      const oldResponse = await route.fetch();
      resolveOldSnapshotFetched();
      await sleep(1800);
      await route.fulfill({ response: oldResponse });
    });
    await staleReleasePage.click('[data-action="refresh"]');
    await Promise.race([oldSnapshotFetched, sleep(8000).then(() => { throw new Error('timed out waiting for stale route fetch'); })]);
    await Promise.all([
      staleReleasePage.waitForResponse((response) => response.url().includes(`/api/reservations/${staleCode}/release`), { timeout: 15000 }),
      staleReleasePage.click('[data-testid="release-selected"]'),
    ]);
    await sleep(2300);
    const staleReleaseAudit = await staleReleasePage.evaluate((slotId) => ({
      controller: window.__calendarController.getState(),
      buttonStatus: document.querySelector(`.slot-button[data-slot-id="${slotId}"]`)?.dataset.status,
      panelSlot: document.getElementById('selection-panel')?.dataset.selectedSlotId,
      releaseButtonExists: Boolean(document.querySelector('[data-testid="release-selected"]')),
      feedback: document.querySelector('[data-feedback]')?.textContent || null,
    }), staleReleaseSlot.id);
    const staleServerReceipt = await fetchJson(`/api/receipts/${staleCode}`);
    check('stale-release-guard', '松开时段后的迟到旧快照被版本/序号守卫丢弃，UI 与服务器均为 released/available',
      staleReleaseAudit.controller.staleIgnored.some((item) => item.kind === 'revision') &&
      staleReleaseAudit.buttonStatus === 'available' && staleReleaseAudit.panelSlot === staleReleaseSlot.id &&
      !staleReleaseAudit.releaseButtonExists && staleServerReceipt.receipt.status === 'released',
      { staleReleaseAudit, serverStatus: staleServerReceipt.receipt.status });
    await screenshot(staleReleasePage, '10-stale-release-not-resurrected.png');
    await staleReleasePage.unroute().catch(() => {});
    await staleReleasePage.click('[data-action="refresh"]');
    await staleReleasePage.waitForResponse((response) => response.url().includes('/api/calendar') && response.url().includes('B3'), { timeout: 15000 });
    await sleep(300);
    const freshReleaseStatus = await staleReleasePage.getAttribute(`.slot-button[data-slot-id="${staleReleaseSlot.id}"]`, 'data-status');
    check('fresh-refresh-after-release', '解除路由延迟后的新鲜刷新确认时段为 available', freshReleaseStatus === 'available', { freshReleaseStatus });
    await staleReleasePage.close().catch(() => {});

    const maintenancePage = await context.newPage();
    await maintenancePage.setViewportSize({ width: 390, height: 844 });
    const maintenanceUrl = `${BASE}/#/calendar/B1?week=${W7}&room=B1-R03&slot=${encodeURIComponent(b1R03Target.id)}`;
    await maintenancePage.goto(maintenanceUrl, { waitUntil: 'networkidle' });
    await waitCalendarReady(maintenancePage, b1R03Target.id);
    let maintenanceRouteUsed = false;
    let resolveMaintenanceOld;
    const maintenanceOldFetched = new Promise((resolve) => { resolveMaintenanceOld = resolve; });
    await maintenancePage.route(/\/api\/calendar\?.*buildingId=B1/, async (route) => {
      if (maintenanceRouteUsed) { await route.continue(); return; }
      maintenanceRouteUsed = true;
      const oldResponse = await route.fetch();
      resolveMaintenanceOld();
      await sleep(1800);
      await route.fulfill({ response: oldResponse });
    });
    await maintenancePage.click('[data-action="refresh"]');
    await Promise.race([maintenanceOldFetched, sleep(8000).then(() => { throw new Error('timed out waiting maintenance route'); })]);
    await Promise.all([
      maintenancePage.waitForResponse((response) => response.url().includes('/api/rooms/B1-R03/maintenance') && response.request().method() === 'POST', { timeout: 15000 }),
      maintenancePage.click('[data-action="disable-room"][data-room-id="B1-R03"]'),
    ]);
    await sleep(2300);
    const maintenanceAudit = await maintenancePage.evaluate((slotId) => ({
      staleIgnored: window.__calendarController.getState().staleIgnored,
      slotStatus: document.querySelector(`.slot-button[data-slot-id="${slotId}"]`)?.dataset.status,
      roomPill: document.querySelector('[data-room-status-pill="B1-R03"]')?.textContent.trim(),
      disableButtonExists: Boolean(document.querySelector('[data-action="disable-room"][data-room-id="B1-R03"]')),
      enableButtonExists: Boolean(document.querySelector('[data-action="enable-room"][data-room-id="B1-R03"]')),
    }), b1R03Target.id);
    const maintenanceCalendar = await fetchJson(`/api/calendar?buildingId=B1&week=${W7}`);
    check('stale-maintenance-guard', '临时停用相邻房间后的迟到回复不能把 B1-R03 重新标成可用',
      maintenanceAudit.staleIgnored.some((item) => item.kind === 'revision') &&
      maintenanceAudit.slotStatus === 'room-disabled' && /已停用/.test(maintenanceAudit.roomPill || '') &&
      maintenanceAudit.enableButtonExists && maintenanceCalendar.roomStatus['B1-R03'].enabled === false,
      maintenanceAudit);
    await screenshot(maintenancePage, '11-stale-adjacent-room-disabled-390.png');
    await maintenancePage.unroute().catch(() => {});
    await maintenancePage.click('[data-action="enable-room"][data-room-id="B1-R03"]');
    await maintenancePage.waitForResponse((response) => response.url().includes('/api/rooms/B1-R03/maintenance'), { timeout: 15000 });
    await maintenancePage.waitForFunction(() => document.querySelector('[data-room-status-pill="B1-R03"]')?.textContent.includes('房间可用'), { timeout: 10000 });
    check('maintenance-restored', '相邻房间可恢复启用且后续值班状态正确', true);
    await maintenancePage.close().catch(() => {});

    // 7) Two reviewers compete for exactly one far-week slot.
    setPhase('race');
    const raceUrlA = `${BASE}/#/calendar/B4?week=${FAR_WEEK}&room=B4-R01&slot=${encodeURIComponent(raceSlot.id)}&reviewer=${encodeURIComponent('评审员-甲')}`;
    const raceUrlB = `${BASE}/#/calendar/B4?week=${FAR_WEEK}&room=B4-R01&slot=${encodeURIComponent(raceSlot.id)}&reviewer=${encodeURIComponent('评审员-乙')}`;
    const racerA = await context.newPage();
    const racerB = await context.newPage();
    await racerA.setViewportSize({ width: 390, height: 844 });
    await racerB.setViewportSize({ width: 1440, height: 900 });
    await Promise.all([racerA.goto(raceUrlA, { waitUntil: 'networkidle' }), racerB.goto(raceUrlB, { waitUntil: 'networkidle' })]);
    await waitCalendarReady(racerA, raceSlot.id);
    await waitCalendarReady(racerB, raceSlot.id);
    await racerA.waitForSelector('[data-testid="confirm-booking"]:not([disabled])');
    await racerB.waitForSelector('[data-testid="confirm-booking"]:not([disabled])');

    const postResponseA = racerA.waitForResponse((response) => response.url().endsWith('/api/reservations') && response.request().method() === 'POST', { timeout: 20000 });
    const postResponseB = racerB.waitForResponse((response) => response.url().endsWith('/api/reservations') && response.request().method() === 'POST', { timeout: 20000 });
    await Promise.all([
      racerA.locator('[data-testid="confirm-booking"]').click(),
      racerB.locator('[data-testid="confirm-booking"]').click(),
    ]);
    const responseA = await postResponseA;
    const responseB = await postResponseB;
    const bodyA = await responseA.json();
    const bodyB = await responseB.json();
    const raceOutcomes = [
      { reviewer: '评审员-甲', viewport: '390x844', status: responseA.status(), body: bodyA },
      { reviewer: '评审员-乙', viewport: '1440x900', status: responseB.status(), body: bodyB },
    ];
    const winners = raceOutcomes.filter((item) => item.status === 201);
    const losers = raceOutcomes.filter((item) => item.status === 409);
    assertCheck('race-one-winner', '两位评审同时竞争同一时段时只有一份确认（201/409）', winners.length === 1 && losers.length === 1 && losers[0].body.error.code === 'SLOT_TAKEN', raceOutcomes.map((item) => ({ reviewer: item.reviewer, status: item.status, code: item.body.error?.code, receipt: item.body.reservation?.code, existing: item.body.error?.details?.existingReceiptCode })));
    const winner = winners[0];
    const winnerCode = winner.body.reservation.code;
    const loserPage = winner.reviewer === '评审员-甲' ? racerB : racerA;
    const winnerPage = winner.reviewer === '评审员-甲' ? racerA : racerB;
    await winnerPage.waitForSelector(`[data-receipt-code="${winnerCode}"]`, { timeout: 20000 });
    await loserPage.waitForFunction((code) => document.querySelector('[data-feedback]')?.textContent?.includes(code), winners[0].body.reservation.code, { timeout: 15000 });
    await loserPage.waitForSelector(`.slot-button[data-slot-id="${raceSlot.id}"][data-status="booked"]`);
    const raceServer = await fetchJson(`/api/calendar?buildingId=B4&week=${FAR_WEEK}`);
    const raceQueue = await fetchJson('/api/desk/queue');
    const activeRaceBookings = raceQueue.reservations.filter((item) => item.slotId === raceSlot.id && item.status === 'confirmed');
    check('race-server-state', '服务器对竞争 slotId 只保留一份有效预约，冲突方看到同一 winner 凭条',
      raceServer.availability[raceSlot.id].status === 'booked' && activeRaceBookings.length === 1 && activeRaceBookings[0].code === winnerCode &&
      losers[0].body.error.details.existingReceiptCode === winnerCode,
      { availability: raceServer.availability[raceSlot.id], activeRaceBookings, winnerCode });
    await Promise.all([
      winnerPage.waitForResponse((response) => response.url().includes(`/api/reservations/${winnerCode}/handoff`), { timeout: 15000 }),
      winnerPage.click('[data-testid="handoff-button"]'),
    ]);
    await winnerPage.waitForFunction((code) => window.__receiptController?.getPayload?.()?.receipt?.handoff?.status === 'handed', winnerCode);
    await screenshot(winnerPage, '12-race-winner-receipt.png');
    await screenshot(loserPage, '13-race-loser-conflict.png');
    await writeFile(join(EVIDENCE_DIR, 'race-result.json'), JSON.stringify({
      slot: { id: raceSlot.id, roomId: raceSlot.roomId, wall: `${raceSlot.date} ${raceSlot.wallStart}-${raceSlot.wallEnd}`, startUtc: raceSlot.startUtc, timezone: raceSlot.timeZone },
      outcomes: raceOutcomes.map((item) => ({ reviewer: item.reviewer, viewport: item.viewport, httpStatus: item.status, code: item.body.reservation?.code || null, errorCode: item.body.error?.code || null, existingReceipt: item.body.error?.details?.existingReceiptCode || null })),
      winnerCode,
      activeServerBookings: activeRaceBookings.map((item) => ({ code: item.code, reviewer: item.reviewer.name, status: item.status })),
    }, null, 2));
    await racerA.close().catch(() => {});
    await racerB.close().catch(() => {});

    // 8) Duty desk verifies and receives the real handoffs; released receipt is rejected.
    setPhase('desk-handoff');
    const deskPage = await context.newPage();
    await deskPage.setViewportSize({ width: 1440, height: 900 });
    await deskPage.goto(`${BASE}/#/desk`, { waitUntil: 'networkidle' });
    await deskPage.waitForSelector('#desk-queue-body tr[data-queue-code]');
    await screenshot(deskPage, '14-desk-queue.png');

    async function deskVerifyAndReceive(code) {
      await deskPage.fill('#desk-code-input', code);
      await Promise.all([
        deskPage.waitForResponse((response) => response.url().includes(`/api/receipts/${code}`), { timeout: 15000 }),
        deskPage.click('[data-testid="desk-lookup"]'),
      ]);
      await deskPage.waitForSelector(`[data-testid="desk-verification"][data-verification-code="${code}"] [data-testid="verification-pass"]`, { timeout: 15000 });
      const receiveButton = deskPage.locator(`[data-testid="desk-receive"]`);
      if (await receiveButton.count()) {
        await Promise.all([
          deskPage.waitForResponse((response) => response.url().includes(`/api/desk/receipts/${code}/receive`), { timeout: 15000 }),
          receiveButton.click(),
        ]);
        await deskPage.waitForSelector(`[data-testid="desk-verification"] .status-pill--received`, { timeout: 15000 });
      }
      return deskPage.evaluate((receiptCode) => {
        const payload = window.__deskController.getVerification();
        return payload && payload.receipt.code === receiptCode ? {
          code: payload.receipt.code,
          verified: payload.verified,
          checks: payload.checks,
          deskStatus: payload.receipt.desk?.status,
          handoffStatus: payload.receipt.handoff?.status,
          roomId: payload.receipt.roomId,
          slotId: payload.receipt.slotId,
          timezone: payload.slot.timeZone,
          startUtc: payload.slot.startUtc,
        } : null;
      }, code);
    }

    const deskResults = {};
    for (const code of [code1, code2, winnerCode, farCode]) {
      deskResults[code] = await deskVerifyAndReceive(code);
    }
    assertCheck('desk-duplicate-handoffs', '值班台按凭条核对并接收两次重名时段交接，房间/slotId/时区全部一致',
      deskResults[code1]?.verified && deskResults[code1]?.slotId === dup1.id && deskResults[code1]?.startUtc === dup1.startUtc && deskResults[code1]?.deskStatus === 'received' &&
      deskResults[code2]?.verified && deskResults[code2]?.slotId === dup2.id && deskResults[code2]?.startUtc === dup2.startUtc && deskResults[code2]?.deskStatus === 'received',
      deskResults);
    check('desk-race-winner', '值班台接收竞争获胜凭条且核对到正确房间和时段', deskResults[winnerCode]?.verified && deskResults[winnerCode]?.slotId === raceSlot.id && deskResults[winnerCode]?.deskStatus === 'received', deskResults[winnerCode]);
    check('desk-far-receipt', '远周直跳关联凭条可在值班台核对并完成接收', deskResults[farCode]?.verified && deskResults[farCode]?.slotId === farSlot.id && deskResults[farCode]?.deskStatus === 'received', deskResults[farCode]);

    await deskPage.fill('#desk-code-input', staleCode);
    await Promise.all([
      deskPage.waitForResponse((response) => response.url().includes(`/api/receipts/${staleCode}`)),
      deskPage.click('[data-testid="desk-lookup"]'),
    ]);
    await deskPage.waitForSelector(`[data-testid="desk-verification"][data-verification-code="${staleCode}"]`, { timeout: 15000 });
    const staleDesk = await deskPage.evaluate(() => window.__deskController.getVerification());
    check('desk-released-rejected', '后来查看的值班员看到已松开凭条为异常且不能接收，不会接错预约',
      staleDesk.receipt.status === 'released' && staleDesk.checks.reservationActive === false &&
      !await deskPage.locator(`[data-testid="desk-receive"]`).count() &&
      (await deskPage.locator('[data-testid="desk-verification"]').textContent()).includes('已松开'),
      { status: staleDesk.receipt.status, checks: staleDesk.checks });
    await writeFile(join(EVIDENCE_DIR, 'desk-verification.json'), JSON.stringify({ verified: deskResults, stale: { code: staleCode, status: staleDesk.receipt.status, checks: staleDesk.checks } }, null, 2));
    await screenshot(deskPage, '15-desk-verification.png');
    await deskPage.close().catch(() => {});

    // 9) Refresh persistence check in a fresh page.
    setPhase('persistence-refresh');
    const persistPage = await context.newPage();
    await persistPage.setViewportSize({ width: 390, height: 844 });
    await persistPage.goto(`${BASE}/#/receipt/${code1}`, { waitUntil: 'networkidle' });
    await persistPage.waitForSelector(`[data-receipt-code="${code1}"]`);
    await persistPage.reload({ waitUntil: 'networkidle' });
    await persistPage.waitForSelector(`[data-receipt-code="${code1}"][data-slot-id="${dup1.id}"][data-time-zone="America/New_York"]`, { timeout: 20000 });
    const afterRefresh = await persistPage.evaluate(() => ({
      code: document.querySelector('[data-receipt-code]')?.dataset.receiptCode,
      slotId: document.querySelector('[data-receipt-code]')?.dataset.slotId,
      timezone: document.querySelector('[data-receipt-code]')?.dataset.timeZone,
      verified: document.querySelector('[data-receipt-code]')?.dataset.verified,
      received: Boolean(document.querySelector('[data-testid="received-pill"], .status-pill--received')),
    }));
    check('persistence-refresh', '已确认并接收的预约在设备刷新后仍可按凭条核对', afterRefresh.code === code1 && afterRefresh.slotId === dup1.id && afterRefresh.timezone === 'America/New_York' && afterRefresh.verified === 'true', afterRefresh);
    await screenshot(persistPage, '16-receipt-after-refresh-390.png');
    await persistPage.close().catch(() => {});

    // 10) Eight calendar/directory round trips with GC and retained heap measurement.
    setPhase('memory-roundtrip');
    const memoryPage = await context.newPage();
    await memoryPage.setViewportSize({ width: 1440, height: 900 });
    await memoryPage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await memoryPage.waitForSelector('[data-building-card]');
    const gcAvailable = await memoryPage.evaluate(() => typeof window.gc === 'function');
    async function measureMemory() {
      await memoryPage.evaluate(async () => {
        if (typeof window.gc === 'function') {
          window.gc();
          await new Promise((resolve) => setTimeout(resolve, 80));
          window.gc();
        }
      });
      return memoryPage.evaluate(() => performance.memory ? {
        usedJSHeapSize: performance.memory.usedJSHeapSize,
        totalJSHeapSize: performance.memory.totalJSHeapSize,
        jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
      } : null);
    }
    const baselineMemory = await measureMemory();
    const heapBaseline = baselineMemory?.usedJSHeapSize ?? null;
    const roundTrips = [];
    for (let round = 1; round <= 8; round++) {
      const buildingId = `B${(round % 4) + 1}`;
      await memoryPage.click(`[data-open-building="${buildingId}"]`);
      await waitCalendarReady(memoryPage);
      await memoryPage.waitForSelector('.slot-button', { timeout: 15000 });
      await memoryPage.click('#back-btn');
      await memoryPage.waitForSelector('[data-building-card]', { timeout: 15000 });
      roundTrips.push({ round, buildingId });
    }
    await sleep(400);
    const afterMemory = await measureMemory();
    const heapAfter = afterMemory?.usedJSHeapSize ?? null;
    const heapExtra = heapAfter !== null && heapBaseline !== null ? heapAfter - heapBaseline : null;
    const memoryEvidence = {
      gcAvailable,
      baseline: baselineMemory,
      after: afterMemory,
      baselineUsedJSHeapBytes: heapBaseline,
      afterUsedJSHeapBytes: heapAfter,
      retainedExtraBytes: heapExtra,
      retainedExtraMiB: heapExtra === null ? null : Number((heapExtra / 1024 / 1024).toFixed(3)),
      limitMiB: 16,
      roundTrips,
    };
    await writeFile(join(EVIDENCE_DIR, 'memory.json'), JSON.stringify(memoryEvidence, null, 2));
    check('memory-eight-roundtrips', '八轮日历/目录往返并 GC 后留存堆额外使用 ≤16 MiB', heapExtra !== null && heapExtra <= 16 * 1024 * 1024, memoryEvidence);
    await screenshot(memoryPage, '17-memory-roundtrip.png');
    await memoryPage.close().catch(() => {});

    // Request scope comparison from the real browser network log.
    const rangeNames = ['cold-directory', 'first-available', 'warm-return', 'race', 'direct-far-week', 'stale-state', 'desk-handoff', 'persistence-refresh', 'memory-roundtrip', 'browser-back'];
    const requestRanges = {};
    for (const name of rangeNames) {
      const entries = network.filter((entry) => entry.phase === name && entry.url.startsWith(BASE));
      requestRanges[name] = {
        requestCount: entries.length,
        failedCount: entries.filter((entry) => entry.failed).length,
        api: entries.filter((entry) => entry.url.includes('/api/')).map((entry) => ({
          method: entry.method,
          status: entry.status,
          path: `${new URL(entry.url).pathname}${new URL(entry.url).search}`,
        })),
        scriptCount: entries.filter((entry) => entry.resourceType === 'script' || /\.m?js(?:\?|$)/.test(new URL(entry.url).pathname)).length,
        documentCount: entries.filter((entry) => entry.resourceType === 'document').length,
      };
    }
    await writeFile(join(EVIDENCE_DIR, 'request-ranges.json'), JSON.stringify(requestRanges, null, 2));
    report.metrics.requestRanges = requestRanges;
    check('request-range-comparison', '已记录首次可办、暖返回与两人竞争的真实请求范围',
      requestRanges['first-available'].api.some((item) => item.path === '/api/reservations' && item.method === 'POST') &&
      requestRanges['warm-return'].api.some((item) => item.path.startsWith('/api/calendar')) &&
      requestRanges.race.api.filter((item) => item.path === '/api/reservations' && item.method === 'POST').length === 2,
      { firstAvailable: requestRanges['first-available'].api, warmReturn: requestRanges['warm-return'].api, race: requestRanges.race.api });

    report.metrics.duplicateCodes = { code1, code2 };
    report.metrics.raceWinnerCode = winnerCode;
    report.metrics.farCode = farCode;
    report.metrics.staleCode = staleCode;
    report.metrics.serverLogTail = serverLogs.slice(-30);

    await context.close();
    await browser.close();
  } catch (error) {
    report.fatal = { message: error.message, stack: error.stack?.slice(0, 4000) };
    console.error('ACCEPTANCE FATAL', error);
    throw error;
  } finally {
    try { if (context) await context.close(); } catch (error) { console.warn('context close failed', error.message); }
    try { if (browser) await browser.close(); } catch (error) { console.warn('browser close failed', error.message); }
    server.kill('SIGTERM');
    await writeReport().catch((error) => console.error('report write failed', error));
    try {
      const harSummary = await analyzeHar(HAR_PATH);
      report.metrics.har = {
        entryCount: harSummary.entryCount,
        initialScriptBytes: harSummary.firstThreeSecondsScriptBytesDecoded,
        initialScriptLimitPass: harSummary.firstThreeSecondsScriptLimitPass,
      };
      await writeReport();
    } catch (error) {
      console.warn('HAR analysis failed', error.message);
    }
  }
}

main().then(() => {
  const failed = report.checks.some((item) => !item.passed) || report.fatal;
  process.exit(failed ? 1 : 0);
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
