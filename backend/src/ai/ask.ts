import type { AskRequest, AskResponse, CopilotMeta } from "../../../shared/ai";
import { FALLBACK_UNCERTAINTY } from "./fallbacks";
import { AI_UNCERTAINTY } from "./prompt";
import { retrieve } from "../rag/retriever";
import { guardGrounding, guardInput, guardOutput } from "../guardrails/guardrails";
import { scriptedEngine } from "../engine/scripted";
import { selectEngine } from "../engine";
import type { AiEngine } from "../engine/types";
import { trace } from "../obs/trace";

/** Logger hook — Abdelhamid's défi-D logger can replace this. */
export type LogFn = (entry: {
  level: "info" | "warn" | "error";
  component: string;
  message: string;
  context?: unknown;
}) => void;

const noopLog: LogFn = () => {};

/**
 * Copilot pipeline (défi A), 100% local:
 *   retrieve (RAG) -> input guard -> grounding guard -> generate -> output guard -> trace
 *
 * Default engine is `scripted` (always-available floor). The production backbone
 * is WebLLM in the browser, which runs this SAME retrieve+guard logic client-side.
 */
export async function ask(
  req: AskRequest,
  log: LogFn = noopLog,
  engine: AiEngine = selectEngine(),
): Promise<AskResponse> {
  const started = Date.now();
  const intent = req.intent ?? "explain";
  const id = crypto.randomUUID();

  const finish = (
    answer: string,
    source: "ai" | "fallback",
    opts: { usedAI: boolean; calls: number; guard?: string; docs?: { title: string; score: number }[] },
  ): AskResponse => {
    trace({
      id,
      ts: new Date().toISOString(),
      era: req.era,
      intent,
      question: req.question,
      engine: engine.id,
      source: opts.guard ? "refused" : source,
      guard: opts.guard,
      retrievedTitles: (opts.docs ?? []).map((d) => d.title),
      topScore: opts.docs?.[0]?.score ?? 0,
      latencyMs: Date.now() - started,
      answer,
    });
    const uncertainty = opts.guard
      ? "I stick to what I can verify about the museum — that's why I held back there."
      : opts.usedAI
        ? AI_UNCERTAINTY
        : FALLBACK_UNCERTAINTY;
    return { id, answer, usedAI: opts.usedAI, source, calls: opts.calls, uncertainty };
  };

  // 1. INPUT guard
  const inGuard = guardInput(req.question);
  if (!inGuard.allow) {
    log({ level: "info", component: "ai", message: `refused: ${inGuard.reason}` });
    return finish(inGuard.reply, "fallback", { usedAI: false, calls: 0, guard: inGuard.reason });
  }

  // 2. RETRIEVE from the local knowledge DB
  const docs = retrieve(req.question, req.era);

  // 3. GROUNDING guard (refuse rather than hallucinate)
  const gGuard = guardGrounding(intent, docs, req.era);
  if (!gGuard.allow) {
    log({ level: "info", component: "ai", message: `refused: ${gGuard.reason}` });
    return finish(gGuard.reply, "fallback", { usedAI: false, calls: 0, guard: gGuard.reason, docs });
  }

  // 4. GENERATE (grounded) + 5. OUTPUT guard
  try {
    const res = await engine.generate({ question: req.question, era: req.era, intent, docs, context: req.context });
    const answer = guardOutput(res.text);
    const usedAI = engine.id !== "scripted";
    return finish(answer, usedAI ? "ai" : "fallback", { usedAI, calls: usedAI ? 1 : 0, docs });
  } catch (err) {
    log({ level: "warn", component: "ai", message: "generation failed, scripted fallback", context: { error: String(err) } });
    const res = await scriptedEngine.generate({ question: req.question, era: req.era, intent, docs, context: req.context });
    return finish(guardOutput(res.text), "fallback", { usedAI: false, calls: 0, docs });
  }
}

/**
 * Data for the "How our copilot works" page (défi A). TRUTHFUL about where data
 * goes — it reflects the actually-selected engine (hosted vs local vs scripted).
 */
export function copilotMeta(): CopilotMeta {
  const engine = selectEngine();
  const id = engine.id;
  const isAI = id !== "scripted";

  let dataSent: string;
  if (id.startsWith("foundry")) {
    dataSent =
      "Your question, the current era, and your game progress go to our backend, " +
      "which calls our hosted open-weight model (Microsoft Foundry / Azure, EU). " +
      "No API key in the browser; no personal data; no account needed.";
  } else if (id.startsWith("ollama")) {
    dataSent =
      "Your question, era, and progress go to our own self-hosted model (EU server). " +
      "No third-party LLM, no API key in the browser, no personal data.";
  } else {
    dataSent =
      "Everything stays on-device: your question, era, and progress. " +
      "No cloud, no API key, no personal data leaves the app.";
  }

  return {
    model: isAI ? id : "local scripted + RAG (offline floor)",
    aiEnabled: isAI,
    dataSent,
    callsPerAction: isAI ? 1 : 0,
    knownLimits: [
      "Answers are grounded in our inventions database; it refuses when it has no reliable fact.",
      "Eras 2026 and 2036 are projections, not certainties.",
      "Falls back to scripted answers if the model is slow or unavailable.",
      "Only knows the museum / time-travel mission; it refuses off-topic or unsafe requests.",
    ],
  };
}
