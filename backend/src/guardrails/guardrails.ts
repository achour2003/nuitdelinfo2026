import type { AskIntent, Era } from "../../../shared/ai";
import { tokenize, type RetrievedDoc } from "../rag/retriever";

/**
 * Guardrails — the safety + anti-hallucination layer, applied around generation.
 *
 * INPUT guard: block unsafe / clearly off-topic questions before we generate.
 * GROUNDING guard: for "explain", require retrieved context; refuse otherwise.
 * OUTPUT guard: strip anything that contradicts the "no invented specifics" rule.
 */

export type GuardVerdict =
  | { allow: true }
  | { allow: false; reason: string; reply: string };

// Light safety list — this is a kids' educational museum.
const UNSAFE = [/\bkill\b/i, /\bweapon\b/i, /\bhack\b/i, /\bsuicide\b/i, /\bdrugs?\b/i];

// Signals the question is nothing to do with the museum / time-travel mission.
const ON_TOPIC = [
  /innovation|invention|technolog|science|history|future|year|20\d\d/i,
  /machine|prototype|repair|component|era|museum|robot|companion/i,
  /\bai\b|energy|medicine|transport|communication|internet|vaccine|solar|rocket/i,
  /fusion|power|fossil|fuel|battery|climate|space|car|phone|computer/i,
];

