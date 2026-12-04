/**
 * Tempora's sound: one AudioContext, a master chain (gain → compressor) and two buses
 * (music, effects). Everything is synthesized: no audio files to load.
 * Off until the player turns it on (browsers require a user gesture); the choice is remembered.
 */
import { readJson, writeJson } from './storage';

export const AUDIO_PREF = 'tempora.audio';

export type Sfx = 'click' | 'discover' | 'success' | 'glitch' | 'teleport' | 'arrive' | 'open';

/** One chord per era (MIDI notes), from warm 2006 to bright 2036. */
const ERA_CHORDS = [
  [50, 57, 62, 66],
  [47, 54, 59, 62],
  [45, 52, 57, 61],
  [43, 50, 55, 59],
];
const BEEP_SCALE = [72, 74, 76, 79, 81, 84, 86, 88]; // pentatonic-ish, bright robot voice

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

class AudioEngine {
  private ctx: AudioContext | null = null;
  private music: GainNode | null = null;
  private sfx: GainNode | null = null;
  private padTimer: number | null = null;
  private era = 0;
  private speaking = 0;
  on = false;
  wanted: boolean = readJson<boolean>(AUDIO_PREF, false);

  /** Create/resume the context. Must be called from a user gesture the first time. */
  async enable(): Promise<boolean> {
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const master = ctx.createGain();
        master.gain.value = 0.8;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 4;
        master.connect(comp).connect(ctx.destination);
        // Music: a soft echo makes the pad feel like a big hall.
        const music = ctx.createGain();
        music.gain.value = 0.5;
        const delay = ctx.createDelay(1);
        delay.delayTime.value = 0.32;
        const feedback = ctx.createGain();
        feedback.gain.value = 0.28;
        const wet = ctx.createGain();
        wet.gain.value = 0.25;
        music.connect(master);
        music.connect(delay);
        delay.connect(feedback).connect(delay);
        delay.connect(wet).connect(master);
        const sfx = ctx.createGain();
        sfx.gain.value = 0.9;
        sfx.connect(master);
        Object.assign(this, { ctx, music, sfx });
      }
      await this.ctx!.resume();
      this.on = true;
      this.setWanted(true);
      this.startPad();
      return true;
    } catch {
      this.on = false;
      return false;
    }
  }

  disable(): void {
    this.on = false;
    this.setWanted(false);
    this.stopPad();
    void this.ctx?.suspend();
  }

  /** Tab hidden: go quiet without forgetting the player's choice. */
  pause(): void {
    if (this.on) void this.ctx?.suspend();
  }

  resume(): void {
    if (this.on) void this.ctx?.resume().catch(() => undefined);
  }

  private setWanted(v: boolean): void {
    this.wanted = v;
    writeJson(AUDIO_PREF, v);
  }

  setEra(index: number): void {
    this.era = Math.max(0, Math.min(ERA_CHORDS.length - 1, index));
  }

  private ready(): AudioContext | null {
    return this.on && this.ctx && this.ctx.state === 'running' ? this.ctx : null;
  }

  /** A tone with a soft attack/release envelope. */
  private tone(bus: GainNode, freq: number, when: number, length: number, gain: number, type: OscillatorType = 'sine', glideTo?: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, when + length);
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain, when + Math.min(0.02 + length * 0.15, 0.6));
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.connect(env).connect(bus);
    osc.start(when);
    osc.stop(when + length + 0.05);
    osc.onended = () => {
      osc.disconnect();
      env.disconnect();
    };
  }

  /** Filtered white noise: whooshes, glitches. */
  private noise(when: number, length: number, gain: number, from: number, to: number): void {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(from, when);
    filter.frequency.exponentialRampToValueAtTime(to, when + length);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain, when + length * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    src.connect(filter).connect(env).connect(this.sfx!);
    src.start(when);
    src.onended = () => {
      src.disconnect();
      env.disconnect();
    };
  }

  private startPad(): void {
    if (this.padTimer !== null) return;
    const bar = () => {
      const ctx = this.ready();
      if (!ctx || document.hidden) return;
      const chord = ERA_CHORDS[this.era];
      const t = ctx.currentTime + 0.05;
      chord.forEach((n, i) => this.tone(this.music!, hz(n), t + i * 0.08, 7.5, 0.035, 'triangle'));
      // A few slow bell notes on top, like a clock in a museum hall.
      [chord[2] + 12, chord[1] + 12, chord[3] + 12].forEach((n, i) => this.tone(this.music!, hz(n), t + 1.2 + i * 1.7, 2.4, 0.03, 'sine'));
    };
    bar();
    this.padTimer = window.setInterval(bar, 7000);
  }

  private stopPad(): void {
    if (this.padTimer !== null) clearInterval(this.padTimer);
    this.padTimer = null;
  }

  /** Tiko's voice: quick robot blips, as many as the line deserves. Returns its duration (ms). */
  speak(text: string): number {
    const ctx = this.ready();
    if (!ctx) return 0;
    const id = ++this.speaking;
    const count = Math.min(16, Math.max(3, Math.round(text.length / 9)));
    let t = ctx.currentTime + 0.02;
    for (let i = 0; i < count; i++) {
      if (id !== this.speaking) break;
      const n = BEEP_SCALE[Math.floor(Math.random() * BEEP_SCALE.length)];
      const len = 0.045 + Math.random() * 0.05;
      const up = Math.random() > 0.5 ? 1.12 : 0.9;
      this.tone(this.sfx!, hz(n), t, len, 0.05, 'square', hz(n) * up);
      t += len + 0.03 + Math.random() * 0.05;
    }
    return Math.round((t - ctx.currentTime) * 1000);
  }

  play(fx: Sfx): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    const s = this.sfx!;
    switch (fx) {
      case 'click':
        this.tone(s, 1320, t, 0.05, 0.025, 'sine');
        break;
      case 'open':
        [76, 83].forEach((n, i) => this.tone(s, hz(n), t + i * 0.06, 0.18, 0.05, 'sine'));
        break;
      case 'discover':
        [74, 78, 81, 86].forEach((n, i) => this.tone(s, hz(n), t + i * 0.09, 0.7, 0.05, 'sine'));
        break;
      case 'success':
        [67, 71, 74, 79, 83].forEach((n, i) => this.tone(s, hz(n), t + i * 0.11, 1.1, 0.06, 'triangle'));
        break;
      case 'glitch':
        for (let i = 0; i < 6; i++) this.noise(t + i * 0.16, 0.09, 0.18, 300 + Math.random() * 3000, 200 + Math.random() * 2000);
        this.tone(s, 110, t, 1.2, 0.05, 'sawtooth', 55);
        break;
      case 'teleport':
        this.noise(t, 1.4, 0.35, 200, 6000);
        this.tone(s, 140, t, 1.3, 0.08, 'sawtooth', 1400);
        [84, 88, 91, 96].forEach((n, i) => this.tone(s, hz(n), t + 1 + i * 0.07, 0.9, 0.04, 'sine'));
        break;
      case 'arrive':
        this.noise(t, 0.9, 0.12, 5000, 400);
        [72, 79, 84].forEach((n, i) => this.tone(s, hz(n), t + 0.2 + i * 0.12, 1.4, 0.05, 'sine'));
        break;
    }
  }
}

export const audio = new AudioEngine();
