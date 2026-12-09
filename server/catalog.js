// Deterministic campus catalog: 4 buildings, 20 rooms, 12 continuous weeks.
// All wall times are interpreted in America/New_York so the 2026 fall-back
// produces two distinct UTC instants with the same printed wall time.

export const TIME_ZONE = 'America/New_York';
export const SEMESTER_START = '2026-09-14'; // Monday
export const WEEK_COUNT = 12;
export const DST_DATE = '2026-11-01';
export const DST_TRANSITION_UTC = '2026-11-01T06:00:00.000Z';

export const BUILDINGS = [
  {
    id: 'B1',
    name: 'Arlen Center for Performing Arts & Rehearsal Hall',
    shortName: 'Arlen Arts Center',
    campus: 'North Campus',
    address: '18 Quadrangle Lane',
    description: '长篇建筑名，用于检验日历页头部与目录搜索框的稳定布局。',
    highlight: '2026-11-01 秋季回拨：01:00 墙上时刻出现两次合法时段',
  },
  {
    id: 'B2',
    name: 'North Campus Music Hall',
    shortName: 'North Music Hall',
    campus: 'North Campus',
    address: '240 Conservatory Walk',
    description: '声乐与器乐排练，含跨日晚间时段。',
    highlight: 'B2-R02 周五 22:30–00:30 跨日时段',
  },
  {
    id: 'B3',
    name: 'East Gate Dance & Movement Studios',
    shortName: 'East Gate Dance Studios',
    campus: 'East Gate',
    address: '9 Dance Court',
    description: '舞蹈、动作与安静研习空间，相邻房间可临时停用。',
    highlight: 'B3-R02 与 B3-R03 为相邻房间',
  },
  {
    id: 'B4',
    name: 'West Lawn Seminar House',
    shortName: 'West Lawn House',
    campus: 'West Lawn',
    address: '7 Lawn Circle',
    description: '小型研讨与评审交接空间，第 12 周为指定远周验收数据。',
    highlight: '第 12 周 2026-11-30 为远周直跳验收周',
  },
];

export const ROOMS = [
  { id: 'B1-R01', buildingId: 'B1', name: '钢琴排练室 101', shortName: 'Piano 101', floor: 1, capacity: 10, quiet: true, tags: ['钢琴', '安静', '评审'], adjacentRoomIds: ['B1-R02'] },
  { id: 'B1-R02', buildingId: 'B1', name: '合唱排练室 102', shortName: 'Choir 102', floor: 1, capacity: 24, quiet: true, tags: ['合唱', '钢琴', '安静'], adjacentRoomIds: ['B1-R01', 'B1-R03'] },
  { id: 'B1-R03', buildingId: 'B1', name: '戏剧台词室 103', shortName: 'Dialogue 103', floor: 1, capacity: 12, quiet: true, tags: ['台词', '安静'], adjacentRoomIds: ['B1-R02'] },
  { id: 'B1-R04', buildingId: 'B1', name: '打击乐工作室 104', shortName: 'Percussion 104', floor: 1, capacity: 16, quiet: false, tags: ['打击乐', '扩声'], adjacentRoomIds: ['B1-R05'] },
  { id: 'B1-R05', buildingId: 'B1', name: '合奏小厅 105', shortName: 'Ensemble 105', floor: 2, capacity: 30, quiet: true, tags: ['合奏', '演出', '安静'], adjacentRoomIds: ['B1-R04'] },

  { id: 'B2-R01', buildingId: 'B2', name: '弦乐练习室 201', shortName: 'Strings 201', floor: 2, capacity: 8, quiet: true, tags: ['弦乐', '安静'], adjacentRoomIds: ['B2-R02'] },
  { id: 'B2-R02', buildingId: 'B2', name: '声乐排练室 202', shortName: 'Voice 202', floor: 2, capacity: 14, quiet: true, tags: ['声乐', '钢琴', '跨日'], adjacentRoomIds: ['B2-R01', 'B2-R03'] },
  { id: 'B2-R03', buildingId: 'B2', name: '管乐排练室 203', shortName: 'Winds 203', floor: 2, capacity: 18, quiet: false, tags: ['管乐', '扩声'], adjacentRoomIds: ['B2-R02'] },
  { id: 'B2-R04', buildingId: 'B2', name: '钢琴室 204', shortName: 'Piano 204', floor: 3, capacity: 4, quiet: true, tags: ['钢琴', '安静'], adjacentRoomIds: ['B2-R05'] },
  { id: 'B2-R05', buildingId: 'B2', name: '指挥工作室 205', shortName: 'Conducting 205', floor: 3, capacity: 10, quiet: true, tags: ['指挥', '研讨', '安静'], adjacentRoomIds: ['B2-R04'] },

  { id: 'B3-R01', buildingId: 'B3', name: '舞蹈一厅 301', shortName: 'Dance A 301', floor: 1, capacity: 24, quiet: false, tags: ['舞蹈', '镜墙', '扩声'], adjacentRoomIds: ['B3-R02'] },
  { id: 'B3-R02', buildingId: 'B3', name: '舞蹈二厅 302', shortName: 'Dance B 302', floor: 1, capacity: 20, quiet: false, tags: ['舞蹈', '镜墙'], adjacentRoomIds: ['B3-R01', 'B3-R03'] },
  { id: 'B3-R03', buildingId: 'B3', name: '瑜伽静室 303', shortName: 'Quiet Yoga 303', floor: 1, capacity: 12, quiet: true, tags: ['瑜伽', '安静', '评审'], adjacentRoomIds: ['B3-R02'] },
  { id: 'B3-R04', buildingId: 'B3', name: '编舞工作室 304', shortName: 'Choreography 304', floor: 2, capacity: 10, quiet: true, tags: ['编舞', '研讨', '安静'], adjacentRoomIds: ['B3-R05'] },
  { id: 'B3-R05', buildingId: 'B3', name: '动作排练间 305', shortName: 'Movement 305', floor: 2, capacity: 16, quiet: false, tags: ['动作', '扩声'], adjacentRoomIds: ['B3-R04'] },

  { id: 'B4-R01', buildingId: 'B4', name: '研讨排练室 401', shortName: 'Seminar 401', floor: 1, capacity: 16, quiet: true, tags: ['评审', '研讨', '安静'], adjacentRoomIds: ['B4-R02'] },
  { id: 'B4-R02', buildingId: 'B4', name: '小组排练室 402', shortName: 'Group 402', floor: 1, capacity: 10, quiet: true, tags: ['小组', '安静'], adjacentRoomIds: ['B4-R01', 'B4-R03'] },
  { id: 'B4-R03', buildingId: 'B4', name: '安静研读室 403', shortName: 'Reading 403', floor: 1, capacity: 6, quiet: true, tags: ['研读', '安静'], adjacentRoomIds: ['B4-R02'] },
  { id: 'B4-R04', buildingId: 'B4', name: '多用途排练厅 404', shortName: 'Multi-use 404', floor: 2, capacity: 30, quiet: false, tags: ['多用途', '扩声'], adjacentRoomIds: ['B4-R05'] },
  { id: 'B4-R05', buildingId: 'B4', name: '露台排练间 405', shortName: 'Terrace 405', floor: 2, capacity: 12, quiet: true, tags: ['露台', '合奏', '安静'], adjacentRoomIds: ['B4-R04'] },
];

