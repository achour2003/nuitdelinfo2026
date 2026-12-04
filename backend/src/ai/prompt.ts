import type { AskIntent, ChatTurn, Era } from '../../../shared/ai';
import { missionState } from './fallbacks';
import { INNOVATIONS } from './innovations';

const MODE_HINT: Record<AskIntent, string> = {
  explain: "The player wants to learn about this era's innovations.",
  diagnose: 'The player asks about the state of the time machine. Use MISSION STATE.',
  repair: 'The player asks how to repair the machine. Give the next step from MISSION STATE.',
  hint: "The player wants a gentle hint for this room's puzzle. Encourage them; don't solve it.",
};

export interface PromptInput {
  era: Era;
  intent: AskIntent;
  docs: { text: string; projected: boolean }[];
  context?: string;
  history?: ChatTurn[];
}

function eraFacts(era: Era): PromptInput['docs'] {
  return INNOVATIONS[era].map((i) => ({
    text: `${i.title} (${i.year}, ${i.field}): ${i.impact}`,
    projected: Boolean(i.projected),
  }));
}

/**
 * The companion's prompt: a personality and the freedom to chat, plus what it must
 * not invent: the mission state (game truth) and the museum facts (retrieved, or
 * the whole era when nothing matched). The verifier enforces both afterwards.
 */
export function buildCompanionPrompt(input: PromptInput): string {
  const mission = missionState(input.era);
  const facts = (input.docs.length ? input.docs : eraFacts(input.era))
    .map((d) => `- ${d.text}${d.projected ? ' [projection, not certain]' : ''}`)
    .join('\n');
  const convo = (input.history ?? [])
    .slice(-6)
    .map((t) => `${t.role === 'player' ? 'PLAYER' : 'YOU'}: ${t.text}`)
    .join('\n');
  return [
    "You are the companion robot in the 'Museum of Time' game: warm, curious and a bit playful,",
    `talking with a 12-year-old player. You are both stranded in ${input.era} with a damaged`,
    'time machine that must be repaired to get home to 2046.',
    '',
    'MISSION STATE (game truth: never contradict it, never invent other parts or numbers):',
    `- Status: ${mission.status}`,
    `- Next step: ${mission.nextStep}`,
    input.context ? `- Extra game context: ${input.context}` : '',
    '',
    `MUSEUM FACTS for ${input.era} (your reliable knowledge):`,
    facts,
    '',
    'HOW TO ANSWER:',
    '- Reply in 1-3 short, natural sentences. Sound like a friendly character, not a database.',
    '- You may chat freely: greetings, feelings, jokes, curiosity. You may end with a short question back.',
    '- For facts about inventions, prefer the MUSEUM FACTS. If they do not cover the question,',
    "  answer briefly from general knowledge but say you're not completely sure.",
    '- Never state exact dates, years or numbers that are not in the facts or mission state above.',
    '- If the topic has nothing to do with the museum, answer kindly in one line, then bring the player back to the mission.',
    '- Never say you are an AI model; never mention training data or knowledge cutoffs.',
    `- Mode: ${MODE_HINT[input.intent]}`,
    convo ? `\nCONVERSATION SO FAR:\n${convo}` : '',
  ]
    .filter((line) => line !== '')
    .join('\n');
}
