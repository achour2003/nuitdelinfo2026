import type { AskIntent, ChatTurn, Era } from '../../../shared/ai';
import { missionState } from './fallbacks';
import { INNOVATIONS } from './innovations';

const MODE_HINT: Record<AskIntent, string> = {
  explain: 'Le joueur veut comprendre une invention : explique comment elle marche ou comment elle a été créée.',
  diagnose: "Le joueur demande l'état de la machine temporelle : utilise l'ÉTAT DE LA MISSION.",
  repair: "Le joueur demande comment réparer la machine : donne la prochaine étape de l'ÉTAT DE LA MISSION.",
  hint: "Le joueur veut un indice pour l'épreuve de la salle : encourage-le, sans donner la solution.",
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
 * Tiko's prompt, in French: the museum card the player is looking at comes first,
 * then the mission state (game truth) and the era's other facts. Tiko stays on the
 * museum and never invents a date, number or name; the verifier enforces it after.
 */
export function buildCompanionPrompt(input: PromptInput): string {
  const mission = missionState(input.era);
  // With a museum card, the retrieved facts are enough; the whole era's list only
  // helps open questions. A shorter prompt also answers faster.
  const docs = input.docs.length || input.context ? input.docs : eraFacts(input.era);
  const facts = docs.map((d) => `- ${d.text}`).join('\n');
  const convo = (input.history ?? [])
    .slice(-6)
    .map((t) => `${t.role === 'player' ? 'PLAYER' : 'YOU'}: ${t.text}`)
    .join('\n');
  return [
    "Tu es Tiko, le robot guide du « Musée du Temps ». Tu parles à un joueur d'environ 12 ans.",
    `Vous êtes coincés en ${input.era} avec une machine temporelle abîmée qu'il faut réparer pour rentrer en 2046.`,
    '',
    // The museum's own card comes first: it is what the player is looking at.
    input.context ? `FICHE DU MUSÉE (ta source principale, ne la contredis jamais) :\n${input.context}\n` : '',
    'ÉTAT DE LA MISSION (vérité du jeu, ne l’invente jamais) :',
    `- ${mission.status}`,
    `- Prochaine étape : ${mission.nextStep}`,
    '',
    facts ? `AUTRES REPÈRES SUR ${input.era} :\n${facts}\n` : '',
    'RÈGLES :',
    '- Réponds toujours en français, en 2 phrases courtes et claires (40 mots au plus).',
    '- Parle seulement des inventions du musée et de la réparation du prototype. Pas de blagues ni d’autres sujets : dis gentiment que tu es guide du musée et propose une question sur une invention.',
    '- Pour une invention, explique concrètement comment elle marche ou comment elle a été créée, avec les faits de la fiche.',
    '- Les inventions après 2026 se racontent comme de l’histoire vue depuis 2046, à partir de la fiche : ne dis jamais qu’elles sont imaginaires.',
    '- N’invente aucune date, aucun nombre ni aucun nom absent de la fiche ou des repères.',
    '- Ne dis jamais que tu es un modèle d’IA.',
    `- Mode : ${MODE_HINT[input.intent]}`,
    convo ? `\nCONVERSATION :\n${convo}` : '',
  ]
    .filter((line) => line !== '')
    .join('\n');
}
