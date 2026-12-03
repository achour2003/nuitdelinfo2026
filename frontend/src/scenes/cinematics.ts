/**
 * Cinematic scripts. Text-first: every line is a subtitle, so the story works
 * without sound and in 2.5D mode. `cue` tells the 3D world what to animate.
 */
export type WorldCue = 'dolly' | 'focusMachine' | 'glitch' | 'jumpTo2006' | 'settle' | 'jumpHome' | 'celebrate';

export interface CineLine {
  speaker: 'Narration' | 'Tiko' | 'Système' | 'Toi';
  text: string;
  ms: number;
  cue?: WorldCue;
}

export const INTRO: CineLine[] = [
  { speaker: 'Narration', text: '2046. Une maison connectée, quelque part en France.', ms: 4200, cue: 'dolly' },
  { speaker: 'Narration', text: 'Tout est relié : les murs, les lumières… et Tiko, ton petit robot compagnon.', ms: 4500 },
  { speaker: 'Narration', text: 'Aujourd\'hui, tu es le tout premier testeur du prototype portable de manipulation du temps.', ms: 5000, cue: 'focusMachine' },
  { speaker: 'Tiko', text: 'Calibration à 99 %… Euh. C\'est normal que ça clignote en rouge ?', ms: 4200 },
  { speaker: 'Système', text: 'ERREUR CRITIQUE — boucle temporelle instable — destination : inconnue.', ms: 3800, cue: 'glitch' },
  { speaker: 'Narration', text: 'Un éclair. Un vertige. Le silence.', ms: 3000, cue: 'jumpTo2006' },
  { speaker: 'Narration', text: '2006. Même pièce. Autre monde.', ms: 3800, cue: 'settle' },
  {
    speaker: 'Tiko',
    text: 'Le prototype est endommagé : il manque 4 composants. Cette pièce est devenue un musée du temps… il va nous aider à rentrer.',
    ms: 6000,
  },
  { speaker: 'Tiko', text: 'Pour revenir vers le futur, il faut d\'abord comprendre comment on y est arrivés. On y va ?', ms: 5000 },
];

export const ENDING: CineLine[] = [
  { speaker: 'Système', text: 'Composants : 4/4. Synchronisation… Cible : 2046.', ms: 3800, cue: 'glitch' },
  { speaker: 'Narration', text: 'Quarante ans défilent en un battement de cœur.', ms: 3400, cue: 'jumpHome' },
  { speaker: 'Narration', text: '2046. La maison. Les lumières reconnaissent ta voix.', ms: 4200, cue: 'celebrate' },
  { speaker: 'Tiko', text: 'On a vu naître le smartphone, CRISPR, l\'ARN messager, l\'IA… Chaque innovation a préparé la suivante.', ms: 6000 },
  { speaker: 'Toi', text: 'Pour revenir vers le futur, il fallait d\'abord comprendre comment on y était arrivés.', ms: 5500 },
];

export function totalDuration(lines: CineLine[]): number {
  return lines.reduce((sum, l) => sum + l.ms, 0);
}
