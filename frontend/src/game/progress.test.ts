import { describe, expect, it } from 'vitest';
import { ERAS, REQUIRED_DISCOVERIES } from './eras';
import { canStartArcade, canStartExam, initialProgress, nextStep, progressReducer, sanitizeProgress } from './progress';
import type { Progress } from './types';

const explore = (over: Partial<Progress> = {}): Progress => ({ ...initialProgress, phase: 'explore', ...over });
const discoverN = (state: Progress, n: number) =>
  ERAS[state.eraIndex].exhibits.slice(0, n).reduce((s, x) => progressReducer(s, { type: 'DISCOVER', exhibitId: x.id }), state);
const arcadeIdx = ERAS.findIndex((e) => e.puzzle === 'breakout');
const quizIdx = ERAS.findIndex((e) => e.puzzle === 'quiz');

/** Clear the current room the way a player would. */
function clearRoom(s: Progress): Progress {
  s = discoverN(s, REQUIRED_DISCOVERIES);
  if (ERAS[s.eraIndex].puzzle === 'breakout') {
    s = progressReducer(s, { type: 'START_ARCADE' });
    s = progressReducer(s, { type: 'ARCADE_WON' });
  }
  s = progressReducer(s, { type: 'START_EXAM' });
  return progressReducer(s, { type: 'EXAM_PASSED' });
}

describe('progressReducer', () => {
  it('leaves the intro only once', () => {
    const s = progressReducer(initialProgress, { type: 'INTRO_DONE' });
    expect(s.phase).toBe('explore');
    expect(progressReducer(s, { type: 'INTRO_DONE' })).toBe(s);
  });

  it('records each discovery once', () => {
    const s1 = progressReducer(explore(), { type: 'DISCOVER', exhibitId: 'crispr' });
    expect(progressReducer(s1, { type: 'DISCOVER', exhibitId: 'crispr' })).toBe(s1);
  });

  it('gates the arcade behind discoveries (error prevention)', () => {
    let s = discoverN(explore({ eraIndex: arcadeIdx }), REQUIRED_DISCOVERIES - 1);
    expect(canStartArcade(s)).toBe(false);
    expect(progressReducer(s, { type: 'START_ARCADE' }).phase).toBe('explore');
    s = discoverN(s, REQUIRED_DISCOVERIES);
    expect(progressReducer(s, { type: 'START_ARCADE' }).phase).toBe('arcade');
  });

  it('in the arcade room, the exam needs the component won at the arcade', () => {
    let s = discoverN(explore({ eraIndex: arcadeIdx }), REQUIRED_DISCOVERIES);
    expect(canStartExam(s)).toBe(false);
    s = progressReducer(progressReducer(s, { type: 'START_ARCADE' }), { type: 'ARCADE_WON' });
    expect(s.phase).toBe('explore');
    expect(s.componentsEarned).toContain(ERAS[arcadeIdx].component.id);
    expect(canStartArcade(s)).toBe(false);
    expect(canStartExam(s)).toBe(true);
  });

  it('in quiz rooms, passing the exam gives the component and jumps', () => {
    let s = discoverN(explore({ eraIndex: quizIdx }), REQUIRED_DISCOVERIES);
    s = progressReducer(s, { type: 'START_EXAM' });
    expect(s.phase).toBe('exam');
    s = progressReducer(s, { type: 'EXAM_PASSED' });
    expect(s.componentsEarned).toEqual([ERAS[quizIdx].component.id]);
    expect(s.phase).toBe('jumping');
    s = progressReducer(s, { type: 'JUMP_DONE' });
    expect(s).toMatchObject({ eraIndex: quizIdx + 1, phase: 'explore' });
  });

  it('assembles fragments into the room component during the exam, once', () => {
    let s = discoverN(explore({ eraIndex: quizIdx }), REQUIRED_DISCOVERIES);
    s = progressReducer(s, { type: 'START_EXAM' });
    s = progressReducer(s, { type: 'FRAGMENTS_ASSEMBLED' });
    expect(s.componentsEarned).toEqual([ERAS[quizIdx].component.id]);
    expect(progressReducer(s, { type: 'FRAGMENTS_ASSEMBLED' })).toBe(s);
    expect(progressReducer(explore(), { type: 'FRAGMENTS_ASSEMBLED' }).componentsEarned).toEqual([]);
  });

  it('can cancel the arcade or the exam', () => {
    expect(progressReducer(explore({ phase: 'exam' }), { type: 'CANCEL' }).phase).toBe('explore');
    expect(progressReducer(explore({ phase: 'arcade' }), { type: 'CANCEL' }).phase).toBe('explore');
  });

  it('plays the whole game 2006 -> 2046', () => {
    let s = progressReducer(initialProgress, { type: 'INTRO_DONE' });
    for (let i = 0; i < ERAS.length; i++) {
      s = clearRoom(s);
      s = progressReducer(s, { type: s.phase === 'jumping' ? 'JUMP_DONE' : 'ENDING_DONE' });
    }
    expect(s.phase).toBe('finished');
    expect(s.componentsEarned).toHaveLength(ERAS.length);
  });

  it('ignores out-of-phase actions', () => {
    const s = explore();
    for (const type of ['ARCADE_WON', 'EXAM_PASSED', 'JUMP_DONE', 'ENDING_DONE', 'CANCEL'] as const) {
      expect(progressReducer(s, { type })).toBe(s);
    }
  });

  it('remembers the tutorial, AI and lite mode across a reset', () => {
    let s = progressReducer(explore(), { type: 'TUTORIAL_DONE' });
    expect(progressReducer(s, { type: 'TUTORIAL_DONE' })).toBe(s);
    s = progressReducer(s, { type: 'SET_AI', enabled: false });
    s = progressReducer(s, { type: 'SET_LITE', enabled: true });
    s = progressReducer(discoverN(s, 2), { type: 'RESET' });
    expect(s).toMatchObject({ aiEnabled: false, liteMode: true, tutorialDone: true, phase: 'intro', discovered: [] });
  });
});

