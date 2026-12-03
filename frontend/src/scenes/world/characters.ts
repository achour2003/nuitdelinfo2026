/**
 * Stylized characters built from primitives: the tester (human), Tiko the
 * robot companion, the handheld time prototype and the first-person hands.
 * Convention: characters face local +Z.
 */
import {
  Color3,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  Vector3,
  type DynamicTexture,
  type Mesh,
  type Scene,
} from '@babylonjs/core';
import type { Mood } from '../../companion/reactions';
import type { MaterialBank } from '../exhibitModels';
import { drawTikoFace, tikoFaceTexture } from './textures';

const SKIN = '#e9b48f';

/** Capsule between two points (static pose), parented to `parent`. */
function limb(scene: Scene, name: string, a: Vector3, b: Vector3, radius: number, mat: StandardMaterial, parent: TransformNode): Mesh {
  const len = Vector3.Distance(a, b);
  const m = MeshBuilder.CreateCapsule(name, { height: len + radius * 2, radius, tessellation: 12, subdivisions: 1 }, scene);
  m.rotation.x = Math.PI / 2;
  m.bakeCurrentTransformIntoVertices();
  m.parent = parent;
  m.position = Vector3.Center(a, b);
  m.lookAt(b);
  m.material = mat;
  return m;
}

export interface Prototype {
  root: TransformNode;
  meshes: Mesh[];
  setCharge: (components: number, damaged: boolean) => void;
  spin: (dt: number) => void;
}

/** The handheld time-manipulation prototype. */
export function buildPrototype(scene: Scene, mats: MaterialBank, name: string): Prototype {
  const root = new TransformNode(`proto-${name}`, scene);
  const meshes: Mesh[] = [];
  const add = (m: Mesh) => {
    m.parent = root;
    meshes.push(m);
    return m;
  };
  const body = add(MeshBuilder.CreateBox(`${name}-body`, { width: 0.2, height: 0.045, depth: 0.13 }, scene));
  body.material = mats.get('#3a4256');
  const grip = add(MeshBuilder.CreateCylinder(`${name}-grip`, { height: 0.2, diameter: 0.05, tessellation: 16 }, scene));
  grip.rotation.z = Math.PI / 2;
  grip.position.set(0, -0.015, -0.05);
  grip.material = mats.get('#1f2533');
  const screen = add(MeshBuilder.CreatePlane(`${name}-screen`, { width: 0.11, height: 0.07 }, scene));
  screen.rotation.x = Math.PI / 2;
  screen.position.set(-0.035, 0.024, 0.01);
  const screenMat = new StandardMaterial(`${name}-screenMat`, scene);
  screenMat.disableLighting = true;
  screen.material = screenMat;
  const crystal = add(MeshBuilder.CreatePolyhedron(`${name}-crystal`, { type: 1, size: 0.028 }, scene));
  crystal.position.set(0.06, 0.05, 0.01);
  const crystalMat = new StandardMaterial(`${name}-crystalMat`, scene);
  crystal.material = crystalMat;
  const rings: Mesh[] = [];
  [0.1, 0.075].forEach((d, i) => {
    const r = add(MeshBuilder.CreateTorus(`${name}-ring${i}`, { diameter: d, thickness: 0.006, tessellation: 32 }, scene));
    r.position.copyFrom(crystal.position);
    r.rotation.x = i ? 1.1 : 0.4;
    r.material = crystalMat;
    rings.push(r);
  });
  const cracks: Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const c = add(MeshBuilder.CreateBox(`${name}-crack${i}`, { width: 0.07, height: 0.002, depth: 0.004 }, scene));
    c.position.set(-0.04 + i * 0.03, 0.0235, -0.03 + i * 0.012);
    c.rotation.y = 0.6 - i * 0.5;
    c.material = mats.get('#ff3b3b', 1.4);
    cracks.push(c);
  }
  const setCharge = (components: number, damaged: boolean) => {
    const c = damaged && components === 0 ? Color3.FromHexString('#ff5a5a') : Color3.FromHexString(components >= 4 ? '#ffe066' : '#5ef2e0');
    crystalMat.diffuseColor = c;
    crystalMat.emissiveColor = c.scale(0.6 + components * 0.25);
    screenMat.emissiveColor = (damaged ? Color3.FromHexString('#ff8080') : Color3.FromHexString('#5ef2e0')).scale(0.5);
    cracks.forEach((k, i) => k.setEnabled(damaged && i >= components - 1));
  };
  setCharge(0, false);
  return {
    root,
    meshes,
    setCharge,
    spin: (dt) => rings.forEach((r, i) => (r.rotation.y += dt * (i ? -3 : 2))),
  };
}

