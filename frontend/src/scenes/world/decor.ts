/**
 * Per-era set dressing. Each era is its own room: different floor, lights,
 * furniture and wall art, all from primitives + procedural textures.
 */
import {
  Color3,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  type DynamicTexture,
  type Mesh,
  type Scene,
} from '@babylonjs/core';
import type { Innovation } from '../../game/types';
import type { EraVisual } from '../eraConfig';
import { ROOM_HALF, ROOM_HEIGHT } from '../eraConfig';
import type { MaterialBank } from '../exhibitModels';
import { arcadeScreenTexture, marqueeTexture, posterTexture, screenTexture, skyline } from './textures';

export { ARCADE_ID } from '../eraConfig';
import { ARCADE_ID } from '../eraConfig';

export interface DecorContext {
  scene: Scene;
  root: TransformNode;
  mats: MaterialBank;
  v: EraVisual;
  exhibits: Innovation[];
  cast: (m: Mesh) => void;
  spin: (n: TransformNode) => void;
  blink: (m: Mesh) => void;
}

export interface DecorResult {
  arcadeScreen: DynamicTexture | null;
  arcadeOutline: Mesh | null;
}

const W = ROOM_HALF - 0.21;

class Kit {
  constructor(private c: DecorContext) {}

  box(w: number, h: number, d: number, x: number, y: number, z: number, hex: string, emissive = 0, opts: { collide?: boolean; cast?: boolean; parent?: TransformNode } = {}): Mesh {
    const m = MeshBuilder.CreateBox('decor', { width: w, height: h, depth: d }, this.c.scene);
    m.parent = opts.parent ?? this.c.root;
    m.position.set(x, y, z);
    m.material = this.c.mats.get(hex, emissive);
    m.checkCollisions = opts.collide ?? true;
    m.isPickable = false;
    if (opts.cast ?? true) this.c.cast(m);
    return m;
  }

  cyl(d: number, h: number, x: number, y: number, z: number, hex: string, emissive = 0, parent?: TransformNode): Mesh {
    const m = MeshBuilder.CreateCylinder('decor', { diameter: d, height: h, tessellation: 24 }, this.c.scene);
    m.parent = parent ?? this.c.root;
    m.position.set(x, y, z);
    m.material = this.c.mats.get(hex, emissive);
    m.isPickable = false;
    this.c.cast(m);
    return m;
  }

