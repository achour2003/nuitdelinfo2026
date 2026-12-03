import { ERA_IDS, type EraId } from '../../../shared/catalog';
import type {
  Finding,
  Move,
  MoveKind,
  PlayerSummary,
  ScoreEntry,
  ScoreSubmission,
  Trust,
  Verdict,
} from '../../../shared/types';
import type { Database, Row } from '../db/database';
import type { DraftMove, RunState } from './referee';

const json = (value: unknown) => JSON.stringify(value);
const list = (value: unknown): string[] => (value ? (JSON.parse(String(value)) as string[]) : []);
const optional = (value: unknown) => (value === null || value === undefined ? undefined : String(value));

export interface Correlation {
  requestId?: string;
  sessionId?: string;
}

/** Runs (what the referee believes) and their move trace. */
export class PlayerRepository {
  constructor(private readonly db: Database) {}

  find(playerId: string): RunState | undefined {
    const row = this.db.get('SELECT * FROM players WHERE player_id = ?', [playerId]);
    return row ? toRun(row) : undefined;
  }

  save(run: RunState): void {
    this.db.run(
      `INSERT INTO players (player_id, era_index, discovered, components, ai_enabled, wins, verified, first_seen, last_seen, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(player_id) DO UPDATE SET
         era_index = excluded.era_index, discovered = excluded.discovered, components = excluded.components,
         ai_enabled = excluded.ai_enabled, wins = excluded.wins, verified = excluded.verified,
         first_seen = excluded.first_seen, last_seen = excluded.last_seen, finished_at = excluded.finished_at`,
      [
        run.playerId,
        run.eraIndex,
        json(run.discovered),
        json(run.components),
        run.aiEnabled ? 1 : 0,
        json(run.wins),
        run.verified ? 1 : 0,
        run.firstSeen,
        run.lastSeen,
        run.finishedAt ?? null,
      ],
    );
  }

