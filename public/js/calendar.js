import { api, escapeHtml, formatOffset, getReviewerIdentity } from './api.js';
import { updateHashQuery } from './bootstrap.js';

export async function mountCalendar(root, route, { searchInput, toast }) {
  const initialBuildingId = route.segments[1] || 'B1';
  const initialWeek = route.params.get('week') || '2026-09-14';
  const initialRoom = route.params.get('room') || null;
  const initialSlot = route.params.get('slot') || null;

  const ctrl = {
    buildingId: initialBuildingId,
    weekStart: initialWeek,
    data: null,
    availability: {},
    roomStatus: {},
    revision: 0,
    loadSeq: 0,
    abortController: null,
    selectedRoomId: initialRoom,
    selectedSlotId: initialSlot,
    selectedSlot: null,
    quietOnly: false,
    roomQuery: searchInput.value.trim(),
    reviewerName: route.params.get('reviewer') || sessionStorage.getItem('rehearsal.reviewerName') || '',
    linkedReceiptCode: route.params.get('receipt') || null,
    linkedReceipt: null,
    receiptAbort: null,
    submitting: false,
    busyAction: null,
    feedback: null,
    staleIgnored: [],
    lastAppliedRevision: 0,
  };

  root.innerHTML = `
    <div class="calendar-page" data-calendar-root="${escapeHtml(ctrl.buildingId)}">
      <div class="calendar-toolbar">
        <div class="calendar-title-block">
          <p class="eyebrow">Building Calendar · 评审安静时段</p>
          <h1 id="building-title" class="calendar-title">正在打开楼宇…</h1>
          <p id="building-subtitle" class="calendar-subtitle">正在读取目标楼宇与目标周；不会加载其他楼宇或远周数据。</p>
        </div>
        <div class="week-controls" role="group" aria-label="学期周导航">
          <button class="control-btn" id="week-prev" type="button" data-action="week-prev">‹ 上一周</button>
          <label class="visually-hidden" for="week-select">选择学期周</label>
          <select id="week-select" class="select-control" aria-label="跳转到连续学期周">
            <option value="">加载周次…</option>
          </select>
          <button class="control-btn" id="week-next" type="button" data-action="week-next">下一周 ›</button>
          <span id="week-range-label" class="week-range-label"></span>
          <button class="control-btn" id="refresh-availability" type="button" data-action="refresh">刷新状态</button>
        </div>
      </div>
      <div id="calendar-notice"></div>
      <div class="calendar-layout">
        <aside class="panel-card room-nav" aria-label="房间导航，可用方向键移动">
          <div class="panel-card__header">
            <h2>房间列表</h2>
            <p id="room-nav-subtitle">Tab / ↑↓ 选择房间；焦点身份与提交身份共用 roomId</p>
          </div>
          <div id="room-nav-list" class="room-nav-list"></div>
        </aside>
        <section class="panel-card schedule-card" aria-label="所选房间的可预约时段">
          <div id="schedule-header"></div>
          <div class="schedule-filters">
            <label class="checkbox-label"><input type="checkbox" id="quiet-only" ${ctrl.quietOnly ? 'checked' : ''} /> 只看安静时段</label>
            <span id="result-count" class="result-count"></span>
          </div>
          <div id="schedule-body" class="schedule-body"></div>
        </section>
        <aside class="panel-card selection-panel" id="selection-panel" aria-label="当前选中时段与提交">
          <div class="panel-card__header">
            <h2>眼前那个时段</h2>
            <p>提交只读取这里锁定的 slotId，不按滚动位置或 DOM 序号猜测。</p>
          </div>
          <div class="panel-card__body" id="selection-panel-body"></div>
        </aside>
      </div>
    </div>
  `;

  const els = {
    title: root.querySelector('#building-title'),
    subtitle: root.querySelector('#building-subtitle'),
    notice: root.querySelector('#calendar-notice'),
    weekSelect: root.querySelector('#week-select'),
    weekRange: root.querySelector('#week-range-label'),
    weekPrev: root.querySelector('#week-prev'),
    weekNext: root.querySelector('#week-next'),
    roomList: root.querySelector('#room-nav-list'),
    scheduleHeader: root.querySelector('#schedule-header'),
    scheduleBody: root.querySelector('#schedule-body'),
    resultCount: root.querySelector('#result-count'),
    selectionPanel: root.querySelector('#selection-panel'),
    selectionBody: root.querySelector('#selection-panel-body'),
    quietOnly: root.querySelector('#quiet-only'),
  };

  function currentRoom() {
    return ctrl.data?.rooms.find((room) => room.id === ctrl.selectedRoomId) || null;
  }

  function slotState(slot) {
    return ctrl.availability[slot.id] || { effectiveStatus: 'available', status: 'available', roomEnabled: true };
  }

  function slotMatchesQuery(slot) {
    const query = ctrl.roomQuery.toLowerCase();
    if (!query) return true;
    const room = ctrl.data?.rooms.find((item) => item.id === slot.roomId);
    const haystack = [
      room?.name, room?.shortName, room?.id, slot.date, slot.wallStart, slot.wallEnd,
      slot.tzAbbr, slot.timeZone, slot.kind, slot.duplicateLabel || '', ...(slot.tags || []),
    ].join(' ').toLowerCase();
    return haystack.includes(query);
  }

  function renderHeading() {
    const { building, week, timeZone } = ctrl.data;
    els.title.textContent = building.name;
    els.subtitle.textContent = `${building.campus} · ${building.address} · 校园时区 ${timeZone}。第 ${week.index}/${week.total} 周：${week.start} 至 ${week.end}。`;
    document.title = `${building.shortName} · 第${week.index}周 · 校园排练预约站`;
  }

  function renderWeekControls() {
    const weeks = ctrl.data.semester.weekStarts;
    if (els.weekSelect.options.length !== weeks.length) {
      els.weekSelect.innerHTML = weeks.map((weekStart, index) => {
        const end = addDaysLocal(weekStart, 6);
        return `<option value="${escapeHtml(weekStart)}">第 ${index + 1} 周 · ${escapeHtml(weekStart)} – ${escapeHtml(end)}</option>`;
      }).join('');
    }
    els.weekSelect.value = ctrl.weekStart;
    els.weekRange.textContent = `第 ${ctrl.data.week.index} 周 / 共 ${ctrl.data.week.total} 周`;
    els.weekPrev.disabled = ctrl.data.week.index <= 1;
    els.weekNext.disabled = ctrl.data.week.index >= ctrl.data.week.total;
  }

  function addDaysLocal(dateString, days) {
    const [y, m, d] = dateString.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function renderNotice() {
    const notices = [];
    if (ctrl.buildingId === 'B1' && ctrl.weekStart === '2026-10-26') {
      notices.push(`<div class="notice-banner notice-banner--warn" data-notice="dst-repeat">
        <span class="notice-icon" aria-hidden="true">时</span>
        <div><strong>合法重名墙上时刻：2026-11-01 周日 01:00–01:45 有两个时段</strong>
        第一次为 EDT（${formatOffset(-240)}，05:00Z），第二次为 EST（${formatOffset(-300)}，06:00Z）。它们的 wallKey 相同，但 slotId、实际起止瞬间和时区缩写均不同；键盘焦点与凭条必须锁定具体 slotId。</div>
      </div>`);
    }
    if (ctrl.buildingId === 'B2' && ctrl.weekStart === '2026-09-14') {
      notices.push(`<div class="notice-banner notice-banner--info"><span class="notice-icon" aria-hidden="true">跨</span><div><strong>跨日时段：B2-R02 2026-09-18 22:30–00:30</strong>结束墙上时间落在次日，提交凭条同时保存 startUtc/endUtc 与所用时区。</div></div>`);
    }
    if (ctrl.linkedReceipt) {
      const linked = ctrl.linkedReceipt;
      if (linked.receipt) {
        const receipt = linked.receipt;
        notices.push(`<div class="notice-banner notice-banner--info" data-linked-receipt="${escapeHtml(receipt.code)}">
          <span class="notice-icon" aria-hidden="true">凭</span>
          <div><strong>直跳链接携带的交接凭条：${escapeHtml(receipt.code)}</strong>
          房间 ${escapeHtml(linked.room?.name || receipt.roomId)} · ${escapeHtml(linked.slot?.date || '')} ${escapeHtml(linked.slot?.wallStart || '')}–${escapeHtml(linked.slot?.wallEnd || '')} · ${escapeHtml(linked.slot?.timeZone || '')}。本次直跳只读取目标周楼宇日历与该凭条所需数据。
          <a href="#/receipt/${encodeURIComponent(receipt.code)}">打开凭条</a> / <a href="#/desk?code=${encodeURIComponent(receipt.code)}">值班台核对</a></div>
        </div>`);
      } else {
        notices.push(`<div class="notice-banner notice-banner--danger" data-linked-receipt-error="${escapeHtml(ctrl.linkedReceiptCode || '')}"><span class="notice-icon" aria-hidden="true">!</span><div><strong>关联凭条读取失败</strong>${escapeHtml(linked.error || '未知错误')}</div></div>`);
      }
    }
    const disabledRooms = ctrl.data ? ctrl.data.rooms.filter((room) => ctrl.roomStatus[room.id]?.enabled === false) : [];
    for (const room of disabledRooms) {
      const status = ctrl.roomStatus[room.id];
      notices.push(`<div class="notice-banner notice-banner--danger"><span class="notice-icon" aria-hidden="true">停</span><div><strong>${escapeHtml(room.name)} 已临时停用</strong>${escapeHtml(status.reason || '维护中')}。迟到的旧协商快照不得把该房间重新标成可用。</div></div>`);
    }
    els.notice.innerHTML = notices.join('');
  }

  function renderRoomNav() {
    const query = ctrl.roomQuery.trim().toLowerCase();
    const rooms = ctrl.data.rooms;
    els.roomList.innerHTML = rooms.map((room) => {
      const status = ctrl.roomStatus[room.id] || { enabled: true };
      const enabled = status.enabled !== false;
      const visibleSlots = ctrl.data.slots.filter((slot) => slot.roomId === room.id);
      const availableCount = visibleSlots.filter((slot) => slotState(slot).effectiveStatus === 'available').length;
      const matches = !query || [room.name, room.shortName, room.id, ...room.tags].join(' ').toLowerCase().includes(query);
      return `
        <button type="button"
          class="room-nav-button ${room.id === ctrl.selectedRoomId ? 'is-active' : ''}"
          data-action="select-room"
          data-room-button="${escapeHtml(room.id)}"
          data-room-id="${escapeHtml(room.id)}"
          aria-pressed="${room.id === ctrl.selectedRoomId}"
          ${matches ? '' : 'hidden'}>
          <span class="room-dot ${enabled ? '' : 'room-dot--disabled'} ${room.quiet ? 'room-dot--quiet' : ''}" aria-hidden="true"></span>
          <span class="room-nav-text">
            <span class="room-nav-name">${escapeHtml(room.name)}</span>
            <span class="room-nav-meta">${escapeHtml(room.shortName)} · ${room.floor}F · ${room.capacity}人</span>
          </span>
          <span class="room-nav-count">${availableCount} 可办</span>
        </button>`;
    }).join('');
  }

  function statePresentation(slot, state) {
    if (state.effectiveStatus === 'room-disabled') {
      return { cls: 'slot-state--disabled', text: `停用 · ${state.reason || '临时维护'}` };
    }
    if (state.status === 'booked') {
      return { cls: 'slot-state--booked', text: `已确认 ${state.reservationCode || ''}` };
    }
    return { cls: 'slot-state--available', text: slot.quiet ? '可预约 · 安静' : '可预约' };
  }

  function renderScheduleHeader() {
    const room = currentRoom();
    if (!room) {
      els.scheduleHeader.innerHTML = '<p class="empty-state">请选择房间。</p>';
      return;
    }
    const roomState = ctrl.roomStatus[room.id] || { enabled: true };
    const enabled = roomState.enabled !== false;
    els.scheduleHeader.innerHTML = `
      <div>
        <h2 class="schedule-room-title" id="schedule-room-title">${escapeHtml(room.name)}</h2>
        <p class="schedule-room-meta">${escapeHtml(room.shortName)} · ${room.floor} 层 · 容量 ${room.capacity} 人 · ${room.quiet ? '安静房间' : '非安静房间'} · ${room.tags.map(escapeHtml).join(' / ')}</p>
      </div>
      <div class="schedule-actions">
        <span class="status-pill ${enabled ? 'status-pill--received' : 'status-pill--released'}" data-room-status-pill="${escapeHtml(room.id)}">
          ${enabled ? '房间可用' : `已停用：${escapeHtml(roomState.reason || '维护中')}`}
        </span>
        <button type="button"
          class="button ${enabled ? 'button--ghost' : 'button--success'}"
          data-action="${enabled ? 'disable-room' : 'enable-room'}"
          data-room-id="${escapeHtml(room.id)}">
          ${enabled ? '临时停用该房间' : '恢复该房间'}
        </button>
      </div>`;
  }

  function renderSchedule() {
    const room = currentRoom();
    renderScheduleHeader();
    if (!room) {
      els.scheduleBody.innerHTML = '<div class="empty-state">没有可选房间。</div>';
      els.resultCount.textContent = '';
      return;
    }

    let visibleCount = 0;
    const groups = ctrl.data.days.map((day) => {
      const daySlots = ctrl.data.slots
        .filter((slot) => slot.roomId === room.id && slot.dayIndex === day.index)
        .filter((slot) => !ctrl.quietOnly || slot.quiet)
        .filter(slotMatchesQuery);
      visibleCount += daySlots.length;
      const buttons = daySlots.map((slot) => renderSlotButton(slot)).join('');
      return `
        <section class="day-group" data-date="${escapeHtml(day.date)}" aria-label="${escapeHtml(`${day.weekday} ${day.date}`)}">
          <h3 class="day-group__title">
            <span>${day.weekday} · ${escapeHtml(day.date)}</span>
            <span class="day-group__date">${daySlots.length} 个时段</span>
          </h3>
          <div class="slot-grid">${buttons || '<p class="form-hint" style="padding:8px 2px">当前筛选下没有时段。</p>'}</div>
        </section>`;
    }).join('');

    els.scheduleBody.innerHTML = groups;
    els.resultCount.textContent = `显示 ${visibleCount} / ${ctrl.data.slots.filter((slot) => slot.roomId === room.id).length} 个房间时段`;
  }

  function renderSlotButton(slot) {
    const state = slotState(slot);
    const selected = slot.id === ctrl.selectedSlotId;
    const presentation = statePresentation(slot, state);
    const room = ctrl.data.rooms.find((item) => item.id === slot.roomId);
    const duplicate = slot.kind === 'dst-repeat';
    const accessibleName = [
      room?.name,
      `${slot.date}`,
      `${slot.wallStart} 到 ${slot.wallEnd}`,
      `${slot.tzAbbr} ${formatOffset(slot.offsetMinutes)}`,
      duplicate ? `${slot.duplicateLabel}，墙上时刻与另一次相同但实际瞬间不同` : '',
      slot.kind === 'cross-day' ? `跨日，结束于 ${slot.endDate} ${slot.wallEnd}` : '',
      presentation.text,
    ].filter(Boolean).join('，');

    return `
      <button type="button"
        class="slot-button ${selected ? 'is-selected' : ''} ${duplicate ? 'is-duplicate' : ''}"
        data-action="select-slot"
        data-slot-id="${escapeHtml(slot.id)}"
        data-room-id="${escapeHtml(slot.roomId)}"
        data-wall-key="${escapeHtml(slot.wallKey)}"
        data-status="${escapeHtml(state.effectiveStatus === 'room-disabled' ? 'room-disabled' : state.status)}"
        data-effective-status="${escapeHtml(state.effectiveStatus)}"
        aria-pressed="${selected}"
        aria-label="${escapeHtml(accessibleName)}"
        title="${escapeHtml(accessibleName)}">
        ${duplicate ? `<span class="duplicate-badge" aria-hidden="true">同名 #${slot.duplicateIndex}</span>` : slot.kind === 'cross-day' ? '<span class="duplicate-badge crossday-badge" aria-hidden="true">跨日</span>' : ''}
        <span class="slot-wall">${escapeHtml(slot.wallStart)}–${escapeHtml(slot.wallEnd)}</span>
        <span class="slot-meta">${escapeHtml(slot.tzAbbr)} ${escapeHtml(formatOffset(slot.offsetMinutes))}${duplicate ? ` · 第${slot.duplicateIndex}次` : ''}</span>
        <span class="slot-state ${presentation.cls}">${escapeHtml(presentation.text)}</span>
      </button>`;
  }

  function renderSelectionPanel() {
    els.selectionPanel.dataset.selectedRoomId = ctrl.selectedRoomId || '';
    els.selectionPanel.dataset.selectedSlotId = ctrl.selectedSlotId || '';
    els.selectionPanel.dataset.selectedWallKey = ctrl.selectedSlot?.wallKey || '';

    if (!ctrl.selectedSlot) {
      els.selectionBody.innerHTML = `
        <div class="selection-empty">
          <p>从左侧房间和右侧时段中选择一个眼前可见的时段。</p>
          <p class="form-hint">大屏滚动、窄屏切换或键盘移动后，这里的 roomId / slotId 是唯一提交依据。</p>
        </div>`;
      return;
    }

    const slot = ctrl.selectedSlot;
    const room = ctrl.data.rooms.find((item) => item.id === slot.roomId);
    const state = slotState(slot);
    const name = ctrl.reviewerName;
    const canSubmit = Boolean(name.trim() && state.status !== 'unavailable' && !ctrl.submitting);
    const feedback = ctrl.feedback
      ? `<div class="inline-feedback inline-feedback--${ctrl.feedback.tone}" data-feedback="${escapeHtml(ctrl.feedback.code || '')}">${escapeHtml(ctrl.feedback.message)}</div>`
      : '<div class="inline-feedback" aria-live="polite"></div>';

    els.selectionBody.innerHTML = `
      <div class="selection-detail">
        <div class="selected-identity" data-selected-identity="true">
          <h3>${escapeHtml(room?.name || slot.roomId)}</h3>
          <p><strong>墙上时段：</strong>${escapeHtml(slot.date)} ${escapeHtml(slot.wallStart)}–${escapeHtml(slot.wallEnd)}${slot.kind === 'cross-day' ? `（结束于 ${escapeHtml(slot.endDate)}）` : ''}</p>
          <dl class="identity-grid">
            <dt>时段身份</dt><dd><code data-testid="selected-slot-id">${escapeHtml(slot.id)}</code></dd>
            <dt>实际开始</dt><dd>${escapeHtml(slot.startUtc)}</dd>
            <dt>实际结束</dt><dd>${escapeHtml(slot.endUtc)}</dd>
            <dt>所用时区</dt><dd>${escapeHtml(slot.timeZone)} · ${escapeHtml(slot.tzAbbr)} · ${escapeHtml(formatOffset(slot.offsetMinutes))}</dd>
            ${slot.repeatedWall ? `<dt>重名处理</dt><dd>${escapeHtml(slot.duplicateLabel)}；wallKey=${escapeHtml(slot.wallKey)}</dd>` : ''}
          </dl>
        </div>
        <label class="form-field">
          <span>评审员姓名</span>
          <input id="reviewer-name" class="text-input" maxlength="40" autocomplete="off" placeholder="例如：评审员-林一" value="${escapeHtml(name)}" />
        </label>
        <div class="selection-actions">
          <button type="button" id="confirm-booking" class="button button--primary" data-action="confirm-booking" data-testid="confirm-booking" ${canSubmit ? '' : 'disabled'}>
            ${ctrl.submitting ? '正在确认…' : '确认安静时段并生成凭条'}
          </button>
          ${feedback}
          <p class="form-hint">确认后生成可在值班台按凭条核对的房间、slotId 与时区；并发竞争由服务器串行提交。</p>
        </div>
        ${state.status === 'booked' && state.reservationCode ? `
          <div class="release-row">
            <p class="form-hint">该 slotId 已有实办凭条 <code>${escapeHtml(state.reservationCode)}</code>（${escapeHtml(state.reviewerName || '')}）。</p>
            <button type="button" class="button button--danger" data-action="release-selected" data-testid="release-selected">松开该时段预约</button>
          </div>` : ''}
        ${state.status === 'unavailable' ? `<p class="inline-feedback inline-feedback--error">该房间当前停用，不能提交新预约。</p>` : ''}
      </div>`;
  }

  function renderAll({ preserveFocus = false } = {}) {
    const active = document.activeElement;
    const focusSlotId = active?.dataset?.slotId || null;
    const focusRoomId = active?.dataset?.roomButton || null;
    renderHeading();
    renderWeekControls();
    renderNotice();
    renderRoomNav();
    renderSchedule();
    renderSelectionPanel();
    if (preserveFocus) {
      if (focusSlotId) root.querySelector(`.slot-button[data-slot-id="${cssEscape(focusSlotId)}"]`)?.focus({ preventScroll: true });
      else if (focusRoomId) root.querySelector(`[data-room-button="${cssEscape(focusRoomId)}"]`)?.focus({ preventScroll: true });
    }
  }

  function cssEscape(value) {
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function resolveSelectionFromData() {
    if (!ctrl.selectedRoomId || !ctrl.data.rooms.some((room) => room.id === ctrl.selectedRoomId)) {
      ctrl.selectedRoomId = ctrl.data.rooms[0]?.id || null;
    }
    if (ctrl.selectedSlotId) {
      const slot = ctrl.data.slots.find((item) => item.id === ctrl.selectedSlotId);
      if (slot) {
        ctrl.selectedSlot = slot;
        ctrl.selectedRoomId = slot.roomId;
      } else {
        ctrl.selectedSlotId = null;
        ctrl.selectedSlot = null;
      }
    } else {
      ctrl.selectedSlot = null;
    }
    updateHashQuery({ room: ctrl.selectedRoomId || '', slot: ctrl.selectedSlotId || '' });
  }

  function applySnapshot(payload, seq) {
    if (seq !== ctrl.loadSeq) {
      ctrl.staleIgnored.push({ kind: 'sequence', seq, latest: ctrl.loadSeq, at: Date.now() });
      return false;
    }
    if (payload.revision < ctrl.revision) {
      ctrl.staleIgnored.push({ kind: 'revision', payloadRevision: payload.revision, currentRevision: ctrl.revision, at: Date.now() });
      return false;
    }
    ctrl.data = payload.catalog;
    ctrl.availability = payload.availability;
    ctrl.roomStatus = payload.roomStatus;
    ctrl.revision = payload.revision;
    ctrl.lastAppliedRevision = payload.revision;
    resolveSelectionFromData();
    renderAll({ preserveFocus: true });
    return true;
  }

  async function loadCalendar({ reason = 'load' } = {}) {
    const seq = ++ctrl.loadSeq;
    ctrl.abortController?.abort();
    const controller = new AbortController();
    ctrl.abortController = controller;
    if (reason === 'initial') {
      els.scheduleBody.innerHTML = '<div class="loading-state"><span class="spinner" aria-hidden="true"></span> 读取目标周房间与时段…</div>';
    }
    try {
      const payload = await api.calendar(ctrl.buildingId, ctrl.weekStart, controller.signal);
      applySnapshot(payload, seq);
    } catch (error) {
      if (error.name === 'AbortError') return;
      console.error('calendar load failed', error);
      if (seq === ctrl.loadSeq) {
        ctrl.feedback = { tone: 'error', code: 'LOAD_FAILED', message: `日历读取失败：${error.message}` };
        if (!ctrl.data) {
          els.scheduleBody.innerHTML = `<div class="error-state"><h2>日历暂时不可用</h2><p>${escapeHtml(error.message)}</p><button class="button control-btn--primary" data-action="refresh" type="button">重试</button></div>`;
        } else {
          renderSelectionPanel();
          toast(`日历刷新失败：${error.message}`, 'error');
        }
      }
    }
  }

  async function loadLinkedReceipt() {
    if (!ctrl.linkedReceiptCode) return;
    const controller = new AbortController();
    ctrl.receiptAbort = controller;
    try {
      ctrl.linkedReceipt = await api.receipt(ctrl.linkedReceiptCode, controller.signal);
      renderNotice();
    } catch (error) {
      if (error.name === 'AbortError') return;
      ctrl.linkedReceipt = { code: ctrl.linkedReceiptCode, error: error.message };
      renderNotice();
    }
  }

  function selectRoom(roomId, { focusButton = false } = {}) {
    if (!ctrl.data?.rooms.some((room) => room.id === roomId)) return;
    ctrl.selectedRoomId = roomId;
    ctrl.selectedSlotId = null;
    ctrl.selectedSlot = null;
    ctrl.feedback = null;
    updateHashQuery({ room: roomId, slot: '' });
    root.querySelectorAll('[data-room-button]').forEach((button) => {
      const active = button.dataset.roomButton === roomId;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    renderSchedule();
    renderSelectionPanel();
    if (focusButton) root.querySelector(`[data-room-button="${cssEscape(roomId)}"]`)?.focus();
  }

  function selectSlot(slotId) {
    const slot = ctrl.data?.slots.find((item) => item.id === slotId);
    if (!slot) return;
    ctrl.selectedSlotId = slot.id;
    ctrl.selectedSlot = slot;
    ctrl.selectedRoomId = slot.roomId;
    ctrl.feedback = null;
    updateHashQuery({ room: slot.roomId, slot: slot.id });
    root.querySelectorAll('.slot-button').forEach((button) => {
      const active = button.dataset.slotId === slotId;
      button.classList.toggle('is-selected', active);
      button.setAttribute('aria-pressed', String(active));
    });
    root.querySelectorAll('[data-room-button]').forEach((button) => {
      const active = button.dataset.roomButton === slot.roomId;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    renderScheduleHeader();
    renderSelectionPanel();
  }

  async function submitBooking() {
    if (ctrl.submitting) return;
    const slot = ctrl.selectedSlot;
    if (!slot) {
      toast('请先选择一个时段', 'error');
      return;
    }
    const nameInput = root.querySelector('#reviewer-name');
    const name = (nameInput?.value || ctrl.reviewerName || '').trim();
    ctrl.reviewerName = name;
    if (!name) {
      ctrl.feedback = { tone: 'error', code: 'REVIEWER_REQUIRED', message: '请先填写评审员姓名，再确认时段。' };
      renderSelectionPanel();
      root.querySelector('#reviewer-name')?.focus();
      return;
    }
    sessionStorage.setItem('rehearsal.reviewerName', name);
    ctrl.submitting = true;
    ctrl.feedback = null;
    renderSelectionPanel();
    try {
      const payload = await api.reserve({
        slotId: slot.id,
        reviewerName: name,
        reviewerId: getReviewerIdentity(),
        idempotencyKey: `book-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`}`,
      });
      const reservation = payload.reservation;
      toast(`凭条 ${reservation.code} 已确认：${currentRoom()?.name || slot.roomId} ${slot.wallStart}–${slot.wallEnd}`, 'success', 4200);
      window.__lastReservation = reservation;
      // Hash navigation unmounts this controller and opens the receipt.
      window.location.hash = `#/receipt/${encodeURIComponent(reservation.code)}`;
    } catch (error) {
      ctrl.submitting = false;
      const details = error.payload?.error?.details;
      const message = error.code === 'SLOT_TAKEN' && details?.existingReceiptCode
        ? `该时段已被确认，实办凭条为 ${details.existingReceiptCode}；本页不会覆盖服务器状态。`
        : error.message;
      ctrl.feedback = { tone: 'error', code: error.code || 'BOOKING_FAILED', message };
      toast(message, 'error', 4600);
      await loadCalendar({ reason: 'conflict-refresh' });
      ctrl.submitting = false;
      renderSelectionPanel();
    }
  }

  async function releaseSelected() {
    const slot = ctrl.selectedSlot;
    const state = slot ? slotState(slot) : null;
    const code = state?.reservationCode;
    if (!code || ctrl.busyAction) return;
    ctrl.busyAction = 'release';
    renderSelectionPanel();
    try {
      const payload = await api.release(code, { reason: '评审在日历中松开时段' });
      ctrl.revision = payload.revision;
      if (slot) {
        ctrl.availability[slot.id] = { effectiveStatus: 'available', status: 'available', roomEnabled: true };
      }
      ctrl.feedback = { tone: 'success', code: 'RELEASED', message: `凭条 ${code} 已松开；该 slotId 现在对应服务器实办后的可办状态。` };
      renderRoomNav();
      renderSchedule();
      renderSelectionPanel();
      toast(`已松开 ${code}`, 'success');
    } catch (error) {
      ctrl.feedback = { tone: 'error', code: error.code, message: error.message };
      renderSelectionPanel();
      toast(error.message, 'error');
    } finally {
      ctrl.busyAction = null;
    }
  }

  async function toggleRoomMaintenance(roomId, enabled) {
    if (ctrl.busyAction) return;
    ctrl.busyAction = `maintenance-${roomId}`;
    try {
      const reason = enabled ? '维护结束，恢复预约' : '验收：相邻房间临时停用';
      const payload = await api.setRoomMaintenance(roomId, enabled, reason);
      ctrl.revision = payload.revision;
      ctrl.roomStatus[roomId] = { enabled, reason, updatedAt: payload.room.updatedAt };
      for (const slot of ctrl.data.slots.filter((item) => item.roomId === roomId)) {
        const old = ctrl.availability[slot.id];
        if (enabled) {
          if (old?.status === 'booked') {
            ctrl.availability[slot.id] = { ...old, roomEnabled: true, effectiveStatus: 'booked' };
          } else {
            ctrl.availability[slot.id] = { effectiveStatus: 'available', status: 'available', roomEnabled: true };
          }
        } else if (old?.status === 'booked') {
          ctrl.availability[slot.id] = { ...old, roomEnabled: false, effectiveStatus: 'booked-room-disabled' };
        } else {
          ctrl.availability[slot.id] = { effectiveStatus: 'room-disabled', status: 'unavailable', roomEnabled: false, reason };
        }
      }
      renderNotice();
      renderRoomNav();
      renderSchedule();
      renderSelectionPanel();
      toast(enabled ? `${roomId} 已恢复` : `${roomId} 已临时停用`, enabled ? 'success' : 'error');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      ctrl.busyAction = null;
    }
  }

  function changeWeek(direction) {
    const weeks = ctrl.data?.semester?.weekStarts || [];
    const index = weeks.indexOf(ctrl.weekStart);
    const nextIndex = direction === 'prev' ? index - 1 : index + 1;
    if (nextIndex < 0 || nextIndex >= weeks.length) return;
    ctrl.weekStart = weeks[nextIndex];
    ctrl.selectedSlotId = null;
    ctrl.selectedSlot = null;
    ctrl.feedback = null;
    updateHashQuery({ week: ctrl.weekStart, slot: '' });
    loadCalendar({ reason: 'week-change' });
  }

  function onClick(event) {
    const actionElement = event.target.closest('[data-action]');
    if (!actionElement || !root.contains(actionElement)) return;
    const action = actionElement.dataset.action;
    if (action === 'select-room') selectRoom(actionElement.dataset.roomButton);
    else if (action === 'select-slot') selectSlot(actionElement.dataset.slotId);
    else if (action === 'confirm-booking') submitBooking();
    else if (action === 'release-selected') releaseSelected();
    else if (action === 'disable-room') toggleRoomMaintenance(actionElement.dataset.roomId, false);
    else if (action === 'enable-room') toggleRoomMaintenance(actionElement.dataset.roomId, true);
    else if (action === 'week-prev') changeWeek('prev');
    else if (action === 'week-next') changeWeek('next');
    else if (action === 'refresh') loadCalendar({ reason: 'manual-refresh' });
  }

  function onChange(event) {
    if (event.target === els.weekSelect) {
      ctrl.weekStart = event.target.value;
      ctrl.selectedSlotId = null;
      ctrl.selectedSlot = null;
      updateHashQuery({ week: ctrl.weekStart, slot: '' });
      loadCalendar({ reason: 'week-select' });
    } else if (event.target === els.quietOnly) {
      ctrl.quietOnly = event.target.checked;
      renderSchedule();
    }
  }

  function onInput(event) {
    if (event.target?.id === 'reviewer-name') {
      ctrl.reviewerName = event.target.value;
      const confirm = root.querySelector('#confirm-booking');
      if (confirm && ctrl.selectedSlot) {
        const state = slotState(ctrl.selectedSlot);
        confirm.disabled = !(ctrl.reviewerName.trim() && state.status !== 'unavailable' && !ctrl.submitting);
      }
    }
  }

  function onRoomKeydown(event) {
    const roomButton = event.target.closest?.('[data-room-button]');
    if (!roomButton || !els.roomList.contains(roomButton)) return;
    const visibleButtons = Array.from(els.roomList.querySelectorAll('[data-room-button]:not([hidden])'));
    const index = visibleButtons.indexOf(roomButton);
    let nextIndex = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') nextIndex = Math.min(visibleButtons.length - 1, index + 1);
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') nextIndex = Math.max(0, index - 1);
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = visibleButtons.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextButton = visibleButtons[nextIndex];
    nextButton.focus();
    nextButton.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    selectRoom(nextButton.dataset.roomButton);
  }

  function onSearch(event) {
    ctrl.roomQuery = event.detail?.query ?? searchInput.value;
    if (ctrl.data) {
      renderRoomNav();
      renderSchedule();
    }
  }

  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('input', onInput);
  root.addEventListener('keydown', onRoomKeydown);
  window.addEventListener('app:search', onSearch);

  window.__calendarController = {
    getState: () => ({
      buildingId: ctrl.buildingId,
      weekStart: ctrl.weekStart,
      selectedRoomId: ctrl.selectedRoomId,
      selectedSlotId: ctrl.selectedSlotId,
      revision: ctrl.revision,
      loadSeq: ctrl.loadSeq,
      staleIgnored: [...ctrl.staleIgnored],
      dataLoaded: Boolean(ctrl.data),
    }),
    getSelection: () => ({
      roomId: ctrl.selectedRoomId,
      slotId: ctrl.selectedSlotId,
      wallKey: ctrl.selectedSlot?.wallKey || null,
      roomName: currentRoom()?.name || null,
      slot: ctrl.selectedSlot ? { ...ctrl.selectedSlot } : null,
      availability: ctrl.selectedSlot ? slotState(ctrl.selectedSlot) : null,
    }),
    refresh: () => loadCalendar({ reason: 'test-refresh' }),
    selectSlot,
    selectRoom,
  };

  void loadLinkedReceipt();
  await loadCalendar({ reason: 'initial' });

  return () => {
    ctrl.abortController?.abort();
    ctrl.receiptAbort?.abort();
    root.removeEventListener('click', onClick);
    root.removeEventListener('change', onChange);
    root.removeEventListener('input', onInput);
    root.removeEventListener('keydown', onRoomKeydown);
    window.removeEventListener('app:search', onSearch);
    if (window.__calendarController) delete window.__calendarController;
  };
}
