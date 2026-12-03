import { describe, expect, it } from 'vitest';
import { ERAS, REQUIRED_DISCOVERIES } from './eras';
import { canStartPuzzle, initialProgress, nextStep, progressReducer, sanitizeProgress } from './progress';
import type { Progress } from './types';

const explore = (over: Partial<Progress> = {}): Progress => ({ ...initialProgress, phase: 'explore', ...over });
const discoverN = (state: Progress, n: number) =>
  ERAS[state.eraIndex].exhibits.slice(0, n).reduce((s, x) => progressReducer(s, { type: 'DISCOVER', exhibitId: x.id }), state);

describe('progressReducer', () => {
  it('leaves the intro only once', () => {
    const s = progressReducer(initialProgress, { type: 'INTRO_DONE' });
    expect(s.phase).toBe('explore');
    expect(progressReducer(s, { type: 'INTRO_DONE' })).toBe(s);
  });

  it('records each discovery once', () => {
    const s1 = progressReducer(explore(), { type: 'DISCOVER', exhibitId: 'crispr' });
    const s2 = progressReducer(s1, { type: 'DISCOVER', exhibitId: 'crispr' });
    expect(s2.discovered).toEqual(['crispr']);
    expect(s2).toBe(s1);
  });

  it('blocks the puzzle until enough exhibits are discovered (error prevention)', () => {
    let s = discoverN(explore(), REQUIRED_DISCOVERIES - 1);
    expect(canStartPuzzle(s)).toBe(false);
    expect(progressReducer(s, { type: 'START_PUZZLE' }).phase).toBe('explore');
    s = discoverN(s, REQUIRED_DISCOVERIES);
    expect(progressReducer(s, { type: 'START_PUZZLE' }).phase).toBe('puzzle');
  });

  it('awards the component and jumps to the next era', () => {
    let s = discoverN(explore(), REQUIRED_DISCOVERIES);
    s = progressReducer(s, { type: 'START_PUZZLE' });
    s = progressReducer(s, { type: 'PUZZLE_SOLVED' });
    expect(s.componentsEarned).toEqual([ERAS[0].component.id]);
    expect(s.phase).toBe('jumping');
    s = progressReducer(s, { type: 'JUMP_DONE' });
    expect(s.eraIndex).toBe(1);
    expect(s.phase).toBe('explore');
  });

  it('can cancel a puzzle', () => {
    const s = { ...explore(), phase: 'puzzle' as const };
    expect(progressReducer(s, { type: 'CANCEL_PUZZLE' }).phase).toBe('explore');
  });

  it('goes to the ending after the last era', () => {
    let s = discoverN(explore({ eraIndex: ERAS.length - 1 }), REQUIRED_DISCOVERIES);
    s = progressReducer(progressReducer(s, { type: 'START_PUZZLE' }), { type: 'PUZZLE_SOLVED' });
    expect(s.phase).toBe('ending');
    s = progressReducer(s, { type: 'ENDING_DONE' });
    expect(s.phase).toBe('finished');
  });

  it('plays the whole game 2006 -> 2046', () => {
    let s = progressReducer(initialProgress, { type: 'INTRO_DONE' });
    for (let i = 0; i < ERAS.length; i++) {
      s = discoverN(s, REQUIRED_DISCOVERIES);
      s = progressReducer(s, { type: 'START_PUZZLE' });
      s = progressReducer(s, { type: 'PUZZLE_SOLVED' });
      s = progressReducer(s, { type: s.phase === 'jumping' ? 'JUMP_DONE' : 'ENDING_DONE' });
    }
    expect(s.phase).toBe('finished');
    expect(s.componentsEarned).toHaveLength(ERAS.length);
  });

  it('ignores out-of-phase actions', () => {
    const s = explore();
    expect(progressReducer(s, { type: 'PUZZLE_SOLVED' })).toBe(s);
    expect(progressReducer(s, { type: 'JUMP_DONE' })).toBe(s);
    expect(progressReducer(s, { type: 'ENDING_DONE' })).toBe(s);
    expect(progressReducer(s, { type: 'CANCEL_PUZZLE' })).toBe(s);
  });

  it('toggles AI and lite mode, and keeps them on reset', () => {
    let s = progressReducer(explore(), { type: 'SET_AI', enabled: false });
    s = progressReducer(s, { type: 'SET_LITE', enabled: true });
    s = progressReducer(discoverN(s, 2), { type: 'RESET' });
    expect(s).toMatchObject({ aiEnabled: false, liteMode: true, phase: 'intro', discovered: [] });
  });
});

describe('sanitizeProgress', () => {
  it('returns defaults for garbage', () => {
    expect(sanitizeProgress(null)).toEqual(initialProgress);
    expect(sanitizeProgress('x')).toEqual(initialProgress);
  });

  it('clamps and filters fields, and resumes transient phases safely', () => {
    const s = sanitizeProgress({ eraIndex: 99, discovered: ['a', 3], componentsEarned: 'no', aiEnabled: false, phase: 'puzzle' });
    expect(s).toMatchObject({ eraIndex: ERAS.length - 1, discovered: ['a'], componentsEarned: [], aiEnabled: false, phase: 'explore' });
    expect(sanitizeProgress({ phase: 'ending' }).phase).toBe('finished');
    expect(sanitizeProgress({ phase: 'weird', eraIndex: 1.5 })).toMatchObject({ phase: 'intro', eraIndex: 0 });
  });
});

describe('nextStep', () => {
  it('maps phases to the next thing to do', () => {
    expect(nextStep(initialProgress)).toBe('watch-intro');
    expect(nextStep(explore())).toBe('explore');
    expect(nextStep(discoverN(explore(), REQUIRED_DISCOVERIES))).toBe('use-machine');
    expect(nextStep({ ...explore(), phase: 'puzzle' })).toBe('solve-puzzle');
    expect(nextStep({ ...explore(), phase: 'jumping' })).toBe('wait');
    expect(nextStep({ ...explore(), phase: 'finished' })).toBe('done');
  });
});
