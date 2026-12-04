/**
 * Cinematic scripts. Text-first: every line is a subtitle, so the story works
 * without sound and in 2.5D mode. `cue` tells the 3D world which shot to play.
 */
export type WorldCue =
  | 'establish'
  | 'closeup'
  | 'approach'
  | 'malfunction'
  | 'teleport'
  | 'arrive'
  | 'charge'
  | 'teleportHome'
  | 'celebrate';

export interface CineLine {
  speaker: 'Narration' | 'Tiko' | 'Système' | 'Toi';
  text: string;
  ms: number;
  cue?: WorldCue;
  /** Visual effect layered over the scene by the UI. */
  fx?: 'glitch' | 'flash';
}

export const INTRO: CineLine[] = [
  { speaker: 'Narration', text: '2046. L’atelier est éteint. Sur l’établi, le prototype attend son premier essai.', ms: 4800, cue: 'establish' },
  { speaker: 'Narration', text: 'Sous ton pouce, le cristal du prototype bat comme une seconde horloge.', ms: 4200, cue: 'closeup' },
  { speaker: 'Tiko', text: 'Calibration à 99 %… Attends, je viens voir de plus près !', ms: 3600, cue: 'approach' },
  { speaker: 'Système', text: 'ERREUR CRITIQUE — boucle temporelle instable — destination inconnue.', ms: 3400, cue: 'malfunction', fx: 'glitch' },
  { speaker: 'Narration', text: 'Un éclair. L’établi disparaît. L’horloge tourne à rebours.', ms: 2600, cue: 'teleport', fx: 'flash' },
  { speaker: 'Narration', text: '2006. Même pièce. Autre monde.', ms: 5600, cue: 'arrive' },
  {
    speaker: 'Tiko',
    text: 'Le prototype est endommagé : il manque 4 composants. Cette pièce est devenue un musée du temps… il va nous aider à rentrer.',
    ms: 6000,
  },
  { speaker: 'Tiko', text: 'Si le prototype s’est brisé en traversant ces époques, ses pièces sont peut-être encore ici.', ms: 4800 },
];

export const ENDING: CineLine[] = [
  { speaker: 'Système', text: 'Composants : 4/4. Synchronisation… Cible : 2046.', ms: 3600, cue: 'charge', fx: 'glitch' },
  { speaker: 'Narration', text: 'Quarante ans défilent en un battement de cœur.', ms: 3000, cue: 'teleportHome', fx: 'flash' },
  { speaker: 'Narration', text: '2046. La maison. Les lumières reconnaissent ta voix.', ms: 4600, cue: 'celebrate' },
  { speaker: 'Tiko', text: 'On a vu naître le smartphone, CRISPR, l\'ARN messager, l\'IA… Chaque innovation a préparé la suivante.', ms: 6000 },
  { speaker: 'Toi', text: 'Tiko, laisse le carnet sur l’établi. Le prochain essai commencera avec les notes du précédent.', ms: 5500 },
];

export function totalDuration(lines: CineLine[]): number {
  return lines.reduce((sum, l) => sum + l.ms, 0);
}
