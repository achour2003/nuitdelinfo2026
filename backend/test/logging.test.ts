import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Database } from '../src/db/database';
import { describeError, Logger } from '../src/logging/logger';
import { LogService } from '../src/logging/logService';
import { MAX_CONTEXT_CHARS } from '../src/logging/logStore';
import { RateLimiter } from '../src/logging/rateLimiter';

let now: Date;
let db: Database;
let service: LogService;
const at = (iso: string) => new Date(iso);

beforeEach(async () => {
  now = at('2026-12-04T10:30:00Z');
  db = await Database.open(':memory:');
  service = new LogService(db, () => now);
});

describe('LogService pipeline', () => {
  it('stores entries with server time and correlation ids', () => {
    const { entry } = service.record({
      level: 'error',
      component: 'backend.db',
      message: 'boom',
      context: { sql: 'SELECT 1' },
      requestId: 'req-123456',
      sessionId: 'sess-abcdef',
    });
    expect(entry).toMatchObject({
      id: 1,
      timestamp: '2026-12-04T10:30:00.000Z',
      requestId: 'req-123456',
      sessionId: 'sess-abcdef',
    });
    expect(service.logs.query()).toEqual([entry]);
  });

  it('notifies subscribers and survives a broken one', () => {
    const seen = vi.fn();
    service.subscribe(() => {
      throw new Error('viewer crashed');
    });
    const unsubscribe = service.subscribe(seen);
    expect(service.subscriberCount).toBe(2);
    service.record({ level: 'info', component: 'frontend', message: 'hi' });
    expect(seen).toHaveBeenCalledOnce();
    unsubscribe();
    service.record({ level: 'info', component: 'frontend', message: 'again' });
    expect(seen).toHaveBeenCalledOnce();
  });
});

describe('LogStore queries', () => {
  beforeEach(() => {
    now = at('2026-11-01T00:00:00Z');
    service.record({ level: 'warn', component: 'frontend', message: 'old one' });
    now = at('2026-12-04T10:00:00Z');
    service.record({ level: 'info', component: 'backend.http', message: 'a 100%_done', sessionId: 'sess-111111' });
    service.record({ level: 'error', component: 'frontend', message: 'b', sessionId: 'sess-111111', requestId: 'req-999999' });
    service.record({ level: 'error', component: 'backend.http', message: 'c' });
  });

  it('filters by level, component, time, ids and text', () => {
    expect(service.logs.query({}, now).map((e) => e.message)).toEqual(['c', 'b', 'a 100%_done', 'old one']);
    expect(service.logs.query({ level: 'error' }).map((e) => e.message)).toEqual(['c', 'b']);
    expect(service.logs.query({ component: 'backend.http', level: 'error' })).toHaveLength(1);
    expect(service.logs.query({ days: 7 }, now)).toHaveLength(3);
    expect(service.logs.query({ since: '2026-10-01T00:00:00Z', until: '2026-11-02T00:00:00Z' })).toHaveLength(1);
    expect(service.logs.query({ requestId: 'req-999999' })[0].message).toBe('b');
    expect(service.logs.query({ q: '100%_' })[0].message).toBe('a 100%_done');
    expect(service.logs.query({ q: '%' })).toHaveLength(1);
    expect(service.logs.query({ limit: 1 })).toHaveLength(1);
  });

  it('traces one session oldest first', () => {
    expect(service.logs.trace('sess-111111').map((e) => e.message)).toEqual(['a 100%_done', 'b']);
  });

  it('truncates huge context', () => {
    const { entry } = service.record({
      level: 'error',
      component: 'frontend',
      message: 'big',
      context: { list: Array.from({ length: 50 }, () => 'x'.repeat(500)) },
    });
    expect(service.logs.query({ limit: 1 })[0]).toMatchObject({ id: entry.id, context: { truncated: true } });
    expect(MAX_CONTEXT_CHARS).toBeGreaterThan(1000);
  });

  it('prunes old entries', () => {
    expect(service.logs.prune(30, now)).toBe(1);
    expect(service.logs.prune(30, now)).toBe(0);
  });
});


describe('Logger', () => {
  it('writes each level and attaches correlation ids', () => {
    const logger = new Logger(service).with({ requestId: 'req-777777' });
    logger.info('backend.http', 'i');
    logger.warn('backend.http', 'w');
    logger.error('backend.ai', 'e', { model: 'x' });
    const entries = service.logs.query();
    expect(entries.map((e) => e.level)).toEqual(['error', 'warn', 'info']);
    expect(entries.every((e) => e.requestId === 'req-777777')).toBe(true);
  });

  it('never throws and falls back to the console when the store fails', () => {
    const fallback = { error: vi.fn() };
    db.close();
    const logger = new Logger(service, fallback);
    expect(logger.error('backend.db', 'db is gone')).toBeUndefined();
    expect(fallback.error).toHaveBeenCalledOnce();
  });
});

describe('describeError', () => {
  it('keeps name, message, stack and cause', () => {
    const described = describeError(new TypeError('bad', { cause: new Error('root') }));
    expect(described).toMatchObject({ name: 'TypeError', message: 'bad', cause: { message: 'root' } });
    expect(described.stack).toContain('TypeError');
  });

  it('stringifies anything else', () => {
    expect(describeError('oops')).toEqual({ message: 'oops' });
  });
});

describe('RateLimiter', () => {
  it('allows a burst, then refills over time', () => {
    let clock = 0;
    const limiter = new RateLimiter(3, 1, () => clock);
    expect([1, 2, 3].map(() => limiter.take('ip'))).toEqual([true, true, true]);
    expect(limiter.take('ip')).toBe(false);
    expect(limiter.take('other')).toBe(true);
    clock = 2000;
    expect(limiter.take('ip', 2)).toBe(true);
    expect(limiter.take('ip')).toBe(false);
  });

  it('forgets old keys past its limit', () => {
    const limiter = new RateLimiter(1, 0, () => 0, 2);
    limiter.take('a');
    limiter.take('b');
    limiter.take('c');
    expect(limiter.take('a')).toBe(true);
  });
});
