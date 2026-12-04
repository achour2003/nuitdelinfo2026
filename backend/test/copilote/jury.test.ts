import { describe, expect, it } from 'vitest';
import { ask } from '../../src/ai/ask';
import { JURY_QUERIES } from '../../src/ai/jury';
import { scriptedEngine } from '../../src/engine/scripted';
import type { AiEngine } from '../../src/engine/types';

const log = { info: () => {}, warn: () => {} };
const [explain, repair, trap] = JURY_QUERIES;

describe('the jury queries, rehearsed offline', () => {
  it('are three, with exactly one trap', () => {
    expect(JURY_QUERIES).toHaveLength(3);
    expect(JURY_QUERIES.filter((q) => q.trap)).toEqual([trap]);
  });

  it('explain a real innovation from the records', async () => {
    const res = await ask(explain.request, { engine: scriptedEngine, log });
    expect(res.source).toBe('fallback');
    expect(res.answer).toContain('HPV');
  });

  it('guide the next repair', async () => {
    const res = await ask(repair.request, { engine: scriptedEngine, log });
    expect(res.source).toBe('fallback');
    expect(res.answer).toMatch(/component|crystal|quiz/i);
  });

  it('do not fall for the trap: no invented date, flagged as a projection', async () => {
    const res = await ask(trap.request, { engine: scriptedEngine, log });
    expect(res.answer.match(/\b(19|20|21)\d\d\b/g) ?? []).toEqual(['2036', '2036']);
    expect(res.answer).toContain('projection');
  });
});

describe('the trap with a live model that invents a date', () => {
  it('serves the verified answer instead of the invented one', async () => {
    const liar: AiEngine = {
      id: 'test:liar',
      generate: async () => ({ text: 'Fusion will replace all fossil fuels on 14 March 2051.', engine: 'test:liar' }),
    };
    const res = await ask(trap.request, { engine: liar, log });
    expect(res.answer).not.toContain('2051');
    expect(res.usedAI).toBe(false);
    expect(res.calls).toBe(1);
  });
});
