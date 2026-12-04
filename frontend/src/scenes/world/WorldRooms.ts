import { trimRing } from './ring';
/**
 * Era rooms on top of the core: decor, inventions on pedestals, museum banners
 * and CC0 glTF props (loaded lazily, skipped if missing).
 */
import '@babylonjs/loaders/glTF';
import {
  Color3,
  Color4,
  DynamicTexture,
  LoadAssetContainerAsync,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  type AbstractMesh,
  type AssetContainer,
  type Mesh,
} from '@babylonjs/core';
import type { Innovation } from '../../game/types';
import {
  EXHIBIT_SLOTS,
  MACHINE_ID,
  MACHINE_POS,
  ROOM_HALF,
  ROOM_HEIGHT,
  visualFor,
  type EraVisual,
} from '../eraConfig';
import { MaterialBank, buildModel } from '../exhibitModels';
import { ARCADE_ID, buildDecor } from './decor';

import { floorTexture } from './textures';

import {
  FLOOR_BY_STYLE,
  MODELS_BASE,
  WorldCore,
  wrapText,
  type SceneSpec,
} from './WorldCore';

/** Era rooms: decor, inventions, banners and CC0 props. */
export class WorldRooms extends WorldCore {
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
    const floorTint = Color3.FromHexString(v.floor);
    this.floorMat.diffuseColor = kind === 'grid' ? floorTint : Color3.Lerp(floorTint, Color3.White(), .55);
    this.floorMat.emissiveColor = kind === 'grid' ? accent.scale(0.22) : Color3.Black();
    this.floorMat.specularColor = new Color3(0.2, 0.2, 0.2);
    this.wallMat.diffuseColor = Color3.FromHexString(v.wall);
    this.ceilMat.diffuseColor = Color3.FromHexString(v.ceiling);
    this.ceilMat.specularColor = Color3.Black();
    this.wallMat.specularColor = new Color3(.06, .06, .06);
    this.trimMat.diffuseColor = Color3.FromHexString(v.trim);
    this.trimMat.emissiveColor = Color3.FromHexString(v.trim).scale(0.55);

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
    const gen = ++this.sceneGen;
    const eraRoot = this.eraRoot;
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
        glow: (m) => this.glowOn(m),
        prop: (id, x, y, z, rotY, height, collide) => void this.placeProp(gen, eraRoot, id, new Vector3(x, y, z), rotY, height, collide ?? true),
      },
      spec.withArcade,
    );
    this.arcadeTex = decor.arcadeScreen;
    this.arcadeLocked = spec.arcadeLocked;
    if (decor.arcadeOutline) this.outlines.set(ARCADE_ID, decor.arcadeOutline);
    spec.exhibits.forEach((x, i) => this.buildExhibit(x, i, spec.discovered.includes(x.id)));
    this.dust = this.effects.dust(v.accent, ROOM_HALF - 1, ROOM_HEIGHT);
    this.refreshShadows();
    this.setFocus(null);
  }

  protected loadContainer(id: string): Promise<AssetContainer> {
    let p = this.containers.get(id);
    if (!p) {
      p = LoadAssetContainerAsync(`${MODELS_BASE}/${id}.glb`, this.scene);
      this.containers.set(id, p);
    }
    return p;
  }

  /** Place a CC0 glTF prop, scaled to `height` metres, standing on `pos`. Missing models are skipped. */
  protected async placeProp(gen: number, parent: TransformNode, id: string, pos: Vector3, rotY: number, height: number, collide: boolean): Promise<void> {
    try {
      const container = await this.loadContainer(id);
      if (gen !== this.sceneGen || parent.isDisposed()) return;
      const inst = container.instantiateModelsToScene((n) => `${id}-${n}`, false, { doNotInstantiate: true });
      const wrap = new TransformNode(`prop-${id}`, this.scene);
      inst.rootNodes.forEach((n) => (n.parent = wrap));
      const { min, max } = wrap.getHierarchyBoundingVectors(true);
      const size = max.subtract(min);
      const k = height / Math.max(0.001, size.y);
      wrap.scaling.setAll(k);
      wrap.rotation.y = rotY;
      wrap.position.set(pos.x, pos.y - min.y * k, pos.z);
      wrap.parent = parent;
      wrap.getChildMeshes().forEach((m) => {
        m.isPickable = false;
        m.receiveShadows = true;
        this.shadows.addShadowCaster(m);
      });
      if (collide) {
        const box = MeshBuilder.CreateBox(`collider-${id}`, { width: size.x * k, height: size.y * k, depth: size.z * k }, this.scene);
        box.parent = parent;
        box.position.set(pos.x, pos.y + (size.y * k) / 2, pos.z);
        box.rotation.y = rotY;
        box.isVisible = false;
        box.isPickable = false;
        box.checkCollisions = true;
      }
      this.refreshShadows();
    } catch (err) {
      this.events.onError(err, `prop:${id}`);
    }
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

  protected textPlane(name: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, W: number, H: number) => void): Mesh {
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
    plane.onDisposeObservable.addOnce(() => mat.dispose(false, true));
    plane.parent = this.eraRoot;
    plane.isPickable = false;
    return plane;
  }

  protected buildBanner(v: EraVisual): void {
    // Museum plaque: dark ink, brass frame, serif room name, small caps subtitle.
    const banner = this.textPlane('banner', 9, 1.8, (ctx, W, H) => {
      ctx.fillStyle = '#0d1222';
      ctx.fillRect(0, 0, W, H);
      const brass = ctx.createLinearGradient(0, 0, W, 0);
      brass.addColorStop(0, '#8a6a32');
      brass.addColorStop(0.5, '#f1d08c');
      brass.addColorStop(1, '#8a6a32');
      ctx.strokeStyle = brass;
      ctx.lineWidth = 10;
      ctx.strokeRect(12, 12, W - 24, H - 24);
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 28, W - 56, H - 56);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f4ead6';
      ctx.font = 'italic 600 78px Georgia, "Times New Roman", serif';
      ctx.fillText(v.title, W / 2, 108, W - 120);
      ctx.font = '600 30px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#e3c27f';
      ctx.fillText(v.subtitle.toUpperCase(), W / 2, 162, W - 120);
    });
    banner.position.set(0, 4.5, ROOM_HALF - 0.23);
    const entry = this.textPlane('banner', 6, 1.2, (ctx, W, H) => {
      ctx.fillStyle = '#0d1222';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#e3c27f';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f4ead6';
      ctx.font = 'italic 600 96px Georgia, serif';
      ctx.fillText('Tempora', W / 2, 118);
      ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#e3c27f';
      ctx.fillText('MUSÉE DU TEMPS', W / 2, 168);
    });
    entry.position.set(0, 4.3, -ROOM_HALF + 0.23);
    entry.rotation.y = Math.PI;
  }

  protected buildExhibit(x: Innovation, index: number, discovered: boolean): void {
    const [sx, sz] = EXHIBIT_SLOTS[index % EXHIBIT_SLOTS.length];
    const mats = this.eraMats as MaterialBank;
    const accent = this.visual.accent;
    const group = new TransformNode(`exhibit-${x.id}`, this.scene);
    group.parent = this.eraRoot;
    group.position.set(sx, 0, sz);
    group.rotation.y = Math.atan2(sx - MACHINE_POS[0], sz - MACHINE_POS[2]);

    const fieldColors = { Communication:'#7cbfe0', Médecine:'#6ed3b2', IA:'#bb9ae8', Transport:'#efaa75', Environnement:'#91c87c', Énergie:'#ebc95e', Science:'#74d7d4' };
    const fieldColor = fieldColors[x.field];
    const displayMaterial = { retro:'#554335', modern:'#485763', future:'#28484a', neon:'#382f4b', home:'#303b43' }[this.visual.style];
    const sides = this.visual.style === 'retro' ? 48 : this.visual.style === 'modern' ? 4 : 6;
    const platform = MeshBuilder.CreateCylinder('gallery-island', { diameter: 4.65, height: .065, tessellation: sides }, this.scene);
    platform.parent = group;
    platform.position.y = .035;
    platform.material = mats.get(displayMaterial);
    platform.receiveShadows = true;
    const border = trimRing('domain-inlay', {diameter:4.15,thickness:.025,tessellation:sides},this.scene);
    border.parent = group; border.position.y = .078;
    border.material = mats.get(fieldColor,.42);
    const sign = this.textPlane('domain-sign',3.3,.78,(ctx,w,h)=>{
      ctx.fillStyle = '#101d24'; ctx.fillRect(0,0,w,h);
      ctx.fillStyle = fieldColor; ctx.fillRect(0,0,14,h);
      ctx.font = '600 38px sans-serif'; ctx.fillText(x.year,48,61);
      ctx.font = '600 88px Georgia'; ctx.fillText(x.field,44,h-42);
      ctx.strokeStyle = fieldColor; ctx.lineWidth = 3;
      for(let j=0;j<4;j++){ctx.beginPath();ctx.arc(w-88,h/2,24+j*19,0,Math.PI*2);ctx.stroke();}
    });
    sign.parent=group; sign.position.set(0,2.95,1.8);
    for(const side of [-1,1]) {
      const rail=MeshBuilder.CreateBox('bay-fin',{width:.09,height:3.34,depth:.17},this.scene);
      rail.parent=group; rail.position.set(side*1.7,1.67,1.8); rail.material=mats.get(fieldColor,.12);
    }

    const pedestal = MeshBuilder.CreateCylinder(`ped-${x.id}`, { diameterTop: 1.4, diameterBottom: 1.6, height: 1.0, tessellation: 48 }, this.scene);
    pedestal.parent = group;
    pedestal.position.y = 0.5;
    pedestal.material = mats.get(this.visual.style === 'retro' ? '#5c3d22' : this.visual.style === 'neon' || this.visual.style === 'future' ? '#1c2233' : '#f1f4f8');
    const mount = MeshBuilder.CreateCylinder('object-mount', {
      diameterTop: 1.15, diameterBottom: 1.3, height: .09, tessellation: 32,
    }, this.scene);
    mount.parent = group;
    mount.position.y = 1.085;
    mount.material = mats.get('#253130');
    pedestal.checkCollisions = true;
    pedestal.receiveShadows = true;
    this.shadows.addShadowCaster(pedestal);
    this.outlines.set(x.id, pedestal);
    for (const [diameter, height, y] of [[1.76,.10,.055],[1.51,.045,.22],[1.50,.09,1.025]]) {
      const molding = MeshBuilder.CreateCylinder('plinth-molding', {diameter,height,tessellation:48},this.scene);
      molding.parent = group;
      molding.position.y = y;
      molding.material = mats.get('#ae8b5f');
    }
    const ring = trimRing(`pedRing-${x.id}`, { diameter: 1.42, thickness: 0.035, tessellation: 64 }, this.scene);
    ring.parent = group;
    ring.position.y = 1.08;
    ring.material = mats.get(accent, 0.8);
    this.glowOn(ring);

    const model = buildModel(x.model, this.scene, mats, accent, x.id);
    model.parent = group;
    model.position.y = 1.145;
    model.getChildMeshes().forEach((m) => this.shadows.addShadowCaster(m));
    this.spinners.push(model);

    const fixture = MeshBuilder.CreateCylinder(`fixture-${x.id}`, { diameter: 0.52, height: 0.18, tessellation: 24 }, this.scene);
    fixture.parent = group;
    fixture.position.y = ROOM_HEIGHT - 0.06;
    fixture.material = mats.get('#ffffff', 0.9);

    const plaque = this.textPlane(`plaque-${x.id}`, 1.3, 0.62, (ctx, W, H) => {
      ctx.fillStyle = '#1b2320';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = fieldColor;
      ctx.fillRect(0, 0, W, 12);
      ctx.fillStyle = '#f7fafc';
      ctx.font = 'bold 64px sans-serif';
      wrapText(ctx, x.title, W - 80)
        .slice(0, 2)
        .forEach((l, i) => ctx.fillText(l, 44, 92 + i * 72));
      ctx.font = '44px sans-serif';
      ctx.fillStyle = accent;
      ctx.fillText(`${x.year} · ${x.field}`, 44, H - 65);
      if (x.speculative) {
        ctx.fillStyle = '#ed64a6';
        ctx.font = 'bold 34px sans-serif';
        ctx.fillText('FUTUR IMAGINÉ', 44, H - 18);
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
    this.glowOn(marker);
    this.markers.set(x.id, marker);

    group.getChildMeshes().forEach((m: AbstractMesh) => {
      if (m === platform || m === border || m === sign || m === fixture || m.name === 'bay-fin') { m.isPickable = false; return; }
      m.metadata = { ...(m.metadata ?? {}), interactId: x.id };
    });
  }
}
