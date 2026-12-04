/**
 * Companion controls (défi B): the user stays in charge.
 * Persisted in localStorage and re-applied on load (hard rule #5).
 */
import { readJson, writeJson } from '../lib/storage';

export type CompanionMode = 'full' | 'essential';
export type Frequency = 'low' | 'normal' | 'high';

export interface CompanionSettings {
  /** Completely silent: no bubbles, no voice. */
  muted: boolean;
  /** 'essential' = only important messages (errors, blocked actions, goals). */
  mode: CompanionMode;
  /** How often Tiko may chatter (cooldown between non-essential lines). */
  frequency: Frequency;
  /** Bonus: repeats the next-step hint when the player seems stuck. */
  insistent: boolean;
  /** Optional speech synthesis. Off by default; every line is always shown as text. */
  voice: boolean;
}

export const SETTINGS_STORAGE_SLOT = 'museum.companion.v1';

export const DEFAULT_SETTINGS: CompanionSettings = {
  muted: false,
  mode: 'full',
  frequency: 'normal',
  insistent: false,
  voice: false,
};

/** Minimum delay between two non-essential lines, per frequency. */
export const CHATTER_COOLDOWN_MS: Record<Frequency, number> = {
  low: 60_000,
  normal: 20_000,
  high: 6_000,
};

export const INSISTENT_DELAY_MS = 45_000;

export function sanitizeSettings(raw: unknown): CompanionSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const r = raw as Partial<CompanionSettings>;
  return {
    muted: typeof r.muted === 'boolean' ? r.muted : DEFAULT_SETTINGS.muted,
    mode: r.mode === 'essential' || r.mode === 'full' ? r.mode : DEFAULT_SETTINGS.mode,
    frequency: r.frequency === 'low' || r.frequency === 'normal' || r.frequency === 'high' ? r.frequency : DEFAULT_SETTINGS.frequency,
    insistent: typeof r.insistent === 'boolean' ? r.insistent : DEFAULT_SETTINGS.insistent,
    voice: typeof r.voice === 'boolean' ? r.voice : DEFAULT_SETTINGS.voice,
  };
}

export function loadSettings(): CompanionSettings {
  return sanitizeSettings(readJson<unknown>(SETTINGS_STORAGE_SLOT, null));
}

export function saveSettings(settings: CompanionSettings): void {
  writeJson(SETTINGS_STORAGE_SLOT, settings);
}

export type Priority = 'important' | 'chatter';

/** Decide whether Tiko may speak right now. Pure, unit-tested. */
export function shouldSpeak(
  settings: CompanionSettings,
  priority: Priority,
  lastChatterAt: number,
  now: number,
): boolean {
  if (settings.muted) return false;
  if (priority === 'important') return true;
  if (settings.mode === 'essential') return false;
  return now - lastChatterAt >= CHATTER_COOLDOWN_MS[settings.frequency];
}
