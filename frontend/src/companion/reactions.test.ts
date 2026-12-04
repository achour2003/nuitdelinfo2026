import { describe, expect, it } from 'vitest';
import { REACTIONS, fill, react, type Situation } from './reactions';

describe('Tiko reactions', () => {
  it('covers at least 3 distinct situations (défi B)', () => {
    expect(Object.keys(REACTIONS).length).toBeGreaterThanOrEqual(3);
    const moods = new Set(Object.values(REACTIONS).map((r) => r.mood));
    expect(moods.size).toBeGreaterThanOrEqual(3);
  });

  it('fills placeholders and leaves unknown ones visible', () => {
    expect(fill('{a} et {b}', { a: 1 })).toBe('1 et {b}');
  });

  it('builds a reaction with mood and priority', () => {
    const r = react('blocked', { missing: 2 }, () => 0);
    expect(r).toMatchObject({ situation: 'blocked', mood: 'worried', priority: 'important' });
    expect(r.text).toContain('2');
  });

  it('never returns an empty line', () => {
    (Object.keys(REACTIONS) as Situation[]).forEach((s) => {
      expect(react(s, {}, () => 0.999).text.length).toBeGreaterThan(0);
    });
  });
});
