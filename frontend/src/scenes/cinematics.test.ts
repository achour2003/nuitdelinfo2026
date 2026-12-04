import { describe, expect, it } from 'vitest';
import { ENDING, INTRO, totalDuration } from './cinematics';

describe('cinematics', () => {
  it('intro jumps from 2046 to 2006 and ending jumps home', () => {
    expect(INTRO.some((l) => l.cue === 'teleport')).toBe(true);
    expect(ENDING.some((l) => l.cue === 'teleportHome')).toBe(true);
  });

  it('stays short enough for a 5-minute jury demo', () => {
    expect(totalDuration(INTRO)).toBeLessThan(60_000);
    expect(totalDuration(ENDING)).toBeLessThan(40_000);
  });

  it('ends with a line about keeping the repair notes', () => {
    expect(ENDING.some((l) => /laisse le carnet/.test(l.text))).toBe(true);
  });
});
