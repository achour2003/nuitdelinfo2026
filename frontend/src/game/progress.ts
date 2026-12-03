import { ERAS, ERA_COUNT, REQUIRED_DISCOVERIES, getEra } from './eras';
import type { Progress } from './types';

export const PROGRESS_KEY = 'museum.progress.v1';

export const initialProgress: Progress = {
  eraIndex: 0,
  discovered: [],
  componentsEarned: [],
  aiEnabled: true,
  phase: 'intro',
  liteMode: false,
};

export type ProgressAction =
  | { type: 'INTRO_DONE' }
  | { type: 'DISCOVER'; exhibitId: string }
  | { type: 'START_PUZZLE' }
  | { type: 'CANCEL_PUZZLE' }
  | { type: 'PUZZLE_SOLVED' }
  | { type: 'JUMP_DONE' }
  | { type: 'ENDING_DONE' }
  | { type: 'SET_AI'; enabled: boolean }
  | { type: 'SET_LITE'; enabled: boolean }
  | { type: 'RESET' };

export function discoveredInCurrentEra(state: Progress): number {
  const era = getEra(state.eraIndex);
  return era.exhibits.filter((x) => state.discovered.includes(x.id)).length;
}

export function canStartPuzzle(state: Progress): boolean {
  return state.phase === 'explore' && discoveredInCurrentEra(state) >= REQUIRED_DISCOVERIES;
}

export function isLastEra(state: Progress): boolean {
  return state.eraIndex >= ERA_COUNT - 1;
}

export function progressReducer(state: Progress, action: ProgressAction): Progress {
  switch (action.type) {
    case 'INTRO_DONE':
      return state.phase === 'intro' ? { ...state, phase: 'explore' } : state;
    case 'DISCOVER':
      if (state.discovered.includes(action.exhibitId)) return state;
      return { ...state, discovered: [...state.discovered, action.exhibitId] };
    case 'START_PUZZLE':
      return canStartPuzzle(state) ? { ...state, phase: 'puzzle' } : state;
    case 'CANCEL_PUZZLE':
      return state.phase === 'puzzle' ? { ...state, phase: 'explore' } : state;
    case 'PUZZLE_SOLVED': {
      if (state.phase !== 'puzzle') return state;
      const component = getEra(state.eraIndex).component.id;
      const componentsEarned = state.componentsEarned.includes(component)
        ? state.componentsEarned
        : [...state.componentsEarned, component];
      return { ...state, componentsEarned, phase: isLastEra(state) ? 'ending' : 'jumping' };
    }
    case 'JUMP_DONE':
      if (state.phase !== 'jumping') return state;
      return { ...state, eraIndex: Math.min(state.eraIndex + 1, ERA_COUNT - 1), phase: 'explore' };
    case 'ENDING_DONE':
      return state.phase === 'ending' ? { ...state, phase: 'finished' } : state;
    case 'SET_AI':
      return { ...state, aiEnabled: action.enabled };
    case 'SET_LITE':
      return { ...state, liteMode: action.enabled };
    case 'RESET':
      return { ...initialProgress, aiEnabled: state.aiEnabled, liteMode: state.liteMode };
    default:
      return state;
  }
}

/** Validate anything read from storage so a corrupted save never crashes the app. */
export function sanitizeProgress(raw: unknown): Progress {
  if (!raw || typeof raw !== 'object') return initialProgress;
  const r = raw as Partial<Progress>;
  const phases: Progress['phase'][] = ['intro', 'explore', 'puzzle', 'jumping', 'ending', 'finished'];
  let phase = phases.includes(r.phase as Progress['phase']) ? (r.phase as Progress['phase']) : 'intro';
  // Transient phases are resumed in a stable state.
  if (phase === 'puzzle' || phase === 'jumping') phase = 'explore';
  if (phase === 'ending') phase = 'finished';
  const eraIndex =
    typeof r.eraIndex === 'number' && Number.isInteger(r.eraIndex) ? Math.max(0, Math.min(ERAS.length - 1, r.eraIndex)) : 0;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
  return {
    eraIndex,
    discovered: strings(r.discovered),
    componentsEarned: strings(r.componentsEarned),
    aiEnabled: typeof r.aiEnabled === 'boolean' ? r.aiEnabled : true,
    liteMode: typeof r.liteMode === 'boolean' ? r.liteMode : false,
    phase,
  };
}

export type NextStep = 'watch-intro' | 'explore' | 'use-machine' | 'solve-puzzle' | 'wait' | 'done';

export function nextStep(state: Progress): NextStep {
  switch (state.phase) {
    case 'intro':
      return 'watch-intro';
    case 'puzzle':
      return 'solve-puzzle';
    case 'jumping':
    case 'ending':
      return 'wait';
    case 'finished':
      return 'done';
    default:
      return canStartPuzzle(state) ? 'use-machine' : 'explore';
  }
}
