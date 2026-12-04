import type { AskIntent, Era } from '../../../shared/ai';
import { ERA_RULES, REQUIRED_DISCOVERIES } from '../../../shared/catalog';
import { INNOVATIONS, type Innovation } from './innovations';

/**
 * The scripted brain: degraded mode (hard rule #2). With the AI off, slow or down,
 * the companion still answers from here: deterministic, factual and short.
 * The game truth (components, steps) comes from the shared catalog.
 */

/** The repair component earned in each era, as the game names it (`Bobine chronale` → `bobine chronale`). */
export const COMPONENT = Object.fromEntries(
  ERA_RULES.map((rule) => [rule.id.slice(1), rule.component.name.toLowerCase()]),
) as Record<Era, string>;

/** How to earn each era's component (the 2006 room holds the breakout game, the others a quiz). */
export const REPAIR_STEPS: Record<Era, string> = {
  '2006': `La ${COMPONENT['2006']} a grillé. Gagne la partie de la borne d'arcade de cette salle pour la récupérer.`,
  '2016': `Il nous faut le ${COMPONENT['2016']}. Réussis le contrôle de sortie de cette salle pour l'obtenir.`,
  '2026': `Le ${COMPONENT['2026']} manque. Réussis le contrôle de sortie ici pour l'installer.`,
  '2036': `Dernière pièce : la ${COMPONENT['2036']}. Encore un contrôle de sortie et on rentre en 2046.`,
};

/** State of the time machine in each era. */
export const DIAGNOSE: Record<Era, string> = {
  '2006': 'État du prototype : très abîmé, bloqué en 2006. Cellule d’énergie à 25 %. Impossible de sauter pour l’instant.',
  '2016': 'Un composant réparé. Le champ de saut est instable mais il tient. Continue.',
  '2026': 'Deux composants sur quatre. Le cœur se réchauffe : on est à mi-chemin.',
  '2036': 'Trois composants installés. Encore un et le cœur temporel aura assez d’énergie pour le saut.',
};

/** Game truth handed to the model so it can phrase it, never invent it. */
export function missionState(era: Era): { status: string; nextStep: string } {
  return { status: DIAGNOSE[era], nextStep: REPAIR_STEPS[era] };
}

/** The innovation the question names, else the era's headline one. */
function matchInnovation(era: Era, question: string): Innovation {
  const q = question.toLowerCase();
  const list = INNOVATIONS[era];
  const names = (i: Innovation) => new RegExp(`\\b${i.field}\\b`, 'i').test(q) || q.includes(i.title.toLowerCase());
  return list.find(names) ?? list[0];
}

function explain(era: Era, question: string): string {
  const inno = matchInnovation(era, question);
  return `En ${era}, une grande avancée : « ${inno.title} ». ${inno.impact}`;
}

function hint(): string {
  return `Examine au moins ${REQUIRED_DISCOVERIES} inventions de cette salle : la machine te laissera ensuite tenter l'épreuve. Prends ton temps.`;
}

/** Deterministic answer for an intent, era and question. Never throws. */
export function fallbackAnswer(intent: AskIntent, era: Era, question: string): string {
  switch (intent) {
    case 'diagnose':
      return DIAGNOSE[era];
    case 'repair':
      return REPAIR_STEPS[era];
    case 'hint':
      return hint();
    default:
      return explain(era, question);
  }
}

/** The companion's statement of its limits when the scripted brain answered. */
export const FALLBACK_UNCERTAINTY = 'Réponse tirée de mes fiches du musée, sans IA.';
