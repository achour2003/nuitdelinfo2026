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

/** Header the frontend sends on every API call so its errors and the backend's can be joined. */
export const SESSION_HEADER = 'x-session-id';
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
