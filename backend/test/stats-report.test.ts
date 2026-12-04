import { beforeEach, describe, expect, it } from 'vitest';
import type { IssueDetail } from '../../shared/types';
import { Database } from '../src/db/database';
import { LogService } from '../src/logging/logService';
import { issueReport } from '../src/logging/report';
import { bucketMinutesFor, computeStats, findSpikes } from '../src/logging/stats';

let now: Date;
let service: LogService;
const at = (iso: string) => new Date(iso);

beforeEach(async () => {
  now = at('2026-12-04T10:30:00Z');
  service = new LogService(await Database.open(':memory:'), () => now);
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
