import type { AskIntent, Era } from "../../../shared/ai";
import type { RetrievedDoc } from "../rag/retriever";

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
  /ai|energy|medicine|transport|communication|internet|vaccine|solar|rocket/i,
  /fusion|power|fossil|fuel|battery|climate|space|car|phone|computer/i,
];

/** INPUT guard: run before generation. */
export function guardInput(question: string): GuardVerdict {
  if (UNSAFE.some((re) => re.test(question))) {
    return {
      allow: false,
      reason: "unsafe",
      reply:
        "That's not something I can help with. Let's stay on our mission — ask me about the era's inventions or how to repair the time machine.",
    };
  }
  if (!ON_TOPIC.some((re) => re.test(question))) {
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
  const sentences = clean.match(/[^.!?]+[.!?]+/g);
  let out = sentences ? sentences.slice(0, 2).map((s) => s.trim()).join(" ") : clean;
  if (out.length > 400) out = out.slice(0, 397) + "…";
  return out;
}
