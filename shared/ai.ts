// Shared AI types (front <-> back). Défi A — Copilote.
// NOTE: Oussama owns this file. Abdelhamid's shared/index.ts can re-export it.

/** The four museum eras. The player never moves; the room transforms. */
export type Era = "2006" | "2016" | "2026" | "2036";

export const ERAS: Era[] = ["2006", "2016", "2026", "2036"];

/** What the companion can be asked to do — a *precise, stated need* (défi A). */
export type AskIntent =
  | "explain" // explain an innovation of the era
  | "diagnose" // diagnose the time-prototype malfunction
  | "repair" // guide the next repair step
  | "hint"; // a gentle puzzle hint

export interface AskRequest {
  /** Free-text question from the player. */
  question: string;
  /** Current era the player is standing in. */
  era: Era;
  /** What the player is trying to do. Defaults to "explain". */
  intent?: AskIntent;
  /** Optional game context (components earned, current puzzle, etc.). */
  context?: string;
  /** Optional last chat turns (max 6 used) so the companion keeps the thread. */
  history?: ChatTurn[];
}

/** One line of the player <-> companion conversation. */
export interface ChatTurn {
  role: "player" | "companion";
  text: string;
}

/** Where an answer came from — the jury can verify degraded mode with this. */
export type AnswerSource = "ai" | "fallback";

export interface AskResponse {
  /** Unique id for this interaction — reference it when sending feedback. */
  id: string;
  /** The companion's reply, already short + kid-friendly. */
  answer: string;
  /** True only when the live model produced this answer. */
  usedAI: boolean;
  /** How the answer was produced (ai | fallback). */
  source: AnswerSource;
  /** Number of AI calls spent on THIS action (0 for fallback). Transparency. */
  calls: number;
  /** The companion's own statement of uncertainty/limits, surfaced in-UI. */
  uncertainty: string;
}

/** Player feedback on a companion answer — fuels MLOps refinement. */
export interface Feedback {
  /** The AskResponse.id this feedback is about. */
  interactionId: string;
  rating: "up" | "down";
  note?: string;
}

/** Data for the "How our copilot works" page (défi A requirement). */
export interface CopilotMeta {
  model: string;
  aiEnabled: boolean;
  /** Plain-language description of what data leaves the browser. */
  dataSent: string;
  /** Typical AI calls per player action. */
  callsPerAction: number;
  knownLimits: string[];
}
