import type { EraId, Progress, ScoreEntry, ScoreSubmission } from '../../../shared/types';
import type { Database, Row } from '../db/database';
import { isFinished } from './progress';

export class ProgressRepository {
  constructor(private readonly db: Database) {}

  find(playerId: string): Progress | undefined {
    const row = this.db.get(
      'SELECT player_id, current_era, components_earned, ai_enabled, updated_at FROM progress WHERE player_id = ?',
      [playerId],
    );
    return row ? toProgress(row) : undefined;
  }

  save(progress: Progress): void {
    this.db.run(
      `INSERT INTO progress (player_id, current_era, components_earned, ai_enabled, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(player_id) DO UPDATE SET
         current_era = excluded.current_era,
         components_earned = excluded.components_earned,
         ai_enabled = excluded.ai_enabled,
         updated_at = excluded.updated_at`,
      [
        progress.playerId,
        progress.currentEra,
        JSON.stringify(progress.componentsEarned),
        progress.aiEnabled ? 1 : 0,
        progress.updatedAt,
      ],
    );
  }
}

function toProgress(row: Row): Progress {
  const componentsEarned = JSON.parse(String(row.components_earned)) as string[];
  return {
    playerId: String(row.player_id),
    currentEra: row.current_era as EraId,
    componentsEarned,
    aiEnabled: row.ai_enabled === 1,
    finished: isFinished(componentsEarned),
    updatedAt: String(row.updated_at),
  };
}

export class ScoreRepository {
  constructor(private readonly db: Database) {}

  insert(submission: ScoreSubmission, now: Date): ScoreEntry {
    const createdAt = now.toISOString();
    const id = this.db.run(
      `INSERT INTO scores (player_id, era, score, bricks_broken, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        submission.playerId,
        submission.era,
        submission.score,
        submission.bricksBroken,
        submission.durationMs,
        createdAt,
      ],
    );
    return { ...submission, id, createdAt };
  }

  /** Best scores for an era, highest first. `won` is not stored: only winning runs matter for unlocks. */
  top(era: EraId, limit: number): Omit<ScoreEntry, 'won'>[] {
    return this.db
      .all(
        `SELECT id, player_id, era, score, bricks_broken, duration_ms, created_at
         FROM scores WHERE era = ? ORDER BY score DESC, duration_ms ASC LIMIT ?`,
        [era, limit],
      )
      .map((row) => ({
        id: Number(row.id),
        playerId: String(row.player_id),
        era: row.era as EraId,
        score: Number(row.score),
        bricksBroken: Number(row.bricks_broken),
        durationMs: Number(row.duration_ms),
        createdAt: String(row.created_at),
      }));
  }
}
