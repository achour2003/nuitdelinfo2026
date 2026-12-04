import { NullEngine, Scene } from '@babylonjs/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findExhibit } from '../game/eras';
import { MaterialBank, buildModel } from './exhibitModels';

describe('exhibit models', () => {
  let engine: NullEngine;
  let scene: Scene;
  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
  });
  afterEach(() => {
    scene.dispose();
    engine.dispose();
  });

  it('shows deep learning as a neural network, not as a brain', () => {
    expect(findExhibit('deep-learning')?.model).toBe('network');
    const root = buildModel('network', scene, new MaterialBank(scene), '#e3c27f', 'deep-learning');
    const parts = root.getChildMeshes();
    // Layers of 3, 5, 5 and 2 neurons, each wired to the next: 15 + 25 + 10 = 50 connections.
    const synapses = parts.find((m) => m.name === 'synapses');
    expect(synapses?.getTotalVertices()).toBe(100);
    expect(parts.some((m) => m.name.includes('lobe'))).toBe(false);
  });
});
