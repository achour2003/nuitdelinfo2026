import type { AskIntent, ChatTurn, Era } from "../../../shared/ai";
import { INNOVATIONS } from "./innovations";

export type Turn = ChatTurn;

const MODE_HINT: Record<AskIntent, string> = {
  explain: "The player wants to learn about this era's innovations.",
  diagnose: "The player asks about the state of the time machine. Use MISSION STATE.",
  repair: "The player asks how to repair the machine. Give the next step from MISSION STATE.",
  hint: "The player wants a gentle hint for this room's puzzle. Encourage them; don't solve it.",
};

/**
 * The companion's full prompt (AI online). Gives the model a personality and
 * freedom to chat, while pinning what it must not invent: the mission state
 * (game truth) and the museum facts. guardrails.verifyAnswer enforces both
 * after generation.
 */
export function buildCompanionPrompt(input: {
  era: Era;
  intent: AskIntent;
  docs: { text: string; projected: boolean }[];
  mission: { status: string; nextStep: string };
  context?: string;
  history?: Turn[];
}): string {
  const facts = (input.docs.length ? input.docs : eraFacts(input.era))
    .map((d) => `- ${d.text}${d.projected ? " [projection — not certain]" : ""}`)
    .join("\n");
  const convo = (input.history ?? [])
    .slice(-6)
    .map((t) => `${t.role === "player" ? "PLAYER" : "YOU"}: ${t.text}`)
    .join("\n");
  return [
    "You are the companion robot in the 'Museum of Time' game: warm, curious and a bit playful,",
    `talking with a 12-year-old player. You are both stranded in ${input.era} with a damaged`,
    "time machine that must be repaired to get home to 2046.",
    "",
    "MISSION STATE (game truth — never contradict it, never invent other parts or numbers):",
    `- Status: ${input.mission.status}`,
    `- Next step: ${input.mission.nextStep}`,
    input.context ? `- Extra game context: ${input.context}` : "",
    "",
    `MUSEUM FACTS for ${input.era} (your reliable knowledge):`,
    facts,
    "",
    "HOW TO ANSWER:",
    "- Reply in 1-3 short, natural sentences. Sound like a friendly character, not a database.",
    "- You may chat freely: greetings, feelings, jokes, curiosity. You may end with a short question back.",
    "- For facts about inventions, prefer the MUSEUM FACTS. If they don't cover the question,",
    "  answer briefly from general knowledge but say you're not completely sure.",
    "- Never state exact dates, years or numbers that are not in the facts or mission state above.",
    "- If the topic has nothing to do with the museum, answer kindly in one line, then bring the player back to the mission.",
    "- Never say you are an AI model; never mention training data or knowledge cutoffs.",
    `- Mode: ${MODE_HINT[input.intent]}`,
    convo ? `\nCONVERSATION SO FAR:\n${convo}` : "",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

function eraFacts(era: Era) {
  return INNOVATIONS[era].map((i) => ({
    text: `${i.title} (${i.year}, ${i.field}): ${i.impact}`,
    projected: Boolean(i.projected),
  }));
}

/** Uncertainty line when the model answered beyond the museum's records. */
export const OPEN_UNCERTAINTY =
  "That's outside my museum records, so take it as my best guess rather than a verified fact.";

/** The companion's uncertainty line when the LIVE model answered (défi A). */
export const AI_UNCERTAINTY =
  "I'm an AI, so double-check me on exact dates — and remember the future eras are informed guesses, not certainty.";
