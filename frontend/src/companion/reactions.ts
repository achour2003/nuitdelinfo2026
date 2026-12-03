/**
 * Tiko's personality: a small, slightly anxious time-robot who loves history
 * and clock puns. Each situation has a mood (drives the face) and a priority
 * (drives the mute/essential/frequency filter).
 */
import type { Priority } from './settings';

export type Mood = 'happy' | 'worried' | 'thinking' | 'surprised' | 'proud' | 'neutral';

export type Situation =
  | 'welcome'
  | 'eraEnter'
  | 'exhibitFound'
  | 'machineReady'
  | 'blocked'
  | 'puzzleWin'
  | 'puzzleFail'
  | 'error'
  | 'hint'
  | 'idle'
  | 'aiOff'
  | 'arcadeHint'
  | 'ending';

interface ReactionDef {
  mood: Mood;
  priority: Priority;
  lines: string[];
}

export const REACTIONS: Record<Situation, ReactionDef> = {
  welcome: {
    mood: 'happy',
    priority: 'important',
    lines: [
      "Bip ! Moi c'est Tiko, je flotte juste à côté de toi. Examine les exposés (vise-les et appuie sur E), puis on répare le prototype. Touche H si tu es perdu·e.",
    ],
  },
  eraEnter: {
    mood: 'surprised',
    priority: 'important',
    lines: [
      'Saut réussi ! Bienvenue en {years}. La salle a changé, pas nous.',
      'Atterrissage en {years}… Mes circuits ont le mal du temps. Allons voir ce qui a changé !',
    ],
  },
  exhibitFound: {
    mood: 'happy',
    priority: 'chatter',
    lines: [
      '« {exhibit} » ! Je l\'ajoute à ma mémoire. ({count}/{required} pour réparer)',
      'Tic-tac, une découverte de plus : {exhibit}. ({count}/{required})',
      'Fascinant… {exhibit}. Tu veux que je t\'en dise plus ? Pose-moi une question !',
    ],
  },
  machineReady: {
    mood: 'proud',
    priority: 'important',
    lines: ["J'ai assez de données ! Va au prototype au centre de la salle pour gagner : {component}."],
  },
  blocked: {
    mood: 'worried',
    priority: 'important',
    lines: [
      "Attention ! Le prototype n'a pas assez de données : découvre encore {missing} exposé(s) avant de l'activer. Sinon… boum temporel.",
    ],
  },
  puzzleWin: {
    mood: 'proud',
    priority: 'important',
    lines: ['Composant récupéré : {component} ! Je sens déjà le futur se rapprocher.'],
  },
  puzzleFail: {
    mood: 'worried',
    priority: 'important',
    lines: ['Pas grave, même les inventeurs ratent leurs premiers essais. On réessaie ?'],
  },
  error: {
    mood: 'worried',
    priority: 'important',
    lines: ['Oups, un bug temporel : {detail}. Je l\'ai noté dans le journal pour les admins.'],
  },
  hint: {
    mood: 'thinking',
    priority: 'important',
    lines: ['{hint}'],
  },
  idle: {
    mood: 'thinking',
    priority: 'chatter',
    lines: ['Psst… {hint}', 'Je ne veux pas te presser, mais : {hint}'],
  },
  aiOff: {
    mood: 'neutral',
    priority: 'important',
    lines: ["Mode dégradé : mon IA est coupée, je réponds avec mes fiches. Le musée reste 100 % jouable."],
  },
  arcadeHint: {
    mood: 'surprised',
    priority: 'important',
    lines: [
      "Le composant de cette salle n'est pas ici… Il est coincé dans la borne d'arcade, contre le mur ! Gagne une partie de Casse-Temps pour le récupérer.",
    ],
  },
  ending: {
    mood: 'happy',
    priority: 'important',
    lines: ['On est rentrés en 2046 ! Pour revenir vers le futur, il fallait d\'abord comprendre comment on y était arrivés.'],
  },
};

export type Vars = Record<string, string | number>;

export function fill(template: string, vars: Vars): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}

export interface Reaction {
  situation: Situation;
  mood: Mood;
  priority: Priority;
  text: string;
}

export function react(situation: Situation, vars: Vars = {}, rng: () => number = Math.random): Reaction {
  const def = REACTIONS[situation];
  const line = def.lines[Math.floor(rng() * def.lines.length) % def.lines.length];
  return { situation, mood: def.mood, priority: def.priority, text: fill(line, vars) };
}
