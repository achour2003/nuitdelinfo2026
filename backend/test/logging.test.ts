import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IssueDetail } from '../../shared/types';
import { Database } from '../src/db/database';
import { diagnose, ownerOf, RULES } from '../src/logging/diagnose';
import { describeError, Logger } from '../src/logging/logger';
import { LogService } from '../src/logging/logService';
import { MAX_CONTEXT_CHARS } from '../src/logging/logStore';
import { RateLimiter } from '../src/logging/rateLimiter';
import { issueReport } from '../src/logging/report';
import { bucketMinutesFor, computeStats, findSpikes } from '../src/logging/stats';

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
    expect(entry.fingerprint).toMatch(/^[0-9a-f]{12}$/);
    expect(service.logs.query()).toEqual([entry]);
  });

  it('does not fingerprint info entries', () => {
    const event = service.record({ level: 'info', component: 'backend.http', message: 'started' });
    expect(event.entry.fingerprint).toBeUndefined();
    expect(event.issue).toBeUndefined();
  });

  it('redacts secrets before storing', () => {
    const { entry } = service.record({
      level: 'error',
      component: 'backend.ai',
      message: 'auth failed for sk-ant-api03-SECRETSECRET',
      context: { headers: { 'x-api-key': 'sk-ant-xyz' }, user: 'a@b.fr' },
    });
    expect(entry.message).not.toContain('SECRET');
    expect(JSON.stringify(entry.context)).not.toMatch(/sk-ant|a@b\.fr/);
  });

  it('groups repeats into one issue and counts sessions', () => {
    for (const [i, session] of ['sess-aaaaaa', 'sess-bbbbbb', 'sess-aaaaaa'].entries()) {
      now = at(`2026-12-04T10:3${i}:00Z`);
      service.record({ level: 'error', component: 'frontend.scene', message: `WebGL context lost after ${i * 7} frames`, sessionId: session });
    }
    const [issue] = service.issues.list();
    expect(issue).toMatchObject({
      count: 3,
      sessions: 2,
      status: 'open',
      firstSeen: '2026-12-04T10:30:00.000Z',
      lastSeen: '2026-12-04T10:32:00.000Z',
      diagnosis: { ruleId: 'scene.webgl-lost', owner: 'Amine' },
    });
  });

  it('flags a regression when a resolved issue happens again', () => {
    const first = service.record({ level: 'warn', component: 'backend.ai', message: '429 rate limited' });
    const fp = first.entry.fingerprint!;
    expect(first.issue).toEqual({ isNew: true, regressed: false });

    service.issues.update(fp, { status: 'resolved', note: 'raised quota' }, now);
    expect(service.issues.get(fp)).toMatchObject({ status: 'resolved', note: 'raised quota' });
    expect(service.issues.countOpen()).toBe(0);

    const again = service.record({ level: 'error', component: 'backend.ai', message: '429 rate limited' });
    expect(again.issue).toEqual({ isNew: false, regressed: true });
    expect(service.issues.get(fp)).toMatchObject({ status: 'open', regressed: true, level: 'error', count: 2 });

    service.issues.update(fp, { note: '' }, now);
    expect(service.issues.get(fp)?.note).toBeUndefined();
    expect(service.issues.update('000000000000', { status: 'open' }, now)).toBeUndefined();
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

describe('stats', () => {
  it('picks bucket sizes from the window', () => {
    expect(bucketMinutesFor(1)).toBe(5);
    expect(bucketMinutesFor(24)).toBe(15);
    expect(bucketMinutesFor(168)).toBe(60);
  });

  it('finds error spikes above the normal level', () => {
    const bucket = (error: number) => ({ start: `t${error}`, error, warn: 0, info: 0 });
    expect(findSpikes([0, 1, 0, 0, 9, 0, 1, 0].map(bucket))).toEqual(['t9']);
    expect(findSpikes([1, 2, 1].map(bucket))).toEqual([]);
    expect(findSpikes([])).toEqual([]);
  });

  it('builds a timeline, component health and open issue count', () => {
    now = at('2026-12-03T15:47:00Z');
    for (let i = 0; i < 12; i++) service.record({ level: 'error', component: 'frontend.scene', message: 'WebGL context lost' });
    now = at('2026-12-04T10:20:00Z');
    service.record({ level: 'error', component: 'backend.ai', message: 'timeout' });
    service.record({ level: 'warn', component: 'backend.http', message: 'slow' });

    const stats = computeStats(service, 48);
    expect(stats.bucketMinutes).toBe(15);
    expect(stats.buckets).toHaveLength(48 * 4);
    expect(stats.buckets.reduce((sum, b) => sum + b.error, 0)).toBe(13);
    expect(stats.spikes).toEqual(['2026-12-03T15:45:00.000Z']);
    expect(stats.openIssues).toBe(3);

    const health = Object.fromEntries(stats.components.map((c) => [c.component, c]));
    expect(health['backend.ai']).toMatchObject({ status: 'degraded', errorsLastHour: 1 });
    expect(health['frontend.scene']).toMatchObject({ status: 'ok', errorsLastDay: 12, lastErrorAt: '2026-12-03T15:47:00.000Z' });
    expect(health['backend.db']).toEqual({ component: 'backend.db', status: 'ok', errorsLastHour: 0, errorsLastDay: 0 });

    for (let i = 0; i < 10; i++) service.record({ level: 'error', component: 'backend.ai', message: 'timeout' });
    expect(computeStats(service, 1).components.find((c) => c.component === 'backend.ai')?.status).toBe('down');
  });
});

describe('diagnose', () => {
  it('matches known signatures with the right owner', () => {
    expect(diagnose({ component: 'backend.db', message: 'SQL failed: no such table: x' })).toMatchObject({
      ruleId: 'db.missing-table',
      owner: 'Abdelhamid',
      confidence: 'high',
    });
    expect(diagnose({ component: 'backend.ai', message: 'Anthropic 429' }).owner).toBe('Oussama');
    expect(diagnose({ component: 'frontend', message: 'ChunkLoadError: Loading chunk 4 failed' }).owner).toBe('Achour');
    expect(diagnose({ component: 'frontend.scene', message: 'load failed', context: { url: '/m/phone.glb', status: 404 } }).ruleId).toBe(
      'scene.asset-missing',
    );
  });

  it('only applies rules within their scope', () => {
    expect(diagnose({ component: 'frontend', message: 'request timed out' }).ruleId).toBe('unknown');
  });

  it('falls back to the area owner', () => {
    expect(diagnose({ component: 'backend.score', message: 'weird' })).toMatchObject({ ruleId: 'unknown', owner: 'Abdelhamid', confidence: 'low' });
    expect(ownerOf('frontend.minigame')).toBe('Amine');
    expect(ownerOf('backend.ai')).toBe('Oussama');
  });

  it('has unique rule ids', () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });
});

describe('issueReport', () => {
  it('produces a ticket with cause, breadcrumbs, stack and context', () => {
    service.record({
      level: 'error',
      component: 'frontend.scene',
      message: 'WebGL context lost',
      requestId: 'req-abcdef',
      sessionId: 'sess-abcdef',
      context: {
        era: '2016',
        stack: 'Error: WebGL context lost\n    at render (scenes/room.ts)',
        breadcrumbs: [{ at: '2026-12-04T10:29:58.000Z', type: 'navigation', message: 'Entered 2016 room' }],
      },
    });
    const [issue] = service.issues.list();
    service.issues.update(issue.fingerprint, { note: 'Seen on old laptops' }, now);
    const detail = service.issues.detail(issue.fingerprint, now) as IssueDetail;
    expect(detail.hourly.at(-1)).toBe(1);

    const report = issueReport(detail, 'http://localhost:3001/admin/');
    expect(report).toContain('## [frontend.scene] WebGL context lost');
    expect(report).toContain('Owner | Amine');
    expect(report).toContain('`10:29:58` navigation: Entered 2016 room');
    expect(report).toContain('at render (scenes/room.ts)');
    expect(report).toContain('"era": "2016"');
    expect(report).toContain('Seen on old laptops');
    expect(report).toContain(`#issue=${issue.fingerprint}`);
  });

  it('handles nested error stacks and regressions', () => {
    const { entry } = service.record({
      level: 'error',
      component: 'backend.db',
      message: 'no such table',
      context: { sql: 'SELECT', error: { name: 'DbError', stack: 'DbError\n    at x (db/a.ts)' } },
    });
    const detail = { ...service.issues.detail(entry.fingerprint!, now)!, regressed: true };
    const report = issueReport(detail);
    expect(report).toContain('regression');
    expect(report).toContain('at x (db/a.ts)');
    expect(report).not.toContain('Chronoscope');
    expect(service.issues.detail('000000000000', now)).toBeUndefined();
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
