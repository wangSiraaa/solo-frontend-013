import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import {
  BUILDINGS,
  ROOMS,
  getDirectoryCatalog,
  getCalendarCatalog,
  findSlotById,
  getBuilding,
  getRoom,
  slotWallIdentity,
  CatalogError,
} from './catalog.js';
import { BookingStore, HttpError } from './store.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = resolve(__dirname, '..', 'public');
const DATA_FILE = process.env.STATE_FILE || resolve(__dirname, '..', 'data', 'booking-state.json');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const BOOKING_DELAY_MS = Number(process.env.BOOKING_DELAY_MS || 0);

const store = new BookingStore(DATA_FILE);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

function sendError(response, error) {
  const status = error?.status || 500;
  const code = error?.code || 'INTERNAL_ERROR';
  const message = error?.message || '服务器内部错误';
  if (status >= 500) console.error('[server error]', error);
  sendJson(response, status, { ok: false, error: { code, message, details: error?.details || null } });
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1_048_576) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', '请求体超过 1 MiB');
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'INVALID_JSON', '请求体不是合法 JSON');
  }
}

function publicReservation(reservation) {
  return reservation;
}

function buildAvailability(catalog, state) {
  const activeBySlot = new Map();
  for (const reservation of Object.values(state.reservations)) {
    if (reservation.status === 'confirmed') activeBySlot.set(reservation.slotId, reservation);
  }
  const availability = {};
  for (const slot of catalog.slots) {
    const override = state.roomOverrides[slot.roomId];
    const roomEnabled = override ? override.enabled !== false : true;
    const reservation = activeBySlot.get(slot.id);
    if (reservation) {
      availability[slot.id] = {
        effectiveStatus: roomEnabled ? 'booked' : 'booked-room-disabled',
        status: 'booked',
        roomEnabled,
        reservationCode: reservation.code,
        reviewerName: reservation.reviewer.name,
        handoffStatus: reservation.handoff?.status || 'none',
        deskStatus: reservation.desk?.status || 'pending',
      };
    } else if (!roomEnabled) {
      availability[slot.id] = {
        effectiveStatus: 'room-disabled',
        status: 'unavailable',
        roomEnabled: false,
        reason: override?.reason || '房间临时停用',
      };
    } else {
      availability[slot.id] = { effectiveStatus: 'available', status: 'available', roomEnabled: true };
    }
  }
  const roomStatus = {};
  for (const room of catalog.rooms) {
    const override = state.roomOverrides[room.id];
    roomStatus[room.id] = {
      enabled: override ? override.enabled !== false : true,
      reason: override?.reason || null,
      updatedAt: override?.updatedAt || null,
    };
  }
  return { availability, roomStatus };
}

function verificationFor(reservation, state) {
  const canonical = reservation.slot;
  const current = findSlotById(reservation.slotId);
  const room = getRoom(reservation.roomId);
  const override = state.roomOverrides[reservation.roomId];
  const checks = {
    receiptExists: true,
    roomIdMatches: reservation.roomId === canonical.roomId && canonical.roomId === current.roomId && room.id === canonical.roomId,
    slotIdMatches: reservation.slotId === canonical.id && canonical.id === current.id,
    wallTimeIdentityMatches: canonical.wallKey === current.wallKey && canonical.startUtc === current.startUtc && canonical.endUtc === current.endUtc,
    timeZoneMatches: canonical.timeZone === current.timeZone && canonical.offsetMinutes === current.offsetMinutes && canonical.tzAbbr === current.tzAbbr,
    actualInstantMatches: canonical.startUtc === current.startUtc && canonical.endUtc === current.endUtc,
    reservationActive: reservation.status === 'confirmed',
    roomCurrentlyEnabled: override ? override.enabled !== false : true,
  };
  const verified = Object.values(checks).every(Boolean);
  return {
    ok: true,
    receipt: publicReservation(reservation),
    building: getBuilding(reservation.buildingId),
    room: { ...room, enabled: checks.roomCurrentlyEnabled, maintenanceReason: override?.reason || null },
    slot: canonical,
    canonicalCatalogSlot: current,
    checks,
    verified,
    wallIdentity: slotWallIdentity(canonical),
    verifiedAt: new Date().toISOString(),
  };
}

