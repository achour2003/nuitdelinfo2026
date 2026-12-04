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
 * Small models ramble; we enforce AT MOST 2 sentences + a hard length cap.
 */
export function guardOutput(answer: string): string {
  const clean = answer.replace(/\s+/g, " ").trim();
  const sentences = (clean.match(/[^.!?]+[.!?]+/g) ?? [clean]).map((s) => s.trim());
  const kept: string[] = [];
  for (const s of sentences) {
    // Stop at list scaffolding the guard would otherwise cut mid-way:
    // a bare "1." item, or a lead-in ending with "…: 1." / ":".
    if (/^\d+\.$/.test(s) || /:\s*\d*\.?$/.test(s)) break;
    kept.push(s);
    if (kept.length === 2) break;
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
