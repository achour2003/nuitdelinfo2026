import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeAudioContext } from '../test/fakeAudio';
import { audio, type Sfx } from './audio';

const ALL_SFX: Sfx[] = ['click', 'open', 'discover', 'success', 'glitch', 'teleport', 'arrive'];

describe('audio engine: effects, music and tab visibility', () => {
  // The engine keeps the first context it creates, so the whole block shares one fake.
  const fake = fakeAudioContext();
  beforeEach(async () => {
    vi.useFakeTimers();
    fake.ctx.state = 'running';
    fake.install();
    await audio.enable();
  });
  afterEach(() => {
    audio.disable();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('plays every sound effect and cleans its nodes up afterwards', () => {
    for (const fx of ALL_SFX) {
      const before = fake.sounds.length;
      audio.play(fx);
      expect(fake.sounds.length, fx).toBeGreaterThan(before);
    }
    fake.endAll();
    expect(fake.sounds.every((s) => (s.disconnect as ReturnType<typeof vi.fn>).mock.calls.length > 0)).toBe(true);
  });

  it('keeps the music going, one chord per era, and skips it while the tab is hidden', () => {
    audio.setEra(9); // clamped to the last era
    const before = fake.sounds.length;
    vi.advanceTimersByTime(7000);
    expect(fake.sounds.length).toBeGreaterThan(before);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const whileHidden = fake.sounds.length;
    vi.advanceTimersByTime(7000);
    expect(fake.sounds.length).toBe(whileHidden);
    hidden.mockRestore();
  });

  it('pauses with the tab and resumes without forgetting the choice', () => {
    audio.pause();
    expect(fake.ctx.suspend).toHaveBeenCalled();
    audio.resume();
    expect(fake.ctx.resume).toHaveBeenCalled();
    expect(audio.wanted).toBe(true);
  });

  it('stays quiet when the context is not running', () => {
    fake.ctx.state = 'suspended';
    const before = fake.sounds.length;
    audio.play('success');
    expect(audio.speak('Bonjour')).toBe(0);
    expect(fake.sounds.length).toBe(before);
  });
});

describe('audio engine without Web Audio', () => {
  it('reports failure instead of crashing', async () => {
    vi.stubGlobal('AudioContext', function () {
      throw new Error('no audio');
    });
    // A fresh engine instance: the shared one may already hold a context.
    vi.resetModules();
    const { audio: fresh } = await import('./audio');
    expect(await fresh.enable()).toBe(false);
    expect(fresh.on).toBe(false);
    vi.unstubAllGlobals();
  });
});