describe('sanitizeProgress', () => {
  it('returns defaults for garbage', () => {
    expect(sanitizeProgress(null)).toEqual(initialProgress);
    expect(sanitizeProgress('x')).toEqual(initialProgress);
  });

  it('clamps and filters fields, and resumes transient phases safely', () => {
    const s = sanitizeProgress({ eraIndex: 99, discovered: ['a', 3], componentsEarned: 'no', aiEnabled: false, phase: 'exam', tutorialDone: true });
    expect(s).toMatchObject({ eraIndex: ERAS.length - 1, discovered: ['a'], componentsEarned: [], aiEnabled: false, phase: 'explore', tutorialDone: true });
    expect(sanitizeProgress({ phase: 'arcade' }).phase).toBe('explore');
    expect(sanitizeProgress({ phase: 'ending' }).phase).toBe('finished');
    expect(sanitizeProgress({ phase: 'weird', eraIndex: 1.5 })).toMatchObject({ phase: 'intro', eraIndex: 0 });
  });
});

describe('nextStep', () => {
  it('maps the state to the next thing to do', () => {
    expect(nextStep(initialProgress)).toBe('watch-intro');
    expect(nextStep(explore({ eraIndex: quizIdx }))).toBe('explore');
    expect(nextStep(discoverN(explore({ eraIndex: arcadeIdx }), REQUIRED_DISCOVERIES))).toBe('play-arcade');
    expect(nextStep(discoverN(explore({ eraIndex: quizIdx }), REQUIRED_DISCOVERIES))).toBe('take-exam');
    expect(nextStep(explore({ phase: 'arcade' }))).toBe('in-arcade');
    expect(nextStep(explore({ phase: 'exam' }))).toBe('in-exam');
    expect(nextStep(explore({ phase: 'jumping' }))).toBe('wait');
    expect(nextStep(explore({ phase: 'finished' }))).toBe('done');
  });
});
