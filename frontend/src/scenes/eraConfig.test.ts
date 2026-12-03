import { describe, expect, it } from 'vitest';
import { ERAS } from '../game/eras';
import { ENDING, INTRO, totalDuration } from './cinematics';
import { ERA_VISUALS, EXHIBIT_SLOTS, ROOM_HALF, visualFor } from './eraConfig';

describe('era visuals', () => {
  it('has a look for every era and the 2046 home', () => {
    for (const e of ERAS) expect(visualFor(e.id).title).toBe(e.years.replace(' – ', ' – '));
    expect(ERA_VISUALS.home2046.style).toBe('home');
  });

  it('uses valid hex colors', () => {
    for (const v of Object.values(ERA_VISUALS)) {
      for (const c of [v.wall, v.floor, v.ceiling, v.trim, v.accent, v.light, v.fog]) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('places every exhibit inside the room', () => {
    expect(EXHIBIT_SLOTS.length).toBeGreaterThanOrEqual(Math.max(...ERAS.map((e) => e.exhibits.length)));
    for (const [x, z] of EXHIBIT_SLOTS) {
      expect(Math.abs(x)).toBeLessThan(ROOM_HALF - 1);
      expect(Math.abs(z)).toBeLessThan(ROOM_HALF - 1);
    }
  });
});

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
