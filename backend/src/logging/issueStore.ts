import type {
  Issue,
  IssueDetail,
  IssueStatus,
  IssueUpdate,
  LogComponent,
  LogLevel,
} from '../../../shared/types';
import type { Database, Params, Row } from '../db/database';
import { diagnose } from './diagnose';
import type { LogStore } from './logStore';

const HOUR_MS = 60 * 60 * 1000;

export interface IssueFilter {
  status?: IssueStatus;
  component?: LogComponent;
  /** Only issues seen at or after this ISO time. */
  since?: string;
  limit?: number;
}

export interface UpsertResult {
  isNew: boolean;
  /** A resolved issue happened again. */
  regressed: boolean;
}

interface Occurrence {
  fingerprint: string;
  component: LogComponent;
  level: LogLevel;
  message: string;
  timestamp: string;
}

/** One row per distinct error (fingerprint), with counts and a triage status. */
export class IssueStore {
  constructor(
    private readonly db: Database,
    private readonly logs: LogStore,
  ) {}

  /** Records one more occurrence. Re-opens resolved issues (regression). */
  record(occurrence: Occurrence): UpsertResult {
    const existing = this.db.get('SELECT status FROM issues WHERE fingerprint = ?', [occurrence.fingerprint]);
    if (!existing) {
      this.db.run(
        `INSERT INTO issues (fingerprint, component, level, title, first_seen, last_seen, count)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [
          occurrence.fingerprint,
          occurrence.component,
          occurrence.level,
          occurrence.message.slice(0, 200),
          occurrence.timestamp,
          occurrence.timestamp,
        ],
      );
      return { isNew: true, regressed: false };
    }

    const regressed = existing.status === 'resolved';
    this.db.run(
      `UPDATE issues SET
         count = count + 1,
         last_seen = MAX(last_seen, ?),
         level = CASE WHEN ? = 'error' THEN 'error' ELSE level END,
         status = CASE WHEN status = 'resolved' THEN 'open' ELSE status END,
         regressed = CASE WHEN status = 'resolved' THEN 1 ELSE regressed END
       WHERE fingerprint = ?`,
      [occurrence.timestamp, occurrence.level, occurrence.fingerprint],
    );
    return { isNew: false, regressed };
  }

  /** Most recently seen first. */
  list(filter: IssueFilter = {}): Issue[] {
    const where: string[] = [];
    const params: Params = [];
    if (filter.status) {
      where.push('status = ?');
      params.push(filter.status);
    }
    if (filter.component) {
      where.push('component = ?');
      params.push(filter.component);
    }
    if (filter.since) {
      where.push('last_seen >= ?');
      params.push(filter.since);
    }
    params.push(Math.min(Math.max(filter.limit ?? 100, 1), 500));
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return this.db
      .all(`SELECT * FROM issues ${clause} ORDER BY last_seen DESC LIMIT ?`, params)
      .map((row) => this.toIssue(row));
  }

  get(fingerprint: string): Issue | undefined {
    const row = this.db.get('SELECT * FROM issues WHERE fingerprint = ?', [fingerprint]);
    return row ? this.toIssue(row) : undefined;
  }

  detail(fingerprint: string, now: Date): IssueDetail | undefined {
    const issue = this.get(fingerprint);
    if (!issue) return undefined;
    return {
      ...issue,
      occurrences: this.logs.query({ fingerprint, limit: 20 }),
      hourly: this.hourly(fingerprint, now),
    };
  }

  update(fingerprint: string, update: IssueUpdate, now: Date): Issue | undefined {
    if (!this.get(fingerprint)) return undefined;
    if (update.status) {
      this.db.run(
        `UPDATE issues SET status = ?, resolved_at = ?,
           regressed = CASE WHEN ? = 'resolved' THEN 0 ELSE regressed END
         WHERE fingerprint = ?`,
        [update.status, update.status === 'resolved' ? now.toISOString() : null, update.status, fingerprint],
      );
    }
    if (update.note !== undefined) {
      this.db.run('UPDATE issues SET note = ? WHERE fingerprint = ?', [update.note || null, fingerprint]);
    }
    return this.get(fingerprint);
  }

  countOpen(): number {
    return Number(this.db.get("SELECT COUNT(*) AS n FROM issues WHERE status != 'resolved'")?.n ?? 0);
  }

  /** Occurrences per hour over the last 24 hours, oldest first. */
  private hourly(fingerprint: string, now: Date): number[] {
    const from = new Date(now.getTime() - 24 * HOUR_MS);
    const counts = new Array<number>(24).fill(0);
    const rows = this.db.all(
      `SELECT CAST((julianday(timestamp) - julianday(?)) * 24 AS INTEGER) AS hour, COUNT(*) AS n
       FROM logs WHERE fingerprint = ? AND timestamp >= ? GROUP BY hour`,
      [from.toISOString(), fingerprint, from.toISOString()],
    );
    for (const row of rows) {
      const hour = Number(row.hour);
      if (hour >= 0) counts[Math.min(hour, 23)] += Number(row.n);
    }
    return counts;
  }

  private toIssue(row: Row): Issue {
    const fingerprint = String(row.fingerprint);
    const component = row.component as LogComponent;
    const latest = this.logs.latest(fingerprint);
    const sessions = Number(
      this.db.get('SELECT COUNT(DISTINCT session_id) AS n FROM logs WHERE fingerprint = ?', [fingerprint])?.n ?? 0,
    );
    return {
      fingerprint,
      component,
      level: row.level as LogLevel,
      title: String(row.title),
      firstSeen: String(row.first_seen),
      lastSeen: String(row.last_seen),
      count: Number(row.count),
      sessions,
      status: row.status as IssueStatus,
      regressed: row.regressed === 1,
      ...(row.note ? { note: String(row.note) } : {}),
      diagnosis: diagnose({
        component,
        message: latest?.message ?? String(row.title),
        context: latest?.context,
      }),
    };
  }
}
