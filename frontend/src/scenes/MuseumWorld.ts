/**
 * The 3D museum: ONE Babylon scene whose room is rebuilt per era.
 * First-person with visible hands holding the prototype; Tiko floats next to
 * the player and follows them. Third-person shots are used in cinematics.
 * Framework-free: React drives it through a small API (loadScene, cue…).
 */
import { Color3, Engine, Vector3 } from '@babylonjs/core';
import type { WorldCue } from './cinematics';
import { EYE_HEIGHT } from './eraConfig';
import { ARCADE_ID } from './world/decor';

import { HUMAN_POS, MACHINE_LOOK, easeInOut, type SceneSpec } from './world/WorldCore';
import { WorldRooms } from './world/WorldRooms';

export { MACHINE_ID } from './eraConfig';
export { ARCADE_ID } from './world/decor';
export type { SceneSpec, WorldEvents } from './world/WorldCore';

/** The museum as React sees it: rooms + cinematic shots and teleports. */
export class MuseumWorld extends WorldRooms {
  protected async rampGlitch(ms: number, color: string): Promise<void> {
    this.redAlert = color === '#ff4040';
    this.machineLight.diffuse = Color3.FromHexString(color);
    if (this.reducedMotion) return;
    if (this.pipeline) {
      this.pipeline.chromaticAberrationEnabled = true;
      this.pipeline.grainEnabled = true;
      this.pipeline.grain.animated = true;
    }
    const generation = this.sceneGen;
    await this.tween(ms, (t) => {
      if (generation !== this.sceneGen) return;
      this.shake = t * 0.07;
      if (this.pipeline) {
        this.pipeline.chromaticAberration.aberrationAmount = t * 110;
        this.pipeline.grain.intensity = t * 45;
        this.pipeline.bloomWeight = 0.3 + t * 0.8;
      }
    });
  }

  protected clearGlitch(): void {
    this.redAlert = false;
    this.shake = 0;
    if (this.pipeline) {
      this.pipeline.chromaticAberrationEnabled = false;
      this.pipeline.grainEnabled = false;
      this.pipeline.bloomWeight = 0.3;
    }
    this.setMachineColor(Color3.FromHexString(this.visual.accent));
  }

  /** Where the light explodes from: the prototype in the human's or the player's hands. */
  protected protoWorldPos(): Vector3 {
    if (this.thirdPerson) return this.human.prototype.root.getAbsolutePosition().clone();
    const fwd = this.camera.getDirection(Vector3.Forward());
    return this.camera.position.add(fwd.scale(0.7)).add(new Vector3(0, -0.3, 0));
  }

  /** The big one: thousands of light shards, bug cubes, white-out, room swap, arrival sparkle. */
  protected async teleport(spec: SceneSpec, thirdPersonAfter: boolean): Promise<void> {
    const at = this.protoWorldPos();
    const colors = ['#ffffff', '#5ef2e0', '#ff4fa3', '#ffe066', '#7aa2ff'];
    this.effects.burst(at, { count: 640, colors: ['#ffffff', '#5ef2e0'], power: [2, 9], life: [0.5, 1.6], size: [0.02, 0.12], radius: 0.15 });
    this.effects.burst(at, { count: 600, colors: ['#ff4fa3', '#ffe066'], power: [1, 5], life: [0.6, 1.8], size: [0.03, 0.1] });
    this.effects.glitchCubes(at, 18, colors);
    this.effects.shockwave(at.add(new Vector3(0, -1.2, 0)), '#5ef2e0', 5);
    if (!this.reducedMotion) for (let i = 0; i < 4; i++) this.effects.arc(at, at.add(new Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 3)), i % 2 ? '#ff4fa3' : '#ffffff', 0.5);
    const peak = this.reducedMotion ? 2.2 : 9;
    if (this.pipeline && !this.reducedMotion) this.pipeline.bloomEnabled = true;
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
    this.effects.burst(arrival, { count: 300, colors: ['#ffffff', '#5ef2e0'], power: [0.3, 2.5], life: [0.8, 2.2], size: [0.02, 0.08], radius: 1.2 });
    this.effects.burst(this.tiko.root.position, { count: 250, colors: ['#ffe066', '#ffffff'], power: [0.5, 2], life: [0.4, 1], size: [0.02, 0.06] });
    await this.tween(this.reducedMotion ? 700 : 1400, (t) => {
      this.setExposure(peak + (1.1 - peak) * easeInOut(t));
      if (this.pipeline) this.pipeline.bloomWeight = 2.6 - 2.3 * t;
    });
    this.setExposure(1.1);
    if (this.pipeline) {
      this.pipeline.bloomWeight = 0.3;
      this.pipeline.bloomEnabled = false;
    }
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
            if (!this.reducedMotion) this.effects.arc(p, p.add(new Vector3((Math.random() - 0.5) * 1.6, 0.4 + Math.random(), (Math.random() - 0.5) * 1.6)), '#ff8080');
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
          this.effects.shockwave(at.add(new Vector3(0, -1.4, 0)), '#ffe066', 2.5, 1.4);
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
    this.setExposure(1.1);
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
      this.setExposure(1.1);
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
}

export function webglAvailable(): boolean {
  try {
    return Engine.isSupported();
  } catch {
    return false;
  }
}
