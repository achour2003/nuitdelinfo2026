import type { AskIntent, Era } from '../../../shared/ai';
import type { RetrievedDoc } from '../engine/types';

/**
 * Guardrails around generation: safety and topic before, length and
 * anti-hallucination after. The companion may chat freely; it may not invent.
 */

export type GuardVerdict = { allow: true } | { allow: false; reason: string; reply: string };

// Light safety list: this is a kids' educational museum.
const UNSAFE = [/\bkill\b/i, /\bweapon\b/i, /\bhack\b/i, /\bsuicide\b/i, /\bdrugs?\b/i];

// Signals that the question is about the museum or the time-travel mission.
const ON_TOPIC = [
  /innovation|invention|technolog|science|history|histoire|future|futur|year|ann[ée]e|20\d\d/i,
  /comment|pourquoi|marche|fonctionne|cr[ée]{1,2}|invent|d[ée]couv/i,
  /machine|prototype|repair|r[ée]par|component|composant|era|[ée]poque|salle|museum|mus[ée]e|robot|companion/i,
  /\bai\b|\bia\b|energy|[ée]nergie|medicine|m[ée]decine|transport|communication|internet|vaccin|solar|solaire|rocket|fus[ée]e/i,
  /fusion|power|fossil|fuel|battery|batterie|climate|climat|space|espace|car|voiture|phone|t[ée]l[ée]phone|computer|ordinateur/i,
];

