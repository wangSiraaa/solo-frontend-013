import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';

const DEFAULT_STATE = () => ({
  schemaVersion: 1,
  revision: 1,
  reservations: {},
  roomOverrides: {},
  events: [],
});

export class BookingStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.state = DEFAULT_STATE();
    this.queue = Promise.resolve();
  }

  async load() {
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      this.state = {
        ...DEFAULT_STATE(),
        ...parsed,
        reservations: parsed.reservations || {},
        roomOverrides: parsed.roomOverrides || {},
        events: Array.isArray(parsed.events) ? parsed.events : [],
      };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  async persist() {
    await mkdir(dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.tmp-${process.pid}`;
    await writeFile(temporary, JSON.stringify(this.state, null, 2), 'utf8');
    await rename(temporary, this.filePath);
  }

  // All state transitions pass through one serialized chain. The callback may
  // await a small deterministic delay; concurrent requests still observe the
  // post-commit state and cannot both claim the same slot.
  enqueue(operation) {
    const run = this.queue.then(async () => {
      const result = await operation(this.state);
      this.state.revision += 1;
      await this.persist();
      return result;
    });
    this.queue = run.catch(() => {});
    return run;
  }

  snapshot() {
    return JSON.parse(JSON.stringify(this.state));
  }

  static newReceiptCode() {
    return `RR-${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  appendEvent(state, event) {
    state.events.push({ at: new Date().toISOString(), ...event });
    if (state.events.length > 500) state.events.splice(0, state.events.length - 500);
  }
}

export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
