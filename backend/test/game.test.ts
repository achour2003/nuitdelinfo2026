import { describe, expect, it } from 'vitest';
import { ERA_IDS } from '../../shared/types';
import { COMPONENTS, componentForEra, INNOVATIONS } from '../src/game/data';
import {
  applyUpdate,
  earnComponent,
  InvalidProgressError,
  isFinished,
  newProgress,
  nextEra,
} from '../src/game/progress';

const now = new Date('2026-12-04T00:00:00Z');

describe('seed data', () => {
  it('has at least one innovation and exactly one component per era', () => {
    for (const era of ERA_IDS) {
      expect(INNOVATIONS.some((i) => i.era === era)).toBe(true);
      expect(COMPONENTS.filter((c) => c.era === era)).toHaveLength(1);
    }
  });

  it('marks only the imagined eras as speculative', () => {
    for (const innovation of INNOVATIONS) {
      expect(innovation.speculative).toBe(innovation.era === '2026' || innovation.era === '2036');
    }
  });

  it('has valid quiz answers', () => {
    for (const { quiz } of INNOVATIONS) {
      expect(quiz.choices[quiz.answerIndex]).toBeDefined();
    }
  });

  it('throws for an era with no component', () => {
    expect(() => componentForEra('1999' as never)).toThrow(/No component/);
  });
});

describe('progress rules', () => {
  it('starts in 2006 with nothing earned', () => {
    expect(newProgress('p1', now)).toMatchObject({
      currentEra: '2006',
      componentsEarned: [],
      finished: false,
    });
  });

  it('knows the era order', () => {
    expect(nextEra('2006')).toBe('2016');
    expect(nextEra('2036')).toBeUndefined();
  });

  it('earning a component moves to the next era, once', () => {
    const first = earnComponent(newProgress('p1', now), '2006', now);
    expect(first.earned).toBe('temporal-coil');
    expect(first.progress.currentEra).toBe('2016');

    const again = earnComponent(first.progress, '2006', now);
    expect(again.earned).toBeUndefined();
    expect(again.progress).toBe(first.progress);
  });

  it('earning every component finishes the game and stays in 2036', () => {
    let progress = newProgress('p1', now);
    for (const era of ERA_IDS) progress = earnComponent(progress, era, now).progress;
    expect(progress.finished).toBe(true);
    expect(progress.currentEra).toBe('2036');
    expect(isFinished(progress.componentsEarned)).toBe(true);
  });

  it('applies partial updates and removes duplicates', () => {
    const updated = applyUpdate(
      newProgress('p1', now),
      { aiEnabled: false, componentsEarned: ['temporal-coil', 'temporal-coil'] },
      now,
    );
    expect(updated).toMatchObject({ aiEnabled: false, componentsEarned: ['temporal-coil'], currentEra: '2006' });
  });

  it('rejects unknown components', () => {
    expect(() => applyUpdate(newProgress('p1', now), { componentsEarned: ['nope'] }, now)).toThrow(
      InvalidProgressError,
    );
  });
});
