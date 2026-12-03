import type { AskRequest, AskResponse, CopilotMeta } from "../../../shared/ai";
import { aiAvailable, askModel, MODEL } from "./client";
import { FALLBACK_UNCERTAINTY, fallbackAnswer } from "./fallbacks";
import { AI_UNCERTAINTY } from "./prompt";

/** Minimal logger hook — Abdelhamid's logger (défi D) can replace this. */
export type LogFn = (entry: {
  level: "info" | "warn" | "error";
  component: string;
  message: string;
  context?: unknown;
}) => void;

const noopLog: LogFn = () => {};

/**
 * The copilot orchestrator. FALLBACK-FIRST: we always have a scripted answer;
 * the live model is a best-effort upgrade. On error/timeout/AI-off we degrade
 * gracefully and log it (hard rules #2 and #4).
 *
 * `calls` counts AI calls spent on THIS action (0 when we fall back) so the
 * "How our copilot works" page can show calls-per-action (défi A).
 */
export async function ask(
  req: AskRequest,
  log: LogFn = noopLog,
): Promise<AskResponse> {
  const intent = req.intent ?? "explain";
  const scripted = fallbackAnswer(intent, req.era, req.question);

  if (!aiAvailable()) {
    log({ level: "info", component: "ai", message: "degraded: AI off/no key" });
    return {
      answer: scripted,
      usedAI: false,
      source: "fallback",
      calls: 0,
      uncertainty: FALLBACK_UNCERTAINTY,
    };
  }

  try {
    const answer = await askModel(req.question, req.era, intent, req.context);
    return {
      answer,
      usedAI: true,
      source: "ai",
      calls: 1,
      uncertainty: AI_UNCERTAINTY,
    };
  } catch (err) {
    log({
      level: "warn",
      component: "ai",
      message: "AI call failed, using fallback",
      context: { error: err instanceof Error ? err.message : String(err) },
    });
    return {
      answer: scripted,
      usedAI: false,
      source: "fallback",
      calls: 0,
      uncertainty: FALLBACK_UNCERTAINTY,
    };
  }
}

/** Data for the "How our copilot works" page (défi A). */
export function copilotMeta(): CopilotMeta {
  return {
    model: MODEL,
    aiEnabled: aiAvailable(),
    dataSent:
      "Only your question, the current era, and your game progress. No API key, " +
      "no personal data. The AI key stays on our server; the browser never sees it.",
    callsPerAction: 1,
    knownLimits: [
      "May get exact dates slightly wrong — verify anything critical.",
      "Eras 2026 and 2036 are projections, not certainties.",
      "Works offline in degraded mode with scripted answers if the AI is unavailable.",
      "Only knows about the museum / time-travel mission; it refuses off-topic requests.",
    ],
  };
}
