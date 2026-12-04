import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_PREF, audio } from './audio';

/** Minimal fake of the Web Audio graph: every node connects and returns itself. */
function fakeContext() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const node = (): Record<string, unknown> => {
    const n: Record<string, unknown> = {
      gain: param(), frequency: param(), Q: param(), delayTime: param(), threshold: param(), ratio: param(),
      start: vi.fn(), stop: vi.fn(), disconnect: vi.fn(), type: '',
    };
    n.connect = vi.fn((target: unknown) => target ?? n);
    return n;
  };
  const oscillators: unknown[] = [];
  const ctx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 8000,
    destination: node(),
    createGain: node,
    createDynamicsCompressor: node,
    createDelay: node,
    createBiquadFilter: node,
    createBufferSource: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(10) }),
    createOscillator: () => {
      const o = node();
      oscillators.push(o);
      return o;
    },
    resume: vi.fn().mockResolvedValue(undefined),
    suspend: vi.fn().mockResolvedValue(undefined),
  };
  return { ctx, oscillators };
}

describe('audio engine', () => {
  afterEach(() => {
    audio.disable();
    vi.unstubAllGlobals();
  });

  it('stays silent while sound is off', () => {
    expect(audio.speak('Bonjour')).toBe(0);
  });

  it('turns on, remembers the choice and makes Tiko beep longer for longer lines', async () => {
    const { ctx, oscillators } = fakeContext();
    vi.stubGlobal('AudioContext', function () {
      return ctx;
    });
    expect(await audio.enable()).toBe(true);
    expect(localStorage.getItem(AUDIO_PREF)).toBe('true');
    const before = oscillators.length;
    const short = audio.speak('Salut');
    const afterShort = oscillators.length;
    const long = audio.speak('x'.repeat(140));
    expect(afterShort - before).toBeGreaterThanOrEqual(3);
    expect(oscillators.length - afterShort).toBeGreaterThan(afterShort - before);
    expect(long).toBeGreaterThan(short);
    audio.play('teleport');
    audio.disable();
    expect(localStorage.getItem(AUDIO_PREF)).toBe('false');
  });
});
