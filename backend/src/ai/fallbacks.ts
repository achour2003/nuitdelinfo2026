import type { AskIntent, Era } from "../../../shared/ai";
import { INNOVATIONS } from "./innovations";

/**
 * Scripted companion answers — the DEGRADED MODE brain (hard rule #2).
 *
 * The whole app, including the companion, must work with AI OFF. These answers
 * are deterministic, factual, and short. The live model (engine/foundry.ts) is layered
 * on TOP of this; if anything goes wrong, we always have a sensible reply here.
 *
 * Keep answers kid-friendly and in the companion's voice (see mascotte / défi B).
 */

/** Pick a keyword-matched innovation, else the era's headline one. */
function matchInnovation(era: Era, question: string) {
  const q = question.toLowerCase();
  const list = INNOVATIONS[era];
  return (
    list.find((i) => q.includes(i.field) || q.includes(i.title.toLowerCase())) ??
    list[0]
  );
}

function explain(era: Era, question: string): string {
  const inno = matchInnovation(era, question);
  const projected = inno.projected
    ? " This one is a projection — it's where things seem to be heading, not a sure thing."
    : "";
  return `In ${era}, one big step was "${inno.title}". ${inno.impact}${projected}`;
}

/** Scripted repair ladder — one component earned per era. */
export const REPAIR_STEPS: Record<Era, string> = {
  "2006": "The capacitor is fried. Win the museum mini-game to recover the first component.",
  "2016": "We need the stabiliser coil. Solve this era's puzzle to earn it.",
  "2026": "The guidance chip is loose — clear the challenge here to lock in the third component.",
  "2036": "Last piece: the temporal core. One more puzzle and we can jump home to 2046.",
};

/** The component the player must earn in each era (game truth). */
export const COMPONENT: Record<Era, string> = {
  "2006": "capacitor",
  "2016": "stabiliser coil",
  "2026": "guidance chip",
  "2036": "temporal core",
};

export const DIAGNOSE: Record<Era, string> = {
  "2006": "Prototype status: badly damaged, stuck in 2006. Power cell at 25%. We can't jump yet.",
  "2016": "One component restored. The jump field is unstable but holding. Keep going.",
  "2026": "Two of four components in. The core is warming up — halfway home.",
  "2036": "Three components in. One more and the time core reaches jump energy.",
};

/** Game truth handed to the model so it can phrase it, never invent it. */
export function missionState(era: Era): { status: string; nextStep: string } {
  return { status: DIAGNOSE[era], nextStep: REPAIR_STEPS[era] };
}

function hint(era: Era): string {
  return `Look around the ${era} room for anything that lights up or reacts — that's usually where the puzzle hides. Take your time.`;
}

/**
 * Deterministic fallback answer for a given intent/era/question.
 * Never throws; always returns something usable.
 */
export function fallbackAnswer(
  intent: AskIntent,
  era: Era,
  question: string,
): string {
  switch (intent) {
    case "diagnose":
      return DIAGNOSE[era];
    case "repair":
      return REPAIR_STEPS[era];
    case "hint":
      return hint(era);
    case "explain":
    default:
      return explain(era, question);
  }
}

/** The companion's standing statement of its limits (shown in-UI, défi A). */
export const FALLBACK_UNCERTAINTY =
  "I'm running in offline mode right now, so I'm giving you my scripted knowledge. I might be wrong about exact dates, and future eras are educated guesses.";
