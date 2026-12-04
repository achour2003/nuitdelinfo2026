import { trimRing } from './ring';
/**
 * Core of the 3D museum: engine, first-person camera, room shell, repair station,
 * characters (tester, Tiko, hands) and per-frame behaviour. Rooms and cinematics build on it.
 */
import {
  Color3,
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
  ShadowGenerator,
  StandardMaterial,
  Texture,
  TransformNode,
  UniversalCamera,
  Vector3,
  type AssetContainer,
  type Mesh,
  type ParticleSystem,
  Matrix,
} from '@babylonjs/core';
import type { Mood } from '../../companion/reactions';
import type { Innovation, SceneId } from '../../game/types';
import {
  CAMERA_START,
  EYE_HEIGHT,
  MACHINE_ID,
  MACHINE_POS,
  ROOM_HALF,
  ROOM_HEIGHT,
  visualFor,
  type EraVisual,
} from '../eraConfig';
import '@babylonjs/loaders/glTF';
import { MaterialBank } from '../exhibitModels';
import {
  buildHands,
  buildHuman,
  buildTikoBot,
  type Hands,
  type Human,
  type TikoBot,
} from './characters';
import { ARCADE_ID } from './decor';
import { Effects } from './effects';
import { dialInlay, drawArcadeScreen, glowDot, type FloorKind } from './textures';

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
/** Radians turned per pixel of mouse movement. */
const LOOK_SPEED = 0.0032;
/** How far up or down the player can look (radians). */
const PITCH_LIMIT = 1.2;
/** Outer share of the screen where a resting cursor keeps turning the view, and how fast (rad/s). */
const EDGE = 0.06;
const EDGE_TURN_SPEED = 1.6;
export const MACHINE_LOOK = new Vector3(MACHINE_POS[0], 1.6, MACHINE_POS[2]);
export const HUMAN_POS = new Vector3(0, 0, 0.5);
export const FLOOR_BY_STYLE: Record<EraVisual['style'], FloorKind> = {
  home: 'marble',
  retro: 'wood',
  modern: 'marble',
  future: 'grid',
  neon: 'grid',
};
export const MODELS_BASE = `${import.meta.env?.BASE_URL ?? '/'}models`;

export function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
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

export type TikoMode = 'follow' | 'orbit' | 'approach' | 'hold' | 'talk';

/** Engine, camera, room shell, characters and per-frame behaviour. Rooms and cinematics build on it. */
export class WorldCore {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly camera: UniversalCamera;
  protected readonly canvas: HTMLCanvasElement;
  protected readonly events: WorldEvents;
  protected readonly reducedMotion: boolean;
  protected readonly mats: MaterialBank;
  protected readonly hemi: HemisphericLight;
  protected readonly sun: DirectionalLight;
  protected readonly machineLight: PointLight;
  protected readonly shadows: ShadowGenerator;
  protected readonly glow: GlowLayer;
  protected readonly containers = new Map<string, Promise<AssetContainer>>();
  protected sceneGen = 0;

  protected readonly floorMat: StandardMaterial;
  protected readonly wallMat: StandardMaterial;
  protected readonly ceilMat: StandardMaterial;
  protected readonly trimMat: StandardMaterial;
  protected readonly floorTex: Partial<Record<FloorKind, Texture>> = {};
  protected readonly effects: Effects;
  protected pipeline: DefaultRenderingPipeline | null = null;
  protected visual: EraVisual;

  protected machine!: TransformNode;
  protected readonly machineRings: Mesh[] = [];
  protected readonly sockets: Mesh[] = [];
  protected machineCore!: Mesh;

  protected readonly human: Human;
  protected readonly tiko: TikoBot;
  protected readonly hands: Hands;
  protected tikoMode: TikoMode = 'follow';
  protected tikoTarget = new Vector3();
  protected orbitAngle = 0;
  protected handSparks: ParticleSystem | null = null;
  protected humanSparks: ParticleSystem | null = null;
  protected dust: ParticleSystem | null = null;
  protected thirdPerson = true;
  protected components = 0;

  protected eraRoot: TransformNode | null = null;
  protected eraMats: MaterialBank | null = null;
  protected spinners: TransformNode[] = [];
  protected blinkers: Mesh[] = [];
  protected markers = new Map<string, Mesh>();
  protected outlines = new Map<string, Mesh>();
  protected arcadeTex: DynamicTexture | null = null;
  protected arcadeLocked = true;