  addMoves(playerId: string, at: string, moves: readonly DraftMove[], correlation: Correlation): void {
    for (const move of moves) {
      this.db.run(
        `INSERT INTO moves (player_id, at, kind, era, subject, verdict, findings, request_id, session_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          playerId,
          at,
          move.kind,
          move.era,
          move.subject ?? null,
          move.verdict,
          move.findings.length ? json(move.findings) : null,
          correlation.requestId ?? null,
          correlation.sessionId ?? null,
        ],
      );
    }
  }

  summary(playerId: string): PlayerSummary | undefined {
    return this.list({ playerId, limit: 1 })[0];
  }

  /** Most recently active first. `trust` filters on the computed trust level. */
  list(filter: { trust?: Trust; playerId?: string; limit?: number } = {}): PlayerSummary[] {
    const where = filter.playerId ? 'WHERE p.player_id = ?' : '';
    const having = { clean: 'HAVING suspicious = 0 AND rejected = 0', suspicious: 'HAVING suspicious > 0 AND rejected = 0', blocked: 'HAVING rejected > 0' };
    const rows = this.db.all(
      `SELECT p.*, COUNT(m.id) AS moves,
              COALESCE(SUM(m.verdict = 'suspicious'), 0) AS suspicious,
              COALESCE(SUM(m.verdict = 'rejected'), 0) AS rejected
       FROM players p LEFT JOIN moves m ON m.player_id = p.player_id
       ${where}
       GROUP BY p.player_id
       ${filter.trust ? having[filter.trust] : ''}
       ORDER BY p.last_seen DESC
       LIMIT ?`,
      [...(filter.playerId ? [filter.playerId] : []), filter.limit ?? 100],
    );
    return rows.map(toSummary);
  }

  /** The run's moves, oldest first. */
  trace(playerId: string, limit = 500): Move[] {
    return this.db
      .all('SELECT * FROM moves WHERE player_id = ? ORDER BY id DESC LIMIT ?', [playerId, limit])
      .reverse()
      .map(toMove);
  }

  /** Flagged moves across all players, newest first. */
  flagged(sinceIso: string, limit = 100): Move[] {
    return this.db
      .all(`SELECT * FROM moves WHERE verdict != 'ok' AND at >= ? ORDER BY id DESC LIMIT ?`, [sinceIso, limit])
      .map(toMove);
  }

  counts(sinceIso: string): { players: number; flagged: number; blocked: number } {
    const row = this.db.get(
      `SELECT COUNT(DISTINCT player_id) AS players,
              COUNT(DISTINCT CASE WHEN verdict != 'ok' THEN player_id END) AS flagged,
              COUNT(DISTINCT CASE WHEN verdict = 'rejected' THEN player_id END) AS blocked
       FROM moves WHERE at >= ?`,
      [sinceIso],
    );
    return { players: Number(row?.players ?? 0), flagged: Number(row?.flagged ?? 0), blocked: Number(row?.blocked ?? 0) };
  }
}

function toRun(row: Row): RunState {
  return {
    playerId: String(row.player_id),
    eraIndex: Number(row.era_index),
    discovered: list(row.discovered),
    components: list(row.components),
    aiEnabled: row.ai_enabled === 1,
    wins: list(row.wins) as EraId[],
    verified: row.verified === 1,
    firstSeen: String(row.first_seen),
    lastSeen: String(row.last_seen),
    finishedAt: optional(row.finished_at),
  };
}

function toSummary(row: Row): PlayerSummary {
  const run = toRun(row);
  const suspicious = Number(row.suspicious);
  const rejected = Number(row.rejected);
  return {
    playerId: run.playerId,
    currentEra: ERA_IDS[run.eraIndex],
    discovered: run.discovered,
    componentsEarned: run.components,
    aiEnabled: run.aiEnabled,
    finished: run.finishedAt !== undefined,
    verified: run.verified,
    firstSeen: run.firstSeen,
    lastSeen: run.lastSeen,
    moves: Number(row.moves),
    suspicious,
    rejected,
    trust: rejected ? 'blocked' : suspicious ? 'suspicious' : 'clean',
  };
}

function toMove(row: Row): Move {
  return {
    id: Number(row.id),
    playerId: String(row.player_id),
    at: String(row.at),
    kind: row.kind as MoveKind,
    era: row.era as EraId,
    subject: optional(row.subject),
    verdict: row.verdict as Verdict,
    findings: row.findings ? (JSON.parse(String(row.findings)) as Finding[]) : [],
    requestId: optional(row.request_id),
    sessionId: optional(row.session_id),
  };
}

export class ScoreRepository {
  constructor(private readonly db: Database) {}

  insert(playerId: string, submission: ScoreSubmission, verdict: Verdict, now: Date): ScoreEntry {
    const createdAt = now.toISOString();
    const id = this.db.run(
      `INSERT INTO scores (player_id, era, game, score, won, duration_ms, verdict, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [playerId, submission.era, submission.game, submission.score, submission.won ? 1 : 0, submission.durationMs ?? null, verdict, createdAt],
    );
    return {
      id,
      playerId,
      era: submission.era,
      game: submission.game,
      score: submission.score,
      won: submission.won,
      ...(submission.durationMs === undefined ? {} : { durationMs: submission.durationMs }),
      verdict,
      createdAt,
    };
  }

  /** Leaderboard: best clean scores only. Flagged and refused rounds never rank. */
  top(era: EraId, limit: number): ScoreEntry[] {
    return this.db
      .all(
        `SELECT * FROM scores WHERE era = ? AND verdict = 'ok'
         ORDER BY score DESC, COALESCE(duration_ms, 1e12) ASC, id ASC LIMIT ?`,
        [era, limit],
      )
      .map((row) => ({
        id: Number(row.id),
        playerId: String(row.player_id),
        era: row.era as EraId,
        game: String(row.game),
        score: Number(row.score),
        won: row.won === 1,
        ...(row.duration_ms === null ? {} : { durationMs: Number(row.duration_ms) }),
        verdict: row.verdict as Verdict,
        createdAt: String(row.created_at),
      }));
  }
}
