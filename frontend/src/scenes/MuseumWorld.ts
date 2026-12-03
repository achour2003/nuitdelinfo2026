/**
 * The 3D museum: ONE room, ONE Babylon scene. Eras swap colors, lights, decor
 * and exhibits; the camera is first-person (WASD/ZQSD + arrows, drag or
 * pointer-lock to look). Framework-free: React talks to it via a tiny API.
 */
import {
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  DynamicTexture,
  Engine,
  GlowLayer,
  HemisphericLight,
  MeshBuilder,
  PointLight,
  PointerEventTypes,
  Scene,
  StandardMaterial,
  TransformNode,
  UniversalCamera,
  Vector3,
  type AbstractMesh,
  type Mesh,
} from '@babylonjs/core';
import type { ModelKind, SceneId } from '../game/types';
import type { WorldCue } from './cinematics';
import {
  CAMERA_START,
  EXHIBIT_SLOTS,
  EYE_HEIGHT,
  MACHINE_ID,
  MACHINE_POS,
  ROOM_HALF,
  ROOM_HEIGHT,
  visualFor,
  type EraVisual,
} from './eraConfig';
import { MaterialBank, buildModel } from './exhibitModels';

export { MACHINE_ID } from './eraConfig';

export interface WorldExhibit {
  id: string;
  title: string;
  year: string;
  field: string;
  model: ModelKind;
  speculative: boolean;
}

export interface SceneSpec {
  id: SceneId;
  exhibits: WorldExhibit[];
  discovered: string[];
  components: number;
}

export interface WorldEvents {
  onFocus: (id: string | null) => void;
  onActivate: (id: string) => void;
  onError: (err: unknown, where: string) => void;
}

const KEY = {
  W: 87,
  Z: 90,
  S: 83,
  A: 65,
  Q: 81,
  D: 68,
  UP: 38,
  DOWN: 40,
  LEFT: 37,
  RIGHT: 39,
};