const GREETING = /^\s*(hi+|hey+|hello|yo+|hiya|howdy|sup|wa?s+u?p|wss?p|what'?s up|how are (you|u)|good (morning|evening|afternoon)|bonjour|salut|coucou)\b/i;
const THANKS = /^\s*(thanks|thank you|thx|merci|ok(ay)?|cool|nice|great)\b/i;
const WHO = /\b(who|what) are (you|u)\b|\byour name\b|\bhelp me\b|^\s*help\b/i;

/** Short message (≤ 5 words) with no museum topic in it = pure small talk. */
const isChitChat = (q: string, re: RegExp) =>
  re.test(q) && q.trim().split(/\s+/).length <= 5 && !ON_TOPIC.some((t) => t.test(q));

/**
 * Small talk (greetings, thanks, "who are you", "help") gets a friendly
 * in-character reply instead of an off-topic refusal. A greeting followed by a
 * real question ("hey, what was invented in 2016?") is NOT small talk — it goes
 * through the normal pipeline. Returns null when it isn't small talk.
 */
export function smallTalk(question: string, era: Era): string | null {
  if (isChitChat(question, THANKS))
    return "Anytime! Ask me about this era's inventions, or how to get the next component.";
  if (isChitChat(question, GREETING))
    return `Hey! I'm your companion robot — we're stuck in ${era}. Ask me what was invented here, what's wrong with the machine, or how to fix it.`;
  if (WHO.test(question))
    return `I'm the companion robot travelling with you. I know this museum's innovations and the state of our time machine — ask me about ${era}, or how to repair the prototype.`;
  return null;
}

/**
 * INPUT guard: run before generation. Unsafe is always blocked; the topic
 * filter only applies to open "explain" questions — diagnose/repair/hint are
 * on-topic by construction (the player picked a mission action).
 */
export function guardInput(question: string, intent: AskIntent = "explain"): GuardVerdict {
  if (UNSAFE.some((re) => re.test(question))) {
    return {
      allow: false,
      reason: "unsafe",
      reply:
        "That's not something I can help with. Let's stay on our mission — ask me about the era's inventions or how to repair the time machine.",
    };
  }
  if (intent === "explain" && !ON_TOPIC.some((re) => re.test(question))) {
    return {
      allow: false,
      reason: "off_topic",
      reply:
        "I only know about this museum and our time-travel mission. Try asking what was invented in this era, or how to fix the prototype.",
    };
  }
  return { allow: true };
}

/**
 * GROUNDING guard: for explain-intent we must have retrieved context, or we
 * refuse rather than hallucinate. Diagnose/repair/hint are scripted-safe.
 */
export function guardGrounding(
  intent: AskIntent,
  docs: RetrievedDoc[],
  era: Era,
): GuardVerdict {
  if (intent === "explain" && docs.length === 0) {
    return {
      allow: false,
      reason: "no_context",
      reply: `I don't have a reliable fact about that for ${era}. I'd rather not guess — try asking about this era's AI, energy, medicine, or transport.`,
    };
  }
  return { allow: true };
}

/**
 * OUTPUT guard: keep the companion concise regardless of model verbosity.
 * Small models ramble; we keep AT MOST `maxSentences` sentences + a length cap,
 * and strip chat-transcript artefacts (speaker tags, an invented player line).
 */
export function guardOutput(answer: string, maxSentences = 3): string {
  const clean = answer
    .split(/\n\s*PLAYER\s*:/i)[0]
    .replace(/^\s*(YOU|COMPANION|ROBOT)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = (clean.match(/[^.!?]+[.!?]+/g) ?? [clean]).map((s) => s.trim());
  const kept: string[] = [];
  for (const s of sentences) {
    // Stop at list scaffolding the guard would otherwise cut mid-way:
    // a bare "1." item, or a lead-in ending with "…: 1." / ":".
    if (/^\d+\.$/.test(s) || /:\s*\d*\.?$/.test(s)) break;
    kept.push(s);
    if (kept.length === maxSentences) break;
  }
  let out = kept.length ? kept.join(" ") : clean;
  if (out.length > 400) out = out.slice(0, 397) + "…";
  return out;
}

/**
 * GROUNDEDNESS check (post-generation anti-hallucination): a model answer must
 * share at least `min` content words with one of the retrieved facts. If not,
 * the model wandered off the knowledge DB (e.g. invented a product/date) and
 * the caller replaces it with the grounded scripted answer.
 */
export function isGrounded(answer: string, docs: RetrievedDoc[], min = 2): boolean {
  const ans = new Set(tokenize(answer));
  return docs.some((d) => {
    const overlap = new Set(tokenize(d.text).filter((t) => ans.has(t)));
    return overlap.size >= min;
  });
}

/** Hard safety block — online and offline, every intent (no topic filter). */
export function guardUnsafe(question: string): GuardVerdict {
  return guardInput(question, "repair");
}

export type Verdict = { ok: true } | { ok: false; reason: string };

/** Does the answer assert checkable specifics (numbers, names)? Chit-chat doesn't. */
export function hasSpecifics(answer: string): boolean {
  return /\d/.test(answer) || properNouns(answer).length > 0;
}

// Capitalised words that are fine mid-sentence (glue, the game itself).
const NAME_OK = new Set([
  "i", "i'm", "i've", "i'll", "i'd", "ai", "ok", "okay", "museum", "time", "hey", "hi", "hello",
  "wow", "yes", "no", "let's", "great", "oh", "well", "sure", "imagine", "player", "robot",
]);

/** Capitalised words that are not the first word of a sentence/clause. */
function properNouns(answer: string): string[] {
  const out: string[] = [];
  for (const part of answer.split(/(?<=[.!?])\s+|[:;—–"“”]\s*/)) {
    for (const w of part.trim().split(/\s+/).slice(1)) {
      const m = w.match(/^([A-Z][A-Za-z']+)/);
      if (m && !NAME_OK.has(m[1].toLowerCase())) out.push(m[1]);
    }
  }
  return out;
}

/**
 * VERIFIER (post-generation anti-hallucination). The model may chat freely, but
 * may not invent specifics. Rejects an answer that:
 *  - states a year or percentage found nowhere in what it was given;
 *  - on a museum topic, names a person/product/place found nowhere in what it
 *    was given (the "Apple Watch Series 3, April 2016" hallucination class);
 *  - for repair, does not name the component the game actually needs.
 * `known` = everything the model was shown: facts, mission state, question, chat.
 */
export function verifyAnswer(
  answer: string,
  ctx: { intent: AskIntent; known: string; onMuseumTopic: boolean; component: string },
): Verdict {
  const known = ctx.known.toLowerCase();
  const years = answer.match(/\b(1[5-9]|2[01])\d\d\b/g) ?? [];
  if (years.some((y) => !known.includes(y))) return { ok: false, reason: "invented_year" };
  const pcts = answer.match(/\d+(\.\d+)?\s?%/g) ?? [];
  if (pcts.some((p) => !known.includes(p.replace(/\s/g, "")))) return { ok: false, reason: "invented_number" };
  if (ctx.onMuseumTopic && properNouns(answer).some((n) => !known.includes(n.toLowerCase())))
    return { ok: false, reason: "invented_name" };
  if (ctx.intent === "repair") {
    const re = new RegExp(ctx.component.replace("stabiliser", "stabili[sz]er"), "i");
    if (!re.test(answer)) return { ok: false, reason: "wrong_repair_step" };
  }
  return { ok: true };
}
