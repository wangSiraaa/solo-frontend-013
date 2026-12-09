import { api, escapeHtml, formatOffset } from './api.js';

export async function mountDesk(root, route, { toast }) {
  const abortController = new AbortController();
  let queuePayload = null;
  let verificationPayload = null;
  let busyCode = null;
  const initialCode = route.params.get('code') || '';

  root.innerHTML = `
    <section class="page-head">
      <p class="eyebrow">Duty Desk · Receipt Verification</p>
      <h1 class="page-title">值班台：按凭条核对已办成的交接</h1>
      <p class="page-subtitle">核对房间、时段身份 slotId、墙上时间与所用时区。迟到的浏览器协商响应不会修改服务器凭条；已松开的预约不能接收。</p>
    </section>
    <form class="desk-search-bar" id="desk-lookup-form" role="search">
      <label class="visually-hidden" for="desk-code-input">输入凭条编号</label>
      <input id="desk-code-input" class="desk-search-input" type="search" placeholder="输入凭条编号，例如 RR-ABCD1234" value="${escapeHtml(initialCode)}" autocomplete="off" />
      <button class="button button--primary" type="submit" data-testid="desk-lookup">核对凭条</button>
      <button class="button" type="button" id="desk-refresh-queue" data-action="refresh-queue">刷新队列</button>
    </form>
    <div id="desk-verification" aria-live="polite"></div>
    <section class="panel-card" aria-label="交接队列">
      <div class="panel-card__header">
        <h2>评审交接队列</h2>
        <p>所有状态直接来自本机持久化服务器；刷新页面后仍可核对。</p>
      </div>
      <div class="table-scroll">
        <table class="desk-table">
          <thead>
            <tr>
              <th>凭条</th><th>评审 / 楼宇房间</th><th>时段身份与时区</th><th>状态</th><th>操作</th>
            </tr>
          </thead>
          <tbody id="desk-queue-body"><tr><td colspan="5"><span class="spinner" aria-hidden="true"></span> 正在读取队列…</td></tr></tbody>
        </table>
      </div>
    </section>
  `;

  const verificationEl = root.querySelector('#desk-verification');
  const queueBody = root.querySelector('#desk-queue-body');
  const codeInput = root.querySelector('#desk-code-input');
  const form = root.querySelector('#desk-lookup-form');

  function pillForRow(row) {
    if (row.status === 'released') return '<span class="status-pill status-pill--released">已松开</span>';
    if (row.deskStatus === 'received') return '<span class="status-pill status-pill--received">已接收</span>';
    if (row.handoffStatus === 'handed') return '<span class="status-pill status-pill--handed">已交接待接收</span>';
    return '<span class="status-pill status-pill--confirmed">评审已确认</span>';
  }

  function renderQueue() {
    const rows = queuePayload?.reservations || [];
    if (rows.length === 0) {
      queueBody.innerHTML = '<tr><td colspan="5" class="empty-state">暂无预约。先由评审在日历中确认安静时段。</td></tr>';
      return;
    }
    queueBody.innerHTML = rows.map((row) => {
      const canReceive = row.status === 'confirmed' && row.handoffStatus === 'handed' && row.deskStatus !== 'received';
      return `
        <tr data-queue-code="${escapeHtml(row.code)}" data-room-id="${escapeHtml(row.roomId)}" data-slot-id="${escapeHtml(row.slotId)}">
          <td><code>${escapeHtml(row.code)}</code><br><a class="mini-button" href="#/receipt/${encodeURIComponent(row.code)}">打开凭条</a></td>
          <td><strong>${escapeHtml(row.reviewer.name)}</strong><br>${escapeHtml(row.buildingId)} · ${escapeHtml(row.roomName || row.roomId)}<br><span class="form-hint">${escapeHtml(row.createdAt)}</span></td>
          <td>
            <strong>${escapeHtml(row.date)} ${escapeHtml(row.wallStart)}–${escapeHtml(row.wallEnd)}</strong><br>
            ${escapeHtml(row.tzAbbr)} ${escapeHtml(formatOffset(row.offsetMinutes))}<br>
            <code class="form-hint">${escapeHtml(row.slotId)}</code><br>
            <span class="form-hint">${escapeHtml(row.startUtc)} → ${escapeHtml(row.endUtc)}</span>
          </td>
          <td>${pillForRow(row)}<br><span class="form-hint">交接 ${escapeHtml(row.handedAt || '—')}<br>接收 ${escapeHtml(row.receivedAt || '—')}</span></td>
          <td><div class="row-actions">
            <button type="button" class="mini-button mini-button--primary" data-action="verify" data-code="${escapeHtml(row.code)}">核对</button>
            <button type="button" class="mini-button mini-button--success" data-action="receive" data-code="${escapeHtml(row.code)}" ${canReceive && busyCode !== row.code ? '' : 'disabled'} data-testid="receive-${escapeHtml(row.code)}">接收交接</button>
          </div></td>
        </tr>`;
    }).join('');
  }

  function renderVerification(payload) {
    if (!payload) {
      verificationEl.innerHTML = '';
      return;
    }
    const { receipt, building, room, slot, checks, verified } = payload;
    const canReceive = receipt.status === 'confirmed' && receipt.handoff?.status === 'handed' && receipt.desk?.status !== 'received';
    verificationEl.innerHTML = `
      <section class="role-card" data-verification-code="${escapeHtml(receipt.code)}" data-verified="${verified ? 'true' : 'false'}" style="margin-bottom:18px" data-testid="desk-verification">
        <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start">
          <div>
            <h2>凭条核对：<code>${escapeHtml(receipt.code)}</code></h2>
            <p><strong>${escapeHtml(building?.name || receipt.buildingId)}</strong> · ${escapeHtml(room.name)} · ${escapeHtml(slot.date)} ${escapeHtml(slot.wallStart)}–${escapeHtml(slot.wallEnd)}（${escapeHtml(slot.tzAbbr)} ${escapeHtml(formatOffset(slot.offsetMinutes))}）</p>
            <p class="form-hint">slotId：<code>${escapeHtml(receipt.slotId)}</code><br>${escapeHtml(slot.startUtc)} → ${escapeHtml(slot.endUtc)} · ${escapeHtml(slot.timeZone)}</p>
          </div>
          ${verified ? '<span class="status-pill status-pill--received" data-testid="verification-pass">核对一致</span>' : '<span class="status-pill status-pill--released">核对异常</span>'}
        </div>
        <ul class="verification-list">
          ${Object.entries(checks).map(([key, pass]) => `
            <li data-pass="${pass ? 'true' : 'false'}"><span class="verification-icon">${pass ? '✓' : '✕'}</span><span data-check-key="${escapeHtml(key)}">${escapeHtml(checkLabel(key))}</span></li>
          `).join('')}
        </ul>
        <div class="receipt-actions">
          ${canReceive ? `<button type="button" class="button button--success" data-action="receive-verification" data-code="${escapeHtml(receipt.code)}" data-testid="desk-receive" ${busyCode === receipt.code ? 'disabled' : ''}>确认接收这张交接</button>` : ''}
          <a class="button" href="#/receipt/${encodeURIComponent(receipt.code)}">打开完整凭条</a>
          ${receipt.status === 'released' ? '<span class="status-pill status-pill--released">该预约已松开，不能作为有效交接接收</span>' : ''}
          ${receipt.desk?.status === 'received' ? '<span class="status-pill status-pill--received">已由值班台接收</span>' : ''}
        </div>
      </section>`;
  }

  function checkLabel(key) {
    const labels = {
      receiptExists: '凭条存在',
      roomIdMatches: '房间身份匹配',
      slotIdMatches: 'slotId 匹配',
      wallTimeIdentityMatches: '墙上时刻身份匹配',
      actualInstantMatches: '实际瞬间匹配',
      timeZoneMatches: '时区、偏移和缩写匹配',
      reservationActive: '预约处于已确认状态',
      roomCurrentlyEnabled: '房间当前启用',
    };
    return labels[key] || key;
  }

  async function loadQueue() {
    try {
      queuePayload = await api.queue(abortController.signal);
      renderQueue();
    } catch (error) {
      if (error.name === 'AbortError') return;
      queueBody.innerHTML = `<tr><td colspan="5" class="error-state">队列读取失败：${escapeHtml(error.message)}</td></tr>`;
    }
  }

  async function verifyCode(code) {
    const normalized = code.trim().toUpperCase();
    if (!normalized) {
      toast('请输入凭条编号', 'error');
      codeInput.focus();
      return;
    }
    codeInput.value = normalized;
    try {
      verificationPayload = await api.receipt(normalized, abortController.signal);
      renderVerification(verificationPayload);
      verificationEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      verificationPayload = null;
      renderVerification(null);
      verificationEl.innerHTML = `<section class="error-state" role="alert">${escapeHtml(error.message)}<br>请核对凭条编号后重试。</section>`;
      toast(error.message, 'error');
    }
  }

  async function receiveCode(code) {
    busyCode = code;
    renderQueue();
    if (verificationPayload?.receipt.code === code) renderVerification(verificationPayload);
    try {
      const payload = await api.receive(code, { clerk: '当班值班员' });
      verificationPayload = payload.verification;
      renderVerification(verificationPayload);
      toast(`值班台已接收 ${code}：${payload.reservation.slot.roomName}`, 'success', 4200);
      await loadQueue();
    } catch (error) {
      toast(error.message, 'error', 4600);
      await loadQueue();
      if (verificationPayload?.receipt.code === code) await verifyCode(code);
    } finally {
      busyCode = null;
      renderQueue();
      if (verificationPayload) renderVerification(verificationPayload);
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    verifyCode(codeInput.value);
  });

  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'verify') await verifyCode(button.dataset.code);
    else if (action === 'receive') await receiveCode(button.dataset.code);
    else if (action === 'receive-verification') await receiveCode(button.dataset.code);
    else if (action === 'refresh-queue') await loadQueue();
  });

  window.__deskController = {
    getQueue: () => queuePayload,
    getVerification: () => verificationPayload,
    verifyCode,
    receiveCode,
  };

  await loadQueue();
  if (initialCode) await verifyCode(initialCode);

  return () => {
    abortController.abort();
    delete window.__deskController;
  };
}
