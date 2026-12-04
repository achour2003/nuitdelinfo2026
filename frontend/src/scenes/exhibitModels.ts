/**
 * Procedural exhibit models built from Babylon primitives (cheapest asset tier,
 * docs/architecture.md). Each model fits in ~1 unit and is parented to `root`.
 * Swap any of them for a CC0 glTF later without touching game logic.
 */
import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, type Mesh, type Scene } from '@babylonjs/core';
import type { ModelKind } from '../game/types';

export class MaterialBank {
  private cache = new Map<string, StandardMaterial>();
  constructor(private scene: Scene) {}

  get(hex: string, emissive = 0, alpha = 1): StandardMaterial {
    const key = `${hex}|${emissive}|${alpha}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const m = new StandardMaterial(`mat-${key}`, this.scene);
    const c = Color3.FromHexString(hex);
    m.diffuseColor = c;
    m.specularColor = new Color3(0.15, 0.15, 0.15);
    if (emissive > 0) m.emissiveColor = c.scale(emissive);
    if (alpha < 1) m.alpha = alpha;
    this.cache.set(key, m);
    return m;
  }

  dispose(): void {
    this.cache.forEach((m) => m.dispose());
    this.cache.clear();
  }
}

type Builder = (scene: Scene, root: TransformNode, mats: MaterialBank, accent: string) => void;

function place(mesh: Mesh, root: TransformNode, x = 0, y = 0, z = 0): Mesh {
  mesh.parent = root;
  mesh.position.set(x, y, z);
  return mesh;
}

const phone: Builder = (scene, root, mats, accent) => {
  const body = place(MeshBuilder.CreateBox('phone', { width: 0.5, height: 0.95, depth: 0.07 }, scene), root, 0, 0.5);
  body.material = mats.get('#1a202c');
  const screen = place(MeshBuilder.CreatePlane('screen', { width: 0.42, height: 0.78 }, scene), root, 0, 0.53, -0.04);
  screen.material = mats.get(accent, 0.9);
  const btn = place(MeshBuilder.CreateDisc('btn', { radius: 0.035 }, scene), root, 0, 0.09, -0.04);
  btn.material = mats.get('#4a5568');
};

const dna: Builder = (scene, root, mats, accent) => {
  const a = mats.get(accent, 0.6);
  const b = mats.get('#f687b3', 0.5);
  const rung = mats.get('#e2e8f0');
  for (let i = 0; i < 14; i++) {
    const y = 0.05 + i * 0.075;
    const t = i * 0.55;
    const p1 = new Vector3(Math.cos(t) * 0.28, y, Math.sin(t) * 0.28);
    const p2 = p1.scale(-1);
    p2.y = y;
    const s1 = place(MeshBuilder.CreateSphere('n', { diameter: 0.09, segments: 8 }, scene), root, p1.x, p1.y, p1.z);
    s1.material = a;
    const s2 = place(MeshBuilder.CreateSphere('n', { diameter: 0.09, segments: 8 }, scene), root, p2.x, p2.y, p2.z);
    s2.material = b;
    const r = place(MeshBuilder.CreateCylinder('r', { height: 0.56, diameter: 0.02 }, scene), root, 0, y, 0);
    r.rotation.z = Math.PI / 2;
    r.rotation.y = -t;
    r.material = rung;
  }
};

const brain: Builder = (scene, root, mats, accent) => {
  const pink = mats.get('#fbb6ce', 0.15);
  for (const x of [-0.17, 0.17]) {
    const h = place(MeshBuilder.CreateSphere('lobe', { diameter: 0.55, segments: 16 }, scene), root, x, 0.5, 0);
    h.scaling.set(0.85, 0.85, 1.25);
    h.material = pink;
  }
  const glow = mats.get(accent, 1);
  for (let i = 0; i < 10; i++) {
    const t = (i / 10) * Math.PI * 2;
    const n = place(MeshBuilder.CreateSphere('node', { diameter: 0.06, segments: 6 }, scene), root, Math.cos(t) * 0.33, 0.55 + Math.sin(t * 2) * 0.12, Math.sin(t) * 0.38);
    n.material = glow;
  }
};

const car: Builder = (scene, root, mats, accent) => {
  const body = place(MeshBuilder.CreateBox('body', { width: 1.0, height: 0.22, depth: 0.5 }, scene), root, 0, 0.3);
  body.material = mats.get(accent, 0.15);
  const cabin = place(MeshBuilder.CreateBox('cabin', { width: 0.55, height: 0.2, depth: 0.44 }, scene), root, -0.05, 0.51);
  cabin.material = mats.get('#90cdf4', 0.3, 0.8);
  const tire = mats.get('#1a202c');
  for (const [x, z] of [[-0.32, 0.26], [0.32, 0.26], [-0.32, -0.26], [0.32, -0.26]]) {
    const w = place(MeshBuilder.CreateCylinder('wheel', { height: 0.08, diameter: 0.24, tessellation: 16 }, scene), root, x, 0.15, z);
    w.rotation.x = Math.PI / 2;
    w.material = tire;
  }
  const plug = place(MeshBuilder.CreateBox('plug', { width: 0.06, height: 0.06, depth: 0.04 }, scene), root, 0.5, 0.33, 0);
  plug.material = mats.get('#68d391', 1);
};

const globe: Builder = (scene, root, mats) => {
  const earth = place(MeshBuilder.CreateSphere('earth', { diameter: 0.75, segments: 24 }, scene), root, 0, 0.5);
  earth.material = mats.get('#3182ce', 0.2);
  for (let i = 0; i < 6; i++) {
    const t = i * 1.1;
    const land = place(MeshBuilder.CreateSphere('land', { diameter: 0.22, segments: 8 }, scene), root, Math.cos(t) * 0.3, 0.5 + Math.sin(i) * 0.18, Math.sin(t) * 0.3);
    land.scaling.set(1, 0.6, 1);
    land.material = mats.get('#48bb78', 0.2);
  }
  const ring = place(MeshBuilder.CreateTorus('ring', { diameter: 1.0, thickness: 0.02, tessellation: 48 }, scene), root, 0, 0.5);
  ring.rotation.x = 0.4;
  ring.material = mats.get('#f6e05e', 0.8);
};

const rocket: Builder = (scene, root, mats, accent) => {
  const white = mats.get('#f7fafc');
  const body = place(MeshBuilder.CreateCylinder('body', { height: 0.85, diameter: 0.2, tessellation: 20 }, scene), root, 0, 0.55);
  body.material = white;
  const nose = place(MeshBuilder.CreateCylinder('nose', { height: 0.22, diameterTop: 0, diameterBottom: 0.2, tessellation: 20 }, scene), root, 0, 1.08);
  nose.material = mats.get('#2d3748');
  for (let i = 0; i < 4; i++) {
    const leg = place(MeshBuilder.CreateBox('leg', { width: 0.03, height: 0.28, depth: 0.03 }, scene), root, Math.cos((i * Math.PI) / 2) * 0.16, 0.12, Math.sin((i * Math.PI) / 2) * 0.16);
    leg.rotation.z = Math.cos((i * Math.PI) / 2) * 0.5;
    leg.rotation.x = -Math.sin((i * Math.PI) / 2) * 0.5;
    leg.material = mats.get('#4a5568');
  }
  const stripe = place(MeshBuilder.CreateCylinder('stripe', { height: 0.05, diameter: 0.205 }, scene), root, 0, 0.8);
  stripe.material = mats.get(accent, 0.6);
};

const vaccine: Builder = (scene, root, mats, accent) => {
  const barrel = place(MeshBuilder.CreateCylinder('barrel', { height: 0.6, diameter: 0.14 }, scene), root, 0, 0.5);
  barrel.material = mats.get('#e2e8f0', 0.1, 0.5);
  const liquid = place(MeshBuilder.CreateCylinder('liquid', { height: 0.35, diameter: 0.12 }, scene), root, 0, 0.42);
  liquid.material = mats.get(accent, 0.8);
  const plunger = place(MeshBuilder.CreateCylinder('plunger', { height: 0.3, diameter: 0.05 }, scene), root, 0, 0.92);
  plunger.material = mats.get('#a0aec0');
  const needle = place(MeshBuilder.CreateCylinder('needle', { height: 0.22, diameter: 0.012 }, scene), root, 0, 0.1);
  needle.material = mats.get('#cbd5e0');
  const vial = place(MeshBuilder.CreateCylinder('vial', { height: 0.25, diameter: 0.12 }, scene), root, 0.3, 0.13);
  vial.material = mats.get('#bee3f8', 0.2, 0.7);
};

const molecule: Builder = (scene, root, mats, accent) => {
  const path: Vector3[] = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    path.push(new Vector3(Math.sin(t * 13) * 0.3 * (1 - t * 0.3), 0.1 + t * 0.9, Math.cos(t * 9) * 0.25));
  }
  const tube = MeshBuilder.CreateTube('protein', { path, radius: 0.035, tessellation: 8 }, scene);
  tube.parent = root;
  tube.material = mats.get(accent, 0.6);
  for (let i = 0; i < path.length; i += 10) {
    const s = place(MeshBuilder.CreateSphere('atom', { diameter: 0.1, segments: 8 }, scene), root, path[i].x, path[i].y, path[i].z);
    s.material = mats.get('#f6e05e', 0.5);
  }
};

const chat: Builder = (scene, root, mats, accent) => {
  const bubble = place(MeshBuilder.CreateBox('bubble', { width: 0.9, height: 0.55, depth: 0.12 }, scene), root, 0, 0.65);
  bubble.material = mats.get('#f7fafc', 0.2);
  const tail = place(MeshBuilder.CreateCylinder('tail', { height: 0.22, diameterTop: 0, diameterBottom: 0.16, tessellation: 3 }, scene), root, -0.25, 0.3);
  tail.rotation.z = Math.PI;
  tail.material = mats.get('#f7fafc', 0.2);
  for (const x of [-0.22, 0, 0.22]) {
    const dot = place(MeshBuilder.CreateSphere('dot', { diameter: 0.11, segments: 8 }, scene), root, x, 0.65, -0.07);
    dot.material = mats.get(accent, 1);
  }
};

const solar: Builder = (scene, root, mats) => {
  const panel = place(MeshBuilder.CreateBox('panel', { width: 0.9, height: 0.04, depth: 0.6 }, scene), root, 0, 0.35);
  panel.rotation.x = -0.5;
  panel.material = mats.get('#2b6cb0', 0.25);
  const stand = place(MeshBuilder.CreateCylinder('stand', { height: 0.3, diameter: 0.04 }, scene), root, 0, 0.15);
  stand.material = mats.get('#a0aec0');
  const sun = place(MeshBuilder.CreateSphere('sun', { diameter: 0.25, segments: 16 }, scene), root, 0.25, 0.95, 0.2);
  sun.material = mats.get('#f6e05e', 1);
};

const scanner: Builder = (scene, root, mats, accent) => {
  const ring = place(MeshBuilder.CreateTorus('mri', { diameter: 0.8, thickness: 0.22, tessellation: 40 }, scene), root, 0, 0.55);
  ring.rotation.x = Math.PI / 2;
  ring.material = mats.get('#edf2f7');
  const inner = place(MeshBuilder.CreateTorus('mriGlow', { diameter: 0.62, thickness: 0.03, tessellation: 40 }, scene), root, 0, 0.55, -0.1);
  inner.rotation.x = Math.PI / 2;
  inner.material = mats.get(accent, 1);
  const bed = place(MeshBuilder.CreateBox('bed', { width: 0.3, height: 0.08, depth: 1.0 }, scene), root, 0, 0.38, -0.3);
  bed.material = mats.get('#a0aec0');
};

const capture: Builder = (scene, root, mats, accent) => {
  const unit = place(MeshBuilder.CreateBox('unit', { width: 0.9, height: 0.6, depth: 0.4 }, scene), root, 0, 0.4);
  unit.material = mats.get('#718096');
  for (const x of [-0.27, 0, 0.27]) {
    const fan = place(MeshBuilder.CreateCylinder('fan', { height: 0.03, diameter: 0.24, tessellation: 20 }, scene), root, x, 0.45, -0.21);
    fan.rotation.x = Math.PI / 2;
    fan.material = mats.get(accent, 0.7);
  }
  const tank = place(MeshBuilder.CreateCylinder('tank', { height: 0.35, diameter: 0.2 }, scene), root, 0, 0.88);
  tank.material = mats.get('#2d3748');
};

const battery: Builder = (scene, root, mats, accent) => {
  for (let i = 0; i < 6; i++) {
    const layer = place(MeshBuilder.CreateBox('layer', { width: 0.6, height: 0.1, depth: 0.4 }, scene), root, 0, 0.15 + i * 0.13);
    layer.material = i % 2 === 0 ? mats.get('#cbd5e0') : mats.get(accent, 0.6);
  }
  const cap = place(MeshBuilder.CreateBox('cap', { width: 0.15, height: 0.08, depth: 0.15 }, scene), root, 0, 0.98);
  cap.material = mats.get('#f6e05e', 0.5);
};

const torus: Builder = (scene, root, mats, accent) => {
  const shell = place(MeshBuilder.CreateTorus('tokamak', { diameter: 0.85, thickness: 0.28, tessellation: 48 }, scene), root, 0, 0.5);
  shell.material = mats.get('#a0aec0', 0, 0.45);
  const plasma = place(MeshBuilder.CreateTorus('plasma', { diameter: 0.85, thickness: 0.1, tessellation: 48 }, scene), root, 0, 0.5);
  plasma.material = mats.get(accent, 1.2);
  const coil = mats.get('#ed8936', 0.3);
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    const c = place(MeshBuilder.CreateTorus('coil', { diameter: 0.36, thickness: 0.04, tessellation: 16 }, scene), root, Math.cos(t) * 0.425, 0.5, Math.sin(t) * 0.425);
    c.rotation.x = Math.PI / 2;
    c.rotation.y = -t;
    c.material = coil;
  }
};

const robot: Builder = (scene, root, mats, accent) => {
  const head = place(MeshBuilder.CreateBox('head', { width: 0.5, height: 0.42, depth: 0.36 }, scene), root, 0, 0.75);
  head.material = mats.get('#e2e8f0');
  const face = place(MeshBuilder.CreatePlane('face', { width: 0.38, height: 0.28 }, scene), root, 0, 0.75, -0.185);
  face.material = mats.get('#0e1726', 0.2);
  for (const x of [-0.08, 0.08]) {
    const eye = place(MeshBuilder.CreateSphere('eye', { diameter: 0.06, segments: 8 }, scene), root, x, 0.78, -0.19);
    eye.material = mats.get(accent, 1);
  }
  const body = place(MeshBuilder.CreateCylinder('body', { height: 0.3, diameterTop: 0.3, diameterBottom: 0.2 }, scene), root, 0, 0.38);
  body.material = mats.get('#cbd5e0');
  const ant = place(MeshBuilder.CreateCylinder('ant', { height: 0.15, diameter: 0.02 }, scene), root, 0, 1.03);
  ant.material = mats.get('#a0aec0');
  const bulb = place(MeshBuilder.CreateSphere('bulb', { diameter: 0.07 }, scene), root, 0, 1.12);
  bulb.material = mats.get('#f6ad55', 1);
};

const city: Builder = (scene, root, mats, accent) => {
  const base = place(MeshBuilder.CreateBox('base', { width: 1.0, height: 0.05, depth: 0.8 }, scene), root, 0, 0.03);
  base.material = mats.get('#2d3748');
  const heights = [0.5, 0.8, 0.35, 0.65, 0.95, 0.45, 0.7, 0.3];
  heights.forEach((h, i) => {
    const x = -0.36 + (i % 4) * 0.24;
    const z = i < 4 ? -0.18 : 0.18;
    const b = place(MeshBuilder.CreateBox('bld', { width: 0.16, height: h, depth: 0.16 }, scene), root, x, h / 2 + 0.05, z);
    b.material = i % 3 === 0 ? mats.get(accent, 0.5) : mats.get('#4a5568', 0.15);
  });
  const net = place(MeshBuilder.CreateTorus('net', { diameter: 1.1, thickness: 0.012, tessellation: 48 }, scene), root, 0, 0.9);
  net.material = mats.get(accent, 1);
};

const crystal: Builder = (scene, root, mats, accent) => {
  const core = MeshBuilder.CreatePolyhedron('core', { type: 1, size: 0.28 }, scene);
  place(core, root, 0, 0.55);
  core.material = mats.get(accent, 1);
  for (const [r, tilt] of [[0.85, 0.5], [0.7, -0.9]] as const) {
    const ring = place(MeshBuilder.CreateTorus('ring', { diameter: r, thickness: 0.025, tessellation: 40 }, scene), root, 0, 0.55);
    ring.rotation.x = tilt;
    ring.material = mats.get('#f6e05e', 0.8);
  }
};

const BUILDERS: Record<ModelKind, Builder> = {
  phone,
  dna,
  brain,
  car,
  globe,
  rocket,
  vaccine,
  molecule,
  chat,
  solar,
  scanner,
  capture,
  battery,
  torus,
  robot,
  city,
  crystal,
};

export function buildModel(kind: ModelKind, scene: Scene, mats: MaterialBank, accent: string, name: string): TransformNode {
  const root = new TransformNode(`model-${name}`, scene);
  BUILDERS[kind](scene, root, mats, accent);
  return root;
}