const MINUTE = 60_000;
const WEEKDAY_TEMPLATE = [
  ['08:00', 60], ['09:30', 60], ['11:00', 60],
  ['13:00', 60], ['15:00', 60], ['19:00', 60],
];
const WEEKEND_TEMPLATE = [
  ['09:00', 60], ['10:30', 60], ['13:00', 60], ['15:00', 60],
];

const zonedFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hour12: false,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});
const abbrevFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  timeZoneName: 'short',
});

function pad2(value) {
  return String(value).padStart(2, '0');
}

export function addCalendarDays(dateString, days) {
  const [year, month, day] = dateString.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function weekStarts() {
  return Array.from({ length: WEEK_COUNT }, (_, index) => addCalendarDays(SEMESTER_START, index * 7));
}

export function normalizeWeekStart(input) {
  const weeks = weekStarts();
  if (!input) return SEMESTER_START;
  if (weeks.includes(input)) return input;
  // Accept an ISO date inside the semester and map it to its Monday.
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [y, m, d] = input.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    const weekday = date.getUTCDay(); // 0=Sunday
    const mondayOffset = (weekday + 6) % 7;
    const monday = addCalendarDays(input, -mondayOffset);
    if (weeks.includes(monday)) return monday;
  }
  throw new CatalogError('INVALID_WEEK', `未知学期周：${input}`);
}

