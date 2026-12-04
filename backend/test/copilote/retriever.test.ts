import { describe, expect, it } from 'vitest';
import { retrieve, tokenize } from '../../src/rag/retriever';

describe('retriever (local TF-IDF knowledge base)', () => {
  it('finds the era fact matching the question', () => {
    const [top] = retrieve('tell me about the vaccine', '2006');
    expect(top?.title).toMatch(/HPV/);
    expect(top?.score).toBeGreaterThan(0);
    expect(top).not.toHaveProperty('tokens');
  });

  it("returns the era's headline fact for a generic question", () => {
    expect(retrieve('hey, what was invented in 2016?', '2016')).toEqual([expect.objectContaining({ title: 'AlphaGo beats a Go champion', score: 1 })]);
  });

  it("returns nothing for a topic the era doesn't know (no fake match on the year)", () => {
    expect(retrieve('teleportation in 2006', '2006')).toEqual([]);
  });

  it('keeps only facts above the score threshold, best first', () => {
    const docs = retrieve('energy batteries solar', '2026', { k: 2 });
    expect(docs.length).toBeLessThanOrEqual(2);
    expect(docs[0]?.title).toBe('Grid-scale batteries');
    expect(retrieve('energy', '2026', { minScore: 2 })).toEqual([]);
  });

  it('drops filler words', () => {
    expect(tokenize('Hey, what was the big innovation?')).toEqual([]);
  });
});