  /** Textured plane on a wall. side: 'left' | 'right' | 'back' | 'front'. */
  wallArt(side: 'left' | 'right' | 'back' | 'front', along: number, y: number, w: number, h: number, tex: DynamicTexture, glow = 0.85): Mesh {
    const p = MeshBuilder.CreatePlane('art', { width: w, height: h }, this.c.scene);
    p.parent = this.c.root;
    const mat = new StandardMaterial('artMat', this.c.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.emissiveColor = new Color3(glow, glow, glow);
    mat.specularColor = Color3.Black();
    p.material = mat;
    p.isPickable = false;
    if (side === 'left') {
      p.position.set(-W, y, along);
      p.rotation.y = -Math.PI / 2;
    } else if (side === 'right') {
      p.position.set(W, y, along);
      p.rotation.y = Math.PI / 2;
    } else if (side === 'back') {
      p.position.set(along, y, W);
    } else {
      p.position.set(along, y, -W);
      p.rotation.y = Math.PI;
    }
    // Frame
    const frame = MeshBuilder.CreatePlane('frame', { width: w + 0.16, height: h + 0.16 }, this.c.scene);
    frame.parent = p;
    frame.position.z = 0.01;
    frame.material = this.c.mats.get('#1b1b1b');
    frame.isPickable = false;
    return p;
  }

  plant(x: number, z: number, scale = 1): void {
    this.cyl(0.55 * scale, 0.55 * scale, x, 0.28 * scale, z, '#c46a3b');
    for (let i = 0; i < 3; i++) {
      const leaves = MeshBuilder.CreateSphere('leaves', { diameter: 0.8 * scale, segments: 10 }, this.c.scene);
      leaves.parent = this.c.root;
      leaves.position.set(x + Math.cos(i * 2.1) * 0.15 * scale, (0.85 + i * 0.3) * scale, z + Math.sin(i * 2.1) * 0.15 * scale);
      leaves.scaling.y = 1.3;
      leaves.material = this.c.mats.get(i % 2 ? '#2f855a' : '#38a169', 0.08);
      leaves.isPickable = false;
      this.c.cast(leaves);
    }
  }

  ceilingLamp(x: number, z: number, hex: string): void {
    this.cyl(0.03, 1.2, x, ROOM_HEIGHT - 0.6, z, '#333');
    const shade = MeshBuilder.CreateCylinder('shade', { diameterTop: 0.25, diameterBottom: 0.7, height: 0.35, tessellation: 24 }, this.c.scene);
    shade.parent = this.c.root;
    shade.position.set(x, ROOM_HEIGHT - 1.3, z);
    shade.material = this.c.mats.get('#2d2d2d');
    shade.isPickable = false;
    const bulb = MeshBuilder.CreateSphere('bulb', { diameter: 0.25 }, this.c.scene);
    bulb.parent = this.c.root;
    bulb.position.set(x, ROOM_HEIGHT - 1.45, z);
    bulb.material = this.c.mats.get(hex, 1.4);
    bulb.isPickable = false;
  }
}

function arcade(c: DecorContext, k: Kit, x: number, z: number, rotY: number): DecorResult {
  const cab = new TransformNode('arcade', c.scene);
  cab.parent = c.root;
  cab.position.set(x, 0, z);
  cab.rotation.y = rotY;
  const body = '#3b1f6e';
  const side = k.box(0.95, 2.0, 0.85, 0, 1.0, -0.1, body, 0.05, { parent: cab });
  k.box(0.97, 0.06, 0.87, 0, 0.02, -0.1, '#ff4fa3', 1, { parent: cab, collide: false, cast: false });
  for (const sx of [-0.49, 0.49]) k.box(0.02, 1.9, 0.8, sx, 1.0, -0.1, '#2fd3ff', 1, { parent: cab, collide: false, cast: false });
  const panel = k.box(0.95, 0.12, 0.45, 0, 1.02, 0.4, '#22123f', 0, { parent: cab, collide: false });
  panel.rotation.x = 0.25;
  const stick = k.cyl(0.03, 0.14, -0.2, 1.14, 0.42, '#111', 0, cab);
  stick.rotation.x = 0.25;
  const knob = MeshBuilder.CreateSphere('knob', { diameter: 0.08 }, c.scene);
  knob.parent = cab;
  knob.position.set(-0.2, 1.22, 0.44);
  knob.material = c.mats.get('#ff4040', 0.6);
  ['#ffe066', '#5ef2e0', '#ff4fa3'].forEach((col, i) => {
    const b = k.cyl(0.07, 0.03, 0.05 + i * 0.12, 1.1, 0.42 - i * 0.02, col, 1, cab);
    b.rotation.x = 0.25;
  });

  const screenTex = arcadeScreenTexture(c.scene);
  const screen = MeshBuilder.CreatePlane('arcade-screen', { width: 0.78, height: 0.58 }, c.scene);
  screen.parent = cab;
  screen.position.set(0, 1.5, 0.33);
  screen.rotation.set(-0.18, Math.PI, 0);
  const sm = new StandardMaterial('arcadeScreenMat', c.scene);
  sm.diffuseTexture = screenTex;
  sm.emissiveTexture = screenTex;
  sm.disableLighting = true;
  screen.material = sm;

  const marquee = MeshBuilder.CreatePlane('arcade-marquee', { width: 0.9, height: 0.24 }, c.scene);
  marquee.parent = cab;
  marquee.position.set(0, 1.9, 0.33);
  marquee.rotation.y = Math.PI;
  const mm = new StandardMaterial('marqueeMat', c.scene);
  const mt = marqueeTexture(c.scene);
  mm.diffuseTexture = mt;
  mm.emissiveTexture = mt;
  mm.disableLighting = true;
  marquee.material = mm;

  // Neon floor halo in front of the machine
  const halo = MeshBuilder.CreateDisc('halo', { radius: 0.9, tessellation: 40 }, c.scene);
  halo.parent = cab;
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 0.015, 0.7);
  halo.material = c.mats.get('#ff4fa3', 0.9, 0.35);
  halo.isPickable = false;