function zonedParts(utcDate) {
  const parts = {};
  for (const part of zonedFormatter.formatToParts(utcDate)) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  let hour = Number(parts.hour);
  if (hour === 24) hour = 0; // ICU can emit 24 for midnight in some configurations.
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

export function offsetMinutesAt(utcDate) {
  const p = zonedParts(utcDate);
  const wallAsUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((wallAsUtcMs - utcDate.getTime()) / MINUTE);
}

export function formatWallTime(utcDateOrMs) {
  const date = utcDateOrMs instanceof Date ? utcDateOrMs : new Date(utcDateOrMs);
  const p = zonedParts(date);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

export function formatZonedDate(utcDateOrMs) {
  const date = utcDateOrMs instanceof Date ? utcDateOrMs : new Date(utcDateOrMs);
  const p = zonedParts(date);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

export function timeZoneAbbreviation(utcDate) {
  return abbrevFormatter.formatToParts(utcDate).find((part) => part.type === 'timeZoneName')?.value || TIME_ZONE;
}

// Find every legal UTC instant whose New York wall clock equals date+time.
// During the fall-back hour there are exactly two candidates.
function wallTimeCandidates(dateString, wallTime) {
  const [year, month, day] = dateString.split('-').map(Number);
  const [hour, minute] = wallTime.split(':').map(Number);
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const candidateOffsets = [-120, -180, -240, -300, -360, -420, -480];
  const candidates = new Set();
  for (const offset of candidateOffsets) {
    // local wall numeric = UTC instant + offset; therefore UTC = wall - offset.
    const utcMs = wallAsUtc - offset * MINUTE;
    const p = zonedParts(new Date(utcMs));
    if (p.year === year && p.month === month && p.day === day && p.hour === hour && p.minute === minute) {
      candidates.add(utcMs);
    }
  }
  return [...candidates].sort((a, b) => a - b);
}

function resolveWallSlot({ date, startTime, durationMin, occurrence = null, kind = 'normal' }) {
  const candidates = wallTimeCandidates(date, startTime);
  if (candidates.length === 0) {
    throw new CatalogError('TIME_RESOLUTION_FAILED', `${date} ${startTime} 在 ${TIME_ZONE} 无法解析`);
  }
  let startMs;
  if (occurrence === 1 || occurrence === 'first') startMs = candidates[0];
  else if (occurrence === 2 || occurrence === 'second') startMs = candidates[candidates.length - 1];
  else startMs = candidates[0];

  const startDate = new Date(startMs);
  const endDate = new Date(startMs + durationMin * MINUTE);
  const startOffset = offsetMinutesAt(startDate);
  const endOffset = offsetMinutesAt(endDate);
  const startWall = formatWallTime(startDate);
  const endWall = formatWallTime(endDate);
  const startLocalDate = formatZonedDate(startDate);
  const endLocalDate = formatZonedDate(endDate);

  return {
    date: startLocalDate,
    endDate: endLocalDate,
    wallStart: startWall,
    wallEnd: endWall,
    wallKey: `${startLocalDate}T${startWall}`,
    endWallKey: `${endLocalDate}T${endWall}`,
    startUtc: startDate.toISOString(),
    endUtc: endDate.toISOString(),
    durationMin,
    timeZone: TIME_ZONE,
    offsetMinutes: startOffset,
    endOffsetMinutes: endOffset,
    tzAbbr: timeZoneAbbreviation(startDate),
    endTzAbbr: timeZoneAbbreviation(endDate),
    occurrence: candidates.length > 1 ? (startMs === candidates[0] ? 1 : 2) : null,
    repeatedWall: candidates.length > 1,
    kind,
  };
}

export class CatalogError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'CatalogError';
    this.code = code;
    this.status = status;
  }
}

export function getBuilding(buildingId) {
  const building = BUILDINGS.find((item) => item.id === buildingId);
  if (!building) throw new CatalogError('BUILDING_NOT_FOUND', `未找到楼宇：${buildingId}`, 404);
  return building;
}

export function getRoom(roomId) {
  const room = ROOMS.find((item) => item.id === roomId);
  if (!room) throw new CatalogError('ROOM_NOT_FOUND', `未找到房间：${roomId}`, 404);
  return room;
}

export function roomsForBuilding(buildingId) {
  return ROOMS.filter((room) => room.buildingId === buildingId);
}

function slotId(roomId, startUtc) {
  return `${roomId}@${Date.parse(startUtc)}`;
}

function buildSlotsForRoom(room, weekStart) {
  const slots = [];
  const weekDates = Array.from({ length: 7 }, (_, dayIndex) => addCalendarDays(weekStart, dayIndex));

  weekDates.forEach((date, dayIndex) => {
    const template = dayIndex < 5 ? WEEKDAY_TEMPLATE : WEEKEND_TEMPLATE;
    for (const [startTime, durationMin] of template) {
      const resolved = resolveWallSlot({ date, startTime, durationMin, kind: 'regular' });
      slots.push({
        id: slotId(room.id, resolved.startUtc),
        roomId: room.id,
        buildingId: room.buildingId,
        weekStart,
        dayIndex,
        quiet: room.quiet,
        tags: [...room.tags],
        ...resolved,
      });
    }
  });

  // Required cross-day slot: Friday evening starts on 2026-09-18 and ends after midnight.
  if (room.id === 'B2-R02' && weekStart === SEMESTER_START) {
    const cross = resolveWallSlot({ date: '2026-09-18', startTime: '22:30', durationMin: 120, kind: 'cross-day' });
    slots.push({
      id: slotId(room.id, cross.startUtc),
      roomId: room.id,
      buildingId: room.buildingId,
      weekStart,
      dayIndex: 4,
      quiet: true,
      tags: [...room.tags, '跨日'],
      ...cross,
    });
  }

  // Required legal repeated wall time after the New York fall-back.
  // Both print as Sunday 2026-11-01 01:00–01:45, but are 05:00Z (EDT/-04:00)
  // and 06:00Z (EST/-05:00) respectively.
  if (room.id === 'B1-R01' && weekStart === '2026-10-26') {
    for (const occurrence of [1, 2]) {
      const repeated = resolveWallSlot({
        date: DST_DATE,
        startTime: '01:00',
        durationMin: 45,
        occurrence,
        kind: 'dst-repeat',
      });
      slots.push({
        id: slotId(room.id, repeated.startUtc),
        roomId: room.id,
        buildingId: room.buildingId,
        weekStart,
        dayIndex: 6,
        quiet: true,
        tags: [...room.tags, 'DST回拨', '重名墙上时刻'],
        duplicateGroup: 'dst-fallback-2026-11-01T01:00',
        duplicateIndex: occurrence,
        duplicateLabel: occurrence === 1 ? '第一次 01:00（EDT）' : '第二次 01:00（EST）',
        ...repeated,
      });
    }
  }

  return slots.sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc) || a.id.localeCompare(b.id));
}

