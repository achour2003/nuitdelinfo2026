import { NullEngine, Scene, Vector3, type DynamicTexture } from '@babylonjs/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Effects } from './effects';

describe('cinematic effects', () => {
  let engine: NullEngine;
  let scene: Scene;
  let fx: Effects;

  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
    // Particles are not used here; the dot texture is never sampled headless.
    fx = new Effects(scene, null as unknown as DynamicTexture, 1);
  });
  afterEach(() => {
    fx.dispose();
    scene.dispose();
    engine.dispose();
  });

  const count = (name: string) => scene.meshes.filter((m) => m.name === name).length;

  it('expands a shockwave ring, fades it, then removes it', () => {
    fx.shockwave(new Vector3(0, 0, 0), '#5ef2e0', 4, 1);
    const ring = scene.getMeshByName('shockwave')!;
    fx.update(0.5);
    expect(ring.scaling.x).toBeGreaterThan(1);
    expect(ring.material!.alpha).toBeCloseTo(0.5, 1);
    fx.update(0.6);
    expect(count('shockwave')).toBe(0);
  });

  it('flickers an electric arc between two points, then removes it', () => {
    fx.arc(new Vector3(0, 0, 0), new Vector3(0, 2, 0), '#ffffff', 0.3);
    expect(count('arc')).toBe(1);
    for (let i = 0; i < 4; i++) fx.update(0.05);
    expect(count('arc')).toBe(1);
    fx.update(0.2);
    expect(count('arc')).toBe(0);
  });

  it('throws glitch cubes that shrink away', () => {
    fx.glitchCubes(new Vector3(0, 1, 0), 5, ['#ff4040']);
    expect(count('bug')).toBe(5);
    fx.update(5);
    expect(count('bug')).toBe(0);
  });

  it('clears everything still alive on dispose', () => {
    fx.shockwave(new Vector3(0, 0, 0), '#ffe066');
    fx.arc(new Vector3(0, 0, 0), new Vector3(1, 1, 1), '#ff4fa3');
    fx.dispose();
    expect(count('shockwave') + count('arc')).toBe(0);
  });
});