export interface Human {
  root: TransformNode;
  prototype: Prototype;
  update: (time: number, lookAt?: Vector3) => void;
}

/** The tester from 2046 (seen in the third-person cinematic shots). */
export function buildHuman(scene: Scene, mats: MaterialBank): Human {
  const root = new TransformNode('human', scene);
  const body = new TransformNode('human-body', scene);
  body.parent = root;
  const hoodie = mats.get('#2b8a8a', 0.05);
  const pants = mats.get('#2a3142');
  const skin = mats.get(SKIN);
  const shoe = mats.get('#f2f2f2');

  for (const side of [-1, 1]) {
    limb(scene, 'thigh', new Vector3(side * 0.1, 0.95, 0), new Vector3(side * 0.11, 0.52, 0.02), 0.085, pants, root);
    limb(scene, 'shin', new Vector3(side * 0.11, 0.52, 0.02), new Vector3(side * 0.11, 0.1, 0), 0.07, pants, root);
    const s = MeshBuilder.CreateBox('shoe', { width: 0.12, height: 0.08, depth: 0.26 }, scene);
    s.parent = root;
    s.position.set(side * 0.11, 0.04, 0.05);
    s.material = shoe;
  }
  const torso = MeshBuilder.CreateCapsule('torso', { height: 0.72, radius: 0.2, tessellation: 16 }, scene);
  torso.parent = body;
  torso.position.y = 1.22;
  torso.scaling.z = 0.75;
  torso.material = hoodie;
  const pocket = MeshBuilder.CreateBox('pocket', { width: 0.24, height: 0.1, depth: 0.02 }, scene);
  pocket.parent = body;
  pocket.position.set(0, 1.05, 0.15);
  pocket.material = mats.get('#237373');
  const stripe = MeshBuilder.CreateBox('stripe', { width: 0.41, height: 0.03, depth: 0.31 }, scene);
  stripe.parent = body;
  stripe.position.y = 1.32;
  stripe.material = mats.get('#5ef2e0', 0.8);
  const hood = MeshBuilder.CreateTorus('hood', { diameter: 0.26, thickness: 0.08, tessellation: 24 }, scene);
  hood.parent = body;
  hood.position.set(0, 1.55, -0.02);
  hood.material = hoodie;

  const head = new TransformNode('head', scene);
  head.parent = body;
  head.position.y = 1.71;
  const skull = MeshBuilder.CreateSphere('skull', { diameter: 0.27, segments: 20 }, scene);
  skull.parent = head;
  skull.scaling.set(0.9, 1.05, 0.95);
  skull.material = skin;
  const hair = MeshBuilder.CreateSphere('hair', { diameter: 0.29, segments: 16, slice: 0.55 }, scene);
  hair.parent = head;
  hair.position.set(0, 0.03, -0.015);
  hair.material = mats.get('#2b1d16');
  for (const side of [-1, 1]) {
    const eye = MeshBuilder.CreateSphere('eye', { diameter: 0.035, segments: 8 }, scene);
    eye.parent = head;
    eye.position.set(side * 0.05, 0.01, 0.115);
    eye.material = mats.get('#1a1a1a');
  }
  const visor = MeshBuilder.CreateBox('visor', { width: 0.2, height: 0.035, depth: 0.02 }, scene);
  visor.parent = head;
  visor.position.set(0, 0.06, 0.125);
  visor.material = mats.get('#5ef2e0', 1);

  const hands = new Vector3(0, 1.12, 0.36);
  for (const side of [-1, 1]) {
    const shoulder = new Vector3(side * 0.25, 1.44, 0);
    const elbow = new Vector3(side * 0.27, 1.13, 0.1);
    const hand = new Vector3(side * 0.1, 1.1, 0.33);
    limb(scene, 'upperArm', shoulder, elbow, 0.07, hoodie, body);
    limb(scene, 'forearm', elbow, hand, 0.06, hoodie, body);
    const h = MeshBuilder.CreateSphere('hand', { diameter: 0.1, segments: 10 }, scene);
    h.parent = body;
    h.position.copyFrom(hand);
    h.scaling.set(0.9, 0.7, 1.1);
    h.material = skin;
  }
  const prototype = buildPrototype(scene, mats, 'human');
  prototype.root.parent = body;
  prototype.root.position.copyFrom(hands);
  prototype.root.rotation.x = -0.35;

  const update = (time: number, lookAt?: Vector3) => {
    body.scaling.y = 1 + Math.sin(time * 1.6) * 0.008;
    if (lookAt) {
      const local = lookAt.subtract(root.position);
      const yaw = Math.atan2(local.x, local.z) - root.rotation.y;
      const wrapped = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      head.rotation.y += (Math.max(-1, Math.min(1, wrapped)) - head.rotation.y) * 0.08;
    }
  };
  return { root, prototype, update };
}

