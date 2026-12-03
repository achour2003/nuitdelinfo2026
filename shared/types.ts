/**
 * Types shared by /frontend and /backend.
 * Import with a relative path, e.g. `import type { LogEntry } from '../../shared/types'`.
 * Types plus a few constants only: no logic, no imports.
 */

// ---------- Eras ----------

/** Each era is named by its start year; the game ends on return to 2046. */
export const ERA_IDS = ['2006', '2016', '2026', '2036'] as const;
export type EraId = (typeof ERA_IDS)[number];

// ---------- Logging (défi D: Un café, deux sucres) ----------

export const LOG_LEVELS = ['error', 'warn', 'info'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Where the event happened. Keep this list short so the admin can filter by it. */
export const LOG_COMPONENTS = [
  'frontend',
  'frontend.scene',
  'frontend.companion',
  'frontend.minigame',
  'backend.http',
  'backend.db',
  'backend.ai',
  'backend.progress',
  'backend.score',
] as const;
export type LogComponent = (typeof LOG_COMPONENTS)[number];

export interface LogEntry {
  id: number;
  /** ISO 8601, UTC. */
  timestamp: string;
  level: LogLevel;
  component: LogComponent;
  message: string;
  /** Free-form diagnostic data: stack, url, request id, SQL, era… */
  context?: Record<string, unknown>;
}

/** Body of `POST /logs` (the server sets id and timestamp). */
export type NewLogEntry = Omit<LogEntry, 'id' | 'timestamp'>;

/** Query of `GET /logs`. All filters optional. */
export interface LogQuery {
  /** ISO date; only entries at or after it. */
  since?: string;
  /** Shortcut for `since`: entries from the last N days. */
  days?: number;
  component?: LogComponent;
  level?: LogLevel;
  /** Max entries returned, newest first. */
  limit?: number;
}

// ---------- Game model ----------

export const INNOVATION_FIELDS = [
  'medicine',
  'environment',
  'ai',
  'communication',
  'energy',
  'transport',
] as const;
export type InnovationField = (typeof INNOVATION_FIELDS)[number];

export interface QuizQuestion {
  question: string;
  choices: string[];
  /** Index into `choices`. */
  answerIndex: number;
}

export interface Innovation {
  id: string;
  era: EraId;
  field: InnovationField;
  title: string;
  year: number;
  impact: string;
  /** True for the imagined eras (2026+), so the companion can say so. */
  speculative: boolean;
  quiz: QuizQuestion;
}

/** The repair part earned in each era. */
export interface Component {
  id: string;
  era: EraId;
  name: string;
}

export interface Progress {
  playerId: string;
  currentEra: EraId;
  componentsEarned: string[];
  aiEnabled: boolean;
  /** True once every component is earned: the 2046 ending. */
  finished: boolean;
  updatedAt: string;
}

/** Body of `POST /progress`. */
export type ProgressUpdate = Partial<Pick<Progress, 'currentEra' | 'componentsEarned' | 'aiEnabled'>>;

// ---------- Casse-site score ----------

export interface ScoreSubmission {
  playerId: string;
  era: EraId;
  score: number;
  bricksBroken: number;
  durationMs: number;
  /** True when the player cleared the round: unlocks the era's component. */
  won: boolean;
}

export interface ScoreEntry extends ScoreSubmission {
  id: number;
  createdAt: string;
}

export interface ScoreResult {
  entry: ScoreEntry;
  /** Set when this score unlocks the era's component for the first time. */
  componentUnlocked?: string;
  progress: Progress;
}
