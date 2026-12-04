import { ERAS, type AskRequest, type AskResponse, type CopilotMeta } from "../../../shared/ai";
import { COMPONENT, FALLBACK_UNCERTAINTY, missionState } from "./fallbacks";
import { INNOVATIONS } from "./innovations";
import { AI_UNCERTAINTY, OPEN_UNCERTAINTY } from "./prompt";
import { retrieve } from "../rag/retriever";
import {
  guardGrounding, guardInput, guardOutput, guardUnsafe, hasSpecifics, smallTalk, verifyAnswer,
} from "../guardrails/guardrails";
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
 *   safety guard -> retrieve (RAG) -> generate (persona + mission state + facts
 *   + recent chat) -> output guard -> VERIFY (no invented years/numbers/names,
 *   repair names the right component) -> trace
 *
 * AI online: the model talks freely and in character; the verifier swaps out
 * any answer that invents specifics. AI off / failing: the strict scripted
 * floor (small talk, topic filter, refuse without a fact).
 */
const SMALL_TALK_NOTE = "Just saying hi — no AI needed for that.";
const BUSY_NOTE =
  "My AI brain is busy or offline right now, so this is my built-in script. Future eras are educated guesses.";
const CHAT_NOTE = "I'm an AI companion: I chat freely, and any fact I give is checked against my museum records.";
const GAME_STATE_AI_NOTE =
  "The machine's status comes from the game itself — I just put it in my own words.";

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
        : opts.note ?? (opts.usedAI ? AI_UNCERTAINTY : FALLBACK_UNCERTAINTY);
    return { id, answer, usedAI: opts.usedAI, source, calls: opts.calls, uncertainty };
  };

  // 1. SAFETY (hard block, always)
  const unsafe = guardUnsafe(req.question);
  if (!unsafe.allow) {
    log({ level: "info", component: "ai", message: `refused: ${unsafe.reason}` });
    return finish(unsafe.reply, "fallback", { usedAI: false, calls: 0, guard: unsafe.reason });
  }

  // 2. RETRIEVE from the local knowledge DB (may be empty: an open question)
  const docs = retrieve(req.question, req.era);
  const history = (req.history ?? []).slice(-6);
  const input = { question: req.question, era: req.era, intent, docs, context: req.context, history };

  // OFFLINE FLOOR: strict scripted brain (small talk, topic filter, refuse w/o fact).
  const offline = async (note?: string): Promise<AskResponse> => {
    log({ level: "info", component: "ai", message: `scripted floor answered (${intent})` });
    const chat = smallTalk(req.question, req.era);
    if (chat) return finish(chat, "fallback", { usedAI: false, calls: 0, note: note ?? SMALL_TALK_NOTE });
    const topic = guardInput(req.question, intent);
    if (!topic.allow) return finish(topic.reply, "fallback", { usedAI: false, calls: 0, guard: topic.reason });
    const g = guardGrounding(intent, docs, req.era);
    if (!g.allow) return finish(g.reply, "fallback", { usedAI: false, calls: 0, guard: g.reason, docs });
    const res = await scriptedEngine.generate(input);
    return finish(res.text.trim(), "fallback", { usedAI: false, calls: 0, engineId: "scripted", docs, note });
  };
  if (engine.id === "scripted") return offline();

  // 3. GENERATE (every intent; the model phrases game truth, it doesn't own it)
  let raw: string;
  try {
    raw = (await engine.generate(input)).text;
  } catch (err) {
    log({ level: "warn", component: "ai", message: "generation failed, scripted fallback", context: { error: String(err) } });
    return offline(BUSY_NOTE);
  }

  // 4. OUTPUT guard (concise) + 5. VERIFY (no invented specifics / game truth)
  const answer = guardOutput(raw);
  const mission = missionState(req.era);
  const known = [
    ...INNOVATIONS[req.era].map((i) => `${i.title} ${i.year} ${i.field} ${i.impact}`),
    ...docs.map((d) => d.text),
    mission.status, mission.nextStep, req.context ?? "", req.question,
    ...history.map((t) => t.text), ERAS.join(" "), "2046",
  ].join(" ");
  const onMuseumTopic = intent === "explain" && docs.length > 0;
  const verdict = verifyAnswer(answer, { intent, known, onMuseumTopic, component: COMPONENT[req.era] });
  if (!verdict.ok) {
    log({ level: "warn", component: "ai", message: `model answer rejected: ${verdict.reason}`, context: { answer } });
    const safe = intent === "explain" && docs.length === 0
      ? `Hmm, I'm not sure about the details of that one — it's not in my museum records. Want to hear what was new in ${req.era}?`
      : (await scriptedEngine.generate(input)).text.trim();
    return finish(safe, "fallback", { usedAI: false, calls: 1, flag: "ungrounded", engineId: engine.id, docs });
  }
  const note =
    intent !== "explain" ? GAME_STATE_AI_NOTE
    : !hasSpecifics(answer) ? CHAT_NOTE
    : docs.length === 0 ? OPEN_UNCERTAINTY
    : undefined;
  return finish(answer, "ai", { usedAI: true, calls: 1, engineId: engine.id, docs, note });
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
      "It chats freely, but any answer that invents a year, number or name not in our inventions database is replaced by a verified one.",
      "Machine status and repair steps come from the game itself; the AI only phrases them.",
      "Beyond the museum's records it may answer, but labels it as a best guess.",
      "Eras 2026 and 2036 are projections, not certainties.",
      "Falls back to scripted answers if the model is slow or unavailable; unsafe requests are always blocked.",
    ],
  };
}