  protected focused: string | null = null;
  protected controlsEnabled = true;
  protected lookTarget: Vector3 | null = null;
  protected shake = 0;
  protected shakeOffset = new Vector3();
  protected redAlert = false;
  protected ringSpeed = 0.3;
  private overlayOpen = false;
  private lastBackdropFrame = 0;
  setOverlayOpen(open: boolean) { this.overlayOpen = open; }
  protected frame = 0;
  protected bobPhase = 0;
  protected lastCamPos = new Vector3();
  protected lastYaw = 0;
  protected readonly onKeyDown: (e: KeyboardEvent) => void;
  protected readonly onResize: () => void;
  /** Mouse look: moving the mouse turns the head, no click needed. */
  protected readonly onMouseMove: (e: PointerEvent) => void;
  protected readonly onMouseLeave: () => void;
  /** Cursor x in the canvas (0..1) while the mouse is over it; null when it left. */
  protected cursorX: number | null = null;

  constructor(canvas: HTMLCanvasElement, events: WorldEvents, reducedMotion: boolean) {
    this.canvas = canvas;
    this.events = events;
    this.reducedMotion = reducedMotion;
    this.engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: false, limitDeviceRatio: 1.25 }, true);
    this.scene = new Scene(this.engine);
    this.scene.collisionsEnabled = true;
    this.scene.skipPointerMovePicking = true;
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
    this.shadows.darkness = 0.35;
    // Static room: render the shadow map on demand (after each room/prop load), not every frame.
    const shadowMap = this.shadows.getShadowMap();
    if (shadowMap) shadowMap.refreshRate = 0;

    // Only meshes registered with glowOn() glow: readable rooms, cheaper frames.
    this.glow = new GlowLayer('glow', this.scene, { blurKernelSize: 32, mainTextureRatio: 0.5 });
    this.glow.intensity = 0.55;

    try {
      this.pipeline = new DefaultRenderingPipeline('pp', true, this.scene, [this.camera]);
      this.pipeline.fxaaEnabled = true;
      this.pipeline.bloomEnabled = false; // switched on only during teleports
      this.pipeline.bloomThreshold = 0.7;
      this.pipeline.bloomWeight = 0.3;
      this.pipeline.bloomKernel = 64;
      // Film grain and colour separation only run during the jump shot.
    } catch (err) {
      this.pipeline = null;
      events.onError(err, 'render-pipeline');
    }
    const ip = this.scene.imageProcessingConfiguration;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 0.9;
    ip.contrast = 1.08;
    ip.exposure = 1.1;
    ip.toneMappingEnabled = true;

    this.effects = new Effects(this.scene, glowDot(this.scene), reducedMotion ? 0.35 : 1);

    // Room shell (recolored per era)
    this.floorMat = new StandardMaterial('floorMat', this.scene);
    this.wallMat = new StandardMaterial('wallMat', this.scene);
    this.ceilMat = new StandardMaterial('ceilMat', this.scene);
    this.trimMat = new StandardMaterial('trimMat', this.scene);
    this.buildRoom();
    this.buildMachine();

    this.human = buildHuman(this.scene, this.mats);
    this.human.root.position.copyFrom(HUMAN_POS);
    this.human.root.rotation.y = Math.PI;
    this.human.root.getChildMeshes().forEach((m) => this.shadows.addShadowCaster(m));

    this.tiko = buildTikoBot(this.scene, this.mats, (m) => this.glowOn(m));
    this.tiko.root.scaling.setAll(0.85);

    this.hands = buildHands(this.scene, this.mats);
    this.hands.root.parent = this.camera;
    // Only the crystal and its rings glow; skin, sleeves and screen stay readable.
    [...this.hands.meshes, ...this.human.prototype.meshes].forEach((m) => {
      if (/crystal|ring/.test(m.name)) this.glowOn(m);
    });

    this.scene.onBeforeRenderObservable.add(() => this.tick());
    this.scene.onPointerObservable.add((info) => {
      if (info.type !== PointerEventTypes.POINTERTAP || !this.controlsEnabled) return;
      // Never capture the mouse: the player looks around by dragging (or with the arrow
      // keys) and keeps a free cursor for the HUD. Clicking an exhibit examines it.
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
    this.onMouseMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const rect = canvas.getBoundingClientRect();
      this.cursorX = rect.width ? (e.clientX - rect.left) / rect.width : null;
      if (!this.controlsEnabled || this.lookTarget) return;
      this.camera.rotation.y += e.movementX * LOOK_SPEED;
      this.camera.rotation.x = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.camera.rotation.x + e.movementY * LOOK_SPEED));
    };
    this.onMouseLeave = () => (this.cursorX = null);
    canvas.addEventListener('pointermove', this.onMouseMove);
    canvas.addEventListener('pointerleave', this.onMouseLeave);
    this.onResize = () => this.engine.resize();
    window.addEventListener('resize', this.onResize);

    this.engine.runRenderLoop(() => {
      try {
        const now = performance.now();
        if (document.hidden || (this.overlayOpen && now - this.lastBackdropFrame < 180)) return;
        this.lastBackdropFrame = now;
        this.scene.render();
      } catch (err) {
        this.engine.stopRenderLoop();
        this.events.onError(err, 'render-loop');
      }
    });
  }

  protected createCamera(): UniversalCamera {
    const cam = new UniversalCamera('fp', new Vector3(...CAMERA_START), this.scene);
    cam.setTarget(MACHINE_LOOK);
    cam.minZ = 0.03;
    cam.fov = 1.0;
    cam.speed = 0.3;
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
    // Looking is handled by onMouseMove (no click); keep keyboard and touch inputs.
    cam.inputs.removeByType('FreeCameraMouseInput');
    return cam;
  }

  protected buildRoom(): Mesh {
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

  protected buildMachine(): void {
    const root = new TransformNode('machine', this.scene);
    root.position.set(...MACHINE_POS);
    this.machine = root;
    const inlay = MeshBuilder.CreateGround('station-inlay', {width:8, height:8}, this.scene);
    inlay.parent = root;
    inlay.position.y = .016;
    inlay.isPickable = false;
    const engraving = new StandardMaterial('engraved-brass', this.scene);
    engraving.diffuseTexture = dialInlay(this.scene);
    engraving.useAlphaFromDiffuseTexture = true;
    engraving.specularColor = Color3.Black();
    inlay.material = engraving;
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
    const step = trimRing('daisRing', { diameter: 3, thickness: 0.05, tessellation: 64 }, this.scene);
    step.parent = root;
    step.position.y = 0.3;
    step.material = this.mats.get('#5ef2e0', 0.9);
    this.glowOn(step);
    const bronze = this.mats.get('#b08855');
    for (const [diameter, height, y] of [[2.74,.09,.34],[1.16,.13,.43],[.58,.13,1.46]]) {
      const bezel = tag(MeshBuilder.CreateCylinder('station-bezel',{diameter,height,tessellation:64},this.scene));
      bezel.position.y = y;
      bezel.material = bronze;
    }
    const pillar = tag(MeshBuilder.CreateCylinder('pillar', { diameterTop: 0.35, diameterBottom: 0.75, height: 1.2, tessellation: 32 }, this.scene));
    pillar.position.y = 0.9;
    pillar.material = this.mats.get('#4a5568');
    pillar.checkCollisions = true;
    this.machineCore = tag(MeshBuilder.CreatePolyhedron('core', { type: 2, size: 0.32 }, this.scene));
    this.machineCore.position.y = 1.95;
    this.machineCore.material = new StandardMaterial('coreMat', this.scene);
    this.glowOn(this.machineCore);
    [1.8, 1.4, 1.0].forEach((d, i) => {
      const ring = tag(trimRing(`ring${i}`, { diameter: d, thickness: 0.05, tessellation: 64 }, this.scene));
      ring.position.y = 1.95;
      ring.rotation.x = 0.6 * (i + 1);
      ring.material = new StandardMaterial(`ringMat${i}`, this.scene);
      this.glowOn(ring);
      this.machineRings.push(ring);
      const rim = trimRing('brass-rim', {diameter:d+.085,thickness:.055,tessellation:64},this.scene);
      rim.parent = ring;
      rim.material = bronze;
      rim.metadata = { interactId: MACHINE_ID };
      for (const sign of [-1,1]) {
        const bearing = MeshBuilder.CreateSphere('bearing',{diameter:.14,segments:12},this.scene);
        bearing.parent = ring;
        bearing.position.x = sign * d/2;
        bearing.material = bronze;
        bearing.metadata = { interactId: MACHINE_ID };
      }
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

  protected glowOn(m: Mesh): void {
    this.glow.addIncludedOnlyMesh(m);
  }

  protected refreshShadows(): void {
    this.shadows.getShadowMap()?.resetRefreshCounter();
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

  /** Dialogue mode: bring Tiko in front of the player (first person only). */
  setTikoTalking(on: boolean): void {
    if (this.thirdPerson) return;
    if (on) this.tikoMode = 'talk';
    else if (this.tikoMode === 'talk') this.tikoMode = 'follow';
  }

  /**
   * Where Tiko's face is on screen, in CSS pixels of the canvas, for the comic bubble.
   * `visible` is false when he is behind the camera or off screen.
   */
  tikoScreenPoint(): { x: number; y: number; visible: boolean } {
    const head = this.tiko.root.getAbsolutePosition().add(new Vector3(0, 0.1, 0));
    const w = this.engine.getRenderWidth();
    const h = this.engine.getRenderHeight();
    const p = Vector3.Project(head, Matrix.Identity(), this.scene.getTransformMatrix(), this.camera.viewport.toGlobal(w, h));
    const canvas = this.engine.getRenderingCanvas();
    const sx = canvas && w ? canvas.clientWidth / w : 1;
    const sy = canvas && h ? canvas.clientHeight / h : 1;
    const x = p.x * sx;
    const y = p.y * sy;
    const visible = p.z > 0 && p.z < 1 && x > 0 && y > 0 && (!canvas || (x < canvas.clientWidth && y < canvas.clientHeight));
    return { x, y, visible };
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

  protected setMachineColor(c: Color3): void {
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

  protected tick(): void {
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
    if (this.arcadeTex && this.frame % 8 === 0) drawArcadeScreen(this.arcadeTex, time, this.arcadeLocked);
    if (this.redAlert) this.machineLight.intensity = 0.7 + 0.6 * Math.sin(time * Math.PI * 4); // ≤ 2 Hz
    this.effects.update(dt);
    this.turnAtEdges(dt);
    this.human.prototype.spin(dt);
    this.hands.prototype.spin(dt);
    if (this.thirdPerson) this.human.update(time, this.tiko.root.position);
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
  protected snapTiko(): void {
    const fwd = this.camera.getDirection(Vector3.Forward());
    fwd.y = 0;
    fwd.normalize();
    const right = new Vector3(fwd.z, 0, -fwd.x);
    const p = this.camera.position.add(fwd.scale(2.4)).add(right.scale(1.35));
    p.y = 1.75;
    this.tiko.root.position.copyFrom(p);
  }

  protected updateTiko(dt: number, time: number): void {
    const root = this.tiko.root;
    const cam = this.camera;
    let target: Vector3;
    let face: Vector3;
    if (this.tikoMode === 'orbit') {
      this.orbitAngle += dt * (this.reducedMotion ? 0.4 : 1.1);
      target = HUMAN_POS.add(new Vector3(Math.cos(this.orbitAngle) * 1.4, 1.55 + Math.sin(time * 1.7) * 0.15, Math.sin(this.orbitAngle) * 1.4));
      face = HUMAN_POS.add(new Vector3(0, 1.5, 0));
    } else if (this.tikoMode === 'talk') {
      // Dialogue: Tiko floats in front of the player, a little to the right, at eye level.
      const fwd = cam.getDirection(Vector3.Forward());
      fwd.y = 0;
      fwd.normalize();
      const right = new Vector3(fwd.z, 0, -fwd.x);
      target = cam.position.add(fwd.scale(1.75)).add(right.scale(0.55));
      target.y = cam.position.y - 0.12;
      face = cam.position;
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

  protected updateHands(dt: number): void {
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

  protected updateFocus(): void {
    const ray = this.camera.getForwardRay(5);
    const hit = this.scene.pickWithRay(ray, (m) => !!m.metadata?.interactId && m.isEnabled() && m.renderingGroupId === 0);
    const id = (hit?.hit && (hit.pickedMesh?.metadata?.interactId as string)) || null;
    if (id !== this.focused) this.setFocus(id);
  }

  protected setFocus(id: string | null): void {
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

  protected setThirdPerson(on: boolean): void {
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

  protected resetCameraPose(): void {
    this.camera.position.set(...CAMERA_START);
    this.camera.setTarget(MACHINE_LOOK);
    this.lastCamPos.copyFrom(this.camera.position);
  }

  protected tween(ms: number, fn: (t: number) => void): Promise<void> {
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

  protected wait(ms: number): Promise<void> {
    return this.tween(ms, () => undefined);
  }

  protected moveCamera(to: Vector3, look: Vector3, ms: number): Promise<void> {
    const generation = this.sceneGen;
    const from = this.camera.position.clone();
    const lookFrom = this.lookTarget?.clone() ?? this.camera.getTarget().clone();
    this.lookTarget = lookFrom.clone();
    return this.tween(this.reducedMotion ? Math.min(ms, 400) : ms, (t) => {
      const k = easeInOut(t);
      if (this.sceneGen !== generation) return;
      this.camera.position.copyFrom(Vector3.Lerp(from, to, k));
      this.lookTarget = Vector3.Lerp(lookFrom, look, k);
    });
  }

  protected setExposure(v: number): void {
    this.scene.imageProcessingConfiguration.exposure = v;
  }

  /** Keep turning while the cursor rests near the left or right edge (the mouse is never captured). */
  protected turnAtEdges(dt: number): void {
    if (!this.controlsEnabled || this.lookTarget || this.cursorX === null) return;
    const push = this.cursorX < EDGE ? this.cursorX / EDGE - 1 : this.cursorX > 1 - EDGE ? (this.cursorX - 1 + EDGE) / EDGE : 0;
    this.camera.rotation.y += push * EDGE_TURN_SPEED * dt;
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
    this.canvas.removeEventListener('pointermove', this.onMouseMove);
    this.canvas.removeEventListener('pointerleave', this.onMouseLeave);
    window.removeEventListener('resize', this.onResize);
    this.effects.dispose();
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }
}
