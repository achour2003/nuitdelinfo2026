import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Database } from '../src/db/database';
import { describeError, Logger } from '../src/logging/logger';
import { LogStore, MAX_CONTEXT_CHARS } from '../src/logging/logStore';

let now = new Date('2026-12-04T10:30:00Z');
let db: Database;
let store: LogStore;

beforeEach(async () => {
  now = new Date('2026-12-04T10:30:00Z');
  db = await Database.open(':memory:');
  store = new LogStore(db, () => now);
});

describe('LogStore', () => {
  it('stores an entry with id and timestamp and reads it back', () => {
    const saved = store.insert({
      level: 'error',
      component: 'backend.db',
      message: 'boom',
      context: { sql: 'SELECT 1' },
    });
    expect(saved).toMatchObject({ id: 1, timestamp: '2026-12-04T10:30:00.000Z' });
    expect(store.query()).toEqual([saved]);
  });

  it('returns newest first and filters by level and component', () => {
    store.insert({ level: 'info', component: 'backend.http', message: 'a' });
    store.insert({ level: 'error', component: 'frontend', message: 'b' });
    store.insert({ level: 'error', component: 'backend.http', message: 'c' });

    expect(store.query().map((e) => e.message)).toEqual(['c', 'b', 'a']);
    expect(store.query({ level: 'error' }).map((e) => e.message)).toEqual(['c', 'b']);
    expect(store.query({ component: 'backend.http', level: 'error' }).map((e) => e.message)).toEqual(['c']);
    expect(store.query({ limit: 1 })).toHaveLength(1);
  });

  it('filters by the last N days and by since', () => {
    now = new Date('2026-11-01T00:00:00Z');
    store.insert({ level: 'warn', component: 'frontend', message: 'old' });
    now = new Date('2026-12-04T10:00:00Z');
    store.insert({ level: 'warn', component: 'frontend', message: 'recent' });

    expect(store.query({ days: 7 }).map((e) => e.message)).toEqual(['recent']);
    expect(store.query({ since: '2026-10-01T00:00:00Z' })).toHaveLength(2);
  });

  it('truncates huge context', () => {
    const saved = store.insert({
      level: 'error',
      component: 'frontend',
      message: 'big',
      context: { blob: 'x'.repeat(MAX_CONTEXT_CHARS * 2) },
    });
    const [read] = store.query();
    expect(read.id).toBe(saved.id);
    expect(read.context).toMatchObject({ truncated: true });
  });
});

describe('Logger', () => {
  it('writes each level to the store', () => {
    const logger = new Logger(store);
    logger.info('backend.http', 'i');
    logger.warn('backend.http', 'w');
    logger.error('backend.ai', 'e', { model: 'x' });
    expect(store.query().map((e) => e.level)).toEqual(['error', 'warn', 'info']);
  });

  it('never throws and falls back to the console when the store fails', () => {
    const fallback = { error: vi.fn() };
    db.close();
    const logger = new Logger(store, fallback);
    expect(logger.error('backend.db', 'db is gone')).toBeUndefined();
    expect(fallback.error).toHaveBeenCalledOnce();
  });
});

describe('describeError', () => {
  it('keeps name, message and stack for Error objects', () => {
    const described = describeError(new TypeError('bad'));
    expect(described).toMatchObject({ name: 'TypeError', message: 'bad' });
    expect(described.stack).toContain('TypeError');
  });

  it('stringifies anything else', () => {
    expect(describeError('oops')).toEqual({ message: 'oops' });
  });
});
