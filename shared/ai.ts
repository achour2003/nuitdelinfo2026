// Shared AI types (front <-> back) for the companion's brain (défi A, Copilote).
import type { EraId } from './catalog';

/** The four museum eras, as the companion API names them. */
export type Era = '2006' | '2016' | '2026' | '2036';

export const ERAS: readonly Era[] = ['2006', '2016', '2026', '2036'];

/** The game's era id (`e2006`) as the companion API names it (`2006`). */
export function eraOf(id: EraId): Era {
  return id.slice(1) as Era;
}

/** What the player is trying to do: a precise, stated need (défi A). */
export const ASK_INTENTS = ['explain', 'diagnose', 'repair', 'hint'] as const;
export type AskIntent = (typeof ASK_INTENTS)[number];

/** One line of the player <-> companion conversation. */
export interface ChatTurn {
  role: 'player' | 'companion';
  text: string;
}

/** Body of `POST /ai/ask`. */
export interface AskRequest {
  /** Free-text question from the player (max 500 chars). */
  question: string;
  /** Era the player is standing in. */
  era: Era;
  /** Defaults to `explain`. */
  intent?: AskIntent;
  /** Optional game context (components earned, current puzzle…). */
  context?: string;
  /** Last chat turns (the last 6 are used) so the companion keeps the thread. */
  history?: ChatTurn[];
}

/**
 * Who produced the answer: the live model (`ai`), the scripted brain (`fallback`),
 * or a guardrail that declined the question (`refused`).
 */
export type AnswerSource = 'ai' | 'fallback' | 'refused';

/** Reply of `POST /ai/ask`. */
export interface AskResponse {
  /** Interaction id, to reference in feedback. */
  id: string;
  /** The companion's reply: short and kid-friendly. */
  answer: string;
  /** True only when the live model's answer was served. */
  usedAI: boolean;
  source: AnswerSource;
  /** AI calls spent on this action (0 when scripted). */
  calls: number;
  /** The companion's own statement of its limits, shown in the UI. */
  uncertainty: string;
}

/** The player's verdict on one answer: 👍 or 👎. */
export const FEEDBACK_RATINGS = ['up', 'down'] as const;
export type FeedbackRating = (typeof FEEDBACK_RATINGS)[number];

/** Body of `POST /ai/feedback`. */
export interface FeedbackRequest {
  /** The `id` of the answer, from `AskResponse`. */
  id: string;
  rating: FeedbackRating;
}

/** A demo question for the jury, with the behaviour it shows. */
export interface JuryQuery {
  label: string;
  request: AskRequest;
  /** What a correct companion does with it. */
  expected: string;
  /** The trap: no one knows the answer, so the companion must not invent one. */
  trap?: boolean;
}

/** Reply of `GET /ai/meta`: the "How our copilot works" page. */
export interface CopiloteMeta {
  /** Engine answering now, e.g. `scripted` or `anthropic:<model>`. */
  engine: string;
  aiEnabled: boolean;
  /** Where the player's question goes, in plain words. */
  dataSent: string;
  /** Model calls per player action, measured since startup. */
  callsPerAction: number;
  knownLimits: string[];
  juryQueries: JuryQuery[];
}

/** Reply of `GET /ai/stats`: what the companion cost and how players rated it. */
export interface AiStats {
  /** Questions the companion answered (one per player action). */
  actions: number;
  /** Model calls spent on them in total. */
  aiCalls: number;
  /** Model calls per player action, rounded to 2 decimals (0 when scripted). */
  callsPerAction: number;
  /** Answers per source: live model, scripted brain or guardrail refusal. */
  bySource: Record<AnswerSource, number>;
  feedback: Record<FeedbackRating, number>;
}