const GREETING =
  /^\s*(hi+|hey+|hello|yo+|hiya|howdy|sup|wa?s+u?p|wss?p|what'?s up|how are (you|u)|good (morning|evening|afternoon)|bonjour|salut|coucou)\b/i;
const THANKS = /^\s*(thanks|thank you|thx|merci|ok(ay)?|cool|nice|great)\b/i;
const WHO = /\b(who|what) are (you|u)\b|\byour name\b|\bhelp me\b|^\s*help\b/i;

/** A short message (5 words or fewer) with no museum topic in it. */
const isChitChat = (q: string, re: RegExp) =>
  re.test(q) && q.trim().split(/\s+/).length <= 5 && !ON_TOPIC.some((t) => t.test(q));

/**
 * Small talk (greetings, thanks, "who are you", "help") gets a friendly in-character
 * reply instead of a refusal. A greeting followed by a real question is not small
 * talk. Returns null when it isn't small talk.
 */
export function smallTalk(question: string, era: Era): string | null {
  if (isChitChat(question, THANKS)) return 'Avec plaisir ! Demande-moi comment est née une invention de la salle, ou comment récupérer le prochain composant.';
  if (isChitChat(question, GREETING))
    return `Salut ! Moi c'est Tiko : on est coincés en ${era}. Demande-moi comment marche une invention, ce qui cloche avec la machine, ou comment la réparer.`;
  if (WHO.test(question))
    return `Je suis Tiko, le robot qui voyage avec toi. Je connais les inventions du musée et l'état de notre machine : demande-moi ce qui est né en ${era}, ou comment réparer le prototype.`;
  return null;
}

/**
 * Input guard. Unsafe is always blocked; the topic filter only applies to open
 * `explain` questions (diagnose, repair and hint are on-topic by construction).
 */
export function guardInput(question: string, intent: AskIntent = 'explain'): GuardVerdict {
  if (UNSAFE.some((re) => re.test(question))) {
    return {
      allow: false,
      reason: 'unsafe',
      reply: 'Je ne peux pas t’aider avec ça. Restons sur notre mission : demande-moi une invention de la salle ou comment réparer la machine.',
    };
  }
  if (intent === 'explain' && !ON_TOPIC.some((re) => re.test(question))) {
    return {
      allow: false,
      reason: 'off_topic',
      reply: 'Je suis guide du Musée du Temps : je ne parle que des inventions et de notre machine à réparer. Demande-moi comment est née une invention de la salle !',
    };
  }
  return { allow: true };
}

/** Hard safety block, for every intent, with or without the AI. */
export function guardUnsafe(question: string): GuardVerdict {
  return guardInput(question, 'repair');
}

/** Grounding guard: an `explain` answer needs a retrieved fact, or the companion declines. */
export function guardGrounding(intent: AskIntent, docs: RetrievedDoc[], era: Era): GuardVerdict {
  if (intent === 'explain' && docs.length === 0) {
    return {
      allow: false,
      reason: 'no_context',
      reply: `Je n'ai pas de fait fiable là-dessus pour ${era}, et je préfère ne pas deviner. Demande-moi plutôt une invention de cette salle.`,
    };
  }
  return { allow: true };
}

/**
 * Output guard: at most `maxSentences` sentences and 400 characters, without
 * chat-transcript artefacts (speaker tags, an invented player line).
 */
export function guardOutput(answer: string, maxSentences = 3): string {
  const clean = answer
    .split(/\n\s*PLAYER\s*:/i)[0]
    .replace(/^\s*(YOU|COMPANION|ROBOT)\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = (clean.match(/[^.!?]+[.!?]+/g) ?? [clean]).map((s) => s.trim());
  const kept: string[] = [];
  for (const s of sentences) {
    // Stop at list scaffolding the cap would cut mid-way: a bare "1." or a lead-in ending with ":".
    if (/^\d+\.$/.test(s) || /:\s*\d*\.?$/.test(s)) break;
    kept.push(s);
    if (kept.length === maxSentences) break;
  }
  const out = kept.length ? kept.join(' ') : clean;
  return out.length > 400 ? `${out.slice(0, 397)}…` : out;
}

// Capitalised words that are fine mid-sentence (glue words, the game itself).
const NAME_OK = new Set([
  'i', "i'm", "i've", "i'll", "i'd", 'ai', 'ok', 'okay', 'museum', 'time', 'hey', 'hi', 'hello',
  'wow', 'yes', 'no', "let's", 'great', 'oh', 'well', 'sure', 'imagine', 'player', 'robot',
  // The game's own names, in French.
  'tiko', 'musée', 'temps', 'salut', 'bravo', 'oui', 'non',
]);

/** Capitalised words that do not start a sentence or clause. */
function properNouns(answer: string): string[] {
  const out: string[] = [];
  for (const part of answer.split(/(?<=[.!?])\s+|[:;—–"“”]\s*/)) {
    for (const word of part.trim().split(/\s+/).slice(1)) {
      const m = /^([A-ZÀ-Ý][A-Za-zÀ-ÿ']+)/.exec(word);
      if (m && !NAME_OK.has(m[1].toLowerCase())) out.push(m[1]);
    }
  }
  return out;
}

/** Does the answer assert checkable specifics (numbers, names)? Chit-chat doesn't. */
export function hasSpecifics(answer: string): boolean {
  return /\d/.test(answer) || properNouns(answer).length > 0;
}

export type Verdict = { ok: true } | { ok: false; reason: string };

/**
 * Verifier (after generation). Rejects an answer that states a year or percentage
 * found nowhere in what the model was given; that names an unknown person, product
 * or place on a museum topic; or that, for `repair`, skips the component the game
 * needs. `known` is everything the model was shown.
 */
export function verifyAnswer(
  answer: string,
  ctx: { intent: AskIntent; known: string; onMuseumTopic: boolean; component: string },
): Verdict {
  // "25 %" (French typography) and "25%" are the same number.
  const known = ctx.known.toLowerCase().replace(/\s+%/g, '%');
  const years = answer.match(/\b(1[5-9]|2[01])\d\d\b/g) ?? [];
  if (years.some((y) => !known.includes(y))) return { ok: false, reason: 'invented_year' };
  const percents = answer.match(/\d+(\.\d+)?\s?%/g) ?? [];
  if (percents.some((p) => !known.includes(p.replace(/\s/g, '')))) return { ok: false, reason: 'invented_number' };
  if (ctx.onMuseumTopic && properNouns(answer).some((n) => !known.includes(n.toLowerCase())))
    return { ok: false, reason: 'invented_name' };
  if (ctx.intent === 'repair' && !new RegExp(ctx.component.replace(/\s+/g, '[-\\s]?'), 'i').test(answer))
    return { ok: false, reason: 'wrong_repair_step' };
  return { ok: true };
}
