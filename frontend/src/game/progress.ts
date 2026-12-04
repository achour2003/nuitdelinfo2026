import { ERAS, ERA_COUNT, REQUIRED_DISCOVERIES, getEra } from './eras';
import type { Progress } from './types';

export const PROGRESS_STORAGE_SLOT = 'museum.progress.v2';

export const initialProgress: Progress = {
  eraIndex: 0,
  discovered: [],
  componentsEarned: [],
  aiEnabled: true,
  phase: 'intro',
  liteMode: false,
  tutorialDone: false,
};

export type ProgressAction =
  | { type: 'INTRO_DONE' }
  | { type: 'TUTORIAL_DONE' }
  | { type: 'DISCOVER'; exhibitId: string }
  | { type: 'START_ARCADE' }
  | { type: 'ARCADE_WON' }
  | { type: 'START_EXAM' }
  | { type: 'FRAGMENTS_ASSEMBLED' }
  | { type: 'EXAM_PASSED' }
  | { type: 'CANCEL' }
  | { type: 'JUMP_DONE' }
  | { type: 'ENDING_DONE' }
  | { type: 'SET_AI'; enabled: boolean }
  | { type: 'SET_LITE'; enabled: boolean }
  | { type: 'RESET' };

export function discoveredInCurrentEra(state: Progress): number {
  const era = getEra(state.eraIndex);
  return era.exhibits.filter((x) => state.discovered.includes(x.id)).length;
}

export function hasRoomComponent(state: Progress): boolean {
  return state.componentsEarned.includes(getEra(state.eraIndex).component.id);
}

/** The arcade (breakout room only) opens once enough inventions were examined. */
export function canStartArcade(state: Progress): boolean {
  const era = getEra(state.eraIndex);
  return state.phase === 'explore' && era.puzzle === 'breakout' && !hasRoomComponent(state) && discoveredInCurrentEra(state) >= REQUIRED_DISCOVERIES;
}

/** The exit exam needs enough inventions examined — and, in the arcade room, the component won. */
export function canStartExam(state: Progress): boolean {
  const era = getEra(state.eraIndex);
  if (state.phase !== 'explore' || discoveredInCurrentEra(state) < REQUIRED_DISCOVERIES) return false;
  return era.puzzle !== 'breakout' || hasRoomComponent(state);
}

export function isLastEra(state: Progress): boolean {
  return state.eraIndex >= ERA_COUNT - 1;
}

function withComponent(state: Progress): string[] {
  const id = getEra(state.eraIndex).component.id;
  return state.componentsEarned.includes(id) ? state.componentsEarned : [...state.componentsEarned, id];
}

export function progressReducer(state: Progress, action: ProgressAction): Progress {
  switch (action.type) {
    case 'INTRO_DONE':
      return state.phase === 'intro' ? { ...state, phase: 'explore' } : state;
    case 'TUTORIAL_DONE':
      return state.tutorialDone ? state : { ...state, tutorialDone: true };
    case 'DISCOVER':
      if (state.discovered.includes(action.exhibitId)) return state;
      return { ...state, discovered: [...state.discovered, action.exhibitId] };
    case 'START_ARCADE':
      return canStartArcade(state) ? { ...state, phase: 'arcade' } : state;
    case 'ARCADE_WON':
      return state.phase === 'arcade' ? { ...state, phase: 'explore', componentsEarned: withComponent(state) } : state;
    case 'START_EXAM':
      return canStartExam(state) ? { ...state, phase: 'exam' } : state;
    case 'FRAGMENTS_ASSEMBLED':
      return state.phase === 'exam' && !hasRoomComponent(state) ? { ...state, componentsEarned: withComponent(state) } : state;
    case 'EXAM_PASSED':
      if (state.phase !== 'exam') return state;
      return { ...state, componentsEarned: withComponent(state), phase: isLastEra(state) ? 'ending' : 'jumping' };
    case 'CANCEL':
      return state.phase === 'exam' || state.phase === 'arcade' ? { ...state, phase: 'explore' } : state;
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
      return { ...initialProgress, aiEnabled: state.aiEnabled, liteMode: state.liteMode, tutorialDone: state.tutorialDone };
    default:
      return state;
  }
}

/** Validate anything read from storage so a corrupted save never crashes the app. */
export function sanitizeProgress(raw: unknown): Progress {
  if (!raw || typeof raw !== 'object') return initialProgress;
  const r = raw as Partial<Progress>;
  const phases: Progress['phase'][] = ['intro', 'explore', 'arcade', 'exam', 'jumping', 'ending', 'finished'];
  let phase = phases.includes(r.phase as Progress['phase']) ? (r.phase as Progress['phase']) : 'intro';
  // Transient phases are resumed in a stable state.
  if (phase === 'arcade' || phase === 'exam' || phase === 'jumping') phase = 'explore';
  if (phase === 'ending') phase = 'finished';
  const eraIndex = typeof r.eraIndex === 'number' && Number.isInteger(r.eraIndex) ? Math.max(0, Math.min(ERAS.length - 1, r.eraIndex)) : 0;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
  return {
    eraIndex,
    discovered: strings(r.discovered),
    componentsEarned: strings(r.componentsEarned),
    aiEnabled: typeof r.aiEnabled === 'boolean' ? r.aiEnabled : true,
    liteMode: typeof r.liteMode === 'boolean' ? r.liteMode : false,
    tutorialDone: typeof r.tutorialDone === 'boolean' ? r.tutorialDone : false,
    phase,
  };
}

export type NextStep = 'watch-intro' | 'explore' | 'play-arcade' | 'take-exam' | 'in-arcade' | 'in-exam' | 'wait' | 'done';

export function nextStep(state: Progress): NextStep {
  switch (state.phase) {
    case 'intro':
      return 'watch-intro';
    case 'arcade':
      return 'in-arcade';
    case 'exam':
      return 'in-exam';
    case 'jumping':
    case 'ending':
      return 'wait';
    case 'finished':
      return 'done';
    default:
      if (canStartArcade(state)) return 'play-arcade';
      if (canStartExam(state)) return 'take-exam';
      return 'explore';
  }
}
