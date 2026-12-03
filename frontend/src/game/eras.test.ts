import { describe, expect, it } from 'vitest';
import { ALL_EXHIBITS, ERAS, REQUIRED_DISCOVERIES, findExhibit, getEra, getEraById } from './eras';

describe('museum content', () => {
  it('has 4 eras covering 2006 -> 2046 without gaps', () => {
    expect(ERAS.map((e) => e.startYear)).toEqual([2006, 2016, 2026, 2036]);
    ERAS.forEach((e) => expect(e.endYear - e.startYear).toBe(10));
  });

  it('gives every era enough exhibits, a component and a valid quiz', () => {
    for (const era of ERAS) {
      expect(era.exhibits.length).toBeGreaterThanOrEqual(REQUIRED_DISCOVERIES);
      expect(era.exhibits.length).toBeLessThanOrEqual(5);
      expect(era.component.name).toBeTruthy();
      expect(era.quiz.length).toBeGreaterThan(0);
      for (const q of era.quiz) expect(q.answer).toBeLessThan(q.choices.length);
      for (const x of era.exhibits) expect(x.era).toBe(era.id);
    }
  });

  it('uses unique ids', () => {
    const ids = ALL_EXHIBITS.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    const comps = ERAS.map((e) => e.component.id);
    expect(new Set(comps).size).toBe(comps.length);
  });

  it('flags imagined futures as speculative and the past as real', () => {
    for (const x of ALL_EXHIBITS) {
      expect(x.speculative).toBe(x.era === 'e2026' || x.era === 'e2036');
    }
  });

  it('has exactly one breakout era (Casse-site)', () => {
    expect(ERAS.filter((e) => e.puzzle === 'breakout')).toHaveLength(1);
  });

  it('looks things up safely', () => {
    expect(getEra(-3).id).toBe('e2006');
    expect(getEra(42).id).toBe('e2036');
    expect(getEraById('e2016')?.years).toBe('2016 – 2026');
    expect(findExhibit('crispr')?.year).toBe('2012');
    expect(findExhibit('nope')).toBeUndefined();
  });
});