const calendarCache = new Map();

export function getCalendarCatalog(buildingIdInput, weekInput) {
  const buildingId = buildingIdInput;
  const building = getBuilding(buildingId);
  const weekStart = normalizeWeekStart(weekInput);
  const cacheKey = `${buildingId}:${weekStart}`;
  if (calendarCache.has(cacheKey)) return calendarCache.get(cacheKey);

  const weekIndex = weekStarts().indexOf(weekStart) + 1;
  const rooms = roomsForBuilding(buildingId).map((room) => ({ ...room, tags: [...room.tags] }));
  const slots = rooms.flatMap((room) => buildSlotsForRoom(room, weekStart));
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addCalendarDays(weekStart, index);
    return { date, index, weekday: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'][index] };
  });

  const catalog = {
    timeZone: TIME_ZONE,
    semester: { start: SEMESTER_START, weeks: WEEK_COUNT, weekStarts: weekStarts() },
    week: {
      index: weekIndex,
      total: WEEK_COUNT,
      start: weekStart,
      end: addCalendarDays(weekStart, 6),
    },
    building,
    rooms,
    days,
    slots,
  };
  calendarCache.set(cacheKey, catalog);
  return catalog;
}

export function getDirectoryCatalog() {
  const weeks = weekStarts();
  return {
    timeZone: TIME_ZONE,
    semester: { start: SEMESTER_START, weeks: WEEK_COUNT, end: addCalendarDays(SEMESTER_START, WEEK_COUNT * 7 - 1), weekStarts: weeks },
    buildings: BUILDINGS.map((building) => {
      const rooms = roomsForBuilding(building.id);
      return {
        ...building,
        roomCount: rooms.length,
        quietRoomCount: rooms.filter((room) => room.quiet).length,
        roomIds: rooms.map((room) => room.id),
      };
    }),
    roomCount: ROOMS.length,
  };
}

export function findSlotById(slotId) {
  const match = /^(.+)@(\d+)$/.exec(slotId || '');
  if (!match) throw new CatalogError('SLOT_NOT_FOUND', `时段身份无效：${slotId}`, 404);
  const [, roomId, startMsText] = match;
  const room = getRoom(roomId);
  const startMs = Number(startMsText);
  if (!Number.isFinite(startMs)) throw new CatalogError('SLOT_NOT_FOUND', `时段身份无效：${slotId}`, 404);
  const localDate = formatZonedDate(new Date(startMs));
  let weekStart = weeksContaining(localDate)[0];
  if (!weekStart) throw new CatalogError('SLOT_OUT_OF_SEMESTER', '时段不在 12 周学期目录内', 404);
  const catalog = getCalendarCatalog(room.buildingId, weekStart);
  const slot = catalog.slots.find((item) => item.id === slotId);
  if (!slot) throw new CatalogError('SLOT_NOT_FOUND', `未找到时段：${slotId}`, 404);
  return slot;
}

function weeksContaining(dateString) {
  return weekStarts().filter((start) => dateString >= start && dateString <= addCalendarDays(start, 6));
}

export function slotWallIdentity(slot) {
  return `${slot.date} ${slot.wallStart}–${slot.wallEnd} @ ${slot.timeZone} (${slot.offsetMinutes >= 0 ? '+' : '-'}${pad2(Math.abs(Math.floor(slot.offsetMinutes / 60)))}:${pad2(Math.abs(slot.offsetMinutes % 60))})`;
}