const MACHINE_LOOK = new Vector3(MACHINE_POS[0], 1.6, MACHINE_POS[2]);

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export class MuseumWorld {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly camera: UniversalCamera;
  private readonly canvas: HTMLCanvasElement;
  private readonly events: WorldEvents;
  private readonly reducedMotion: boolean;
  private readonly mats: MaterialBank;
  private readonly roomMats: { floor: StandardMaterial; wall: StandardMaterial; ceiling: StandardMaterial; trim: StandardMaterial };
  private readonly hemi: HemisphericLight;
  private readonly sun: DirectionalLight;
  private readonly machineLight: PointLight;
  private pipeline: DefaultRenderingPipeline | null = null;
  private eraRoot: TransformNode | null = null;
  private eraMats: MaterialBank | null = null;
  private visual: EraVisual;
  private readonly machineRings: Mesh[] = [];
  private readonly sockets: Mesh[] = [];
  private machineCore!: Mesh;
  private machineDais!: Mesh;
  private spinners: TransformNode[] = [];
  private markers = new Map<string, Mesh>();
  private outlines = new Map<string, Mesh>();
  private focused: string | null = null;
  private controlsEnabled = true;
  private lookTarget: Vector3 | null = null;
  private shake = 0;
  private glitchFlicker = false;
  private ringSpeed = 0.3;
  private frame = 0;
  private readonly onKeyDown: (e: KeyboardEvent) => void;
  private readonly onResize: () => void;

  constructor(canvas: HTMLCanvasElement, events: WorldEvents, reducedMotion: boolean) {
    this.canvas = canvas;
    this.events = events;
    this.reducedMotion = reducedMotion;
    this.engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: false }, true);
    this.scene = new Scene(this.engine);
    this.scene.collisionsEnabled = true;
    this.mats = new MaterialBank(this.scene);
    this.visual = visualFor('home2046');

    this.camera = this.createCamera();
    this.hemi = new HemisphericLight('hemi', new Vector3(0.2, 1, -0.3), this.scene);
    this.sun = new DirectionalLight('key', new Vector3(-0.4, -1, 0.6), this.scene);
    this.sun.intensity = 0.5;
    this.machineLight = new PointLight('machineLight', new Vector3(MACHINE_POS[0], 2.2, MACHINE_POS[2]), this.scene);
    this.machineLight.range = 10;

    const glow = new GlowLayer('glow', this.scene, { blurKernelSize: 32 });
    glow.intensity = 0.7;

    try {
      this.pipeline = new DefaultRenderingPipeline('pp', true, this.scene, [this.camera]);
      this.pipeline.fxaaEnabled = true;
      this.pipeline.chromaticAberrationEnabled = true;
      this.pipeline.chromaticAberration.aberrationAmount = 0;
      this.pipeline.grainEnabled = true;
      this.pipeline.grain.intensity = 0;
      this.pipeline.grain.animated = true;
    } catch (err) {
      this.pipeline = null;
      events.onError(err, 'render-pipeline');
    }
    this.scene.imageProcessingConfiguration.vignetteEnabled = true;
    this.scene.imageProcessingConfiguration.vignetteWeight = 1.2;

    this.roomMats = {
      floor: new StandardMaterial('floorMat', this.scene),
      wall: new StandardMaterial('wallMat', this.scene),
      ceiling: new StandardMaterial('ceilMat', this.scene),
      trim: new StandardMaterial('trimMat', this.scene),
    };
    this.buildRoom();
    this.buildMachine();

    this.scene.onBeforeRenderObservable.add(() => this.tick());
    this.scene.onPointerObservable.add((info) => {
      if (info.type !== PointerEventTypes.POINTERTAP || !this.controlsEnabled) return;
      if (this.engine.isPointerLock) {
        if (this.focused) this.events.onActivate(this.focused);
        return;
      }
      const id = info.pickInfo?.pickedMesh?.metadata?.interactId as string | undefined;
      if (id && (info.pickInfo?.distance ?? 99) < 9) this.events.onActivate(id);
    });

    this.onKeyDown = (e: KeyboardEvent) => {
      if (!this.controlsEnabled) return;
      if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && this.focused) {
        e.preventDefault();
        this.events.onActivate(this.focused);
      }
    };
    canvas.addEventListener('keydown', this.onKeyDown);
    this.onResize = () => this.engine.resize();
    window.addEventListener('resize', this.onResize);

    this.engine.runRenderLoop(() => {
      try {
        this.scene.render();
      } catch (err) {
        this.engine.stopRenderLoop();
        this.events.onError(err, 'render-loop');
      }
    });
  }

  /* ------------------------------------------------------------------ setup */

  private createCamera(): UniversalCamera {
    const cam = new UniversalCamera('fp', new Vector3(...CAMERA_START), this.scene);
    cam.setTarget(MACHINE_LOOK);
    cam.minZ = 0.05;
    cam.fov = 0.95;
    cam.speed = 0.16;
    cam.inertia = 0.75;
    cam.angularSensibility = 2600;
    cam.checkCollisions = true;
    cam.applyGravity = false;
    cam.ellipsoid = new Vector3(0.45, 0.85, 0.45);
    // QWERTY (WASD) + AZERTY (ZQSD) + arrows. Left/right arrows turn the head.
    cam.keysUp = [KEY.W, KEY.Z, KEY.UP];
    cam.keysDown = [KEY.S, KEY.DOWN];
    cam.keysLeft = [KEY.A, KEY.Q];
    cam.keysRight = [KEY.D];
    cam.keysRotateLeft = [KEY.LEFT];
    cam.keysRotateRight = [KEY.RIGHT];
    cam.keysUpward = [];
    cam.keysDownward = [];
    cam.attachControl(this.canvas, true);
    return cam;
  }

  private buildRoom(): void {
    const size = ROOM_HALF * 2;
    const floorTex = new DynamicTexture('floorTex', { width: 512, height: 512 }, this.scene, true);
    const fctx = floorTex.getContext() as unknown as CanvasRenderingContext2D;
    fctx.fillStyle = '#ffffff';
    fctx.fillRect(0, 0, 512, 512);
    fctx.strokeStyle = 'rgba(0,0,0,0.18)';
    fctx.lineWidth = 3;
    for (let i = 0; i <= 512; i += 128) {
      fctx.beginPath();
      fctx.moveTo(i, 0);
      fctx.lineTo(i, 512);
      fctx.moveTo(0, i);
      fctx.lineTo(512, i);
      fctx.stroke();
    }
    floorTex.update();
    floorTex.uScale = 6;
    floorTex.vScale = 6;
    this.roomMats.floor.diffuseTexture = floorTex;
    this.roomMats.floor.specularColor = new Color3(0.25, 0.25, 0.25);

    const floor = MeshBuilder.CreateGround('floor', { width: size, height: size }, this.scene);
    floor.material = this.roomMats.floor;
    floor.isPickable = false;
    const ceiling = MeshBuilder.CreatePlane('ceiling', { size }, this.scene);
    ceiling.position.y = ROOM_HEIGHT;
    ceiling.rotation.x = -Math.PI / 2;
    ceiling.material = this.roomMats.ceiling;
    ceiling.isPickable = false;

    const t = 0.4;
    const walls: [number, number, number, number][] = [
      [0, ROOM_HALF, size, t],
      [0, -ROOM_HALF, size, t],
      [ROOM_HALF, 0, t, size],
      [-ROOM_HALF, 0, t, size],
    ];
    for (const [x, z, w, d] of walls) {
      const wall = MeshBuilder.CreateBox('wall', { width: w, height: ROOM_HEIGHT, depth: d }, this.scene);
      wall.position.set(x, ROOM_HEIGHT / 2, z);
      wall.material = this.roomMats.wall;
      wall.checkCollisions = true;
      wall.isPickable = false;
      const trim = MeshBuilder.CreateBox('trim', { width: w === t ? 0.05 : w, height: 0.06, depth: d === t ? 0.05 : d }, this.scene);
      trim.position.set(x - Math.sign(x) * 0.22, 0.35, z - Math.sign(z) * 0.22);
      trim.material = this.roomMats.trim;
      trim.isPickable = false;
      const top = trim.clone('trimTop');
      top.position.y = ROOM_HEIGHT - 0.3;
    }
  }

  private buildMachine(): void {
    const root = new TransformNode('machine', this.scene);
    root.position.set(...MACHINE_POS);
    const tag = (m: Mesh) => {
      m.parent = root;
      m.metadata = { interactId: MACHINE_ID };
      return m;
    };
    this.machineDais = tag(MeshBuilder.CreateCylinder('dais', { diameter: 3, height: 0.3, tessellation: 48 }, this.scene));
    this.machineDais.position.y = 0.15;
    this.machineDais.material = this.mats.get('#2d3748');
    this.machineDais.checkCollisions = true;
    const pillar = tag(MeshBuilder.CreateCylinder('pillar', { diameterTop: 0.35, diameterBottom: 0.7, height: 1.2, tessellation: 24 }, this.scene));
    pillar.position.y = 0.9;
    pillar.material = this.mats.get('#4a5568');
    pillar.checkCollisions = true;
    this.machineCore = tag(MeshBuilder.CreatePolyhedron('core', { type: 2, size: 0.32 }, this.scene));
    this.machineCore.position.y = 1.9;
    const coreMat = new StandardMaterial('coreMat', this.scene);
    this.machineCore.material = coreMat;
    [1.7, 1.35, 1.0].forEach((d, i) => {
      const ring = tag(MeshBuilder.CreateTorus(`ring${i}`, { diameter: d, thickness: 0.05, tessellation: 64 }, this.scene));
      ring.position.y = 1.9;
      ring.rotation.x = 0.6 * (i + 1);
      ring.material = new StandardMaterial(`ringMat${i}`, this.scene);
      this.machineRings.push(ring);
    });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const s = tag(MeshBuilder.CreateBox(`socket${i}`, { width: 0.32, height: 0.22, depth: 0.32 }, this.scene));
      s.position.set(Math.cos(a) * 1.2, 0.42, Math.sin(a) * 1.2);
      s.material = new StandardMaterial(`socketMat${i}`, this.scene);
      this.sockets.push(s);
    }
    this.outlines.set(MACHINE_ID, this.machineDais);
  }

  /* ------------------------------------------------------------------ eras */

  /** Swap the room to an era (or the 2046 home). Instant; animated by timeJump(). */
  loadScene(spec: SceneSpec): void {
    const v = visualFor(spec.id);
    this.visual = v;
    const accent = Color3.FromHexString(v.accent);
    this.scene.clearColor = Color4.FromHexString(`${v.fog}ff`);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = v.fogDensity;
    this.scene.fogColor = Color3.FromHexString(v.fog);
    this.hemi.diffuse = Color3.FromHexString(v.light);
    this.hemi.groundColor = Color3.FromHexString(v.floor).scale(0.6);
    this.hemi.intensity = v.ambient;
    this.sun.diffuse = Color3.FromHexString(v.light);
    this.roomMats.floor.diffuseColor = Color3.FromHexString(v.floor);
    this.roomMats.wall.diffuseColor = Color3.FromHexString(v.wall);
    this.roomMats.ceiling.diffuseColor = Color3.FromHexString(v.ceiling);
    this.roomMats.trim.diffuseColor = Color3.FromHexString(v.trim);
    this.roomMats.trim.emissiveColor = Color3.FromHexString(v.trim).scale(0.9);
    this.setMachineColor(accent);
    this.setComponents(spec.components);

    this.eraRoot?.dispose(false, false);
    this.eraMats?.dispose();
    this.spinners = [];
    this.markers.clear();
    for (const key of Array.from(this.outlines.keys())) if (key !== MACHINE_ID) this.outlines.delete(key);
    this.eraRoot = new TransformNode(`era-${spec.id}`, this.scene);
    this.eraMats = new MaterialBank(this.scene);
    this.buildBanner(v);
    this.buildDecor(v);
    spec.exhibits.forEach((x, i) => this.buildExhibit(x, i, spec.discovered.includes(x.id)));
    this.setFocus(null);
  }

  setDiscovered(ids: string[]): void {
    this.markers.forEach((marker, id) => {
      const found = ids.includes(id);
      marker.material = (this.eraMats ?? this.mats).get(found ? '#68d391' : this.visual.accent, 1);
      marker.metadata = { ...marker.metadata, found };
      marker.scaling.setAll(found ? 0.6 : 1);
    });
  }

  setComponents(count: number): void {
    this.sockets.forEach((s, i) => {
      const m = s.material as StandardMaterial;
      const on = i < count;
      m.diffuseColor = on ? Color3.FromHexString('#f6e05e') : Color3.FromHexString('#1a202c');
      m.emissiveColor = on ? Color3.FromHexString('#f6e05e').scale(0.9) : Color3.Black();
    });
    this.ringSpeed = 0.3 + count * 0.35;
  }

  private setMachineColor(c: Color3): void {
    const core = this.machineCore.material as StandardMaterial;
    core.diffuseColor = c;
    core.emissiveColor = c.scale(1);
    this.machineRings.forEach((r) => {
      const m = r.material as StandardMaterial;
      m.diffuseColor = c;
      m.emissiveColor = c.scale(0.8);
    });
    this.machineLight.diffuse = c;
    this.machineLight.intensity = 0.9;
  }

  private textPlane(name: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, W: number, H: number) => void): Mesh {
    const W = 1024;
    const H = Math.round((W * h) / w);
    const tex = new DynamicTexture(`${name}-tex`, { width: W, height: H }, this.scene, true);
    draw(tex.getContext() as unknown as CanvasRenderingContext2D, W, H);
    tex.update();
    const mat = new StandardMaterial(`${name}-mat`, this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveColor = new Color3(0.55, 0.55, 0.55);
    mat.specularColor = Color3.Black();
    const plane = MeshBuilder.CreatePlane(name, { width: w, height: h }, this.scene);
    plane.material = mat;
    plane.parent = this.eraRoot;
    plane.isPickable = false;
    return plane;
  }

  private buildBanner(v: EraVisual): void {
    const banner = this.textPlane('banner', 9, 1.8, (ctx, W, H) => {
      ctx.fillStyle = v.wall;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = v.trim;
      ctx.fillRect(0, H - 14, W, 14);
      ctx.fillStyle = '#111';
      ctx.textAlign = 'center';
      ctx.font = 'bold 92px system-ui, sans-serif';
      ctx.fillStyle = v.style === 'future' || v.style === 'neon' ? '#f7fafc' : '#1a202c';
      ctx.fillText(v.title, W / 2, 100);
      ctx.font = '40px system-ui, sans-serif';
      ctx.fillText(v.subtitle, W / 2, 165, W - 40);
    });
    banner.position.set(0, 4.4, ROOM_HALF - 0.25);

    const entry = this.textPlane('entry', 6, 1.2, (ctx, W, H) => {
      ctx.fillStyle = '#0e1726';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#4fd1c5';
      ctx.textAlign = 'center';
      ctx.font = 'bold 84px system-ui, sans-serif';
      ctx.fillText('LE MUSÉE DU TEMPS', W / 2, 120);
      ctx.font = '36px system-ui';
      ctx.fillStyle = '#f6ad55';
      ctx.fillText('Pour revenir vers le futur, comprends comment on y est arrivés.', W / 2, 180, W - 40);
    });
    entry.position.set(0, 4.2, -ROOM_HALF + 0.25);
    entry.rotation.y = Math.PI;
  }

  private buildExhibit(x: WorldExhibit, index: number, discovered: boolean): void {
    const [sx, sz] = EXHIBIT_SLOTS[index % EXHIBIT_SLOTS.length];
    const mats = this.eraMats as MaterialBank;
    const group = new TransformNode(`exhibit-${x.id}`, this.scene);
    group.parent = this.eraRoot;
    group.position.set(sx, 0, sz);
    group.rotation.y = Math.atan2(sx - MACHINE_POS[0], sz - MACHINE_POS[2]);

    const pedestal = MeshBuilder.CreateCylinder(`ped-${x.id}`, { diameter: 1.5, height: 1.0, tessellation: 32 }, this.scene);
    pedestal.parent = group;
    pedestal.position.y = 0.5;
    pedestal.material = mats.get(this.visual.style === 'retro' ? '#5c3d22' : '#e2e8f0');
    pedestal.checkCollisions = true;
    pedestal.outlineColor = Color3.FromHexString(this.visual.accent);
    pedestal.outlineWidth = 0.04;
    this.outlines.set(x.id, pedestal);

    const ring = MeshBuilder.CreateTorus(`pedRing-${x.id}`, { diameter: 1.5, thickness: 0.04, tessellation: 48 }, this.scene);
    ring.parent = group;
    ring.position.y = 1.0;
    ring.material = mats.get(this.visual.accent, 0.9);

    const model = buildModel(x.model, this.scene, mats, this.visual.accent, x.id);
    model.parent = group;
    model.position.y = 1.02;
    this.spinners.push(model);

    const plaque = this.textPlane(`plaque-${x.id}`, 1.3, 0.62, (ctx, W, H) => {
      ctx.fillStyle = '#0e1726';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = this.visual.accent;
      ctx.fillRect(0, 0, 14, H);
      ctx.fillStyle = '#f7fafc';
      ctx.font = 'bold 64px system-ui, sans-serif';
      const lines = wrapText(ctx, x.title, W - 80).slice(0, 2);
      lines.forEach((l, i) => ctx.fillText(l, 40, 90 + i * 72));
      ctx.font = '44px system-ui, sans-serif';
      ctx.fillStyle = '#f6ad55';
      ctx.fillText(`${x.year} · ${x.field}`, 40, H - 60);
      if (x.speculative) {
        ctx.fillStyle = '#ed64a6';
        ctx.font = 'bold 34px system-ui';
        ctx.textAlign = 'right';
        ctx.fillText('FUTUR IMAGINÉ', W - 30, H - 60);
      }
    });
    plaque.parent = group;
    plaque.position.set(0, 0.75, -0.9);
    plaque.rotation.x = Math.PI / 7;

    const marker = MeshBuilder.CreatePolyhedron(`marker-${x.id}`, { type: 1, size: 0.13 }, this.scene);
    marker.parent = group;
    marker.position.y = 2.75;
    marker.material = mats.get(discovered ? '#68d391' : this.visual.accent, 1);
    marker.scaling.setAll(discovered ? 0.6 : 1);
    this.markers.set(x.id, marker);

    group.getChildMeshes().forEach((m: AbstractMesh) => {
      m.metadata = { ...(m.metadata ?? {}), interactId: x.id };
    });
  }

  /** Cheap per-era set dressing (primitives only). */
  private buildDecor(v: EraVisual): void {
    const mats = this.eraMats as MaterialBank;
    const root = this.eraRoot as TransformNode;
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: string, emissive = 0, collide = true) => {
      const m = MeshBuilder.CreateBox('decor', { width: w, height: h, depth: d }, this.scene);
      m.parent = root;
      m.position.set(x, y, z);
      m.material = mats.get(hex, emissive);
      m.checkCollisions = collide;
      m.isPickable = false;
      return m;
    };
    const wallPanel = (side: 1 | -1, z: number, y: number, w: number, h: number, hex: string, emissive: number) => {
      const p = MeshBuilder.CreatePlane('panel', { width: w, height: h }, this.scene);
      p.parent = root;
      p.position.set(side * (ROOM_HALF - 0.22), y, z);
      p.rotation.y = side * (Math.PI / 2);
      p.material = mats.get(hex, emissive);
      p.isPickable = false;
      return p;
    };
    const plant = (x: number, z: number) => {
      const pot = MeshBuilder.CreateCylinder('pot', { diameterTop: 0.6, diameterBottom: 0.45, height: 0.6 }, this.scene);
      pot.parent = root;
      pot.position.set(x, 0.3, z);
      pot.material = mats.get('#c05621');
      pot.checkCollisions = true;
      const leaves = MeshBuilder.CreateSphere('leaves', { diameter: 1.1, segments: 8 }, this.scene);
      leaves.parent = root;
      leaves.position.set(x, 1.1, z);
      leaves.material = mats.get('#38a169', 0.1);
    };

    switch (v.style) {
      case 'home': {
        box(3.2, 0.5, 1.1, -9.5, 0.25, -10.5, '#4a5568');
        box(3.2, 0.7, 0.3, -9.5, 0.7, -11.0, '#4a5568');
        box(1.4, 0.4, 0.8, -9.5, 0.2, -8.6, '#cbd5e0');
        wallPanel(-1, 0, 3, 10, 3.6, '#1a365d', 0.6);
        wallPanel(1, 0, 3, 6, 3, '#4fd1c5', 0.35);
        plant(10.5, -10.5);
        plant(10.5, 10.5);
        break;
      }
      case 'retro': {
        box(2.6, 0.08, 1.0, -10.5, 1.0, -10, '#744210');
        box(0.1, 1.0, 0.9, -11.7, 0.5, -10, '#744210');
        box(0.1, 1.0, 0.9, -9.3, 0.5, -10, '#744210');
        box(0.7, 0.6, 0.6, -10.9, 1.35, -10, '#e2dccf'); // CRT monitor
        box(0.55, 0.42, 0.02, -10.9, 1.37, -10.31, '#2c5282', 0.5, false);
        box(0.6, 0.6, 0.6, -10.0, 1.34, -10, '#cbc3ad'); // tower PC
        box(0.4, 2.6, 2.6, 12.4, 1.3, -10, '#744210'); // bookshelf
        ['#c53030', '#2b6cb0', '#d69e2e', '#2f855a'].forEach((c, i) => wallPanel(-1, -6 + i * 3.2, 3.2, 1.6, 2.2, c, 0.25));
        plant(10.5, 10.5);
        break;
      }
      case 'modern': {
        box(3, 0.45, 0.8, 0, 0.23, -6.5, '#2d3748');
        wallPanel(-1, 0, 3, 4, 2.3, v.accent, 0.7);
        wallPanel(1, 0, 3, 4, 2.3, v.accent, 0.7);
        plant(-11, -11);
        plant(11, -11);
        plant(11, 11);
        break;
      }
      case 'future': {
        for (const x of [-4.5, 4.5]) {
          const glass = box(0.08, 3, 4, x, 1.5, -6, '#90cdf4', 0.15);
          (glass.material as StandardMaterial).alpha = 0.25;
        }
        for (const z of [-8, -4, 0, 4, 8]) box(24, 0.02, 0.12, 0, 0.012, z, v.accent, 1, false);
        wallPanel(-1, 0, 3, 6, 0.1, v.accent, 1);
        wallPanel(1, 0, 3, 6, 0.1, v.accent, 1);
        break;
      }
      case 'neon': {
        for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
          box(0.8, ROOM_HEIGHT, 0.8, x, ROOM_HEIGHT / 2, z, '#2d2250');
          box(0.82, 0.1, 0.82, x, 1.5, z, v.accent, 1, false);
          box(0.82, 0.1, 0.82, x, 3.5, z, '#9f7aea', 1, false);
        }
        [6, 9, 12].forEach((d, i) => {
          const ring = MeshBuilder.CreateTorus('holo', { diameter: d, thickness: 0.06, tessellation: 64 }, this.scene);
          ring.parent = root;
          ring.position.set(0, 4.6 + i * 0.25, 1);
          ring.material = mats.get(i % 2 ? '#9f7aea' : v.accent, 1);
          ring.isPickable = false;
          this.spinners.push(ring);
        });
        break;
      }
    }
  }

  /* ------------------------------------------------------------- per frame */

  private tick(): void {
    const dt = this.engine.getDeltaTime() / 1000;
    const time = performance.now() / 1000;
    this.frame++;
    const motion = this.reducedMotion ? 0 : 1;

    this.spinners.forEach((s) => (s.rotation.y += dt * 0.5 * motion));
    this.markers.forEach((m) => {
      m.rotation.y += dt * 1.5 * motion;
      if (motion) m.position.y = 2.75 + Math.sin(time * 2 + m.uniqueId) * 0.08;
    });
    this.machineRings.forEach((r, i) => {
      r.rotation.y += dt * this.ringSpeed * (i % 2 ? -1 : 1) * (this.reducedMotion ? 0.15 : 1);
    });
    this.machineCore.rotation.y += dt * 0.8 * motion;

    if (this.glitchFlicker) {
      // ≤ 2 Hz pulse: dramatic but under photosensitivity thresholds.
      this.machineLight.intensity = 0.6 + 0.5 * Math.sin(time * Math.PI * 4);
    }

    if (this.lookTarget) this.camera.setTarget(this.lookTarget);
    if (this.shake > 0 && !this.reducedMotion) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y = EYE_HEIGHT + (Math.random() - 0.5) * this.shake;
    }

    if (this.controlsEnabled) {
      const p = this.camera.position;
      p.y = EYE_HEIGHT;
      const lim = ROOM_HALF - 0.8;
      p.x = Math.max(-lim, Math.min(lim, p.x));
      p.z = Math.max(-lim, Math.min(lim, p.z));
      if (this.frame % 4 === 0) this.updateFocus();
    }
  }

  private updateFocus(): void {
    const ray = this.camera.getForwardRay(5);
    const hit = this.scene.pickWithRay(ray, (m) => !!m.metadata?.interactId && m.isEnabled());
    const id = (hit?.hit && (hit.pickedMesh?.metadata?.interactId as string)) || null;
    if (id !== this.focused) this.setFocus(id);
  }

  private setFocus(id: string | null): void {
    if (this.focused) {
      const prev = this.outlines.get(this.focused);
      if (prev) prev.renderOutline = false;
    }
    this.focused = id;
    if (id) {
      const mesh = this.outlines.get(id);
      if (mesh) {
        mesh.outlineColor = Color3.FromHexString(this.visual.accent);
        mesh.outlineWidth = 0.05;
        mesh.renderOutline = true;
      }
    }
    this.events.onFocus(id);
  }

  /* ----------------------------------------------------------- cinematics */

  private tween(ms: number, fn: (t: number) => void): Promise<void> {
    if (ms <= 0) {
      fn(1);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const start = performance.now();
      const obs = this.scene.onBeforeRenderObservable.add(() => {
        const t = Math.min(1, (performance.now() - start) / ms);
        fn(t);
        if (t >= 1) {
          this.scene.onBeforeRenderObservable.remove(obs);
          resolve();
        }
      });
    });
  }

  private moveCamera(to: Vector3, look: Vector3, ms: number): Promise<void> {
    const from = this.camera.position.clone();
    const lookFrom = this.camera.getTarget().clone();
    this.lookTarget = lookFrom.clone();
    const duration = this.reducedMotion ? 0 : ms;
    return this.tween(duration, (t) => {
      const k = easeInOut(t);
      this.camera.position.copyFrom(Vector3.Lerp(from, to, k));
      this.lookTarget = Vector3.Lerp(lookFrom, look, k);
    });
  }

  private setExposure(value: number): void {
    this.scene.imageProcessingConfiguration.exposure = value;
  }

  private async glitch(ms: number): Promise<void> {
    this.glitchFlicker = true;
    this.machineLight.diffuse = Color3.FromHexString('#f56565');
    if (this.reducedMotion) return;
    await this.tween(ms, (t) => {
      this.shake = t * 0.08;
      if (this.pipeline) {
        this.pipeline.chromaticAberration.aberrationAmount = t * 90;
        this.pipeline.grain.intensity = t * 40;
      }
    });
  }

  private clearGlitch(): void {
    this.glitchFlicker = false;
    this.shake = 0;
    if (this.pipeline) {
      this.pipeline.chromaticAberration.aberrationAmount = 0;
      this.pipeline.grain.intensity = 0;
    }
    this.setMachineColor(Color3.FromHexString(this.visual.accent));
  }

  /** Flash out → swap room → fade in. Reduced motion: a calm fade through black. */
  private async swapThroughFlash(spec: SceneSpec): Promise<void> {
    const peak = this.reducedMotion ? 0 : 7;
    await this.tween(700, (t) => this.setExposure(1 + (peak - 1) * t));
    this.loadScene(spec);
    this.clearGlitch();
    this.resetCameraPose();
    await this.tween(this.reducedMotion ? 600 : 1300, (t) => this.setExposure(peak + (1 - peak) * t));
    this.setExposure(1);
  }

  private resetCameraPose(): void {
    this.camera.position.set(...CAMERA_START);
    this.camera.setTarget(MACHINE_LOOK);
  }

  /** Run one cinematic cue. Errors are reported, never thrown at the UI. */
  async cue(name: WorldCue, next?: SceneSpec): Promise<void> {
    try {
      switch (name) {
        case 'dolly':
          this.setControlsEnabled(false);
          this.camera.position.set(0, EYE_HEIGHT, -11.5);
          this.camera.setTarget(MACHINE_LOOK);
          await this.moveCamera(new Vector3(-2.5, EYE_HEIGHT, -5), MACHINE_LOOK, 8000);
          break;
        case 'focusMachine':
          await this.moveCamera(new Vector3(1.6, 1.75, -1.6), new Vector3(MACHINE_POS[0], 1.9, MACHINE_POS[2]), 4500);
          break;
        case 'glitch':
          await this.glitch(3000);
          break;
        case 'jumpTo2006':
        case 'jumpHome':
          if (next) await this.swapThroughFlash(next);
          break;
        case 'settle':
          this.lookTarget = null;
          await this.moveCamera(new Vector3(0, EYE_HEIGHT, -9), new Vector3(-6, 1.5, 4), 1800);
          await this.moveCamera(new Vector3(0, EYE_HEIGHT, -9), new Vector3(6, 1.5, 4), 2600);
          break;
        case 'celebrate':
          this.ringSpeed = 3;
          await this.moveCamera(new Vector3(0, EYE_HEIGHT, -6), MACHINE_LOOK, 3000);
          break;
      }
    } catch (err) {
      this.events.onError(err, `cue:${name}`);
    }
  }

  /** Skip/finish any cinematic and give the controls back at the entrance. */
  endCinematic(spec?: SceneSpec): void {
    if (spec) this.loadScene(spec);
    this.clearGlitch();
    this.setExposure(1);
    this.lookTarget = null;
    this.resetCameraPose();
    this.setControlsEnabled(true);
  }

  /** Animated era change used between levels. */
  async timeJump(spec: SceneSpec): Promise<void> {
    try {
      this.setControlsEnabled(false);
      await this.glitch(1200);
      await this.swapThroughFlash(spec);
    } catch (err) {
      this.events.onError(err, 'time-jump');
      this.loadScene(spec);
    } finally {
      this.clearGlitch();
      this.setExposure(1);
      this.lookTarget = null;
      this.setControlsEnabled(true);
    }
  }

  setControlsEnabled(on: boolean): void {
    if (on === this.controlsEnabled) return;
    this.controlsEnabled = on;
    if (on) {
      this.lookTarget = null;
      this.camera.attachControl(this.canvas, true);
    } else {
      this.camera.detachControl();
      if (this.engine.isPointerLock) this.engine.exitPointerlock();
      this.setFocus(null);
    }
  }

  /** Turn the camera toward an exhibit (used by the accessible exhibit list). */
  lookAt(id: string): void {
    const mesh = this.outlines.get(id);
    if (!mesh) return;
    this.camera.setTarget(mesh.getAbsolutePosition().add(new Vector3(0, 1.2, 0)));
  }

  dispose(): void {
    this.canvas.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('resize', this.onResize);
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }
}

export function webglAvailable(): boolean {
  try {
    return Engine.isSupported();
  } catch {
    return false;
  }
}
