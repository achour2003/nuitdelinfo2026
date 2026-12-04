/**
 * Light effects: sparks, teleport bursts, flying "glitch bug" cubes, ambient
 * dust. All additive particles share one procedural dot texture.
 */
import {
  Color3,
  Color4,
  MeshBuilder,
  ParticleSystem,
  StandardMaterial,
  Vector3,
  type AbstractMesh,
  type DynamicTexture,
  type Mesh,
  type Scene,
} from '@babylonjs/core';

export interface BurstOptions {
  count: number;
  colors: [string, string];
  power: [number, number];
  life: [number, number];
  size: [number, number];
  radius?: number;
  gravity?: number;
  duration?: number;
}

const c4 = (hex: string, a = 1) => {
  const c = Color3.FromHexString(hex);
  return new Color4(c.r, c.g, c.b, a);
};

export class Effects {
  private alive = new Set<ParticleSystem>();
  private cubes: { mesh: Mesh; vel: Vector3; spin: Vector3; life: number; max: number }[] = [];
  /** Short-lived meshes (arcs, rings) animated by a step function until they expire. */
  private transients: { mesh: Mesh; life: number; max: number; step: (k: number) => void }[] = [];

  constructor(
    private scene: Scene,
    private dot: DynamicTexture,
    private quality: number,
  ) {}

  private system(name: string, capacity: number): ParticleSystem {
    const ps = new ParticleSystem(name, Math.max(10, Math.round(capacity * this.quality)), this.scene);
    ps.particleTexture = this.dot;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    this.alive.add(ps);
    ps.onDisposeObservable.add(() => this.alive.delete(ps));
    return ps;
  }

  /** One-shot explosion of light. */
  burst(at: Vector3 | AbstractMesh, o: BurstOptions): void {
    const ps = this.system('burst', o.count);
    ps.emitter = at instanceof Vector3 ? at.clone() : at;
    ps.createSphereEmitter(o.radius ?? 0.2, 1);
    ps.color1 = c4(o.colors[0]);
    ps.color2 = c4(o.colors[1]);
    ps.colorDead = new Color4(0, 0, 0, 0);
    ps.minEmitPower = o.power[0];
    ps.maxEmitPower = o.power[1];
    ps.minLifeTime = o.life[0];
    ps.maxLifeTime = o.life[1];
    ps.minSize = o.size[0];
    ps.maxSize = o.size[1];
    ps.gravity = new Vector3(0, o.gravity ?? 0, 0);
    ps.manualEmitCount = Math.round(o.count * this.quality);
    ps.targetStopDuration = o.duration ?? o.life[1] + 0.2;
    ps.disposeOnStop = true;
    ps.updateSpeed = 0.02;
    ps.start();
  }

  /** Continuous sparks (damaged prototype, charging). Returns the system to stop later. */
  sparks(emitter: AbstractMesh, color: string, rate: number): ParticleSystem {
    const ps = this.system('sparks', 400);
    ps.emitter = emitter;
    ps.createSphereEmitter(0.03, 1);
    ps.color1 = c4(color);
    ps.color2 = c4('#ffffff');
    ps.colorDead = new Color4(0, 0, 0, 0);
    ps.minEmitPower = 0.4;
    ps.maxEmitPower = 1.6;
    ps.minLifeTime = 0.15;
    ps.maxLifeTime = 0.5;
    ps.minSize = 0.008;
    ps.maxSize = 0.03;
    ps.gravity = new Vector3(0, -4, 0);
    ps.emitRate = rate * this.quality;
    ps.updateSpeed = 0.016;
    ps.start();
    return ps;
  }

  /** A rising column of light around a point (charging before a jump). */
  column(at: Vector3, color: string, seconds: number): void {
    const ps = this.system('column', 1500);
    ps.emitter = at.clone();
    ps.minEmitBox = new Vector3(-0.8, 0, -0.8);
    ps.maxEmitBox = new Vector3(0.8, 0.2, 0.8);
    ps.direction1 = new Vector3(-0.1, 1, -0.1);
    ps.direction2 = new Vector3(0.1, 1, 0.1);
    ps.color1 = c4(color);
    ps.color2 = c4('#ffffff');
    ps.colorDead = new Color4(0, 0, 0, 0);
    ps.minEmitPower = 1;
    ps.maxEmitPower = 3;
    ps.minLifeTime = 0.6;
    ps.maxLifeTime = 1.4;
    ps.minSize = 0.02;
    ps.maxSize = 0.07;
    ps.emitRate = 700 * this.quality;
    ps.targetStopDuration = seconds;
    ps.disposeOnStop = true;
    ps.start();
  }

