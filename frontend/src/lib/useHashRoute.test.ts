import { describe, expect, it } from 'vitest';
import { parseRoute } from './useHashRoute';

describe('parseRoute', () => {
  it('maps hashes to pages', () => {
    expect(parseRoute('')).toBe('home');
    expect(parseRoute('#/')).toBe('home');
    expect(parseRoute('#/museum')).toBe('museum');
    expect(parseRoute('#/copilot')).toBe('copilot');
    expect(parseRoute('#/unknown')).toBe('home');
  });
});
