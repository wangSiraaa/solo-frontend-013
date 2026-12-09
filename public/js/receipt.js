import { api, escapeHtml, formatOffset } from './api.js';

export async function mountReceipt(root, route, { toast }) {
  const code = decodeURIComponent(route.segments[1] || '');
  const abortController = new AbortController();
  let payload = null;
  let busy = false;

  root.innerHTML = `
    <section class="page-head">
      <p class="eyebrow">Reviewer Hand-off Receipt</p>
      <h1 class="page-title">预约凭条与值班台核对</h1>
      <p class="page-subtitle">刷新设备后仍从本机持久化状态读取；凭条同时保存房间、slotId、实际 UTC 起止与所用时区。</p>
    </section>
    <div class="loading-state"><span class="spinner" aria-hidden="true"></span> 正在按凭条读取实办状态…</div>
  `;

  function statusPill(reservation) {
    if (reservation.status === 'released') return '<span class="status-pill status-pill--released">已松开 / 取消</span>';
    if (reservation.desk?.status === 'received') return '<span class="status-pill status-pill--received">值班台已接收</span>';
    if (reservation.handoff?.status === 'handed') return '<span class="status-pill status-pill--handed">已交接，待值班台接收</span>';
    return '<span class="status-pill status-pill--confirmed">评审已确认</span>';
  }

  function checkItems(checks) {
    const labels = [
      ['receiptExists', '凭条存在'],
      ['roomIdMatches', '房间 ID 与凭条一致'],
      ['slotIdMatches', '时段身份 slotId 一致'],
      ['wallTimeIdentityMatches', '墙上时刻身份一致'],
      ['actualInstantMatches', '实际 UTC 起止瞬间一致'],
      ['timeZoneMatches', '所用时区 / 偏移 / 缩写一致'],
      ['reservationActive', '预约仍为已确认状态'],
      ['roomCurrentlyEnabled', '房间当前未被临时停用'],
    ];
    return `<ul class="verification-list" aria-label="值班台核对项">
      ${labels.map(([key, label]) => `
        <li data-pass="${checks[key] ? 'true' : 'false'}" data-check="${key}">
          <span class="verification-icon" aria-hidden="true">${checks[key] ? '✓' : '✕'}</span>
          <span>${escapeHtml(label)}${checks[key] ? '' : '（当前状态不一致或已变更）'}</span>
        </li>`).join('')}
    </ul>`;
  }

  function render() {
    if (!payload) return;
    const { receipt, building, room, slot, checks, verified, wallIdentity } = payload;
    const calendarHref = `#/calendar/${encodeURIComponent(receipt.buildingId)}?week=${encodeURIComponent(slot.weekStart)}&room=${encodeURIComponent(receipt.roomId)}&slot=${encodeURIComponent(receipt.slotId)}`;
    const canHandoff = receipt.status === 'confirmed' && receipt.handoff?.status !== 'handed';
    const handed = receipt.handoff?.status === 'handed';
    const received = receipt.desk?.status === 'received';

    root.innerHTML = `
      <div class="receipt-layout">
        <article class="receipt-paper"
          data-receipt-code="${escapeHtml(code)}"
          data-room-id="${escapeHtml(receipt.roomId)}"
          data-slot-id="${escapeHtml(receipt.slotId)}"
          data-time-zone="${escapeHtml(slot.timeZone)}"
          data-start-utc="${escapeHtml(slot.startUtc)}"
          data-end-utc="${escapeHtml(slot.endUtc)}"
          data-verified="${verified ? 'true' : 'false'}">
          <p class="eyebrow">校园排练空间 · 预约交接凭条</p>
          <h1 class="receipt-title">${escapeHtml(slot.roomName || room.name)}</h1>
          <div class="receipt-code" data-testid="receipt-code">${escapeHtml(receipt.code)}</div>
          ${statusPill(receipt)}
          <dl class="definition-list">
            <dt>所属楼宇</dt><dd>${escapeHtml(building?.name || receipt.buildingId)}（${escapeHtml(receipt.buildingId)}）</dd>
            <dt>房间</dt><dd>${escapeHtml(room.name)} · ${escapeHtml(room.shortName || '')} · ${room.floor}F</dd>
            <dt>墙上时段</dt><dd><strong>${escapeHtml(slot.date)} ${escapeHtml(slot.wallStart)}–${escapeHtml(slot.wallEnd)}</strong>${slot.kind === 'cross-day' ? `（次日 ${escapeHtml(slot.endDate)} 结束）` : ''}</dd>
            <dt>时区身份</dt><dd>${escapeHtml(wallIdentity)}</dd>
            <dt>实际瞬间</dt><dd>${escapeHtml(slot.startUtc)} → ${escapeHtml(slot.endUtc)}</dd>
            <dt>时段身份</dt><dd><code data-testid="receipt-slot-id">${escapeHtml(receipt.slotId)}</code></dd>
            <dt>评审员</dt><dd>${escapeHtml(receipt.reviewer.name)}（${escapeHtml(receipt.reviewer.id)}）</dd>
            <dt>创建时间</dt><dd>${escapeHtml(receipt.createdAt)}</dd>
            <dt>交接时间</dt><dd>${escapeHtml(receipt.handoff?.at || '尚未交接')}${receipt.handoff?.by ? ` · ${escapeHtml(receipt.handoff.by)}` : ''}</dd>
            <dt>值班接收</dt><dd>${escapeHtml(receipt.desk?.at || '尚未接收')}${receipt.desk?.by ? ` · ${escapeHtml(receipt.desk.by)}` : ''}</dd>
            ${receipt.status === 'released' ? `<dt>松开时间</dt><dd>${escapeHtml(receipt.releasedAt || '')} · ${escapeHtml(receipt.releaseReason || '')}</dd>` : ''}
          </dl>
          ${checkItems(checks)}
          <div class="receipt-actions">
            ${canHandoff ? `<button type="button" class="button button--primary" data-action="handoff" data-testid="handoff-button" ${busy ? 'disabled' : ''}>交给值班台</button>` : ''}
            ${handed && !received ? `<a class="button button--success" href="#/desk?code=${encodeURIComponent(code)}">前往值班台核对接收</a>` : ''}
            ${received ? '<span class="status-pill status-pill--received" data-testid="received-pill">值班台已完成交接</span>' : ''}
            ${receipt.status === 'confirmed' ? `<button type="button" class="button button--danger" data-action="release-receipt" data-testid="release-receipt" ${busy ? 'disabled' : ''}>松开此预约</button>` : ''}
            <a class="button" href="#/desk?code=${encodeURIComponent(code)}">值班台按凭条核对</a>
            <a class="button button--ghost" href="${calendarHref}">返回该时段日历</a>
          </div>
        </article>
        <aside class="role-card">
          <h2>值班台交接说明</h2>
          <p>值班员应核对凭条上的<strong>房间</strong>、<strong>slotId</strong> 与<strong>时区/实际 UTC 瞬间</strong>。同名墙上时刻在回拨日有两个不同 slotId，不能只按“01:00”接单。</p>
          <p>页面所有核对项来自服务器持久化凭条；即使浏览器中的协商响应迟到或旧快照返回，也不能改变这里的实办状态。</p>
          <p><a class="button button--primary" href="#/desk">打开值班台队列</a></p>
        </aside>
      </div>
    `;
  }

  async function load() {
    try {
      payload = await api.receipt(code, abortController.signal);
      render();
      window.__receiptController = {
        getPayload: () => payload,
        reload: load,
      };
    } catch (error) {
      if (error.name === 'AbortError') return;
      root.innerHTML = `
        <section class="error-state" role="alert">
          <h1>凭条无法核对</h1>
          <p>${escapeHtml(error.message)}（${escapeHtml(code)}）</p>
          <p><a class="button button--primary" href="#/desk">前往值班台查询</a> · <a class="button" href="#/">返回目录</a></p>
        </section>`;
      toast(error.message, 'error');
    }
  }

  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'handoff') {
      busy = true;
      render();
      try {
        await api.handoff(code, { actor: payload?.receipt?.reviewer?.name || '评审员' });
        toast('已交给值班台；值班员可按凭条核对并接收', 'success', 4200);
        await load();
      } catch (error) {
        busy = false;
        toast(error.message, 'error');
        render();
      }
    } else if (action === 'release-receipt') {
      busy = true;
      render();
      try {
        await api.release(code, { reason: '评审从凭条页松开' });
        toast(`凭条 ${code} 已松开，值班台将看到已释放状态`, 'success');
        await load();
      } catch (error) {
        busy = false;
        toast(error.message, 'error');
        render();
      }
    }
  });

  await load();

  return () => {
    abortController.abort();
    delete window.__receiptController;
  };
}
