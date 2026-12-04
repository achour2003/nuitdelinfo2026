/**
 * The game's rules as data: which exhibits and which repair component belong to each era,
 * and the numbers that bound a human run. The frontend owns the texts (frontend/src/game/eras.ts);
 * this file holds only the ids and limits the backend needs to referee a run.
 * Keep the ids in step with eras.ts: a mismatch shows up in Chronoscope as `unknown-id` rejections.
 * Data only: no logic, no imports.
 */

export const ERA_IDS = ['e2006', 'e2016', 'e2026', 'e2036'] as const;
export type EraId = (typeof ERA_IDS)[number];

export type PuzzleKind = 'breakout' | 'quiz';

export interface EraRules {
  id: EraId;
  startYear: number;
  puzzle: PuzzleKind;
  component: { id: string; name: string };
  exhibits: readonly string[];
}

export const ERA_RULES: readonly EraRules[] = [
  {
    id: 'e2006',
    startYear: 2006,
    puzzle: 'breakout',
    component: { id: 'chrono-coil', name: 'Bobine chronale' },
    exhibits: ['smartphone', 'crispr', 'deep-learning', 'ev', 'paris-agreement'],
  },
  {
    id: 'e2016',
    startYear: 2016,
    puzzle: 'quiz',
    component: { id: 'sync-crystal', name: 'Cristal de synchronisation' },
    exhibits: ['reusable-rocket', 'mrna', 'alphafold', 'llm', 'solar'],
  },
  {
    id: 'e2026',
    startYear: 2026,
    puzzle: 'quiz',
    component: { id: 'neural-core', name: 'Noyau neuronal' },
    exhibits: ['medical-copilot', 'robotaxi', 'dac', 'bci', 'solid-state'],
  },
  {
    id: 'e2036',
    startYear: 2036,
    puzzle: 'quiz',
    component: { id: 'fusion-cell', name: 'Cellule de fusion' },
    exhibits: ['fusion', 'companion-robot', 'gene-therapy', 'smart-city', 'time-prototype'],
  },
];

/** Exhibits to inspect in an era before the time machine accepts a puzzle attempt. */
export const REQUIRED_DISCOVERIES = 3;

/**
 * Casse-Temps (frontend/src/minigames/breakoutEngine.ts) scoring, used to tell a real score from a forged one.
 * Every point source is a multiple of 10: obsolete brick 10 × combo (max ×5), fragment brick 50, caught fragment 100.
 */
export const BREAKOUT = {
  bricks: 40,
  fragmentBricks: 4,
  fragmentsNeeded: 3,
  maxBrickPoints: 50,
  fragmentBreakPoints: 50,
  fragmentCatchPoints: 100,
  /** A missed fragment turns back into a golden brick, so fragment bricks can be broken again: allow plenty. */
  maxFragmentBreaks: 30,
} as const;

/**
 * Fastest plausible human times, deliberately generous to the player:
 * a run below these is flagged as suspicious, never rejected on time alone.
 */
export const MIN_HUMAN_MS = {
  /** Open an exhibit card. */
  discovery: 1_500,
  /** Break the golden bricks and catch three falling fragments. */
  breakout: 12_000,
  /** Read and answer three questions. */
  quiz: 6_000,
  /** The time-jump animation (1.8 s with reduced motion). */
  jump: 1_800,
} as const;
