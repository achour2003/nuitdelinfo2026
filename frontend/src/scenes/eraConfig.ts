import type { SceneId } from '../game/types';

/**
 * One room, one scene: each era only swaps colors, lights, fog and decor
 * (docs/architecture.md — "eras = swap props + lighting, not new worlds").
 */
export type DecorStyle = 'home' | 'retro' | 'modern' | 'future' | 'neon';

export interface EraVisual {
  id: SceneId;
  title: string;
  subtitle: string;
  style: DecorStyle;
  wall: string;
  floor: string;
  ceiling: string;
  trim: string;
  accent: string;
  light: string;
  ambient: number;
  fog: string;
  fogDensity: number;
  /** CSS gradient for the 2.5D fallback room. */
  css: string;
}

export const ERA_VISUALS: Record<SceneId, EraVisual> = {
  home2046: {
    id: 'home2046',
    title: '2046',
    subtitle: 'Maison connectée — laboratoire du prototype',
    style: 'home',
    wall: '#2a3348',
    floor: '#59657d',
    ceiling: '#1a2030',
    trim: '#5ef2e0',
    accent: '#5ef2e0',
    light: '#d6e6ff',
    ambient: 0.62,
    fog: '#0b1020',
    fogDensity: 0.012,
    css: 'linear-gradient(180deg, #1a2030 0%, #2a3348 55%, #0b1020 100%)',
  },
  e2006: {
    id: 'e2006',
    title: '2006 – 2016',
    subtitle: 'Le monde se met dans la poche',
    style: 'retro',
    wall: '#d9c7a3',
    floor: '#7a5230',
    ceiling: '#efe6d2',
    trim: '#b7791f',
    accent: '#f6ad55',
    light: '#ffe2b0',
    ambient: 0.75,
    fog: '#3b2a1a',
    fogDensity: 0.012,
    css: 'linear-gradient(180deg, #efe6d2 0%, #d9c7a3 55%, #7a5230 100%)',
  },
  e2016: {
    id: 'e2016',
    title: '2016 – 2026',
    subtitle: 'Les machines apprennent, les fusées reviennent',
    style: 'modern',
    wall: '#cbd5e0',
    floor: '#4a5568',
    ceiling: '#edf2f7',
    trim: '#3182ce',
    accent: '#63b3ed',
    light: '#ffffff',
    ambient: 0.8,
    fog: '#1a202c',
    fogDensity: 0.01,
    css: 'linear-gradient(180deg, #edf2f7 0%, #cbd5e0 55%, #4a5568 100%)',
  },
  e2026: {
    id: 'e2026',
    title: '2026 – 2036',
    subtitle: "L'IA devient discrète, l'énergie se stocke (futur imaginé)",
    style: 'future',
    wall: '#2d3748',
    floor: '#1a202c',
    ceiling: '#232b3a',
    trim: '#38b2ac',
    accent: '#4fd1c5',
    light: '#c6f6f1',
    ambient: 0.6,
    fog: '#0b1320',
    fogDensity: 0.02,
    css: 'linear-gradient(180deg, #232b3a 0%, #2d3748 55%, #0b1320 100%)',
  },
  e2036: {
    id: 'e2036',
    title: '2036 – 2046',
    subtitle: 'La maison qui pense, le soleil en bouteille (futur imaginé)',
    style: 'neon',
    wall: '#1b1538',
    floor: '#0d0a1f',
    ceiling: '#140f2c',
    trim: '#d53f8c',
    accent: '#ed64a6',
    light: '#e9d8fd',
    ambient: 0.55,
    fog: '#0d0a1f',
    fogDensity: 0.025,
    css: 'linear-gradient(180deg, #140f2c 0%, #1b1538 55%, #0d0a1f 100%)',
  },
};

export function visualFor(id: SceneId): EraVisual {
  return ERA_VISUALS[id];
}

/** Pedestal slots around the time machine (x, z). Camera enters at z = -10. */
export const EXHIBIT_SLOTS: [number, number][] = [
  [-8.5, -3.5],
  [-8.5, 4.5],
  [0, 9.5],
  [8.5, 4.5],
  [8.5, -3.5],
];

export const ROOM_HALF = 13;
export const ROOM_HEIGHT = 6;
export const EYE_HEIGHT = 1.7;
export const CAMERA_START: [number, number, number] = [0, EYE_HEIGHT, -10];
export const MACHINE_POS: [number, number, number] = [0, 0, 1];

/** Interaction id of the time machine in the middle of the room. */
export const MACHINE_ID = '__machine__';

/** Interaction id of the arcade cabinet (breakout era). */
export const ARCADE_ID = '__arcade__';
