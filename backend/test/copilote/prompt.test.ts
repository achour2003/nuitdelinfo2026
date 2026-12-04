import { describe, expect, it } from 'vitest';
import { buildCompanionPrompt } from '../../src/ai/prompt';
import { retrieve } from '../../src/rag/retriever';

describe('buildCompanionPrompt', () => {
  it('pins the mission state and the retrieved facts', () => {
    const prompt = buildCompanionPrompt({ era: '2016', intent: 'repair', docs: retrieve('AI', '2016') });
    expect(prompt).toContain('sync crystal');
    expect(prompt).toContain('AlphaGo');
    expect(prompt).not.toContain('Solar power');
    expect(prompt).toContain('Give the next step from MISSION STATE');
  });

  it("falls back to the whole era's facts and flags projections", () => {
    const prompt = buildCompanionPrompt({ era: '2036', intent: 'explain', docs: [] });
    expect(prompt).toContain('First fusion pilot plants');
    expect(prompt).toContain('Clean regional air travel');
    expect(prompt).toContain('[projection, not certain]');
  });

  it('carries the game context and the last 6 chat turns', () => {
    const history = Array.from({ length: 8 }, (_, n) => ({ role: n % 2 ? ('companion' as const) : ('player' as const), text: `turn ${n}` }));
    const prompt = buildCompanionPrompt({ era: '2006', intent: 'hint', docs: [], context: 'breakout won', history });
    expect(prompt).toContain('Extra game context: breakout won');
    expect(prompt).not.toContain('YOU: turn 1');
    expect(prompt).toContain('PLAYER: turn 2');
    expect(prompt).toContain('YOU: turn 7');
  });
});
