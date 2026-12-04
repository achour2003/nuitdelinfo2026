import { describe, expect, it } from 'vitest';
import { LIMITS, buildAskRequest, toApiEra } from './ai';

describe('companion API client (shared/ai.ts contract)', () => {
  it('names eras by year', () => {
    expect(toApiEra('e2006')).toBe('2006');
    expect(toApiEra('e2036')).toBe('2036');
  });

  it('builds a request that passes the backend schema', () => {
    const history = Array.from({ length: 9 }, (_, i) => ({ role: i % 2 ? 'companion' : 'player', text: `t${i}` }) as const);
    const req = buildAskRequest({ question: `  ${'q'.repeat(600)}  `, era: 'e2016', intent: 'hint', context: 'c'.repeat(700), history: [...history, { role: 'player', text: '   ' }] });
    expect(req.era).toBe('2016');
    expect(req.intent).toBe('hint');
    expect(req.question.length).toBe(LIMITS.question);
    expect(req.context?.length).toBe(LIMITS.context);
    expect(req.history).toHaveLength(LIMITS.history);
    expect(req.history?.[0].text).toBe('t3');
  });

  it('omits empty optional fields (additionalProperties: false)', () => {
    expect(buildAskRequest({ question: 'Salut', era: 'e2026' })).toEqual({ question: 'Salut', era: '2026' });
  });
});
