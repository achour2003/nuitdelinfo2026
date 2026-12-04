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

  it('carries the central message', () => {
    expect([...INTRO, ...ENDING].some((l) => /comprendre comment on y/.test(l.text))).toBe(true);
  });
});
