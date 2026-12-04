import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeAudioContext } from '../test/fakeAudio';
import { AUDIO_PREF, audio } from './audio';

describe('audio engine', () => {
  afterEach(() => {
    audio.disable();
    vi.unstubAllGlobals();
  });

  it('stays silent while sound is off', () => {
    expect(audio.speak('Bonjour')).toBe(0);
  });

  it('turns on, remembers the choice and makes Tiko beep longer for longer lines', async () => {
    const fake = fakeAudioContext();
    fake.install();
    expect(await audio.enable()).toBe(true);
    expect(localStorage.getItem(AUDIO_PREF)).toBe('true');
    const before = fake.sounds.length;
    const short = audio.speak('Salut');
    const afterShort = fake.sounds.length;
    const long = audio.speak('x'.repeat(140));
    expect(afterShort - before).toBeGreaterThanOrEqual(3);
    expect(fake.sounds.length - afterShort).toBeGreaterThan(afterShort - before);
    expect(long).toBeGreaterThan(short);
    audio.play('teleport');
    audio.disable();
    expect(localStorage.getItem(AUDIO_PREF)).toBe('false');
  });
});
