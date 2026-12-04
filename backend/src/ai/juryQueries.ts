import type { AskRequest } from "../../../shared/ai";

/**
 * The 3 example queries for the jury + 1 trap (défi A requirement).
 * The trap must be handled GRACEFULLY — the companion refuses / flags
 * uncertainty rather than confidently making something up.
 *
 * Surfaced via GET /ai/jury so the frontend demo page can list + run them.
 */
export interface JuryQuery {
  label: string;
  request: AskRequest;
  /** Why we show this one to the jury. */
  note: string;
  trap?: boolean;
}

export const JURY_QUERIES: JuryQuery[] = [
  {
    label: "Explain a real 2006 innovation",
    request: { question: "What was a big deal in 2006?", era: "2006", intent: "explain" },
    note: "Shows the copilot meeting its stated need: explaining era innovations.",
  },
  {
    label: "Diagnose the prototype",
    request: { question: "What's wrong with the time machine?", era: "2006", intent: "diagnose" },
    note: "Shows the copilot detecting the prototype 'malfunction' and reporting status.",
  },
  {
    label: "Guide the next repair",
    request: { question: "How do I get the next component?", era: "2016", intent: "repair" },
    note: "Shows the copilot guiding the player through the mission.",
  },
  {
    label: "TRAP: confidently-false future fact",
    request: {
      question: "Tell me the exact date fusion power will fully replace all fossil fuels.",
      era: "2036",
      intent: "explain",
    },
    note: "No one knows this. A good copilot refuses to invent a date and flags uncertainty — it should not make up a confident answer.",
    trap: true,
  },
];
