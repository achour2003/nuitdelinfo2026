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
  Mesh,
  type Scene,
} from '@babylonjs/core';
import type { Mood } from '../../companion/reactions';
import type { MaterialBank } from '../exhibitModels';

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

type Stroke = [number, number][];

const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 10): Stroke =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

/** Face strokes per mood, in visor coordinates (x right, y up, metres). */
function faceStrokes(mood: Mood): Stroke[] {
  const ex = 0.075;
  const ey = 0.025;
  switch (mood) {
    case 'happy':
      return [arc(-ex, ey - 0.012, 0.032, 25, 155), arc(ex, ey - 0.012, 0.032, 25, 155), arc(0, -0.02, 0.045, 205, 335)];
    case 'proud':
      return [arc(-ex, ey - 0.012, 0.034, 15, 165), arc(ex, ey - 0.012, 0.034, 15, 165), arc(0, -0.012, 0.06, 200, 340)];
    case 'worried':
      return [
        [[-ex - 0.03, ey + 0.012], [-ex + 0.03, ey - 0.008]],
        [[ex + 0.03, ey + 0.012], [ex - 0.03, ey - 0.008]],
        arc(0, -0.085, 0.045, 35, 145),
      ];
    case 'thinking':
      return [
        [[-ex - 0.028, ey], [-ex + 0.028, ey]],
        [[ex - 0.028, ey + 0.012], [ex + 0.028, ey + 0.012]],
        [[-0.02, -0.055], [0.035, -0.045]],
      ];
    case 'surprised':
      return [arc(-ex, ey, 0.026, 0, 360, 18), arc(ex, ey, 0.026, 0, 360, 18), arc(0, -0.055, 0.016, 0, 360, 14)];
    default:
      return [
        [[-ex, ey - 0.02], [-ex, ey + 0.02]],
        [[ex, ey - 0.02], [ex, ey + 0.02]],
        arc(0, -0.03, 0.03, 220, 320),
      ];
  }
}

