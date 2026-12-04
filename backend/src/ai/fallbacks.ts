import type { AskIntent, Era } from '../../../shared/ai';
import { ERA_RULES, REQUIRED_DISCOVERIES } from '../../../shared/catalog';
import { INNOVATIONS, type Innovation } from './innovations';

/**
 * The scripted brain: degraded mode (hard rule #2). With the AI off, slow or down,
 * the companion still answers from here: deterministic, factual and short.
 * The game truth (components, steps) comes from the shared catalog.
 */

/** The repair component earned in each era, as the catalog names it (`chrono-coil` → `chrono coil`). */
export const COMPONENT = Object.fromEntries(
  ERA_RULES.map((rule) => [rule.id.slice(1), rule.component.id.replace(/-/g, ' ')]),
) as Record<Era, string>;

/** How to earn each era's component (the 2006 room holds the breakout game, the others a quiz). */
export const REPAIR_STEPS: Record<Era, string> = {
  '2006': `The ${COMPONENT['2006']} is fried. Win the breakout game in this room to recover it.`,
  '2016': `We need the ${COMPONENT['2016']}. Answer this era's quiz to earn it.`,
  '2026': `The ${COMPONENT['2026']} is missing. Clear the quiz here to lock it in.`,
  '2036': `Last piece: the ${COMPONENT['2036']}. One more quiz and we can jump home to 2046.`,
};

/** State of the time machine in each era. */
export const DIAGNOSE: Record<Era, string> = {
  '2006': "Prototype status: badly damaged, stuck in 2006. Power cell at 25%. We can't jump yet.",
  '2016': 'One component restored. The jump field is unstable but holding. Keep going.',
  '2026': 'Two of four components in. The core is warming up: halfway home.',
  '2036': 'Three components in. One more and the time core reaches jump energy.',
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
  const projected = inno.projected
    ? " This one is a projection: it's where things seem to be heading, not a sure thing."
    : '';
  return `In ${era}, one big step was "${inno.title}". ${inno.impact}${projected}`;
}

function hint(): string {
  return `Inspect at least ${REQUIRED_DISCOVERIES} exhibits in this room: then the time machine lets you try the puzzle. Take your time.`;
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
export const FALLBACK_UNCERTAINTY =
  "I'm running in offline mode right now, so I'm giving you my scripted knowledge. I might be wrong about exact dates, and future eras are educated guesses.";
