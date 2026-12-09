// Tiny fetch wrapper shared by the initial directory and lazy route modules.
export class ApiError extends Error {
  constructor(status, payload) {
    super(payload?.error?.message || `请求失败（${status}）`);
    this.name = 'ApiError';
    this.status = status;
    this.code = payload?.error?.code || 'UNKNOWN';
    this.payload = payload;
  }
}

export async function requestJson(path, options = {}) {
  const response = await fetch(path, {
    headers: { accept: 'application/json', ...(options.body ? { 'content-type': 'application/json' } : {}) },
    ...options,
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text };
    }
  }
  if (!response.ok || payload?.ok === false) {
    throw new ApiError(response.status, payload);
  }
  return payload;
}

export const api = {
  health: () => requestJson('/api/health'),
  buildings: (signal) => requestJson('/api/buildings', { signal }),
  calendar: (buildingId, weekStart, signal) => {
    const params = new URLSearchParams({ buildingId });
    if (weekStart) params.set('week', weekStart);
    return requestJson(`/api/calendar?${params.toString()}`, { signal });
  },
  receipt: (code, signal) => requestJson(`/api/receipts/${encodeURIComponent(code)}`, { signal }),
  queue: (signal) => requestJson('/api/desk/queue', { signal }),
  reserve: (body, signal) => requestJson('/api/reservations', {
    method: 'POST',
    body: JSON.stringify(body),
    signal,
  }),
  release: (code, body = {}) => requestJson(`/api/reservations/${encodeURIComponent(code)}/release`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  handoff: (code, body = {}) => requestJson(`/api/reservations/${encodeURIComponent(code)}/handoff`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  receive: (code, body = {}) => requestJson(`/api/desk/receipts/${encodeURIComponent(code)}/receive`, {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  setRoomMaintenance: (roomId, enabled, reason) => requestJson(`/api/rooms/${encodeURIComponent(roomId)}/maintenance`, {
    method: 'POST',
    body: JSON.stringify({ enabled, reason }),
  }),
};

export function getReviewerIdentity() {
  let id = sessionStorage.getItem('rehearsal.reviewerId');
  if (!id) {
    id = `rv-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
    sessionStorage.setItem('rehearsal.reviewerId', id);
  }
  return id;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatOffset(offsetMinutes) {
  const sign = offsetMinutes < 0 ? '−' : '+';
  const absolute = Math.abs(offsetMinutes);
  return `UTC${sign}${String(Math.floor(absolute / 60)).padStart(2, '0')}:${String(absolute % 60).padStart(2, '0')}`;
}

export function wallRange(slot) {
  return `${slot.wallStart}–${slot.wallEnd}`;
}

export function sameWallIdentity(a, b) {
  return a?.wallKey === b?.wallKey && a?.wallStart === b?.wallStart && a?.wallEnd === b?.wallEnd;
}
