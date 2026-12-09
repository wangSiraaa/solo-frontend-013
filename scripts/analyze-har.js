import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

function safeUrl(url) {
  try { return new URL(url); } catch { return null; }
}

export async function analyzeHar(harPath) {
  const absolute = resolve(harPath);
  const har = JSON.parse(await readFile(absolute, 'utf8'));
  const entries = har.log?.entries || [];
  const startTimes = entries.map((entry) => Date.parse(entry.startedDateTime)).filter(Number.isFinite);
  const firstStart = startTimes.length ? Math.min(...startTimes) : 0;

  const rows = entries.map((entry, index) => {
    const url = safeUrl(entry.request.url);
    const response = entry.response || {};
    const content = response.content || {};
    const headers = Object.fromEntries((response.headers || []).map((h) => [h.name.toLowerCase(), h.value]));
    return {
      index,
      startedAt: entry.startedDateTime,
      relativeMs: firstStart ? Math.max(0, Date.parse(entry.startedDateTime) - firstStart) : 0,
      timeMs: entry.time,
      method: entry.request.method,
      status: response.status,
      resourceType: entry._resourceType || entry.resourceType || guessResourceType(url, response),
      path: url ? `${url.pathname}${url.search}` : entry.request.url,
      origin: url?.origin || '',
      mimeType: content.mimeType || headers['content-type'] || '',
      contentSize: content.size || 0,
      transferSize: headers['content-length'] ? Number(headers['content-length']) : 0,
      cached: entry.cache?.afterState || null,
    };
  });

  const scriptRows = rows.filter((row) => row.resourceType === 'script' || /\.m?js(?:\?|$)/.test(row.path));
  const apiRows = rows.filter((row) => row.path.startsWith('/api/'));
  const firstThreeSecondsScripts = scriptRows.filter((row) => row.relativeMs <= 3000);
  const scriptBytesDecoded = scriptRows.reduce((sum, row) => sum + (row.contentSize || 0), 0);
  const initialScriptBytesDecoded = firstThreeSecondsScripts.reduce((sum, row) => sum + (row.contentSize || 0), 0);

  const summary = {
    harPath: absolute,
    browser: har.log?.creator || {},
    entryCount: entries.length,
    durationMs: rows.reduce((max, row) => Math.max(max, row.relativeMs + (row.timeMs || 0)), 0),
    scriptCount: scriptRows.length,
    scriptBytesDecoded,
    firstThreeSecondsScriptBytesDecoded: initialScriptBytesDecoded,
    firstThreeSecondsScriptLimitBytes: 144 * 1024,
    firstThreeSecondsScriptLimitPass: initialScriptBytesDecoded <= 144 * 1024,
    apiRequests: apiRows.map((row) => ({ method: row.method, path: row.path, status: row.status, relativeMs: row.relativeMs })),
    scripts: scriptRows.map((row) => ({ path: row.path, status: row.status, contentSize: row.contentSize, relativeMs: row.relativeMs })),
    waterfall: rows.map((row) => ({ ...row })),
  };

  const markdown = [
    '# Chrome 网络瀑布摘要',
    '',
    `- HAR: \`${absolute}\``,
    `- 记录条目: ${summary.entryCount}`,
    `- 前三秒脚本解压合计: ${initialScriptBytesDecoded} B（预算 ${144 * 1024} B）→ ${summary.firstThreeSecondsScriptLimitPass ? 'PASS' : 'FAIL'}`,
    '',
    '## 脚本加载',
    '',
    '| 相对时间 ms | 状态 | 解压字节 | 路径 |',
    '|---:|---:|---:|---|',
    ...scriptRows.map((row) => `| ${row.relativeMs} | ${row.status} | ${row.contentSize} | ${row.path} |`),
    '',
    '## API 请求范围',
    '',
    '| 相对时间 ms | 方法 | 状态 | 路径 |',
    '|---:|---|---:|---|',
    ...apiRows.map((row) => `| ${row.relativeMs} | ${row.method} | ${row.status} | ${row.path} |`),
    '',
    '## 完整瀑布',
    '',
    '| 相对开始 ms | 耗时 ms | 方法 | 状态 | 类型 | 字节 | 路径 |',
    '|---:|---:|---|---:|---|---:|---|',
    ...rows.map((row) => `| ${row.relativeMs} | ${Math.round(row.timeMs || 0)} | ${row.method} | ${row.status} | ${row.resourceType} | ${row.contentSize} | ${row.path} |`),
    '',
  ].join('\n');

  await writeFile(resolve(process.cwd(), 'evidence/har-summary.json'), JSON.stringify(summary, null, 2));
  await writeFile(resolve(process.cwd(), 'evidence/waterfall-summary.md'), markdown);
  return summary;
}

function guessResourceType(url, response) {
  const mime = response.content?.mimeType || '';
  if (/javascript/.test(mime) || /\.m?js(?:\?|$)/.test(url?.pathname || '')) return 'script';
  if (/css/.test(mime) || /\.css(?:\?|$)/.test(url?.pathname || '')) return 'stylesheet';
  if (/json/.test(mime) || url?.pathname?.startsWith('/api/')) return 'xhr';
  if (/html/.test(mime)) return 'document';
  return 'other';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const harPath = process.argv[2] || 'evidence/network-waterfall.har';
  analyzeHar(harPath).then((summary) => {
    console.log(JSON.stringify({
      entryCount: summary.entryCount,
      initialScriptBytes: summary.firstThreeSecondsScriptBytesDecoded,
      pass: summary.firstThreeSecondsScriptLimitPass,
      apiCount: summary.apiRequests.length,
    }, null, 2));
  }).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