  cab.getChildMeshes().forEach((m) => {
    m.isPickable = true;
    m.metadata = { interactId: ARCADE_ID };
  });
  halo.isPickable = false;
  return { arcadeScreen: screenTex, arcadeOutline: side };
}

export function buildDecor(c: DecorContext, withArcade: boolean): DecorResult {
  const k = new Kit(c);
  const { v } = c;
  const posters = (side: 'left' | 'right', from: string, to: string) => {
    c.exhibits.slice(0, 2).forEach((x, i) => {
      const year = x.year.replace(/[^0-9]/g, '').slice(0, 4) || '????';
      k.wallArt(side, side === 'left' ? 0.5 + (i ? -1.4 : 1.4) : 0.5 + (i ? 1.4 : -1.4), 2.6, 1.2, 1.6, posterTexture(c.scene, year, x.title, from, to));
    });
  };
  let result: DecorResult = { arcadeScreen: null, arcadeOutline: null };

  switch (v.style) {
    case 'home': {
      // Panoramic window on the night city, behind the tester
      k.wallArt('back', 0, 3.1, 16, 4.4, skyline(c.scene), 1);
      for (const x of [-5.3, 0, 5.3]) k.box(0.14, 4.5, 0.14, x, 3.1, W - 0.05, '#cfd8e3', 0.1, { collide: false, cast: false });
      k.box(16.3, 0.14, 0.3, 0, 0.85, W - 0.1, '#cfd8e3', 0.1, { collide: false, cast: false });
      // Lounge: sofa, coffee table with hologram, rug
      k.box(3.4, 0.45, 1.1, 9.5, 0.3, -9.6, '#3d4a66');
      k.box(3.4, 0.8, 0.3, 9.5, 0.75, -10.2, '#3d4a66');
      for (const x of [7.9, 11.1]) k.box(0.3, 0.65, 1.1, x, 0.45, -9.6, '#33405a');
      for (const x of [8.7, 10.3]) k.box(0.7, 0.4, 0.2, x, 0.8, -9.95, '#ff4fa3', 0.35);
      k.box(1.6, 0.06, 0.9, 9.5, 0.45, -7.8, '#a7c7e7', 0.25);
      k.cyl(0.1, 0.4, 9.5, 0.22, -7.8, '#cbd5e0');
      const holo = MeshBuilder.CreateTorusKnot('holo', { radius: 0.18, tube: 0.03, radialSegments: 64 }, c.scene);
      holo.parent = c.root;
      holo.position.set(9.5, 0.9, -7.8);
      holo.material = c.mats.get('#5ef2e0', 1.2, 0.8);
      c.spin(holo);
      const rug = MeshBuilder.CreateDisc('rug', { radius: 2, tessellation: 48 }, c.scene);
      rug.parent = c.root;
      rug.rotation.x = Math.PI / 2;
      rug.position.set(9.5, 0.012, -8.4);
      rug.material = c.mats.get('#2a3550');
      // Kitchen counter + shelves (left side)
      k.box(0.9, 1.0, 5, -12, 0.5, -6, '#e8edf3');
      k.box(0.95, 0.06, 5.05, -12, 1.02, -6, '#5ef2e0', 0.6, { collide: false, cast: false });
      for (const y of [2.2, 3.0]) k.box(0.4, 0.06, 3, -12.5, y, -6, '#cfd8e3', 0, { collide: false });
      ['#ffd23f', '#ff4fa3', '#7aa2ff', '#5ef2e0'].forEach((col, i) => k.box(0.25, 0.35, 0.25, -12.45, 2.4 + (i % 2) * 0.8, -7 + i * 0.6, col, 0.4, { collide: false, cast: false }));
      // Wall TV, plants, smart lights
      k.wallArt('right', 0.5, 3, 4.2, 2.4, screenTexture(c.scene, '#5ef2e0', 'MAISON 2046 · 21 °C · ☀'));
      k.plant(11, 11);
      k.plant(-11, 11, 1.2);
      k.plant(11.5, -12, 0.8);
      const ring = MeshBuilder.CreateTorus('ceilRing', { diameter: 7, thickness: 0.08, tessellation: 64 }, c.scene);
      ring.parent = c.root;
      ring.position.set(0, ROOM_HEIGHT - 0.1, 0);
      ring.material = c.mats.get('#5ef2e0', 1.2);
      for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) k.box(1.2, 0.04, 1.2, x, ROOM_HEIGHT - 0.03, z, '#fff3d6', 1.2, { collide: false, cast: false });
      break;
    }
    case 'retro': {
      // Desk with CRT computer
      k.box(2.6, 0.08, 1.0, 10.8, 0.95, -10.6, '#6b4423');
      for (const x of [9.6, 12]) k.box(0.08, 0.95, 0.95, x, 0.47, -10.6, '#6b4423');
      k.box(0.75, 0.62, 0.65, 10.5, 1.32, -10.75, '#e6dfcf');
      const crt = MeshBuilder.CreatePlane('crt', { width: 0.58, height: 0.44 }, c.scene);
      crt.parent = c.root;
      crt.position.set(10.5, 1.34, -10.42);
      crt.rotation.y = Math.PI;
      crt.material = c.mats.get('#3d7bd9', 0.9);
      k.box(0.5, 0.03, 0.18, 10.5, 1.0, -10.2, '#d8d2c2');
      k.box(0.25, 0.6, 0.6, 11.5, 1.3, -10.7, '#d2cab6');
      // Bookshelf
      k.box(0.45, 2.8, 2.8, 12.5, 1.4, 9.5, '#6b4423');
      ['#c53030', '#2b6cb0', '#d69e2e', '#2f855a', '#805ad5', '#dd6b20'].forEach((col, i) => {
        for (let shelf = 0; shelf < 3; shelf++) k.box(0.3, 0.55, 0.12, 12.4, 0.6 + shelf * 0.9, 8.4 + i * 0.3 + shelf * 0.05, col, 0, { collide: false, cast: false });
      });
      // Lava lamp, rug, ceiling lamps, posters
      k.cyl(0.25, 0.15, 9.8, 1.06, -10.4, '#333');
      const lava = MeshBuilder.CreateCapsule('lava', { height: 0.5, radius: 0.08 }, c.scene);
      lava.parent = c.root;
      lava.position.set(9.8, 1.38, -10.4);
      lava.material = c.mats.get('#ff7a18', 1.1, 0.85);
      const rug = MeshBuilder.CreateDisc('rug', { radius: 1.7, tessellation: 6 }, c.scene);
      rug.parent = c.root;
      rug.rotation.x = Math.PI / 2;
      rug.position.set(10.6, 0.012, -8.6);
      rug.material = c.mats.get('#8b2e2e');
      for (const [x, z] of [[-5, -5], [5, -5], [-5, 6], [5, 6]]) k.ceilingLamp(x, z, '#ffd9a0');
      posters('right', '#ff7a18', '#c2185b');
      k.plant(-11.5, 11.5);
      if (withArcade) result = arcade(c, k, -11.6, -9.2, Math.PI / 2);
      break;
    }
    case 'modern': {
      for (const z of [-6.5]) k.box(3.2, 0.45, 0.8, 0, 0.23, z, '#f7fafc');
      k.wallArt('left', 0.5, 3, 4, 2.25, screenTexture(c.scene, v.accent, 'IA · 2016–2026'));
      k.wallArt('right', 0.5, 3, 4, 2.25, screenTexture(c.scene, '#68d391', 'ARNm · 2020'));
      k.wallArt('back', -5.5, 3, 2.6, 1.5, screenTexture(c.scene, '#f6ad55', 'Solaire'));
      k.wallArt('back', 5.5, 3, 2.6, 1.5, screenTexture(c.scene, '#b794f4', 'AlphaFold'));
      for (let x = -9; x <= 9; x += 4.5)
        for (const z of [-7, 2]) k.box(2.4, 0.06, 1.2, x, ROOM_HEIGHT - 0.05, z, '#ffffff', 1.1, { collide: false, cast: false });
      // Hanging satellite
      const sat = new TransformNode('sat', c.scene);
      sat.parent = c.root;
      sat.position.set(0, 4.6, 5);
      k.box(0.5, 0.5, 0.7, 0, 0, 0, '#d4af37', 0.2, { parent: sat, collide: false, cast: false });
      for (const sx of [-1, 1]) k.box(1.2, 0.03, 0.5, sx * 0.9, 0, 0, '#2b6cb0', 0.35, { parent: sat, collide: false, cast: false });
      c.spin(sat);
      k.plant(-11, -11);
      k.plant(11, -11);
      k.plant(11, 11);
      k.plant(-11, 11);
      break;
    }
    case 'future': {
      for (const x of [-4.5, 4.5]) {
        const glass = k.box(0.06, 3.2, 4, x, 1.6, -6, '#90cdf4', 0.15, { cast: false });
        (glass.material as StandardMaterial).alpha = 0.22;
        k.box(0.08, 0.05, 4, x, 3.2, -6, v.accent, 1.2, { collide: false, cast: false });
      }
      // Server racks with blinking LEDs
      for (const [x, z] of [[-11.8, 9], [-11.8, 11], [11.8, 9], [11.8, 11]]) {
        k.box(0.9, 2.4, 1.6, x, 1.2, z, '#111827');
        for (let r = 0; r < 8; r++) {
          const led = k.box(0.02, 0.05, 0.05, x + (x < 0 ? 0.46 : -0.46), 0.5 + r * 0.24, z - 0.5 + (r % 3) * 0.4, r % 2 ? '#5ef2e0' : '#68d391', 1.5, { collide: false, cast: false });
          c.blink(led);
        }
      }
      for (let i = 0; i < 3; i++) {
        const ring = MeshBuilder.CreateTorus('holoRing', { diameter: 3 + i, thickness: 0.03, tessellation: 64 }, c.scene);
        ring.parent = c.root;
        ring.position.set(0, 4.2 + i * 0.3, 1);
        ring.rotation.x = 0.2 * i;
        ring.material = c.mats.get(v.accent, 1.1, 0.8);
        c.spin(ring);
      }
      k.wallArt('left', 0.5, 3, 4, 2.25, screenTexture(c.scene, v.accent, 'Diagnostic IA'));
      k.wallArt('right', 0.5, 3, 4, 2.25, screenTexture(c.scene, '#f6e05e', 'Batteries solides'));
      break;
    }
    case 'neon': {
      for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11], [-11, 0.5], [11, 0.5]]) {
        k.box(0.8, ROOM_HEIGHT, 0.8, x, ROOM_HEIGHT / 2, z, '#21183f');
        k.box(0.84, 0.08, 0.84, x, 1.2, z, v.accent, 1.4, { collide: false, cast: false });
        k.box(0.84, 0.08, 0.84, x, 3.2, z, '#9f7aea', 1.4, { collide: false, cast: false });
        k.box(0.84, 0.08, 0.84, x, 5.2, z, '#2fd3ff', 1.4, { collide: false, cast: false });
      }
      [6, 9, 12].forEach((d, i) => {
        const ring = MeshBuilder.CreateTorus('holo', { diameter: d, thickness: 0.06, tessellation: 64 }, c.scene);
        ring.parent = c.root;
        ring.position.set(0, 4.6 + i * 0.25, 1);
        ring.material = c.mats.get(i % 2 ? '#9f7aea' : v.accent, 1.2);
        c.spin(ring);
      });
      k.wallArt('back', -5.5, 3, 3, 1.8, screenTexture(c.scene, '#ed64a6', 'Fusion · 2040'));
      k.wallArt('back', 5.5, 3, 3, 1.8, screenTexture(c.scene, '#2fd3ff', 'Ville connectée'));
      break;
    }
  }
  return result;
}
