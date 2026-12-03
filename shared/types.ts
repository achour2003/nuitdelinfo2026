/**
 * Types shared by /frontend and /backend.
 * Import with a relative path, e.g. `import type { LogEntry } from '../../shared/types'`.
 * Types plus a few constants only: no logic. Game ids and limits live in ./catalog.
 */

import type { EraId } from './catalog';

export { ERA_IDS, type EraId } from './catalog';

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
  'backend.anticheat',
] as const;
/** The listed components, plus any `frontend.<zone>` the browser reports (frontend.3d, frontend.runtime…). */
export type LogComponent = (typeof LOG_COMPONENTS)[number] | `frontend.${string}`;

/** Header the frontend sends on every API call so its errors and the backend's can be joined. */
export const SESSION_HEADER = 'x-session-id';
/** Header naming the player (a random id the browser keeps in localStorage), for the anti-cheat referee. */
export const PLAYER_HEADER = 'x-player-id';
/** Header carrying the request id; the backend echoes it on every response. */
export const REQUEST_HEADER = 'x-request-id';

export interface LogEntry {
  id: number;
  /** ISO 8601, UTC, set by the server. */
  timestamp: string;
  level: LogLevel;
  component: LogComponent;
  message: string;
  /** Free-form diagnostic data: stack, url, SQL, era, breadcrumbs… Secrets are redacted. */
  context?: Record<string, unknown>;
  /** Groups identical errors into one issue. Only set for warn and error. */
  fingerprint?: string;
  /** The HTTP request that produced it, if any. */
  requestId?: string;
  /** The browser tab session, joins frontend and backend events. */
  sessionId?: string;
}

/** What a caller sends; the server adds id, timestamp and fingerprint. */
export interface NewLogEntry {
  level: LogLevel;
  component: LogComponent;
  message: string;
  context?: Record<string, unknown>;
  requestId?: string;
  sessionId?: string;
}

/** Query of `GET /logs`. All filters optional. */
export interface LogQuery {
  /** ISO date; only entries at or after it. */
  since?: string;
  /** ISO date; only entries before it. */
  until?: string;
  /** Shortcut for `since`: entries from the last N days. */
  days?: number;
  component?: LogComponent;
  level?: LogLevel;
  requestId?: string;
  sessionId?: string;
  fingerprint?: string;
  /** Text search in the message. */
  q?: string;
  /** Max entries returned, newest first. */
  limit?: number;
}

/** What the user did just before an error, recorded by the browser client. */
export interface Breadcrumb {
  /** ISO time on the client. */
  at: string;
  type: 'navigation' | 'click' | 'api' | 'game' | 'companion' | 'console';
  message: string;
  data?: Record<string, unknown>;
}

/** Body of `POST /logs/batch` (what the browser client sends). */
export interface ClientLogBatch {
  sessionId: string;
  entries: Array<NewLogEntry & { clientTime?: string; breadcrumbs?: Breadcrumb[] }>;
}

// ---------- Issues: identical errors grouped together ----------

export const ISSUE_STATUSES = ['open', 'acknowledged', 'resolved'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export type TeamMember = 'Abdelhamid' | 'Amine' | 'Oussama' | 'Achour';

/** Rule-based (not AI) explanation of a known error signature. */
export interface Diagnosis {
  ruleId: string;
  cause: string;
  action: string;
  owner: TeamMember;
  confidence: 'high' | 'medium' | 'low';
}

export interface Issue {
  fingerprint: string;
  component: LogComponent;
  level: LogLevel;
  title: string;
  firstSeen: string;
  lastSeen: string;
  count: number;
  /** Distinct browser sessions hit by it. */
  sessions: number;
  status: IssueStatus;
  /** It was resolved, then happened again. */
  regressed: boolean;
  note?: string;
  diagnosis: Diagnosis;
}

export interface IssueDetail extends Issue {
  /** Newest first. */
  occurrences: LogEntry[];
  /** Counts for the last 24 hours, oldest hour first. */
  hourly: number[];
}

export interface IssueUpdate {
  status?: IssueStatus;
  note?: string;
}

// ---------- Stats for the console ----------

export type HealthStatus = 'ok' | 'degraded' | 'down';

export interface ComponentHealth {
  component: LogComponent;
  status: HealthStatus;
  errorsLastHour: number;
  errorsLastDay: number;
  lastErrorAt?: string;
}

export interface StatsBucket {
  start: string;
  error: number;
  warn: number;
  info: number;
}

export interface LogStats {
  from: string;
  to: string;
  bucketMinutes: number;
  buckets: StatsBucket[];
  /** Bucket starts where errors are far above normal. */
  spikes: string[];
  components: ComponentHealth[];
  openIssues: number;
}

// ---------- Player runs and the anti-cheat referee ----------

/** The repair part earned in each era. */
export interface Component {
  id: string;
  era: EraId;
  name: string;
}

/**
 * Body of `POST /progress`: a snapshot of the frontend's local game state (GameContext).
 * The player id may come in the body or in the `x-player-id` header.
 */
export interface ProgressSnapshot {
  playerId?: string;
  currentEra: EraId;
  discovered: string[];
  componentsEarned: string[];
  aiEnabled?: boolean;
}

/** Body of `POST /score`: the end of a Casse-Temps round. */
export interface ScoreSubmission {
  playerId?: string;
  game: string;
  era: EraId;
  score: number;
  won: boolean;
  /** Optional: how long the round lasted, from launch to win or loss. */
  durationMs?: number;
}

export interface ScoreEntry {
  id: number;
  playerId: string;
  era: EraId;
  game: string;
  score: number;
  won: boolean;
  durationMs?: number;
  verdict: Verdict;
  createdAt: string;
}

/** ok: a move the game allows. suspicious: possible but unlikely, accepted and flagged. rejected: impossible, refused. */
export type Verdict = 'ok' | 'suspicious' | 'rejected';

export const MOVE_KINDS = ['start', 'resume', 'discover', 'earn', 'jump', 'finish', 'reset', 'rollback', 'score', 'settings', 'update'] as const;
export type MoveKind = (typeof MOVE_KINDS)[number];

/** One broken rule, with the evidence in plain words. */
export interface Finding {
  rule: string;
  verdict: Exclude<Verdict, 'ok'>;
  detail: string;
}

/** One step of a player's run, as the referee saw it. The trace of moves is the run's history. */
export interface Move {
  id: number;
  playerId: string;
  at: string;
  kind: MoveKind;
  era: EraId;
  /** The exhibit, component, era or score the move is about. */
  subject?: string;
  verdict: Verdict;
  findings: Finding[];
  requestId?: string;
  sessionId?: string;
}

/** clean: every move legal. suspicious: some moves flagged. blocked: impossible moves were refused. */
export type Trust = 'clean' | 'suspicious' | 'blocked';

export interface PlayerSummary {
  playerId: string;
  currentEra: EraId;
  discovered: string[];
  componentsEarned: string[];
  aiEnabled: boolean;
  finished: boolean;
  /** True when the referee saw this run start from zero, so every move was checked. */
  verified: boolean;
  firstSeen: string;
  lastSeen: string;
  moves: number;
  suspicious: number;
  rejected: number;
  trust: Trust;
}

export interface PlayerDetail extends PlayerSummary {
  trace: Move[];
}

/** Answer of `POST /progress` and `POST /score`. */
export interface RefereeVerdict {
  verdict: Verdict;
  findings: Finding[];
  player: PlayerSummary;
  entry?: ScoreEntry;
}