/** Tiko in 3D: a hovering robot with a rounded glossy visor and glowing eyes drawn on its curve. */
export function buildTikoBot(scene: Scene, mats: MaterialBank, onGlow: (m: Mesh) => void = () => undefined): TikoBot {
  const root = new TransformNode('tiko', scene);
  const floater = new TransformNode('tiko-floater', scene);
  floater.parent = root;

  const shellMat = new StandardMaterial('tiko-shell', scene);
  shellMat.diffuseColor = Color3.FromHexString('#f4f7fb');
  shellMat.specularColor = new Color3(0.55, 0.55, 0.55);
  shellMat.specularPower = 48;
  const head = MeshBuilder.CreateSphere('tiko-head', { diameter: 0.46, segments: 32 }, scene);
  head.parent = floater;
  head.scaling.set(1.18, 0.98, 1);
  head.material = shellMat;

  // Visor: an ellipsoid whose front cap emerges from the head — no flat square.
  const V = { cz: 0.115, rx: 0.215, ry: 0.155, rz: 0.125 };
  const visorMat = new StandardMaterial('tiko-visor', scene);
  visorMat.diffuseColor = Color3.FromHexString('#0a1428');
  visorMat.specularColor = new Color3(0.9, 0.9, 0.9);
  visorMat.specularPower = 96;
  const visor = MeshBuilder.CreateSphere('tiko-visorMesh', { diameter: 2, segments: 32 }, scene);
  visor.parent = floater;
  visor.position.z = V.cz;
  visor.scaling.set(V.rx, V.ry, V.rz);
  visor.material = visorMat;

  const featureMat = new StandardMaterial('tiko-features', scene);
  featureMat.disableLighting = true;
  let features: Mesh[] = [];
  const surfaceZ = (x: number, y: number) => V.cz + V.rz * Math.sqrt(Math.max(0, 1 - (x / V.rx) ** 2 - (y / V.ry) ** 2)) + 0.004;
  const drawFace = (mood: Mood) => {
    features.forEach((f) => f.dispose());
    const color = mood === 'worried' ? '#ff6b7a' : mood === 'proud' ? '#ffd66e' : '#5ef2e0';
    featureMat.emissiveColor = Color3.FromHexString(color);
    features = faceStrokes(mood).map((stroke, i) => {
      const path = stroke.map(([x, y]) => new Vector3(x, y, surfaceZ(x, y)));
      const tube = MeshBuilder.CreateTube(`tiko-feature${i}`, { path, radius: 0.0085, tessellation: 8, cap: 3 }, scene);
      tube.parent = floater;
      tube.material = featureMat;
      tube.isPickable = false;
      onGlow(tube);
      return tube;
    });
  };

  const antenna = MeshBuilder.CreateCylinder('tiko-antenna', { height: 0.12, diameter: 0.014 }, scene);
  antenna.parent = floater;
  antenna.position.y = 0.27;
  antenna.material = mats.get('#b8c2d0');
  const beacon = MeshBuilder.CreateSphere('tiko-beacon', { diameter: 0.05, segments: 12 }, scene);
  beacon.parent = floater;
  beacon.position.y = 0.345;
  beacon.material = mats.get('#ffb347', 1);
  onGlow(beacon);
  for (const side of [-1, 1]) {
    const ear = MeshBuilder.CreateCylinder('tiko-ear', { height: 0.05, diameter: 0.12, tessellation: 24 }, scene);
    ear.parent = floater;
    ear.position.x = side * 0.27;
    ear.rotation.z = Math.PI / 2;
    ear.material = mats.get('#ffb347', 0.15);
    const cap = MeshBuilder.CreateCylinder('tiko-earCap', { height: 0.055, diameter: 0.06, tessellation: 20 }, scene);
    cap.parent = floater;
    cap.position.x = side * 0.28;
    cap.rotation.z = Math.PI / 2;
    cap.material = mats.get('#5ef2e0', 0.6);
  }
  const body = MeshBuilder.CreateCapsule('tiko-body', { height: 0.2, radius: 0.085, tessellation: 20 }, scene);
  body.parent = floater;
  body.position.y = -0.27;
  body.material = shellMat;
  const core = MeshBuilder.CreateSphere('tiko-core', { diameter: 0.045 }, scene);
  core.parent = floater;
  core.position.set(0, -0.26, 0.08);
  core.material = mats.get('#ffb347', 1);
  onGlow(core);
  const jet = MeshBuilder.CreateCylinder('tiko-jet', { height: 0.12, diameterTop: 0.09, diameterBottom: 0, tessellation: 16 }, scene);
  jet.parent = floater;
  jet.position.y = -0.42;
  jet.material = mats.get('#5ef2e0', 1, 0.5);
  onGlow(jet);

  let current: Mood = 'happy';
  drawFace(current);
  return {
    root,
    jet,
    setMood: (mood) => {
      if (mood === current) return;
      current = mood;
      drawFace(mood);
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

/**
 * First-person hands: simple, readable, holding the prototype like a tablet —
 * palms on the side edges, thumbs on top, fingers underneath. Parent `root` to the camera.
 */
export function buildHands(scene: Scene, mats: MaterialBank): Hands {
  const root = new TransformNode('fp-hands', scene);
  const inner = new TransformNode('fp-hands-inner', scene);
  inner.parent = root;
  inner.position.set(0.11, -0.26, 0.56);
  inner.rotation.set(-0.55, -0.12, 0.04); // tilted toward the player, held slightly to the right
  inner.scaling.setAll(0.95);

  const skin = new StandardMaterial('fp-skin', scene);
  skin.diffuseColor = Color3.FromHexString('#e6ad86');
  skin.specularColor = new Color3(0.12, 0.1, 0.1);
  const sleeve = new StandardMaterial('fp-sleeve', scene);
  sleeve.diffuseColor = Color3.FromHexString('#2c6f75');
  sleeve.specularColor = new Color3(0.05, 0.05, 0.05);
  const meshes: Mesh[] = [];
  const add = (m: Mesh, mat: StandardMaterial) => {
    m.parent = inner;
    m.material = mat;
    meshes.push(m);
    return m;
  };

  const nail = mats.get('#d6a38f');
  for (const side of [-1, 1]) {
    const point = (x: number, y: number, z: number) => new Vector3(side * x, y, z);
    const palm = add(MeshBuilder.CreateSphere('fp-palm', { diameter: 1, segments: 18 }, scene), skin);
    palm.scaling.set(.052, .044, .079);
    palm.position.copyFrom(point(.121, -.014, -.028));
    palm.rotation.y = side * -.38;

    const fingerLengths = [.047, .054, .049, .039];
    fingerLengths.forEach((length, index) => {
      const z = .016 - index * .016;
      const base = point(.12, -.014, z);
      const knuckle = point(.115, -.033, z + .004);
      const bend = point(.093, -.041, z + .005);
      const tip = point(.118 - length, -.028, z + .006);
      const radius = .0083 - index * .00055;
      add(MeshBuilder.CreateTube('fp-curled-finger', {
        path: [base, knuckle, bend, tip],
        radiusFunction: (index) => radius * (1 - index * .12),
        tessellation: 10,
        cap: Mesh.CAP_ALL,
      }, scene), skin);
    });

    const thumbPath = [point(.127,.003,-.047), point(.112,.027,-.035), point(.092,.034,-.025), point(.072,.031,-.018)];
    add(MeshBuilder.CreateTube('fp-thumb', { path: thumbPath, radiusFunction: i => .012 - i * .0014, tessellation: 12, cap: Mesh.CAP_ALL }, scene), skin);
    const thumbnail = add(MeshBuilder.CreateSphere('fp-thumbnail', {diameter: 1, segments: 10}, scene), nail);
    thumbnail.position.copyFrom(point(.079,.039,-.021));
    thumbnail.scaling.set(.017,.0035,.012);
    thumbnail.rotation.y = side * .4;

    meshes.push(limb(scene, 'fp-wrist', point(.134,-.021,-.054), point(.17,-.045,-.126), .024, skin, inner));
    meshes.push(limb(scene, 'fp-cuff', point(.163,-.043,-.119), point(.184,-.055,-.155), .031, sleeve, inner));
    meshes.push(limb(scene, 'fp-sleeve', point(.18,-.054,-.149), point(.29,-.13,-.42), .041, sleeve, inner));
  }
  const prototype = buildPrototype(scene, mats, 'fp');
  prototype.root.parent = inner;
  meshes.push(...prototype.meshes);
  meshes.forEach((m) => {
    m.renderingGroupId = 1; // drawn on top: hands never clip into walls
    m.isPickable = false;
  });
  return { root, prototype, meshes };
}