export interface TikoBot {
  root: TransformNode;
  setMood: (mood: Mood) => void;
  update: (time: number) => void;
  jet: Mesh;
}

/** Tiko in 3D: a small hovering robot with a clock-screen face. */
export function buildTikoBot(scene: Scene, mats: MaterialBank): TikoBot {
  const root = new TransformNode('tiko', scene);
  const floater = new TransformNode('tiko-floater', scene);
  floater.parent = root;
  const shell = mats.get('#eef3f8');
  const headMesh = MeshBuilder.CreateSphere('tiko-head', { diameter: 0.44, segments: 24 }, scene);
  headMesh.parent = floater;
  headMesh.scaling.set(1.2, 0.95, 1);
  headMesh.material = shell;
  const rim = MeshBuilder.CreateTorus('tiko-rim', { diameter: 0.4, thickness: 0.03, tessellation: 40 }, scene);
  rim.parent = floater;
  rim.rotation.x = Math.PI / 2;
  rim.position.z = 0.215;
  rim.scaling.set(1.1, 1, 0.8);
  rim.material = mats.get('#f6ad55', 0.4);

  const faceTex: DynamicTexture = tikoFaceTexture(scene, 'happy');
  const faceMat = new StandardMaterial('tiko-faceMat', scene);
  faceMat.diffuseTexture = faceTex;
  faceMat.emissiveTexture = faceTex;
  faceMat.disableLighting = true;
  const face = MeshBuilder.CreatePlane('tiko-face', { width: 0.34, height: 0.25 }, scene);
  face.parent = floater;
  face.position.z = 0.236; // in front of the head sphere (radius 0.22)
  face.rotation.y = Math.PI; // plane front faces -Z; Tiko faces +Z
  face.material = faceMat;

  const antenna = MeshBuilder.CreateCylinder('tiko-antenna', { height: 0.14, diameter: 0.015 }, scene);
  antenna.parent = floater;
  antenna.position.y = 0.26;
  antenna.material = mats.get('#a0aec0');
  const beacon = MeshBuilder.CreateSphere('tiko-beacon', { diameter: 0.05, segments: 10 }, scene);
  beacon.parent = floater;
  beacon.position.y = 0.34;
  beacon.material = mats.get('#5ef2e0', 1.3);
  for (const side of [-1, 1]) {
    const ear = MeshBuilder.CreateTorus('tiko-ear', { diameter: 0.11, thickness: 0.035, tessellation: 12 }, scene);
    ear.parent = floater;
    ear.position.x = side * 0.27;
    ear.rotation.z = Math.PI / 2;
    ear.material = mats.get('#f6ad55', 0.3);
  }
  const body = MeshBuilder.CreateCylinder('tiko-body', { height: 0.16, diameterTop: 0.2, diameterBottom: 0.12, tessellation: 20 }, scene);
  body.parent = floater;
  body.position.y = -0.27;
  body.material = mats.get('#cfd8e3');
  const core = MeshBuilder.CreateSphere('tiko-core', { diameter: 0.06 }, scene);
  core.parent = floater;
  core.position.set(0, -0.26, 0.09);
  core.material = mats.get('#f6ad55', 1.2);
  const jet = MeshBuilder.CreateCylinder('tiko-jet', { height: 0.14, diameterTop: 0.1, diameterBottom: 0, tessellation: 16 }, scene);
  jet.parent = floater;
  jet.position.y = -0.42;
  const jetMat = mats.get('#5ef2e0', 1.2, 0.55);
  jet.material = jetMat;

  let current: Mood = 'happy';
  return {
    root,
    jet,
    setMood: (mood) => {
      if (mood === current) return;
      current = mood;
      drawTikoFace(faceTex, mood);
    },
    update: (time) => {
      floater.position.y = Math.sin(time * 2.2) * 0.05;
      floater.rotation.z = Math.sin(time * 1.3) * 0.05;
      jet.scaling.y = 0.85 + Math.sin(time * 20) * 0.15;
    },
  };
}

