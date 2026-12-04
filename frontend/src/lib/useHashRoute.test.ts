import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { navigate, parseRoute, useHashRoute } from './useHashRoute';

describe('parseRoute', () => {
  it('maps hashes to pages', () => {
    expect(parseRoute('')).toBe('home');
    expect(parseRoute('#/')).toBe('home');
    expect(parseRoute('#/museum')).toBe('museum');
    expect(parseRoute('#/copilot')).toBe('copilot');
    expect(parseRoute('#/unknown')).toBe('home');
  });

  it('sends /admin/logs and #/admin/logs to the incident console', () => {
    expect(parseRoute('#/admin/logs')).toBe('admin');
    expect(parseRoute('', '/admin/logs')).toBe('admin');
    expect(parseRoute('', '/admin')).toBe('admin');
    expect(parseRoute('', '/administration')).toBe('home');
  });
});

describe('useHashRoute', () => {
  afterEach(() => navigate('home'));

  it('follows hash changes, admin included', () => {
    const { result } = renderHook(() => useHashRoute());
    expect(result.current).toBe('home');
    act(() => {
      navigate('admin');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(result.current).toBe('admin');
  });
});
