import { describe, expect, it } from 'vitest';
import { sessionId } from './session';

describe('sessionId', () => {
  it('is stable for the tab and matches the backend format', () => {
    const a = sessionId();
    expect(a).toMatch(/^[A-Za-z0-9_-]{6,64}$/);
    expect(sessionId()).toBe(a);
    expect(sessionStorage.getItem('tempora.session')).toBe(a);
  });
});
