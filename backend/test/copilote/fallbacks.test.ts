import { describe, expect, it } from 'vitest';
import { ASK_INTENTS, ERAS, eraOf } from '../../../shared/ai';
import { ERA_RULES } from '../../../shared/catalog';
import { COMPONENT, fallbackAnswer, missionState } from '../../src/ai/fallbacks';

describe('fallbackAnswer (degraded mode)', () => {
  it('answers every era and intent', () => {
    for (const era of ERAS) {
      for (const intent of ASK_INTENTS) {
        expect(fallbackAnswer(intent, era, 'anything').length).toBeGreaterThan(0);
      }
    }
  });

  it('matches the innovation the question names', () => {
    expect(fallbackAnswer('explain', '2016', 'tell me about AI')).toContain('AlphaGo');
  });

  it('tells future eras as facts of the museum, in French', () => {
    const answer = fallbackAnswer('explain', '2036', 'energy');
    expect(answer).toMatch(/^En 2036, une grande avancée/);
    expect(answer.toLowerCase()).not.toContain('projection');
  });

  it('names the era component from the shared catalog', () => {
    expect(COMPONENT['2006']).toBe('bobine chronale');
    expect(fallbackAnswer('repair', '2036', '')).toContain('cellule de fusion');
    expect(missionState('2016').nextStep).toContain('cristal de synchronisation');
  });

  it('hints without solving the puzzle', () => {
    expect(fallbackAnswer('hint', '2026', '')).toMatch(/inventions/);
  });
});

describe('eraOf', () => {
  it('maps every catalog era id to a companion era', () => {
    expect(ERA_RULES.map((rule) => eraOf(rule.id))).toEqual([...ERAS]);
  });
});
