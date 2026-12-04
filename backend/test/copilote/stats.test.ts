import { describe, expect, it } from 'vitest';
import { createAiStats } from '../../src/mlops/stats';

describe('createAiStats', () => {
  it('starts at zero', () => {
    expect(createAiStats().snapshot()).toEqual({
      actions: 0,
      aiCalls: 0,
      callsPerAction: 0,
      bySource: { ai: 0, fallback: 0, refused: 0 },
      feedback: { up: 0, down: 0 },
    });
  });

  it('counts model calls per player action and answers per source', () => {
    const stats = createAiStats();
    stats.recordAnswer({ id: 'a', source: 'ai', calls: 1 });
    stats.recordAnswer({ id: 'b', source: 'fallback', calls: 1 });
    stats.recordAnswer({ id: 'c', source: 'refused', calls: 0 });
    expect(stats.snapshot()).toMatchObject({
      actions: 3,
      aiCalls: 2,
      callsPerAction: 0.67,
      bySource: { ai: 1, fallback: 1, refused: 1 },
    });
  });

  it('counts one vote per answer: a second vote replaces the first', () => {
    const stats = createAiStats();
    stats.recordAnswer({ id: 'a', source: 'ai', calls: 1 });
    stats.recordAnswer({ id: 'b', source: 'ai', calls: 1 });
    expect(stats.recordFeedback('a', 'up')).toBe(true);
    expect(stats.recordFeedback('b', 'up')).toBe(true);
    expect(stats.recordFeedback('a', 'down')).toBe(true);
    expect(stats.snapshot().feedback).toEqual({ up: 1, down: 1 });
  });

  it('refuses a vote on an unknown or forgotten answer', () => {
    const stats = createAiStats(2);
    stats.recordAnswer({ id: 'a', source: 'ai', calls: 1 });
    stats.recordAnswer({ id: 'b', source: 'ai', calls: 1 });
    stats.recordAnswer({ id: 'c', source: 'ai', calls: 1 });
    expect(stats.recordFeedback('nope', 'up')).toBe(false);
    expect(stats.recordFeedback('a', 'up')).toBe(false);
    expect(stats.recordFeedback('c', 'up')).toBe(true);
    expect(stats.snapshot().feedback).toEqual({ up: 1, down: 0 });
  });
});
