import { museumSecrets, SECRET_ID } from '../../game/museumSecrets';
/**
 * Per-era set dressing. Each era is its own room: different floor, lights,
 * furniture and wall art, all from primitives + procedural textures.
 */
import {
  Color3,
  MeshBuilder,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  type DynamicTexture,
  type Mesh,
  type Scene,
} from '@babylonjs/core';
import type { Innovation } from '../../game/types';
import type { EraVisual } from '../eraConfig';
import { ROOM_HALF, ROOM_HEIGHT } from '../eraConfig';
import type { MaterialBank } from '../exhibitModels';
import { arcadeScreenTexture, marqueeTexture, posterTexture, screenTexture } from './textures';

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
  glow: (m: Mesh) => void;
  /** CC0 glTF prop: id, position (feet), rotation, height in metres, collider. */
  prop: (id: string, x: number, y: number, z: number, rotY: number, height: number, collide?: boolean) => void;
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
  wallArt(side: 'left' | 'right' | 'back' | 'front', along: number, y: number, w: number, h: number, tex: Texture, glow = 0.85): Mesh {
    const p = MeshBuilder.CreatePlane('art', { width: w, height: h }, this.c.scene);
    p.parent = this.c.root;
    const mat = new StandardMaterial('artMat', this.c.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.emissiveColor = new Color3(glow, glow, glow);
    mat.specularColor = Color3.Black();
    p.material = mat;
    p.onDisposeObservable.addOnce(() => mat.dispose(false, true));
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
    frame.material = this.c.mats.get('#ad8c59');
    frame.isPickable = false;
    return p;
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
    bulb.material = this.c.mats.get(hex, 0.9);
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
  c.glow(screen);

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
  c.glow(marquee);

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
  const H = ROOM_HEIGHT;
  if (v.style !== 'home') {
    const trim = v.style === 'retro' ? '#876b47' : '#60727d';
    const panel = v.style === 'retro' ? '#473b35' : '#293341';
    const ornament = {collide:false, cast:false};
    for (const x of [-7.8, 7.8]) {
      const panelColor = { retro: '#253937', modern: '#293d4d', future: '#1e4244', neon: '#32294d' }[v.style];
      k.box(6.7,3.55,.18,x,3.45,W-.08,trim,0,ornament);
      k.box(6.55,3.38,.22,x,3.45,W-.13,panelColor,0,ornament);
      const ribCount = v.style === 'retro' ? 13 : 7;
      for(let i=0;i<ribCount;i++) {
        const offset = (i - (ribCount - 1)/2) * (v.style === 'retro' ? .44 : .86);
        const height = v.style === 'modern' ? 2.85 : 2.85 - Math.abs(offset) * .46;
        k.box(.068,height,.24,x + offset,3.45,W-.25,v.style === 'retro' ? '#9a774e' : v.trim,.20,ornament);
      }
      k.box(5.85,.035,.28,x,2.01,W-.25,v.light,.58,ornament);
    }
    // Recessed wall panels and ceiling ribs continue the gallery around the player.
    for (const side of [-1,1]) {
      k.box(25.5,1.10,.10,0,.55,side*(W-.05),panel,0,ornament);
      k.box(.10,1.10,25.5,side*(W-.05),.55,0,panel,0,ornament);
      k.box(25.5,.075,.18,0,1.13,side*(W-.10),trim,0,ornament);
      k.box(.18,.075,25.5,side*(W-.10),1.13,0,trim,0,ornament);
    }
    for (const z of [-8,0,8]) {
      k.box(25.5,.24,.25,0,H-.14,z,trim,0,ornament);
      k.box(24,.035,.038,0,H-.278,z,v.light,.6,ornament);
    }
    // Paired gallery bays give the player landmarks on the long side walls.
    for (const side of [-1, 1]) {
      for (const z of [-7, 7]) {
        const x = side * (W - .13);
        const arch = [new Vector3(x,.08,z-2.45)];
        for (let i=0; i<=32; i++) {
          const angle = Math.PI * i / 32;
          arch.push(new Vector3(x,3.10+2.45*Math.sin(angle),z-2.45*Math.cos(angle)));
        }
        arch.push(new Vector3(x,.08,z+2.45));
        const molding = MeshBuilder.CreateTube('gallery-arch', {path:arch,radius:.085,tessellation:8},c.scene);
        molding.parent = c.root;
        molding.material = c.mats.get(v.style === 'retro' ? '#9a7446' : '#82949c');
        molding.isPickable = false;
        k.box(.13,.065,4.90,x,1.08,z,v.trim,.14,{collide:false,cast:false});
      }
    }
    if(v.id !== 'home2046') {
      const secret = museumSecrets[v.id];
      const coordinates = {e2006:[-10.2,-7.2],e2016:[10.3,8.2],e2026:[-10.2,8.3],e2036:[10,-9.6]};
      const [x,z] = coordinates[v.id];
      k.box(.58,.93,.58,x,.465,z,'#293639');
      const archive = k.box(.36,.13,.26,x,1.04,z,secret.color,.25,{collide:false,cast:false});
      archive.rotation.y = .34;
      archive.isPickable = true;
      archive.metadata = {interactId:SECRET_ID};
    }
    const print = new Texture(`${import.meta.env.BASE_URL}art/${v.id}.webp`,c.scene);
    k.wallArt('right', 7, 3.18, 3.72, 2.47, print, .42);
  }
  const posters = (side: 'left' | 'right', from: string, to: string) => {
    c.exhibits.slice(0, 2).forEach((x, i) => {
      const year = x.year.replace(/[^0-9]/g, '').slice(0, 4) || '????';
      k.wallArt(side, 0.5 + (i ? 1.5 : -1.5) * (side === 'left' ? -1 : 1), 2.7, 1.2, 1.6, posterTexture(c.scene, year, x.title, from, to), 0.6);
    });
  };
  const rug = (x: number, z: number, r: number, hex: string, sides = 48) => {
    const m = MeshBuilder.CreateDisc('rug', { radius: r, tessellation: sides }, c.scene);
    m.parent = c.root;
    m.rotation.x = Math.PI / 2;
    m.position.set(x, 0.012, z);
    m.material = c.mats.get(hex);
    m.receiveShadows = true;
    m.isPickable = false;
  };
  let result: DecorResult = { arcadeScreen: null, arcadeOutline: null };

  switch (v.style) {
    case 'home': {
      k.box(16,4.4,.15,0,3.1,W-.10,'#18262f',0,{collide:false,cast:false});
      for (let i=-7;i<=7;i++) {
        const height=2.1 + .85*Math.cos(i*.55);
        k.box(.09,height,.12,i,3.12,W-.25,'#4e8d92',.38,{collide:false,cast:false});
      }
      k.box(14,.05,.15,0,1.52,W-.26,'#80c6c5',.44,{collide:false,cast:false});
      for (const x of [-4,4]) {
        k.box(.16,.18,12,x,5.75,1,'#93b7c8',0,{collide:false});
        k.box(.065,.025,11.8,x,5.64,1,'#9bfff2',.7,{collide:false});
      }
      k.wallArt('back',-9.9,2.8,2.8,1.7,screenTexture(c.scene,'#69dfd2','CHRONOS · 99 %'),.55);
      k.box(3.2,.12,1.1,-3,1.10,3,'#9baeb9');
      k.box(.60,1,.65,-3,.50,3,'#263744');
      const hologram=MeshBuilder.CreateTorus('calibration',{diameter:1.04,thickness:.025,tessellation:48},c.scene);
      hologram.parent=c.root; hologram.position.set(-3,1.90,3); hologram.rotation.x=.8;
      hologram.material=c.mats.get('#77efe0',.8); c.spin(hologram);
      for (const x of [-5.3, 0, 5.3]) k.box(0.14, 4.5, 0.14, x, 3.1, W - 0.05, '#cfd8e3', 0, { collide: false, cast: false });
      k.box(16.3, 0.14, 0.3, 0, 0.85, W - 0.1, '#cfd8e3', 0, { collide: false, cast: false });
      // Lounge
      rug(9.4, -8.6, 2.1, '#2a3550');
      c.prop('Sofa_01', 9.4, 0, -10.6, 0, 0.85);
      c.prop('modern_coffee_table_01', 9.4, 0, -8.4, 0, 0.42);
      c.prop('mid_century_lounge_chair', 6.6, 0, -8.4, Math.PI / 2, 0.85);
      c.prop('side_table_01', 11.9, 0, -10.8, 0, 0.55, false);
      c.prop('alarm_clock_01', 11.9, 0.55, -10.8, Math.PI, 0.14, false);
      c.prop('potted_plant_02', 11.6, 0, 11.3, 0, 1.5);
      c.prop('potted_plant_04', -11.4, 0, 11.3, 0, 1.2);
      c.prop('potted_plant_04', 11.8, 0, -6.6, 0, 1.1);
      c.prop('wall_clock', 12.75, 3.4, -6, -Math.PI / 2, 0.5, false);
      c.prop('modern_ceiling_lamp_01', -5, H - 0.7, -5, 0, 0.7, false);
      c.prop('modern_ceiling_lamp_01', 5, H - 0.7, -5, 0, 0.7, false);
      // Kitchen counter (left)
      k.box(0.9, 1.0, 5, -12, 0.5, -6, '#e8edf3');
      k.box(0.95, 0.05, 5.05, -12, 1.02, -6, '#5ef2e0', 0.35, { collide: false, cast: false });
      k.wallArt('right', 0.5, 3, 4.2, 2.4, screenTexture(c.scene, '#5ef2e0', 'MAISON 2046 · 21 °C · ☀'), 0.7);
      break;
    }
    case 'retro': {
      // Study corner: office desk + CRT TV + armchair
      rug(10.2, -8.8, 1.8, '#7b2d2d', 6);
      c.prop('metal_office_desk', 10.6, 0, -11.6, Math.PI, 0.76);
      c.prop('Television_01', 10.4, 0.76, -11.7, 0, 0.48, false);
      c.prop('alarm_clock_01', 11.5, 0.76, -11.5, 0, 0.12, false);
      c.prop('ArmChair_01', 10.2, 0, -8.6, Math.PI, 0.9);
      c.prop('wooden_bookshelf_worn', 12.35, 0, 9.4, -Math.PI / 2, 2.0);
      c.prop('wall_clock', 8, 3.6, 12.75, Math.PI, 0.5, false);
      // Obsolete-tech showcase next to the arcade
      c.prop('side_table_01', -11.8, 0, -6.2, Math.PI / 2, 0.6);
      c.prop('portable_cassette_player', -11.8, 0.6, -6.2, Math.PI / 2, 0.16, false);
      c.prop('side_table_01', -11.8, 0, -12, Math.PI / 2, 0.6);
      c.prop('vintage_video_camera', -11.8, 0.6, -12, Math.PI / 2, 0.22, false);
      c.prop('potted_plant_04', -11.5, 0, 11.5, 0, 1.2);
      c.prop('potted_plant_02', 11.6, 0, -6.2, 0, 1.4);
      for (const [x, z] of [[-5, -5], [5, -5], [-5, 6], [5, 6]]) k.ceilingLamp(x, z, '#ffe2b0');
      posters('right', '#ff7a18', '#c2185b');
      if (withArcade) result = arcade(c, k, -11.6, -9.2, Math.PI / 2);
      break;
    }
    case 'modern': {
      k.box(3.2, 0.45, 0.8, 0, 0.23, -6.5, '#f7fafc');
      c.prop('mid_century_lounge_chair', -10.8, 0, 0.5, Math.PI / 2, 0.85);
      c.prop('mid_century_lounge_chair', 10.8, 0, 0.5, -Math.PI / 2, 0.85);
      c.prop('modern_coffee_table_01', -10.8, 0, -1.4, 0, 0.4);
      c.prop('potted_plant_02', -11.6, 0, -11.6, 0, 1.5);
      c.prop('potted_plant_02', 11.6, 0, -11.6, 0, 1.5);
      c.prop('potted_plant_04', 11.6, 0, 11.6, 0, 1.2);
      c.prop('potted_plant_04', -11.6, 0, 11.6, 0, 1.2);
      for (const x of [-6, 6]) c.prop('modern_ceiling_lamp_01', x, H - 0.7, 1, 0, 0.7, false);
      k.wallArt('left', 0.5, 3, 4, 2.25, screenTexture(c.scene, v.accent, 'IA · 2016–2026'), 0.7);
      k.wallArt('right', 0.5, 3, 4, 2.25, screenTexture(c.scene, '#68d391', 'ARNm · 2020'), 0.7);
      k.wallArt('front', -5.5, 3, 2.6, 1.5, screenTexture(c.scene, '#f6ad55', 'Solaire'), 0.7);
      k.wallArt('front', 5.5, 3, 2.6, 1.5, screenTexture(c.scene, '#b794f4', 'AlphaFold'), 0.7);
      const sat = new TransformNode('sat', c.scene);
      sat.parent = c.root;
      sat.position.set(0, 4.6, 5);
      k.box(0.5, 0.5, 0.7, 0, 0, 0, '#d4af37', 0.1, { parent: sat, collide: false, cast: false });
      for (const sx of [-1, 1]) k.box(1.2, 0.03, 0.5, sx * 0.9, 0, 0, '#2b6cb0', 0.2, { parent: sat, collide: false, cast: false });
      c.spin(sat);
      break;
    }
    case 'future': {
      for (const x of [-4.5, 4.5]) {
        const glass = k.box(0.06, 3.2, 4, x, 1.6, -6, '#90cdf4', 0.1, { cast: false });
        (glass.material as StandardMaterial).alpha = 0.2;
      }
      for (const [x, z] of [[-11.8, 9], [-11.8, 11], [11.8, 9], [11.8, 11]]) {
        k.box(0.9, 2.4, 1.6, x, 1.2, z, '#1f2937');
        for (let r = 0; r < 8; r++) {
          const led = k.box(0.02, 0.05, 0.05, x + (x < 0 ? 0.46 : -0.46), 0.5 + r * 0.24, z - 0.5 + (r % 3) * 0.4, r % 2 ? '#5ef2e0' : '#68d391', 1, { collide: false, cast: false });
          c.blink(led);
        }
      }
      const ring = MeshBuilder.CreateTorus('holoRing', { diameter: 3.4, thickness: 0.03, tessellation: 64 }, c.scene);
      ring.parent = c.root;
      ring.position.set(0, 4.3, 1);
      ring.material = c.mats.get(v.accent, 0.8, 0.8);
      c.spin(ring);
      c.prop('potted_plant_04', -11.4, 0, -11.4, 0, 1.2);
      c.prop('potted_plant_04', 11.4, 0, -11.4, 0, 1.2);
      c.prop('modern_coffee_table_01', 10.8, 0, -8.5, 0, 0.4);
      c.prop('mid_century_lounge_chair', 10.8, 0, -10.5, 0, 0.85);
      k.wallArt('left', 0.5, 3, 4, 2.25, screenTexture(c.scene, v.accent, 'Diagnostic IA'), 0.7);
      k.wallArt('right', 0.5, 3, 4, 2.25, screenTexture(c.scene, '#f6e05e', 'Batteries solides'), 0.7);
      break;
    }
    case 'neon': {
      const relay=new TransformNode('orbital-compute-satellite',c.scene);
      relay.parent=c.root; relay.position.set(5.5,3.8,4.1); relay.rotation.z=.20;
      const mount={parent:relay,collide:false,cast:false};
      k.box(.85,.62,.62,0,0,0,'#bf9863',.08,mount);
      for(const side of [-1,1]){
        k.box(1.7,.045,.66,side*1.36,0,0,'#315789',.18,mount);
        for(let i=0;i<5;i++) k.box(.025,.055,.67,side*(.57+i*.35),0,0,'#a4bfda',.18,mount);
      }
      c.spin(relay);
      k.wallArt('right',4.2,4.6,3.4,.95,screenTexture(c.scene,'#80cfff','CALCUL ORBITAL'),.65);
      // The thinking home: furniture of 2040 with neon accents
      for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
        k.box(0.8, H, 0.8, x, H / 2, z, '#2a2150');
        k.box(0.84, 0.06, 0.84, x, 1.2, z, v.accent, 0.8, { collide: false, cast: false });
        k.box(0.84, 0.06, 0.84, x, 3.6, z, '#9f7aea', 0.8, { collide: false, cast: false });
      }
      rug(-9.6, -8.8, 2.1, '#3b2a66');
      c.prop('Sofa_01', -9.6, 0, -10.8, 0, 0.85);
      c.prop('modern_coffee_table_01', -9.6, 0, -8.6, 0, 0.42);
      c.prop('potted_plant_02', -11.8, 0, 0.5, 0, 1.5);
      c.prop('potted_plant_02', 11.8, 0, 0.5, 0, 1.5);
      c.prop('modern_ceiling_lamp_01', 0, H - 0.7, -5, 0, 0.7, false);
      const ring = MeshBuilder.CreateTorus('holo', { diameter: 7, thickness: 0.05, tessellation: 64 }, c.scene);
      ring.parent = c.root;
      ring.position.set(0, 4.8, 1);
      ring.material = c.mats.get(v.accent, 0.9);
      c.spin(ring);
      k.wallArt('front', -5.5, 3, 3, 1.8, screenTexture(c.scene, '#ed64a6', 'Fusion · 2040'), 0.7);
      k.wallArt('front', 5.5, 3, 3, 1.8, screenTexture(c.scene, '#2fd3ff', 'Ville connectée'), 0.7);
      break;
    }
  }
  return result;
}
