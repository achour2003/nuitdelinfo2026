import { describe, expect, it } from 'vitest';
import { scriptedEngine } from '../../src/engine/scripted';
import type { RetrievedDoc } from '../../src/engine/types';

const fusion: RetrievedDoc = {
  era: '2036',
  field: 'energy',
  title: 'First fusion pilot plants',
  text: 'First fusion pilot plants (2036, energy): Experimental plants aim to make clean power like the Sun.',
  projected: true,
  score: 1,
};

describe('scripted engine (degraded-mode floor)', () => {
  it('speaks the retrieved fact as museum history', async () => {
    const res = await scriptedEngine.generate({ question: 'fusion?', era: '2036', intent: 'explain', docs: [fusion] });
    expect(res.engine).toBe('scripted');
    expect(res.text).toContain('fusion pilot plants');
    expect(res.text).toMatch(/^En 2036 :/);
    expect(res.text).not.toContain('projection');
  });

  it('falls back to the scripted answer without a fact or for game intents', async () => {
    const explain = await scriptedEngine.generate({ question: 'hello', era: '2016', intent: 'explain', docs: [] });
    expect(explain.text).toContain('AlphaGo');
    const repair = await scriptedEngine.generate({ question: 'what now?', era: '2006', intent: 'repair', docs: [fusion] });
    expect(repair.text).toContain('bobine chronale');
  });
});
