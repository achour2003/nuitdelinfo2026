import { beforeEach, describe, expect, it } from 'vitest';
import { CHATTER_COOLDOWN_MS, DEFAULT_SETTINGS, SETTINGS_STORAGE_SLOT, loadSettings, sanitizeSettings, saveSettings, shouldSpeak } from './settings';

describe('companion settings persistence (défi B)', () => {
  beforeEach(() => localStorage.clear());

  it('defaults when nothing is stored', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('remembers the user choice across reloads', () => {
    saveSettings({ ...DEFAULT_SETTINGS, muted: true, frequency: 'low', insistent: true });
    expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_SLOT) as string).muted).toBe(true);
    expect(loadSettings()).toMatchObject({ muted: true, frequency: 'low', insistent: true });
  });

  it('survives corrupted storage', () => {
    localStorage.setItem(SETTINGS_STORAGE_SLOT, '{not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ muted: 'yes', mode: 'loud', frequency: 'always' })).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ mode: 'essential', voice: true })).toMatchObject({ mode: 'essential', voice: true });
  });
});

describe('shouldSpeak', () => {
  const now = 1_000_000;
  it('never speaks when muted', () => {
    expect(shouldSpeak({ ...DEFAULT_SETTINGS, muted: true }, 'important', 0, now)).toBe(false);
  });
  it('always lets important messages through otherwise', () => {
    expect(shouldSpeak({ ...DEFAULT_SETTINGS, mode: 'essential' }, 'important', now, now)).toBe(true);
  });
  it('drops chatter in essential mode', () => {
    expect(shouldSpeak({ ...DEFAULT_SETTINGS, mode: 'essential' }, 'chatter', 0, now)).toBe(false);
  });
  it('rate-limits chatter by frequency', () => {
    const s = { ...DEFAULT_SETTINGS, frequency: 'normal' as const };
    expect(shouldSpeak(s, 'chatter', now - 1000, now)).toBe(false);
    expect(shouldSpeak(s, 'chatter', now - CHATTER_COOLDOWN_MS.normal, now)).toBe(true);
    expect(CHATTER_COOLDOWN_MS.low).toBeGreaterThan(CHATTER_COOLDOWN_MS.high);
  });
});