  /** "Bugs": small glowing cubes torn out of reality, flying away and fading. */
  glitchCubes(center: Vector3, count: number, colors: string[]): void {
    const n = Math.round(count * this.quality);
    for (let i = 0; i < n; i++) {
      const s = 0.04 + Math.random() * 0.14;
      const mesh = MeshBuilder.CreateBox('bug', { size: s }, this.scene);
      const mat = new StandardMaterial('bugMat', this.scene);
      const c = Color3.FromHexString(colors[i % colors.length]);
      mat.emissiveColor = c;
      mat.diffuseColor = c;
      mat.disableLighting = true;
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.position = center.add(new Vector3((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2));
      const dir = mesh.position.subtract(center).normalize();
      this.cubes.push({
        mesh,
        vel: dir.scale(1.5 + Math.random() * 4),
        spin: new Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        life: 0,
        max: 0.8 + Math.random() * 0.9,
      });
    }
  }

  /** An expanding ring of light on the floor plane: the blast of a time jump. */
  shockwave(center: Vector3, color: string, radius = 4, seconds = 1.1): void {
    const ring = MeshBuilder.CreateTorus('shockwave', { diameter: 1, thickness: 0.04, tessellation: 64 }, this.scene);
    const mat = new StandardMaterial('shockMat', this.scene);
    mat.emissiveColor = Color3.FromHexString(color);
    mat.disableLighting = true;
    ring.material = mat;
    ring.isPickable = false;
    ring.position = center.clone();
    this.transients.push({
      mesh: ring,
      life: 0,
      max: seconds,
      step: (k) => {
        const r = 0.2 + radius * 2 * (1 - (1 - k) * (1 - k));
        ring.scaling.set(r, 1 + 2 * (1 - k), r);
        mat.alpha = 1 - k;
      },
    });
  }

  /** A jagged electric arc between two points that flickers, then dies. */
  arc(from: Vector3, to: Vector3, color: string, seconds = 0.35): void {
    const segments = 9;
    const jag = Vector3.Distance(from, to) * 0.12;
    const zigzag = () =>
      Array.from({ length: segments + 1 }, (_, i) => {
        const p = Vector3.Lerp(from, to, i / segments);
        if (i === 0 || i === segments) return p;
        return p.add(new Vector3((Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag));
      });
    let line = MeshBuilder.CreateLines('arc', { points: zigzag(), updatable: true }, this.scene);
    line.color = Color3.FromHexString(color);
    line.isPickable = false;
    let frame = 0;
    this.transients.push({
      mesh: line,
      life: 0,
      max: seconds,
      step: (k) => {
        if (++frame % 3 === 0) line = MeshBuilder.CreateLines('arc', { points: zigzag(), instance: line }, this.scene);
        line.alpha = 1 - k;
      },
    });
  }

  /** Slow floating motes that make a room feel alive. */
  dust(color: string, half: number, height: number): ParticleSystem {
    const ps = this.system('dust', 300);
    ps.emitter = new Vector3(0, height / 2, 0);
    ps.minEmitBox = new Vector3(-half, -height / 2, -half);
    ps.maxEmitBox = new Vector3(half, height / 2, half);
    ps.direction1 = new Vector3(-0.05, 0.05, -0.05);
    ps.direction2 = new Vector3(0.05, 0.15, 0.05);
    ps.color1 = c4(color, 0.55);
    ps.color2 = c4('#ffffff', 0.35);
    ps.colorDead = new Color4(0, 0, 0, 0);
    ps.minEmitPower = 0.05;
    ps.maxEmitPower = 0.2;
    ps.minLifeTime = 4;
    ps.maxLifeTime = 9;
    ps.minSize = 0.015;
    ps.maxSize = 0.04;
    ps.emitRate = 25 * this.quality;
    ps.preWarmCycles = 200;
    ps.start();
    return ps;
  }

  update(dt: number): void {
    for (let i = this.transients.length - 1; i >= 0; i--) {
      const t = this.transients[i];
      t.life += dt;
      if (t.life >= t.max) {
        t.mesh.material?.dispose();
        t.mesh.dispose();
        this.transients.splice(i, 1);
      } else t.step(t.life / t.max);
    }
    for (let i = this.cubes.length - 1; i >= 0; i--) {
      const c = this.cubes[i];
      c.life += dt;
      c.mesh.position.addInPlace(c.vel.scale(dt));
      c.vel.scaleInPlace(0.97);
      c.mesh.rotation.addInPlace(c.spin.scale(dt));
      const k = 1 - c.life / c.max;
      c.mesh.scaling.setAll(Math.max(0.01, k));
      if (c.life >= c.max) {
        c.mesh.material?.dispose();
        c.mesh.dispose();
        this.cubes.splice(i, 1);
      }
    }
  }

  dispose(): void {
    this.alive.forEach((ps) => ps.dispose());
    this.cubes.forEach((c) => c.mesh.dispose());
    this.cubes = [];
    this.transients.forEach((t) => t.mesh.dispose());
    this.transients = [];
  }
}
