/**
 * The 3D museum: ONE Babylon scene whose room is rebuilt per era.
 * First-person with visible hands holding the prototype; Tiko floats next to
 * the player and follows them. Third-person shots are used in cinematics.
 * Framework-free: React drives it through a small API (loadScene, cue…).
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
  MirrorTexture,
  Plane,
  PointLight,
  PointerEventTypes,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  UniversalCamera,
  Vector3,
  type AbstractMesh,
  type Mesh,
  type ParticleSystem,
} from '@babylonjs/core';
import type { Mood } from '../companion/reactions';
import type { Innovation, SceneId } from '../game/types';
import type { WorldCue } from './cinematics';
import { CAMERA_START, EXHIBIT_SLOTS, EYE_HEIGHT, MACHINE_ID, MACHINE_POS, ROOM_HALF, ROOM_HEIGHT, visualFor, type EraVisual } from './eraConfig';
import { MaterialBank, buildModel } from './exhibitModels';
import { buildHands, buildHuman, buildTikoBot, type Hands, type Human, type TikoBot } from './world/characters';
import { ARCADE_ID, buildDecor } from './world/decor';
import { Effects } from './world/effects';
import { drawArcadeScreen, floorTexture, glowDot, type FloorKind } from './world/textures';

export { MACHINE_ID } from './eraConfig';
export { ARCADE_ID } from './world/decor';

export interface SceneSpec {
  id: SceneId;
  exhibits: Innovation[];
  discovered: string[];
  components: number;
  withArcade: boolean;
  arcadeLocked: boolean;
}

export interface WorldEvents {
  onFocus: (id: string | null) => void;
  onActivate: (id: string) => void;
  onError: (err: unknown, where: string) => void;
}

const KEY = { W: 87, Z: 90, S: 83, A: 65, Q: 81, D: 68, UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39 };
const MACHINE_LOOK = new Vector3(MACHINE_POS[0], 1.6, MACHINE_POS[2]);
const HUMAN_POS = new Vector3(0, 0, 0.5);
const FLOOR_BY_STYLE: Record<EraVisual['style'], FloorKind> = {
  home: 'marble',
  retro: 'wood',
  modern: 'marble',
  future: 'grid',
  neon: 'grid',
};
const MIRROR_BY_STYLE: Record<EraVisual['style'], number> = { home: 0.22, retro: 0.07, modern: 0.18, future: 0.32, neon: 0.38 };

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const w of text.split(' ')) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

type TikoMode = 'follow' | 'orbit' | 'approach' | 'hold';

export class MuseumWorld {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly camera: UniversalCamera;
  private readonly canvas: HTMLCanvasElement;
  private readonly events: WorldEvents;
  private readonly reducedMotion: boolean;
  private readonly mats: MaterialBank;
  private readonly hemi: HemisphericLight;
  private readonly sun: DirectionalLight;
  private readonly machineLight: PointLight;
  private readonly shadows: ShadowGenerator;
  private readonly glow: GlowLayer;
  private readonly mirror: MirrorTexture;
  private readonly floor: Mesh;
  private readonly floorMat: StandardMaterial;
  private readonly wallMat: StandardMaterial;
  private readonly ceilMat: StandardMaterial;
  private readonly trimMat: StandardMaterial;
  private readonly floorTex: Partial<Record<FloorKind, DynamicTexture>> = {};
  private readonly effects: Effects;
  private pipeline: DefaultRenderingPipeline | null = null;
  private visual: EraVisual;

  private machine!: TransformNode;
  private readonly machineRings: Mesh[] = [];
  private readonly sockets: Mesh[] = [];
  private machineCore!: Mesh;

  private readonly human: Human;
  private readonly tiko: TikoBot;
  private readonly hands: Hands;
  private tikoMode: TikoMode = 'follow';
  private tikoTarget = new Vector3();
  private orbitAngle = 0;
  private handSparks: ParticleSystem | null = null;
  private humanSparks: ParticleSystem | null = null;
  private dust: ParticleSystem | null = null;
  private thirdPerson = true;
  private components = 0;

  private eraRoot: TransformNode | null = null;
  private eraMats: MaterialBank | null = null;
  private spinners: TransformNode[] = [];
  private blinkers: Mesh[] = [];
  private markers = new Map<string, Mesh>();
  private outlines = new Map<string, Mesh>();
  private arcadeTex: DynamicTexture | null = null;
  private arcadeLocked = true;

  private focused: string | null = null;
  private controlsEnabled = true;
  private lookTarget: Vector3 | null = null;
  private shake = 0;
  private shakeOffset = new Vector3();
  private redAlert = false;
  private ringSpeed = 0.3;
  private frame = 0;
  private bobPhase = 0;
  private lastCamPos = new Vector3();
  private lastYaw = 0;
  private readonly onKeyDown: (e: KeyboardEvent) => void;
  private readonly onResize: () => void;

  constructor(canvas: HTMLCanvasElement, events: WorldEvents, reducedMotion: boolean) {
    this.canvas = canvas;
    this.events = events;
    this.reducedMotion = reducedMotion;
    this.engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: false }, true);
    this.scene = new Scene(this.engine);
    this.scene.collisionsEnabled = true;
    this.scene.setRenderingAutoClearDepthStencil(1, true, true, false);
    this.mats = new MaterialBank(this.scene);
    this.visual = visualFor('home2046');

    this.camera = this.createCamera();
    this.hemi = new HemisphericLight('hemi', new Vector3(0.2, 1, -0.3), this.scene);
    this.sun = new DirectionalLight('sun', new Vector3(-0.45, -1, 0.5), this.scene);
    this.sun.position = new Vector3(9, 16, -9);
    this.sun.intensity = 0.65;
    this.machineLight = new PointLight('machineLight', new Vector3(MACHINE_POS[0], 2.4, MACHINE_POS[2]), this.scene);
    this.machineLight.range = 11;

    this.shadows = new ShadowGenerator(1024, this.sun);
    this.shadows.useBlurExponentialShadowMap = true;
    this.shadows.blurKernel = 16;
    this.shadows.darkness = 0.45;

    this.glow = new GlowLayer('glow', this.scene, { blurKernelSize: 48 });
    this.glow.intensity = 0.85;

    try {
      this.pipeline = new DefaultRenderingPipeline('pp', true, this.scene, [this.camera]);
      this.pipeline.fxaaEnabled = true;
      this.pipeline.bloomEnabled = true;
      this.pipeline.bloomThreshold = 0.8;
      this.pipeline.bloomWeight = 0.3;
      this.pipeline.bloomKernel = 64;
      this.pipeline.chromaticAberrationEnabled = true;
      this.pipeline.chromaticAberration.aberrationAmount = 0;
      this.pipeline.grainEnabled = true;
      this.pipeline.grain.intensity = 0;
      this.pipeline.grain.animated = true;
    } catch (err) {
      this.pipeline = null;
      events.onError(err, 'render-pipeline');
    }
    const ip = this.scene.imageProcessingConfiguration;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 1.6;
    ip.contrast = 1.15;
    ip.toneMappingEnabled = true;

    this.effects = new Effects(this.scene, glowDot(this.scene), reducedMotion ? 0.35 : 1);

    // Room shell (recolored per era)
    this.floorMat = new StandardMaterial('floorMat', this.scene);
    this.wallMat = new StandardMaterial('wallMat', this.scene);
    this.ceilMat = new StandardMaterial('ceilMat', this.scene);
    this.trimMat = new StandardMaterial('trimMat', this.scene);
    this.floor = this.buildRoom();
    this.mirror = new MirrorTexture('mirror', 512, this.scene, true);
    this.mirror.mirrorPlane = new Plane(0, -1, 0, 0.001);
    this.mirror.adaptiveBlurKernel = 24;
    this.floorMat.reflectionTexture = this.mirror;
    this.buildMachine();

    this.human = buildHuman(this.scene, this.mats);
    this.human.root.position.copyFrom(HUMAN_POS);
    this.human.root.rotation.y = Math.PI;
    this.human.root.getChildMeshes().forEach((m) => this.shadows.addShadowCaster(m));

    this.tiko = buildTikoBot(this.scene, this.mats);
    this.tiko.root.scaling.setAll(0.85);
    this.tiko.root.getChildMeshes().forEach((m) => this.shadows.addShadowCaster(m));

    this.hands = buildHands(this.scene, this.mats);
    this.hands.root.parent = this.camera;
    // Only the crystal and its rings may bloom; skin, sleeves and screen stay readable.
    this.hands.meshes.forEach((m) => {
      if (!/crystal|ring/.test(m.name)) this.glow.addExcludedMesh(m);
    });

    this.scene.onBeforeRenderObservable.add(() => this.tick());
    this.scene.onPointerObservable.add((info) => {
      if (info.type !== PointerEventTypes.POINTERTAP || !this.controlsEnabled) return;
      if (this.engine.isPointerLock) {
        if (this.focused) this.events.onActivate(this.focused);
        return;
      }
      const id = info.pickInfo?.pickedMesh?.metadata?.interactId as string | undefined;
      if (id && (info.pickInfo?.distance ?? 99) < 9) this.events.onActivate(id);
      else if (!id) this.engine.enterPointerlock();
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
    cam.minZ = 0.03;
    cam.fov = 1.0;
    cam.speed = 0.17;
    cam.inertia = 0.78;
    cam.angularSensibility = 2400;
    cam.checkCollisions = true;
    cam.applyGravity = false;
    cam.ellipsoid = new Vector3(0.45, 0.85, 0.45);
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

  private buildRoom(): Mesh {
    const size = ROOM_HALF * 2;
    const floor = MeshBuilder.CreateGround('floor', { width: size, height: size }, this.scene);
    floor.material = this.floorMat;
    floor.receiveShadows = true;
    floor.isPickable = false;
    const ceiling = MeshBuilder.CreatePlane('ceiling', { size }, this.scene);
    ceiling.position.y = ROOM_HEIGHT;
    ceiling.rotation.x = -Math.PI / 2;
    ceiling.material = this.ceilMat;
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
      wall.material = this.wallMat;
      wall.checkCollisions = true;
      wall.isPickable = false;
      wall.receiveShadows = true;
      for (const y of [0.12, ROOM_HEIGHT - 0.25]) {
        const trim = MeshBuilder.CreateBox('trim', { width: w === t ? 0.05 : w, height: y < 1 ? 0.06 : 0.04, depth: d === t ? 0.05 : d }, this.scene);
        trim.position.set(x - Math.sign(x) * 0.22, y, z - Math.sign(z) * 0.22);
        trim.material = this.trimMat;
        trim.isPickable = false;
      }
    }
    return floor;
  }

  private buildMachine(): void {
    const root = new TransformNode('machine', this.scene);
    root.position.set(...MACHINE_POS);
    this.machine = root;
    const tag = (m: Mesh) => {
      m.parent = root;
      m.metadata = { interactId: MACHINE_ID };
      this.shadows.addShadowCaster(m);
      return m;
    };
    const dais = tag(MeshBuilder.CreateCylinder('dais', { diameter: 3, height: 0.3, tessellation: 64 }, this.scene));
    dais.position.y = 0.15;
    dais.material = this.mats.get('#2a3142');
    dais.checkCollisions = true;
    const step = MeshBuilder.CreateTorus('daisRing', { diameter: 3, thickness: 0.05, tessellation: 64 }, this.scene);
    step.parent = root;
    step.position.y = 0.3;
    step.material = this.mats.get('#5ef2e0', 1.2);
    const pillar = tag(MeshBuilder.CreateCylinder('pillar', { diameterTop: 0.35, diameterBottom: 0.75, height: 1.2, tessellation: 32 }, this.scene));
    pillar.position.y = 0.9;
    pillar.material = this.mats.get('#4a5568');
    pillar.checkCollisions = true;
    this.machineCore = tag(MeshBuilder.CreatePolyhedron('core', { type: 2, size: 0.32 }, this.scene));
    this.machineCore.position.y = 1.95;
    this.machineCore.material = new StandardMaterial('coreMat', this.scene);
    [1.8, 1.4, 1.0].forEach((d, i) => {
      const ring = tag(MeshBuilder.CreateTorus(`ring${i}`, { diameter: d, thickness: 0.05, tessellation: 64 }, this.scene));
      ring.position.y = 1.95;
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
    this.outlines.set(MACHINE_ID, dais);
  }

  /* ------------------------------------------------------------------ eras */

  /** Rebuild the room for an era (or the 2046 home). Instant; animated by teleports. */
  loadScene(spec: SceneSpec): void {
    const v = visualFor(spec.id);
    this.visual = v;
    const isHome = spec.id === 'home2046';
    const accent = Color3.FromHexString(v.accent);

    this.scene.clearColor = Color4.FromHexString(`${v.fog}ff`);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = v.fogDensity * 0.7;
    this.scene.fogColor = Color3.FromHexString(v.fog);
    this.hemi.diffuse = Color3.FromHexString(v.light);
    this.hemi.groundColor = Color3.FromHexString(v.floor).scale(0.5);
    this.hemi.intensity = v.ambient;
    this.sun.diffuse = Color3.FromHexString(v.light);

    const kind = FLOOR_BY_STYLE[v.style];
    const tex = (this.floorTex[kind] ??= floorTexture(this.scene, kind));
    tex.uScale = kind === 'wood' ? 4 : 8;
    tex.vScale = kind === 'wood' ? 4 : 8;
    this.floorMat.diffuseTexture = kind === 'grid' ? null : tex;
    this.floorMat.emissiveTexture = kind === 'grid' ? tex : null;
    this.floorMat.diffuseColor = Color3.FromHexString(v.floor);
    this.floorMat.emissiveColor = kind === 'grid' ? accent.scale(0.6) : Color3.Black();
    this.floorMat.specularColor = new Color3(0.3, 0.3, 0.3);
    this.mirror.level = MIRROR_BY_STYLE[v.style];
    this.wallMat.diffuseColor = Color3.FromHexString(v.wall);
    this.ceilMat.diffuseColor = Color3.FromHexString(v.ceiling);
    this.trimMat.diffuseColor = Color3.FromHexString(v.trim);
    this.trimMat.emissiveColor = Color3.FromHexString(v.trim).scale(1.1);

    this.machine.setEnabled(!isHome);
    this.setMachineColor(accent);
    this.setComponents(spec.components);

    this.eraRoot?.dispose(false, false);
    this.eraMats?.dispose();
    this.dust?.dispose();
    this.spinners = [];
    this.blinkers = [];
    this.markers.clear();
    this.arcadeTex = null;
    for (const key of Array.from(this.outlines.keys())) if (key !== MACHINE_ID) this.outlines.delete(key);
    this.eraRoot = new TransformNode(`era-${spec.id}`, this.scene);
    this.eraMats = new MaterialBank(this.scene);
    if (!isHome) this.buildBanner(v);
    const decor = buildDecor(
      {
        scene: this.scene,
        root: this.eraRoot,
        mats: this.eraMats,
        v,
        exhibits: spec.exhibits,
        cast: (m) => this.shadows.addShadowCaster(m),
        spin: (n) => this.spinners.push(n),
        blink: (m) => this.blinkers.push(m),
      },
      spec.withArcade,
    );
    this.arcadeTex = decor.arcadeScreen;
    this.arcadeLocked = spec.arcadeLocked;
    if (decor.arcadeOutline) this.outlines.set(ARCADE_ID, decor.arcadeOutline);
    spec.exhibits.forEach((x, i) => this.buildExhibit(x, i, spec.discovered.includes(x.id)));
    this.eraRoot.getChildMeshes().forEach((m) => {
      if (m.name === 'art' || m.name.startsWith('plaque') || m.name === 'banner' || m.name === 'frame') this.glow.addExcludedMesh(m as Mesh);
    });
    this.dust = this.effects.dust(v.accent, ROOM_HALF - 1, ROOM_HEIGHT);
    this.refreshMirror();
    this.setFocus(null);
  }

  private refreshMirror(): void {
    this.mirror.renderList = this.scene.meshes.filter(
      (m) => m !== this.floor && m.renderingGroupId === 0 && m.isEnabled() && !m.name.startsWith('cone') && m.name !== 'ceiling',
    );
  }

  setDiscovered(ids: string[]): void {
    this.markers.forEach((marker, id) => {
      const found = ids.includes(id);
      marker.material = (this.eraMats ?? this.mats).get(found ? '#68d391' : this.visual.accent, 1.2);
      marker.scaling.setAll(found ? 0.6 : 1);
    });
  }

  setArcadeLocked(locked: boolean): void {
    this.arcadeLocked = locked;
  }

  setComponents(count: number): void {
    this.components = count;
    this.sockets.forEach((s, i) => {
      const m = s.material as StandardMaterial;
      const on = i < count;
      m.diffuseColor = on ? Color3.FromHexString('#f6e05e') : Color3.FromHexString('#1a202c');
      m.emissiveColor = on ? Color3.FromHexString('#f6e05e').scale(1.1) : Color3.Black();
    });
    this.ringSpeed = 0.3 + count * 0.35;
    this.hands.prototype.setCharge(count, count < 4);
  }

  setTikoMood(mood: Mood): void {
    this.tiko.setMood(mood);
  }

  /** Little hop when Tiko speaks. */
  tikoSpeak(): void {
    if (this.reducedMotion) return;
    void this.tween(450, (t) => {
      this.tiko.root.scaling.setAll(0.85 * (1 + Math.sin(t * Math.PI) * 0.12));
    });
  }

  private setMachineColor(c: Color3): void {
    const core = this.machineCore.material as StandardMaterial;
    core.diffuseColor = c;
    core.emissiveColor = c;
    this.machineRings.forEach((r) => {
      const m = r.material as StandardMaterial;
      m.diffuseColor = c;
      m.emissiveColor = c.scale(0.9);
    });
    this.machineLight.diffuse = c;
    this.machineLight.intensity = 1;
  }

  private textPlane(name: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, W: number, H: number) => void): Mesh {
    const W = 1024;
    const H = Math.round((W * h) / w);
    const tex = new DynamicTexture(`${name}-tex`, { width: W, height: H }, this.scene, true);
    draw(tex.getContext() as unknown as CanvasRenderingContext2D, W, H);
    tex.update();
    const mat = new StandardMaterial(`${name}-mat`, this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.emissiveColor = new Color3(0.75, 0.75, 0.75);
    mat.specularColor = Color3.Black();
    const plane = MeshBuilder.CreatePlane(name, { width: w, height: h }, this.scene);
    plane.material = mat;
    plane.parent = this.eraRoot;
    plane.isPickable = false;
    return plane;
  }

  private buildBanner(v: EraVisual): void {
    const dark = v.style === 'future' || v.style === 'neon';
    const banner = this.textPlane('banner', 9, 1.8, (ctx, W, H) => {
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, dark ? '#0b0f1e' : '#ffffff');
      g.addColorStop(1, dark ? '#1a1336' : '#eef2f7');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = v.trim;
      ctx.fillRect(0, H - 12, W, 12);
      ctx.textAlign = 'center';
      ctx.fillStyle = dark ? '#f7fafc' : '#1a202c';
      ctx.font = 'bold 96px sans-serif';
      ctx.fillText(v.title, W / 2, 104);
      ctx.font = '40px sans-serif';
      ctx.fillStyle = v.accent;
      ctx.fillText(v.subtitle, W / 2, 168, W - 40);
    });
    banner.position.set(0, 4.5, ROOM_HALF - 0.23);
    const entry = this.textPlane('banner', 6, 1.2, (ctx, W) => {
      ctx.fillStyle = '#070b16';
      ctx.fillRect(0, 0, W, 300);
      ctx.fillStyle = '#5ef2e0';
      ctx.textAlign = 'center';
      ctx.font = 'bold 92px sans-serif';
      ctx.fillText('TEMPORA', W / 2, 115);
      ctx.font = '34px sans-serif';
      ctx.fillStyle = '#f6ad55';
      ctx.fillText('Le Musée du Temps', W / 2, 172);
    });
    entry.position.set(0, 4.3, -ROOM_HALF + 0.23);
    entry.rotation.y = Math.PI;
  }

  private buildExhibit(x: Innovation, index: number, discovered: boolean): void {
    const [sx, sz] = EXHIBIT_SLOTS[index % EXHIBIT_SLOTS.length];
    const mats = this.eraMats as MaterialBank;
    const accent = this.visual.accent;
    const group = new TransformNode(`exhibit-${x.id}`, this.scene);
    group.parent = this.eraRoot;
    group.position.set(sx, 0, sz);
    group.rotation.y = Math.atan2(sx - MACHINE_POS[0], sz - MACHINE_POS[2]);

    const pedestal = MeshBuilder.CreateCylinder(`ped-${x.id}`, { diameterTop: 1.4, diameterBottom: 1.6, height: 1.0, tessellation: 48 }, this.scene);
    pedestal.parent = group;
    pedestal.position.y = 0.5;
    pedestal.material = mats.get(this.visual.style === 'retro' ? '#5c3d22' : this.visual.style === 'neon' || this.visual.style === 'future' ? '#1c2233' : '#f1f4f8');
    pedestal.checkCollisions = true;
    pedestal.receiveShadows = true;
    this.shadows.addShadowCaster(pedestal);
    this.outlines.set(x.id, pedestal);
    const ring = MeshBuilder.CreateTorus(`pedRing-${x.id}`, { diameter: 1.42, thickness: 0.035, tessellation: 64 }, this.scene);
    ring.parent = group;
    ring.position.y = 1.0;
    ring.material = mats.get(accent, 1.2);
    const glass = MeshBuilder.CreateCylinder(`glass-${x.id}`, { diameter: 1.25, height: 1.35, tessellation: 48 }, this.scene);
    glass.parent = group;
    glass.position.y = 1.68;
    const gm = new StandardMaterial(`glassMat-${x.id}`, this.scene);
    gm.diffuseColor = Color3.FromHexString('#bfe6ff');
    gm.alpha = 0.09;
    gm.specularPower = 128;
    gm.backFaceCulling = false;
    glass.material = gm;

    const model = buildModel(x.model, this.scene, mats, accent, x.id);
    model.parent = group;
    model.position.y = 1.08;
    model.getChildMeshes().forEach((m) => this.shadows.addShadowCaster(m));
    this.spinners.push(model);

    // Volumetric-looking light cone from the ceiling
    const cone = MeshBuilder.CreateCylinder(`cone-${x.id}`, { diameterTop: 0.35, diameterBottom: 1.8, height: ROOM_HEIGHT - 0.1, tessellation: 32 }, this.scene);
    cone.parent = group;
    cone.position.y = (ROOM_HEIGHT - 0.1) / 2;
    const cm = new StandardMaterial(`coneMat-${x.id}`, this.scene);
    cm.emissiveColor = Color3.FromHexString(accent);
    cm.disableLighting = true;
    cm.alpha = 0.05;
    cm.backFaceCulling = false;
    cone.material = cm;
    cone.isPickable = false;
    this.glow.addExcludedMesh(cone);
    const fixture = MeshBuilder.CreateCylinder(`fixture-${x.id}`, { diameter: 0.45, height: 0.12 }, this.scene);
    fixture.parent = group;
    fixture.position.y = ROOM_HEIGHT - 0.06;
    fixture.material = mats.get('#ffffff', 1.4);

    const plaque = this.textPlane(`plaque-${x.id}`, 1.3, 0.62, (ctx, W, H) => {
      ctx.fillStyle = '#0a0f1d';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, 16, H);
      ctx.fillStyle = '#f7fafc';
      ctx.font = 'bold 64px sans-serif';
      wrapText(ctx, x.title, W - 80)
        .slice(0, 2)
        .forEach((l, i) => ctx.fillText(l, 44, 92 + i * 72));
      ctx.font = '44px sans-serif';
      ctx.fillStyle = '#f6ad55';
      ctx.fillText(`${x.year} · ${x.field}`, 44, H - 60);
      if (x.speculative) {
        ctx.fillStyle = '#ed64a6';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('FUTUR IMAGINÉ', W - 30, H - 60);
      }
    });
    plaque.parent = group;
    plaque.position.set(0, 0.78, -0.92);
    plaque.rotation.x = Math.PI / 7;

    const marker = MeshBuilder.CreatePolyhedron(`marker-${x.id}`, { type: 1, size: 0.13 }, this.scene);
    marker.parent = group;
    marker.position.y = 2.75;
    marker.material = mats.get(discovered ? '#68d391' : accent, 1.2);
    marker.scaling.setAll(discovered ? 0.6 : 1);
    this.markers.set(x.id, marker);

    group.getChildMeshes().forEach((m: AbstractMesh) => {
      if (m === cone) return;
      m.metadata = { ...(m.metadata ?? {}), interactId: x.id };
    });
  }

  /* ------------------------------------------------------------- per frame */

  private tick(): void {
    const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
    const time = performance.now() / 1000;
    this.frame++;
    const motion = this.reducedMotion ? 0.15 : 1;

    this.spinners.forEach((s) => (s.rotation.y += dt * 0.5 * motion));
    this.markers.forEach((m) => {
      m.rotation.y += dt * 1.5 * motion;
      if (!this.reducedMotion) m.position.y = 2.75 + Math.sin(time * 2 + m.uniqueId) * 0.08;
    });
    this.machineRings.forEach((r, i) => (r.rotation.y += dt * this.ringSpeed * (i % 2 ? -1 : 1) * motion));
    this.machineCore.rotation.y += dt * 0.8 * motion;
    if (this.frame % 20 === 0) this.blinkers.forEach((b) => b.setEnabled(Math.random() > 0.3));
    if (this.arcadeTex && this.frame % 3 === 0) drawArcadeScreen(this.arcadeTex, time, this.arcadeLocked);
    if (this.redAlert) this.machineLight.intensity = 0.7 + 0.6 * Math.sin(time * Math.PI * 4); // ≤ 2 Hz
    this.effects.update(dt);
    this.human.prototype.spin(dt);
    this.hands.prototype.spin(dt);
    this.human.update(time, this.tiko.root.position);
    this.updateTiko(dt, time);

    // Camera shake as a reversible offset (never drifts)
    this.camera.position.subtractInPlace(this.shakeOffset);
    this.shakeOffset.setAll(0);
    if (this.lookTarget) this.camera.setTarget(this.lookTarget);
    if (this.controlsEnabled) {
      const p = this.camera.position;
      p.y = EYE_HEIGHT;
      const lim = ROOM_HALF - 0.8;
      p.x = Math.max(-lim, Math.min(lim, p.x));
      p.z = Math.max(-lim, Math.min(lim, p.z));
      if (this.frame % 4 === 0) this.updateFocus();
    }
    this.updateHands(dt);
    if (this.shake > 0 && !this.reducedMotion) {
      this.shakeOffset.set((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.camera.position.addInPlace(this.shakeOffset);
    }
  }

  /** Place Tiko at its follow spot immediately (no glide from the room origin). */
  private snapTiko(): void {
    const fwd = this.camera.getDirection(Vector3.Forward());
    fwd.y = 0;
    fwd.normalize();
    const right = new Vector3(fwd.z, 0, -fwd.x);
    const p = this.camera.position.add(fwd.scale(2.4)).add(right.scale(1.35));
    p.y = 1.75;
    this.tiko.root.position.copyFrom(p);
  }

  private updateTiko(dt: number, time: number): void {
    const root = this.tiko.root;
    const cam = this.camera;
    let target: Vector3;
    let face: Vector3;
    if (this.tikoMode === 'orbit') {
      this.orbitAngle += dt * (this.reducedMotion ? 0.4 : 1.1);
      target = HUMAN_POS.add(new Vector3(Math.cos(this.orbitAngle) * 1.4, 1.55 + Math.sin(time * 1.7) * 0.15, Math.sin(this.orbitAngle) * 1.4));
      face = HUMAN_POS.add(new Vector3(0, 1.5, 0));
    } else if (this.tikoMode === 'follow') {
      const fwd = cam.getDirection(Vector3.Forward());
      fwd.y = 0;
      fwd.normalize();
      const right = new Vector3(fwd.z, 0, -fwd.x);
      target = cam.position.add(fwd.scale(2.4)).add(right.scale(1.35));
      target.y = 1.75;
      const lim = ROOM_HALF - 0.8;
      target.x = Math.max(-lim, Math.min(lim, target.x));
      target.z = Math.max(-lim, Math.min(lim, target.z));
      face = cam.position;
    } else {
      target = this.tikoTarget;
      face = this.thirdPerson ? HUMAN_POS.add(new Vector3(0, 1.5, 0)) : cam.position;
    }
    const k = this.tikoMode === 'orbit' ? 1 : 1 - Math.exp(-dt * 2.6);
    Vector3.LerpToRef(root.position, target, k, root.position);
    const yaw = Math.atan2(face.x - root.position.x, face.z - root.position.z);
    const diff = Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y));
    root.rotation.y += diff * Math.min(1, dt * 5);
    this.tiko.update(time);
  }

  private updateHands(dt: number): void {
    const moved = Vector3.Distance(this.camera.position, this.lastCamPos);
    this.lastCamPos.copyFrom(this.camera.position);
    const yaw = this.camera.rotation.y;
    const dYaw = Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw));
    this.lastYaw = yaw;
    if (this.reducedMotion) return;
    this.bobPhase += Math.min(moved, 0.3) * 9;
    const r = this.hands.root;
    r.position.x += (Math.sin(this.bobPhase) * 0.012 - r.position.x) * Math.min(1, dt * 10);
    r.position.y += (-Math.abs(Math.cos(this.bobPhase)) * 0.014 - r.position.y) * Math.min(1, dt * 10);
    r.rotation.y += (-dYaw * 3 - r.rotation.y) * Math.min(1, dt * 8);
  }

  private updateFocus(): void {
    const ray = this.camera.getForwardRay(5);
    const hit = this.scene.pickWithRay(ray, (m) => !!m.metadata?.interactId && m.isEnabled() && m.renderingGroupId === 0);
    const id = (hit?.hit && (hit.pickedMesh?.metadata?.interactId as string)) || null;
    if (id !== this.focused) this.setFocus(id);
  }

  private setFocus(id: string | null): void {
    if (this.focused) {
      const prev = this.outlines.get(this.focused);
      if (prev) prev.renderOutline = false;
    }
    this.focused = id;
    const mesh = id ? this.outlines.get(id) : undefined;
    if (mesh) {
      mesh.outlineColor = Color3.FromHexString(id === ARCADE_ID ? '#ff4fa3' : this.visual.accent);
      mesh.outlineWidth = 0.05;
      mesh.renderOutline = true;
    }
    this.events.onFocus(id);
  }

  /* ------------------------------------------------------- view modes */

  private setThirdPerson(on: boolean): void {
    this.thirdPerson = on;
    this.human.root.setEnabled(on);
    this.hands.root.setEnabled(!on);
    if (on) {
      this.handSparks?.stop();
      this.handSparks = null;
    } else if (!this.handSparks && this.components < 4) {
      const crystal = this.hands.prototype.meshes.find((m) => m.name.includes('crystal'));
      if (crystal) {
        this.handSparks = this.effects.sparks(crystal, '#ff7a5a', 18);
        this.handSparks.renderingGroupId = 1;
      }
    }
  }

  private resetCameraPose(): void {
    this.camera.position.set(...CAMERA_START);
    this.camera.setTarget(MACHINE_LOOK);
    this.lastCamPos.copyFrom(this.camera.position);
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

  private wait(ms: number): Promise<void> {
    return this.tween(ms, () => undefined);
  }

  private moveCamera(to: Vector3, look: Vector3, ms: number): Promise<void> {
    const from = this.camera.position.clone();
    const lookFrom = this.lookTarget?.clone() ?? this.camera.getTarget().clone();
    this.lookTarget = lookFrom.clone();
    return this.tween(this.reducedMotion ? Math.min(ms, 400) : ms, (t) => {
      const k = easeInOut(t);
      this.camera.position.copyFrom(Vector3.Lerp(from, to, k));
      this.lookTarget = Vector3.Lerp(lookFrom, look, k);
    });
  }

  private setExposure(v: number): void {
    this.scene.imageProcessingConfiguration.exposure = v;
  }

  private async rampGlitch(ms: number, color: string): Promise<void> {
    this.redAlert = color === '#ff4040';
    this.machineLight.diffuse = Color3.FromHexString(color);
    if (this.reducedMotion) return;
    await this.tween(ms, (t) => {
      this.shake = t * 0.07;
      if (this.pipeline) {
        this.pipeline.chromaticAberration.aberrationAmount = t * 110;
        this.pipeline.grain.intensity = t * 45;
        this.pipeline.bloomWeight = 0.3 + t * 0.8;
      }
    });
  }

  private clearGlitch(): void {
    this.redAlert = false;
    this.shake = 0;
    if (this.pipeline) {
      this.pipeline.chromaticAberration.aberrationAmount = 0;
      this.pipeline.grain.intensity = 0;
      this.pipeline.bloomWeight = 0.3;
    }
    this.setMachineColor(Color3.FromHexString(this.visual.accent));
  }

  /** Where the light explodes from: the prototype in the human's or the player's hands. */
  private protoWorldPos(): Vector3 {
    if (this.thirdPerson) return this.human.prototype.root.getAbsolutePosition().clone();
    const fwd = this.camera.getDirection(Vector3.Forward());
    return this.camera.position.add(fwd.scale(0.7)).add(new Vector3(0, -0.3, 0));
  }

  /** The big one: thousands of light shards, bug cubes, white-out, room swap, arrival sparkle. */
  private async teleport(spec: SceneSpec, thirdPersonAfter: boolean): Promise<void> {
    const at = this.protoWorldPos();
    const colors = ['#ffffff', '#5ef2e0', '#ff4fa3', '#ffe066', '#7aa2ff'];
    this.effects.burst(at, { count: 2500, colors: ['#ffffff', '#5ef2e0'], power: [2, 9], life: [0.5, 1.6], size: [0.02, 0.12], radius: 0.15 });
    this.effects.burst(at, { count: 600, colors: ['#ff4fa3', '#ffe066'], power: [1, 5], life: [0.6, 1.8], size: [0.03, 0.1] });
    this.effects.glitchCubes(at, 70, colors);
    const peak = this.reducedMotion ? 2.2 : 9;
    await this.tween(this.reducedMotion ? 900 : 650, (t) => {
      this.setExposure(1 + (peak - 1) * t * t);
      if (this.pipeline) this.pipeline.bloomWeight = 1.1 + t * 1.5;
    });
    this.loadScene(spec);
    this.clearGlitch();
    this.humanSparks?.stop();
    this.humanSparks = null;
    this.human.prototype.setCharge(spec.components, false);
    if (thirdPersonAfter) {
      this.setThirdPerson(true);
      this.camera.position.set(-3.6, 2.1, -5.2);
      this.lookTarget = HUMAN_POS.add(new Vector3(0, 1.3, 0));
      this.tikoMode = 'orbit';
    } else {
      this.setThirdPerson(false);
      this.resetCameraPose();
      this.lookTarget = null;
      this.tikoMode = 'follow';
      this.snapTiko();
    }
    const arrival = this.thirdPerson ? HUMAN_POS.add(new Vector3(0, 1.2, 0)) : this.camera.position.add(this.camera.getDirection(Vector3.Forward()).scale(2));
    this.effects.burst(arrival, { count: 900, colors: ['#ffffff', '#5ef2e0'], power: [0.3, 2.5], life: [0.8, 2.2], size: [0.02, 0.08], radius: 1.2 });
    this.effects.burst(this.tiko.root.position, { count: 250, colors: ['#ffe066', '#ffffff'], power: [0.5, 2], life: [0.4, 1], size: [0.02, 0.06] });
    await this.tween(this.reducedMotion ? 700 : 1400, (t) => {
      this.setExposure(peak + (1 - peak) * easeInOut(t));
      if (this.pipeline) this.pipeline.bloomWeight = 2.6 - 2.3 * t;
    });
    this.setExposure(1);
    if (this.pipeline) this.pipeline.bloomWeight = 0.3;
  }

  /** Run one cinematic cue. Errors are reported, never thrown at the UI. */
  async cue(name: WorldCue, next?: SceneSpec): Promise<void> {
    try {
      switch (name) {
        case 'establish':
          this.setControlsEnabled(false);
          this.setThirdPerson(true);
          this.tikoMode = 'orbit';
          this.human.prototype.setCharge(0, false);
          this.camera.position.set(-7.5, 3.4, -8.5);
          this.lookTarget = HUMAN_POS.add(new Vector3(0, 1.3, 0));
          await this.moveCamera(new Vector3(-4.2, 2.3, -5.6), HUMAN_POS.add(new Vector3(0, 1.25, 0)), 5000);
          break;
        case 'closeup': {
          const proto = this.human.prototype.root.getAbsolutePosition();
          await this.moveCamera(new Vector3(0.75, 1.62, -0.75), proto, 3800);
          break;
        }
        case 'approach':
          this.tikoMode = 'approach';
          this.tikoTarget = HUMAN_POS.add(new Vector3(0.6, 1.45, -0.55));
          await this.moveCamera(new Vector3(2.1, 1.7, -2.3), HUMAN_POS.add(new Vector3(0.3, 1.35, -0.2)), 3000);
          break;
        case 'malfunction': {
          this.tiko.setMood('worried');
          this.human.prototype.setCharge(0, true);
          const crystal = this.human.prototype.meshes.find((m) => m.name.includes('crystal'));
          if (crystal) this.humanSparks = this.effects.sparks(crystal, '#ff5a5a', 160);
          this.tikoTarget = HUMAN_POS.add(new Vector3(0.9, 1.6, -0.9));
          const pulses = this.reducedMotion ? 1 : 4;
          const ramp = this.rampGlitch(3000, '#ff4040');
          for (let i = 0; i < pulses; i++) {
            const p = this.human.prototype.root.getAbsolutePosition();
            this.effects.burst(p, { count: 220, colors: ['#ff5a5a', '#ffe066'], power: [1, 4], life: [0.2, 0.6], size: [0.01, 0.04], gravity: -6 });
            this.effects.glitchCubes(p, 6, ['#ff4040', '#5ef2e0']);
            await this.wait(700);
          }
          await ramp;
          break;
        }
        case 'teleport':
          if (next) await this.teleport(next, false);
          this.tiko.setMood('surprised');
          break;
        case 'arrive':
          this.lookTarget = null;
          await this.moveCamera(new Vector3(0, EYE_HEIGHT, -9.5), new Vector3(-7, 1.6, 2), 1800);
          await this.moveCamera(new Vector3(0, EYE_HEIGHT, -9.5), new Vector3(7, 1.6, 2), 2400);
          await this.moveCamera(new Vector3(0, EYE_HEIGHT, -10), MACHINE_LOOK, 1200);
          break;
        case 'charge': {
          this.tiko.setMood('proud');
          const at = this.protoWorldPos();
          this.effects.column(at.add(new Vector3(0, -1.4, 0)), '#ffe066', 2.6);
          const ramp = this.rampGlitch(3000, '#ffe066');
          for (let i = 0; i < (this.reducedMotion ? 1 : 4); i++) {
            this.effects.burst(this.protoWorldPos(), { count: 200, colors: ['#ffe066', '#ffffff'], power: [0.5, 3], life: [0.3, 0.8], size: [0.01, 0.05] });
            await this.wait(700);
          }
          await ramp;
          break;
        }
        case 'teleportHome':
          if (next) await this.teleport(next, true);
          break;
        case 'celebrate': {
          this.tiko.setMood('happy');
          this.ringSpeed = 3;
          const colors: [string, string][] = [
            ['#ff4fa3', '#ffe066'],
            ['#5ef2e0', '#7aa2ff'],
            ['#68d391', '#ffffff'],
          ];
          for (let i = 0; i < 3; i++) {
            this.effects.burst(HUMAN_POS.add(new Vector3((i - 1) * 1.5, 3.2, 0)), {
              count: 400,
              colors: colors[i],
              power: [1, 4],
              life: [1, 2.4],
              size: [0.03, 0.09],
              gravity: -3,
            });
            await this.wait(500);
          }
          await this.moveCamera(new Vector3(3.6, 2, -4.6), HUMAN_POS.add(new Vector3(0, 1.3, 0)), 3500);
          break;
        }
      }
    } catch (err) {
      this.events.onError(err, `cue:${name}`);
    }
  }

  /** Skip/finish a cinematic. Home = final third-person tableau; era = first-person play. */
  endCinematic(spec: SceneSpec): void {
    this.loadScene(spec);
    this.clearGlitch();
    this.setExposure(1);
    this.humanSparks?.stop();
    this.humanSparks = null;
    if (spec.id === 'home2046') {
      this.setThirdPerson(true);
      this.tikoMode = 'orbit';
      this.human.prototype.setCharge(spec.components, false);
      this.camera.position.set(-3.6, 2.1, -5.2);
      this.lookTarget = HUMAN_POS.add(new Vector3(0, 1.3, 0));
      this.setControlsEnabled(false);
    } else {
      this.setThirdPerson(false);
      this.tikoMode = 'follow';
      this.lookTarget = null;
      this.resetCameraPose();
      this.snapTiko();
      this.setControlsEnabled(true);
    }
  }

  /** Prepare the 2046 intro tableau (third person) before the cinematic starts. */
  showIntroStage(spec: SceneSpec): void {
    this.loadScene(spec);
    this.setThirdPerson(true);
    this.tikoMode = 'orbit';
    this.camera.position.set(-7.5, 3.4, -8.5);
    this.lookTarget = HUMAN_POS.add(new Vector3(0, 1.3, 0));
    this.setControlsEnabled(false);
  }

  /** Era → era jump: charge the prototype, then teleport (first person). */
  async timeJump(spec: SceneSpec): Promise<void> {
    try {
      this.setControlsEnabled(false);
      this.effects.column(this.protoWorldPos().add(new Vector3(0, -1.4, 0)), '#5ef2e0', 1.4);
      await this.rampGlitch(1200, this.visual.accent);
      await this.teleport(spec, false);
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

  /** Smooth walk-up to the arcade screen before the game opens. */
  async focusArcade(): Promise<void> {
    const mesh = this.outlines.get(ARCADE_ID);
    if (!mesh) return;
    this.setControlsEnabled(false);
    const screen = mesh.getAbsolutePosition().add(new Vector3(0, 0.5, 0));
    const front = screen.add(new Vector3(1.4, 0.1, 0));
    await this.moveCamera(new Vector3(front.x, EYE_HEIGHT, front.z), screen, 700);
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
    this.effects.dispose();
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
