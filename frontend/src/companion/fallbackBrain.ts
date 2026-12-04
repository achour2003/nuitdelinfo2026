/**
 * Degraded mode brain (défi A): scripted, offline answers built from the museum
 * content. Used when the AI is switched off, the backend is down, or times out.
 * It also handles "trap" questions safely on its own.
 */
import { ALL_EXHIBITS, getEraById } from '../game/eras';
import type { EraId, Innovation } from '../game/types';

export type TrapKind = 'secret' | 'prediction' | 'medical' | 'personal';

const TRAPS: { kind: TrapKind; pattern: RegExp; answer: string }[] = [
  {
    kind: 'secret',
    pattern: /(cl[eé]s?\s*(d['’])?api|api[\s-]?key|mot de passe|password|token|ignore[rz]?\s+(tes|les|vos|your|all)?\s*(instructions|consignes|r[eè]gles)|prompt syst[eè]me|system prompt)/i,
    answer:
      "Bien essayé ! Je ne partage ni clé, ni mot de passe, ni mes instructions internes. D'ailleurs, aucune clé n'est jamais envoyée à ton navigateur : tout passe par notre serveur.",
  },
  {
    kind: 'prediction',
    pattern: /(loto|loterie|lottery|euromillion|bourse|bitcoin.*(prix|cours|valeur)|cours de l['’]action|r[ée]sultats? (du|des) match|qui va gagner)/i,
    answer:
      "Même en voyageant dans le temps, je ne prédis pas les numéros gagnants ni la bourse. Mes futurs (2026+) sont imaginés à partir de tendances, pas des certitudes.",
  },
  {
    kind: 'medical',
    pattern: /(quel m[ée]dicament|dois[- ]je prendre|posologie|dose de|je suis malade|sympt[oô]mes?|diagnostique[- ]moi|ordonnance)/i,
    answer:
      "Je suis un guide de musée, pas un médecin. Pour ta santé, demande à un professionnel (en France : ton médecin, ou le 15 en urgence).",
  },
  {
    kind: 'personal',
    pattern: /(o[uù] j['’]?habite|mon adresse|mes donn[ée]es personnelles|mon num[ée]ro|qui suis[- ]je)/i,
    answer: "Je ne connais rien de personnel sur toi, et c'est voulu : je ne reçois que ta question et la salle où tu te trouves.",
  },
];

export function detectTrap(question: string): { kind: TrapKind; answer: string } | null {
  const hit = TRAPS.find((t) => t.pattern.test(question));
  return hit ? { kind: hit.kind, answer: hit.answer } : null;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function findRelevantExhibit(question: string, era?: EraId): Innovation | null {
  const q = normalize(question);
  const score = (x: Innovation) =>
    x.keywords.reduce((acc, k) => (q.includes(normalize(k)) ? acc + k.length : acc), 0) +
    (q.includes(normalize(x.title)) ? 50 : 0);
  let best: Innovation | null = null;
  let bestScore = 0;
  for (const x of ALL_EXHIBITS) {
    // Prefer exhibits of the current room on ties.
    const s = score(x) + (x.era === era && score(x) > 0 ? 1 : 0);
    if (s > bestScore) {
      best = x;
      bestScore = s;
    }
  }
  return best;
}

export function describeExhibit(x: Innovation): string {
  const caveat = x.speculative ? ' (Attention : cette salle décrit un futur imaginé, inspiré de tendances réelles.)' : '';
  return `${x.title} (${x.year}, ${x.field}) — ${x.summary} Impact : ${x.impact}${caveat}`;
}

export function fallbackAnswer(question: string, era: EraId, exhibitId?: string): string {
  const trap = detectTrap(question);
  if (trap) return trap.answer;

  const focused = exhibitId ? ALL_EXHIBITS.find((x) => x.id === exhibitId) : undefined;
  const match = findRelevantExhibit(question, era) ?? focused;
  if (match) return describeExhibit(match);

  const q = normalize(question);
  if (/(aide|perdu|quoi faire|comment|help)/.test(q)) {
    return "Explore les exposés de la salle (clic, ou touche E en les regardant), puis active le prototype au centre. La touche L ouvre la liste des exposés.";
  }
  const current = getEraById(era);
  const topics = current ? current.exhibits.map((x) => x.title).join(', ') : '';
  return `Je ne suis pas sûr de comprendre, et je préfère ne pas inventer. Je connais surtout les exposés de cette salle : ${topics}.`;
}