async function serveStatic(request, response, pathname) {
  let relative = decodeURIComponent(pathname);
  if (relative === '/') relative = '/index.html';
  const safeRelative = normalize(relative).replace(/^([/\\])+/, '');
  const filePath = resolve(PUBLIC_DIR, safeRelative);
  if (!filePath.startsWith(PUBLIC_DIR + sep()) && filePath !== PUBLIC_DIR) {
    throw new HttpError(403, 'FORBIDDEN_PATH', '静态路径越界');
  }
  if (!existsSync(filePath) || !filePath.startsWith(PUBLIC_DIR)) {
    // SPA-less hash app: unknown non-API routes still get index for convenience.
    if (!extname(filePath)) {
      const index = await readFile(join(PUBLIC_DIR, 'index.html'));
      response.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' });
      response.end(index);
      return;
    }
    throw new HttpError(404, 'STATIC_NOT_FOUND', `资源不存在：${pathname}`);
  }
  const body = await readFile(filePath);
  response.writeHead(200, {
    'content-type': MIME[extname(filePath)] || 'application/octet-stream',
    'content-length': body.length,
    'cache-control': extname(filePath) === '.html' ? 'no-cache' : 'public, max-age=0',
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

function sep() {
  return process.platform === 'win32' ? '\\' : '/';
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || `${HOST}:${PORT}`}`);
  const pathname = url.pathname;
  try {
    if (request.method === 'GET' && pathname === '/api/health') {
      sendJson(response, 200, { ok: true, service: 'campus-rehearsal-booking', time: new Date().toISOString(), revision: store.state.revision });
      return;
    }

    if (request.method === 'GET' && pathname === '/api/buildings') {
      sendJson(response, 200, { ok: true, revision: store.state.revision, directory: getDirectoryCatalog() });
      return;
    }

    if (request.method === 'GET' && pathname === '/api/calendar') {
      const buildingId = url.searchParams.get('buildingId') || url.searchParams.get('building');
      const week = url.searchParams.get('week') || url.searchParams.get('weekStart') || undefined;
      const catalog = getCalendarCatalog(buildingId, week);
      const { availability, roomStatus } = buildAvailability(catalog, store.state);
      sendJson(response, 200, {
        ok: true,
        revision: store.state.revision,
        serverTime: new Date().toISOString(),
        catalog,
        availability,
        roomStatus,
      });
      return;
    }

    const receiptMatch = pathname.match(/^\/api\/receipts\/([A-Za-z0-9-]+)$/);
    if (request.method === 'GET' && receiptMatch) {
      const reservation = store.state.reservations[receiptMatch[1]];
      if (!reservation) throw new HttpError(404, 'RECEIPT_NOT_FOUND', '凭条不存在或已被清除');
      sendJson(response, 200, verificationFor(reservation, store.state));
      return;
    }

    if (request.method === 'GET' && pathname === '/api/desk/queue') {
      const reservations = Object.values(store.state.reservations)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .map((reservation) => ({
          code: reservation.code,
          status: reservation.status,
          handoffStatus: reservation.handoff?.status || 'none',
          deskStatus: reservation.desk?.status || 'pending',
          reviewer: reservation.reviewer,
          buildingId: reservation.buildingId,
          roomId: reservation.roomId,
          roomName: reservation.slot.roomName || getRoom(reservation.roomId).name,
          slotId: reservation.slotId,
          wallIdentity: slotWallIdentity(reservation.slot),
          wallStart: reservation.slot.wallStart,
          wallEnd: reservation.slot.wallEnd,
          date: reservation.slot.date,
          timeZone: reservation.slot.timeZone,
          offsetMinutes: reservation.slot.offsetMinutes,
          tzAbbr: reservation.slot.tzAbbr,
          startUtc: reservation.slot.startUtc,
          endUtc: reservation.slot.endUtc,
          createdAt: reservation.createdAt,
          handedAt: reservation.handoff?.at || null,
          receivedAt: reservation.desk?.at || null,
          releasedAt: reservation.releasedAt || null,
        }));
      sendJson(response, 200, { ok: true, revision: store.state.revision, reservations });
      return;
    }

    if (request.method === 'POST' && pathname === '/api/reservations') {
      const body = await readJsonBody(request);
      const slotId = String(body.slotId || '');
      const reviewerName = String(body.reviewerName || '').trim().slice(0, 40);
      const reviewerId = String(body.reviewerId || '').trim().slice(0, 80) || `reviewer-${Date.now()}`;
      const idempotencyKey = String(body.idempotencyKey || '').trim().slice(0, 120);
      if (!slotId) throw new HttpError(400, 'SLOT_REQUIRED', '缺少 slotId');
      if (!reviewerName) throw new HttpError(400, 'REVIEWER_REQUIRED', '请填写评审员姓名');

      const result = await store.enqueue(async (state) => {
        if (idempotencyKey) {
          const reused = Object.values(state.reservations).find((item) => item.idempotencyKey === idempotencyKey);
          if (reused) return { reservation: reused, reused: true };
        }

        const slot = findSlotById(slotId);
        const room = getRoom(slot.roomId);
        const override = state.roomOverrides[room.id];
        if (override && override.enabled === false) {
          throw new HttpError(409, 'ROOM_DISABLED', `房间 ${room.name} 已临时停用：${override.reason || '维护中'}`);
        }

        const taken = Object.values(state.reservations).find(
          (item) => item.slotId === slotId && item.status === 'confirmed',
        );
        if (taken) {
          throw new HttpError(409, 'SLOT_TAKEN', '该时段已被另一位评审确认', {
            slotId,
            existingReceiptCode: taken.code,
            reviewerName: taken.reviewer.name,
          });
        }

        if (BOOKING_DELAY_MS > 0) await new Promise((resolve) => setTimeout(resolve, BOOKING_DELAY_MS));

        let code = BookingStore.newReceiptCode();
        while (state.reservations[code]) code = BookingStore.newReceiptCode();
        const now = new Date().toISOString();
        const reservation = {
          code,
          id: code,
          slotId: slot.id,
          buildingId: slot.buildingId,
          roomId: slot.roomId,
          slot: { ...slot, roomName: room.name, roomShortName: room.shortName },
          reviewer: { id: reviewerId, name: reviewerName },
          status: 'confirmed',
          idempotencyKey: idempotencyKey || null,
          createdAt: now,
          updatedAt: now,
          releasedAt: null,
          releaseReason: null,
          handoff: { status: 'none', at: null, by: null },
          desk: { status: 'pending', at: null, by: null },
        };
        state.reservations[code] = reservation;
        store.appendEvent(state, { type: 'reservation.confirmed', code, slotId, roomId: room.id, reviewerName });
        return { reservation, reused: false };
      });

      sendJson(response, result.reused ? 200 : 201, { ok: true, revision: store.state.revision, ...result });
      return;
    }

    const releaseMatch = pathname.match(/^\/api\/reservations\/([A-Za-z0-9-]+)\/release$/);
    if (request.method === 'POST' && releaseMatch) {
      const body = await readJsonBody(request).catch(() => ({}));
      const code = releaseMatch[1];
      const result = await store.enqueue(async (state) => {
        const reservation = state.reservations[code];
        if (!reservation) throw new HttpError(404, 'RECEIPT_NOT_FOUND', '凭条不存在');
        if (reservation.status === 'released') return { reservation, alreadyReleased: true };
        reservation.status = 'released';
        reservation.releasedAt = new Date().toISOString();
        reservation.releaseReason = String(body.reason || '评审松开时段').slice(0, 160);
        reservation.updatedAt = reservation.releasedAt;
        store.appendEvent(state, { type: 'reservation.released', code, slotId: reservation.slotId, reason: reservation.releaseReason });
        return { reservation, alreadyReleased: false };
      });
      sendJson(response, 200, { ok: true, revision: store.state.revision, ...result });
      return;
    }

    const handoffMatch = pathname.match(/^\/api\/reservations\/([A-Za-z0-9-]+)\/handoff$/);
    if (request.method === 'POST' && handoffMatch) {
      const body = await readJsonBody(request).catch(() => ({}));
      const code = handoffMatch[1];
      const result = await store.enqueue(async (state) => {
        const reservation = state.reservations[code];
        if (!reservation) throw new HttpError(404, 'RECEIPT_NOT_FOUND', '凭条不存在');
        if (reservation.status !== 'confirmed') throw new HttpError(409, 'RESERVATION_NOT_ACTIVE', '已松开的预约不能交接');
        reservation.handoff = { status: 'handed', at: new Date().toISOString(), by: String(body.actor || reservation.reviewer.name).slice(0, 40) };
        reservation.updatedAt = reservation.handoff.at;
        store.appendEvent(state, { type: 'reservation.handed', code });
        return { reservation };
      });
      sendJson(response, 200, { ok: true, revision: store.state.revision, ...result });
      return;
    }

    const receiveMatch = pathname.match(/^\/api\/desk\/receipts\/([A-Za-z0-9-]+)\/receive$/);
    if (request.method === 'POST' && receiveMatch) {
      const body = await readJsonBody(request).catch(() => ({}));
      const code = receiveMatch[1];
      const result = await store.enqueue(async (state) => {
        const reservation = state.reservations[code];
        if (!reservation) throw new HttpError(404, 'RECEIPT_NOT_FOUND', '凭条不存在');
        if (reservation.status !== 'confirmed') throw new HttpError(409, 'RESERVATION_RELEASED', '该预约已松开，值班台不能接收');
        if (reservation.handoff?.status !== 'handed') {
          throw new HttpError(409, 'HANDOFF_REQUIRED', '评审尚未把凭条交给值班台');
        }
        reservation.desk = { status: 'received', at: new Date().toISOString(), by: String(body.clerk || '值班台').slice(0, 40) };
        reservation.updatedAt = reservation.desk.at;
        store.appendEvent(state, { type: 'desk.received', code, clerk: reservation.desk.by });
        return { reservation, verification: verificationFor(reservation, state) };
      });
      sendJson(response, 200, { ok: true, revision: store.state.revision, ...result });
      return;
    }

    const maintenanceMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9-]+)\/maintenance$/);
    if (request.method === 'POST' && maintenanceMatch) {
      const body = await readJsonBody(request);
      const room = getRoom(maintenanceMatch[1]);
      if (typeof body.enabled !== 'boolean') throw new HttpError(400, 'ENABLED_REQUIRED', '需要布尔字段 enabled');
      const result = await store.enqueue(async (state) => {
        const previous = state.roomOverrides[room.id] || { enabled: true };
        state.roomOverrides[room.id] = {
          enabled: body.enabled,
          reason: String(body.reason || (body.enabled ? '维护结束，恢复可用' : '临时停用')).slice(0, 160),
          updatedAt: new Date().toISOString(),
          by: String(body.actor || '值班台').slice(0, 40),
        };
        store.appendEvent(state, { type: 'room.maintenance', roomId: room.id, enabled: body.enabled, previousEnabled: previous.enabled });
        return { room: { ...room, ...state.roomOverrides[room.id] } };
      });
      sendJson(response, 200, { ok: true, revision: store.state.revision, ...result });
      return;
    }

    if (pathname.startsWith('/api/')) throw new HttpError(404, 'API_NOT_FOUND', `未实现的 API：${pathname}`);
    if (request.method !== 'GET' && request.method !== 'HEAD') throw new HttpError(405, 'METHOD_NOT_ALLOWED', '不支持该方法');
    await serveStatic(request, response, pathname);
  } catch (error) {
    sendError(response, error instanceof CatalogError ? new HttpError(error.status, error.code, error.message) : error);
  }
});

store.load().then(() => {
  server.listen(PORT, HOST, () => {
    console.log(`Campus rehearsal booking station: http://${HOST}:${PORT} (state=${DATA_FILE}, delay=${BOOKING_DELAY_MS}ms)`);
  });
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));

// Keep imports referenced for tooling/diagnostics.
export { BUILDINGS, ROOMS };