export interface Hands {
  root: TransformNode;
  prototype: Prototype;
  meshes: Mesh[];
}

/** First-person hands holding the prototype. Parent `root` to the camera. */
export function buildHands(scene: Scene, mats: MaterialBank): Hands {
  const root = new TransformNode('fp-hands', scene);
  // `root` is moved for walk bobbing; `inner` places the hands inside the view frustum.
  const inner = new TransformNode('fp-hands-inner', scene);
  inner.parent = root;
  inner.position.set(0.07, 0.15, -0.05);
  inner.scaling.setAll(0.75);
  const sleeve = mats.get('#2b8a8a', 0.08);
  const skin = mats.get(SKIN);
  const meshes: Mesh[] = [];
  const arms: [Vector3, Vector3][] = [
    [new Vector3(0.3, -0.46, 0.26), new Vector3(0.16, -0.3, 0.52)],
    [new Vector3(-0.3, -0.48, 0.26), new Vector3(-0.03, -0.32, 0.55)],
  ];
  for (const [from, to] of arms) {
    meshes.push(limb(scene, 'fp-arm', from, to, 0.045, sleeve, inner));
    const cuff = MeshBuilder.CreateTorus('fp-cuff', { diameter: 0.095, thickness: 0.02, tessellation: 16 }, scene);
    cuff.parent = inner;
    cuff.position = Vector3.Lerp(from, to, 0.86);
    cuff.lookAt(to);
    cuff.rotation.x += Math.PI / 2;
    cuff.material = mats.get('#5ef2e0', 0.45);
    meshes.push(cuff);
    const hand = MeshBuilder.CreateSphere('fp-hand', { diameter: 0.1, segments: 12 }, scene);
    hand.parent = inner;
    hand.position = to.add(new Vector3(0, 0.0, 0.04));
    hand.scaling.set(0.85, 0.6, 1.25);
    hand.material = skin;
    meshes.push(hand);
    const thumb = MeshBuilder.CreateCapsule('fp-thumb', { height: 0.07, radius: 0.016 }, scene);
    thumb.parent = inner;
    thumb.position = to.add(new Vector3(to.x > 0 ? -0.04 : 0.04, 0.03, 0.05));
    thumb.rotation.z = to.x > 0 ? 0.8 : -0.8;
    thumb.material = skin;
    meshes.push(thumb);
  }
  const prototype = buildPrototype(scene, mats, 'fp');
  prototype.root.parent = inner;
  prototype.root.position.set(0.065, -0.27, 0.6);
  prototype.root.rotation.x = -0.75;
  prototype.root.scaling.setAll(1.1);
  meshes.push(...prototype.meshes);
  meshes.forEach((m) => {
    m.renderingGroupId = 1; // always drawn on top: hands never clip into walls
    m.isPickable = false;
  });
  return { root, prototype, meshes };
}
