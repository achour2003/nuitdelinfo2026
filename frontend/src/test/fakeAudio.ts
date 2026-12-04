import { vi } from 'vitest';

/**
 * Minimal fake of the Web Audio graph for tests: every node connects and returns
 * its target, and every created oscillator/source is recorded so tests can count
 * sounds or fire their `onended` callbacks.
 */
export function fakeAudioContext() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const sounds: Record<string, unknown>[] = [];
  const node = (): Record<string, unknown> => {
    const n: Record<string, unknown> = {
      gain: param(),
      frequency: param(),
      Q: param(),
      delayTime: param(),
      threshold: param(),
      ratio: param(),
      start: vi.fn(),
      stop: vi.fn(),
      disconnect: vi.fn(),
      type: '',
    };
    n.connect = vi.fn((target: unknown) => target ?? n);
    return n;
  };
  const sound = () => {
    const s = node();
    sounds.push(s);
    return s;
  };
  const ctx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 8000,
    destination: node(),
    createGain: node,
    createDynamicsCompressor: node,
    createDelay: node,
    createBiquadFilter: node,
    createBufferSource: sound,
    createBuffer: () => ({ getChannelData: () => new Float32Array(10) }),
    createOscillator: sound,
    resume: vi.fn().mockResolvedValue(undefined),
    suspend: vi.fn().mockResolvedValue(undefined),
  };
  /** Install it as the browser's AudioContext. */
  const install = () =>
    vi.stubGlobal('AudioContext', function () {
      return ctx;
    });
  /** Pretend every sound finished playing (runs their clean-up). */
  const endAll = () => sounds.forEach((s) => (s.onended as (() => void) | undefined)?.());
  return { ctx, sounds, install, endAll };
}
