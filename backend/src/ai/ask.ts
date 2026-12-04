import type { AskRequest, AskResponse, CopilotMeta } from "../../../shared/ai";
import { FALLBACK_UNCERTAINTY } from "./fallbacks";
import { AI_UNCERTAINTY } from "./prompt";
import { retrieve } from "../rag/retriever";
import { guardGrounding, guardInput, guardOutput, isGrounded, smallTalk } from "../guardrails/guardrails";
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
 * Copilot pipeline (défi A):
 *   input guard -> retrieve (RAG) -> grounding guard -> route by intent ->
 *   generate -> output guard -> groundedness check -> trace
 *
 * Engine comes from env (Foundry Phi-4-mini / Ollama / scripted floor). Only
 * "explain" reaches the model; game-state intents stay deterministic.
 */
const SMALL_TALK_NOTE = "Just saying hi — no AI needed for that.";
const GAME_STATE_NOTE =
  "This comes straight from the mission's game state, not the AI — so it's always exact.";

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
    opts: {
      usedAI: boolean;
      calls: number;
      guard?: string; // refusal reason (input/grounding guards)
      flag?: string; // non-refusal guardrail event, e.g. "ungrounded"
      engineId?: string; // engine that actually generated
      docs?: { title: string; score: number }[];
      note?: string; // why a scripted answer was used on purpose (not an outage)
    },
  ): AskResponse => {
    trace({
      id,
      ts: new Date().toISOString(),
      era: req.era,
      intent,
      question: req.question,
      engine: opts.engineId ?? engine.id,
      source: opts.guard ? "refused" : source,
      guard: opts.guard ?? opts.flag,
      retrievedTitles: (opts.docs ?? []).map((d) => d.title),
      topScore: opts.docs?.[0]?.score ?? 0,
      latencyMs: Date.now() - started,
      answer,
    });
    const uncertainty = opts.guard
      ? "I stick to what I can verify about the museum — that's why I held back there."
      : opts.flag === "ungrounded"
        ? "I checked the AI's answer against my museum facts and gave you the verified version."
        : opts.usedAI
        ? AI_UNCERTAINTY
        : opts.note ?? FALLBACK_UNCERTAINTY;
    return { id, answer, usedAI: opts.usedAI, source, calls: opts.calls, uncertainty };
  };

  // 0. SMALL TALK (greetings / "who are you") -> friendly scripted reply
  const chat = smallTalk(req.question, req.era);
  if (chat) return finish(chat, "fallback", { usedAI: false, calls: 0, note: SMALL_TALK_NOTE });

  // 1. INPUT guard
  const inGuard = guardInput(req.question, intent);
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

  // 4. ROUTE: only open "explain" questions go to the model. Diagnose/repair/hint
  //    are GAME STATE — the deterministic brain owns them (the LLM would invent it).
  const gen = intent === "explain" ? engine : scriptedEngine;
  const input = { question: req.question, era: req.era, intent, docs, context: req.context };

  // 5. GENERATE + OUTPUT guard + 6. GROUNDEDNESS check
  try {
    const res = await gen.generate(input);
    const usedAI = gen.id !== "scripted";
    // Cap only MODEL output; authored scripted text is already concise.
    const answer = usedAI ? guardOutput(res.text) : res.text.trim();
    if (usedAI && !isGrounded(answer, docs)) {
      // The model drifted off the knowledge DB -> serve the verified answer.
      log({ level: "warn", component: "ai", message: "ungrounded model answer replaced", context: { answer } });
      const safe = await scriptedEngine.generate(input);
      return finish(safe.text.trim(), "fallback", {
        usedAI: false, calls: 1, flag: "ungrounded", engineId: gen.id, docs,
      });
    }
    if (!usedAI) log({ level: "info", component: "ai", message: `answered by scripted brain (${intent})` });
    // Scripted ON PURPOSE (game state) while the AI is online -> say so, not "offline".
    const note = !usedAI && engine.id !== "scripted" ? GAME_STATE_NOTE : undefined;
    return finish(answer, usedAI ? "ai" : "fallback", { usedAI, calls: usedAI ? 1 : 0, engineId: gen.id, docs, note });
  } catch (err) {
    log({ level: "warn", component: "ai", message: "generation failed, scripted fallback", context: { error: String(err) } });
    const res = await scriptedEngine.generate(input);
    return finish(res.text.trim(), "fallback", { usedAI: false, calls: 0, engineId: "scripted", docs });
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
