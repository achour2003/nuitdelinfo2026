/**
 * Procedural exhibit models built from Babylon primitives (cheapest asset tier,
 * docs/architecture.md). Each model fits in ~1 unit and is parented to `root`.
 * Swap any of them for a CC0 glTF later without touching game logic.
 */
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3, type Scene } from '@babylonjs/core';
import type { ModelKind } from '../game/types';

export class MaterialBank {
  private cache = new Map<string, StandardMaterial>();
  constructor(private scene: Scene) {}

  get(hex: string, emissive = 0, alpha = 1): StandardMaterial {
    const key = `${hex}|${emissive}|${alpha}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const m = new StandardMaterial(`mat-${key}`, this.scene);
    const c = Color3.FromHexString(hex.length === 4 ? '#' + [...hex.slice(1)].map((s) => s + s).join('') : hex);
    m.diffuseColor = c;
    m.specularColor = new Color3(0.15, 0.15, 0.15);
    if (emissive > 0) m.emissiveColor = c.scale(emissive);
    if (alpha < 1) m.alpha = alpha;
    this.cache.set(key, m);
    return m;
  }

  dispose(): void {
    this.cache.forEach((m) => m.dispose(false, true));
    this.cache.clear();
  }

  print(name: string, draw: (ctx: CanvasRenderingContext2D) => void): StandardMaterial {
    const cached = this.cache.get(name);
    if (cached) return cached;
    const texture = new DynamicTexture(name, { width: 256, height: 384 }, this.scene, true);
    draw(texture.getContext() as unknown as CanvasRenderingContext2D);
    texture.update();
    const material = new StandardMaterial(name, this.scene);
    material.diffuseTexture = texture;
    material.emissiveColor.set(.32, .32, .32);
    material.emissiveTexture = texture;
    this.cache.set(name, material);
    return material;
  }
}

type Builder = (scene: Scene, root: TransformNode, mats: MaterialBank, accent: string) => void;

function place(mesh: Mesh, root: TransformNode, x = 0, y = 0, z = 0): Mesh {
  mesh.parent = root;
  mesh.position.set(x, y, z);
  return mesh;
}

function dial(root: TransformNode, material: StandardMaterial, diameter: number, height: number, x: number, y: number, z = 0) {
  const mesh = place(MeshBuilder.CreateCylinder('band', { diameter, height, tessellation: 32 }, root.getScene()), root, x, y, z);
  mesh.material = material;
  return mesh;
}

function strip(root: TransformNode, material: StandardMaterial, size: [number, number, number], x: number, y: number, z: number) {
  const [width, height, depth] = size;
  const mesh = place(MeshBuilder.CreateBox('detail', { width, height, depth }, root.getScene()), root, x, y, z);
  mesh.material = material;
  return mesh;
}

const phone: Builder = (scene, root, mats) => {
  const body = place(MeshBuilder.CreateBox('phone', { width: 0.5, height: 0.95, depth: 0.07 }, scene), root, 0, 0.5);
  body.material = mats.get('#b7c8ce');
  strip(root, mats.get('#152029'), [.484,.93,.018], 0,.5,-.036);
  strip(root, mats.get('#a9bdc6'), [.095,.014,.009], 0,.926,-.048);
  const screen = place(MeshBuilder.CreatePlane('screen', { width: 0.43, height: 0.71 }, scene), root, 0, 0.53, -0.048);
  screen.material = mats.print('home-screen', (ctx) => {
    const sky = ctx.createLinearGradient(0,0,220,384);
    sky.addColorStop(0,'#132b51'); sky.addColorStop(.58,'#126d84'); sky.addColorStop(1,'#efa56a');
    ctx.fillStyle = sky; ctx.fillRect(0,0,256,384);
    ctx.fillStyle = '#fff7de'; ctx.font = '44px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('09:41',128,63);
    const hues = ['#e48b68','#65b7ef','#67ba8b','#eec667','#72a4c8','#a788c6'];
    for (let i=0; i<16; i++) {
      const x = 15 + i%4*59, y = 96 + Math.floor(i/4)*63;
      ctx.fillStyle = hues[i%hues.length]; ctx.beginPath(); ctx.roundRect(x,y,44,44,9); ctx.fill();
      ctx.strokeStyle = '#fff7e4'; ctx.lineWidth = 3; ctx.beginPath();
      if (i%2) ctx.arc(x+22,y+22,9,0,Math.PI*2);
      else ctx.rect(x+13,y+15,18,14);
      ctx.stroke();
    }
  });
  const btn = place(MeshBuilder.CreateDisc('btn', { radius: 0.035 }, scene), root, 0, 0.09, -0.05);
  btn.material = mats.get('#4a5568');
};

const dna: Builder = (scene, root, mats, accent) => {
  const a = mats.get(accent, 0.6);
  const b = mats.get('#f687b3', 0.5);
  const rung = mats.get('#e2e8f0');
  const strands: Vector3[][] = [[], []];
  for (let i = 0; i < 14; i++) {
    const y = 0.05 + i * 0.075;
    const t = i * 0.55;
    const p1 = new Vector3(Math.cos(t) * 0.28, y, Math.sin(t) * 0.28);
    const p2 = p1.scale(-1);
    p2.y = y;
    strands[0].push(p1);
    strands[1].push(p2);
    const s1 = place(MeshBuilder.CreateSphere('n', { diameter: 0.09, segments: 8 }, scene), root, p1.x, p1.y, p1.z);
    s1.material = a;
    const s2 = place(MeshBuilder.CreateSphere('n', { diameter: 0.09, segments: 8 }, scene), root, p2.x, p2.y, p2.z);
    s2.material = b;
    const r = place(MeshBuilder.CreateCylinder('r', { height: 0.56, diameter: 0.02 }, scene), root, 0, y, 0);
    r.rotation.z = Math.PI / 2;
    r.rotation.y = -t;
    r.material = rung;
  }
  strands.forEach((path, i) => {
    const strand = MeshBuilder.CreateTube('backbone', { path, radius: .024, tessellation: 8 }, scene);
    strand.parent = root;
    strand.material = i ? b : a;
  });
};

const brain: Builder = (scene, root, mats, accent) => {
  const pink = mats.get('#cb8399');
  for (const x of [-0.17, 0.17]) {
    const h = place(MeshBuilder.CreateSphere('lobe', { diameter: 0.55, segments: 16 }, scene), root, x, 0.5, 0);
    h.scaling.set(0.85, 0.85, 1.25);
    h.material = pink;
  }
  const glow = mats.get(accent, 1);
  const ridge = mats.get('#c3758f');
  for (const side of [-1, 1]) {
    for (const offset of [-.11, 0, .11]) {
      const path = Array.from({length: 21}, (_, i) => {
        const t = Math.PI * (.06 + i / 23);
        return new Vector3(side * (.17 + offset + .021 * Math.sin(i * .83)), .5 + .215 * Math.sin(t), .32 * Math.cos(t));
      });
      const fold = MeshBuilder.CreateTube('cortical-fold', {path, radius: .013, tessellation: 6}, scene);
      fold.parent = root;
      fold.material = ridge;
    }
  }
  for (let i = 0; i < 10; i++) {
    const t = (i / 10) * Math.PI * 2;
    const n = place(MeshBuilder.CreateSphere('node', { diameter: 0.06, segments: 6 }, scene), root, Math.cos(t) * 0.33, 0.55 + Math.sin(t * 2) * 0.12, Math.sin(t) * 0.38);
    n.material = glow;
  }
};

/** Deep learning: a small neural network (layers of nodes wired to the next layer) on a glass panel. */
const network: Builder = (scene, root, mats, accent) => {
  dial(root, mats.get('#2b3340'), 0.56, 0.06, 0, 0.03);
  const stand = place(MeshBuilder.CreateBox('stand', { width: 0.06, height: 0.2, depth: 0.06 }, scene), root, 0, 0.14);
  stand.material = mats.get('#2b3340');
  const panel = place(MeshBuilder.CreateBox('panel', { width: 0.96, height: 0.66, depth: 0.02 }, scene), root, 0, 0.52, -0.05);
  panel.material = mats.get('#0f1a24', 0, 0.6);
  const layers = [3, 5, 5, 2];
  const nodes = layers.map((count, l) =>
    Array.from({ length: count }, (_, i) => new Vector3(-0.36 + l * 0.24, 0.52 + (i - (count - 1) / 2) * 0.12, 0)),
  );
  const lines = nodes.slice(0, -1).flatMap((layer, l) => layer.flatMap((a) => nodes[l + 1].map((b) => [a, b])));
  const web = MeshBuilder.CreateLineSystem('synapses', { lines }, scene);
  web.parent = root;
  web.color = Color3.FromHexString(accent.length === 7 ? accent : '#5ef2e0');
  web.alpha = 0.55;
  const input = mats.get('#e8f4ff', 0.8);
  const hidden = mats.get(accent, 1);
  const output = mats.get('#f6e05e', 0.9);
  nodes.forEach((layer, l) =>
    layer.forEach((at) => {
      const node = place(MeshBuilder.CreateSphere('neuron', { diameter: 0.06, segments: 8 }, scene), root, at.x, at.y, at.z);
      node.material = l === 0 ? input : l === nodes.length - 1 ? output : hidden;
    }),
  );
};

const car: Builder = (scene, root, mats, accent) => {
  // Cross-sections run from the rear bumper to the hood. A narrower shoulder
  // gives the painted shell and the dark glazing separate silhouettes.
  const shell = (name: string, sections: number[][], material: StandardMaterial) => {
    const pathArray = sections.map(([x, base, top, halfWidth]) => [
      new Vector3(x,base,-halfWidth*.88), new Vector3(x,base+.035,-halfWidth),
      new Vector3(x,top-.026,-halfWidth*.94), new Vector3(x,top,-halfWidth*.76),
      new Vector3(x,top,halfWidth*.76), new Vector3(x,top-.026,halfWidth*.94),
      new Vector3(x,base+.035,halfWidth), new Vector3(x,base,halfWidth*.88),
    ]);
    const mesh = MeshBuilder.CreateRibbon(name, {pathArray, closePath:true, sideOrientation:Mesh.DOUBLESIDE}, scene);
    mesh.parent = root;
    mesh.material = material;
  };
  shell('coachwork', [
    [-.52,.23,.29,.012],[-.50,.17,.34,.19],[-.36,.16,.38,.246],
    [0,.16,.38,.25],[.33,.16,.34,.24],[.50,.18,.29,.19],[.52,.22,.26,.012],
  ],mats.get(accent));
  shell('glazing', [
    [-.36,.36,.395,.15],[-.19,.36,.535,.198],[.065,.36,.54,.198],[.28,.35,.385,.19],
  ],mats.get('#294657'));
  strip(root, mats.get(accent), [.23,.018,.27], -.065,.541,0);
  for (const z of [-.17,.17]) {
    strip(root, mats.get('#fff1bd', .6), [.077,.027,.093], .463,.293,z);
    strip(root, mats.get('#d45b55', .4), [.05,.037,.075], -.49,.30,z);
    strip(root, mats.get('#a9bac2'), [.052,.011,.014], -.08,.345,Math.sign(z)*.24);
  }
  const tire = mats.get('#1a202c');
  for (const [x, z] of [[-0.32, 0.26], [0.32, 0.26], [-0.32, -0.26], [0.32, -0.26]]) {
    const w = place(MeshBuilder.CreateCylinder('wheel', { height: 0.08, diameter: 0.24, tessellation: 16 }, scene), root, x, 0.15, z);
    w.rotation.x = Math.PI / 2;
    w.material = tire;
    const hub = dial(root, mats.get('#c4cbd0'), .132, .012, x,.15,z + Math.sign(z)*.042);
    hub.rotation.x = Math.PI / 2;
  }
  const plug = place(MeshBuilder.CreateBox('plug', { width: 0.06, height: 0.06, depth: 0.04 }, scene), root, 0.5, 0.33, 0);
  plug.material = mats.get('#68d391', 1);
};

const globe: Builder = (scene, root, mats) => {
  const earth = place(MeshBuilder.CreateSphere('earth', { diameter: 0.75, segments: 24 }, scene), root, 0, 0.5);
  earth.material = mats.print('terrestrial-globe', (ctx) => {
    ctx.scale(256 / 360, 384 / 180);
    ctx.fillStyle = '#2c6175';
    ctx.fillRect(0,0,360,180);
    ctx.fillStyle = '#a4bf91';
    const continents = [
      [[12,25],[44,18],[76,26],[97,39],[106,47],[83,59],[82,72],[99,79],[80,75],[66,67],[54,59],[45,48],[20,42]],
      [[99,79],[125,84],[145,96],[139,111],[127,126],[115,147],[108,133],[108,111],[99,102]],
      [[132,13],[156,15],[150,32],[137,39],[126,28]],
      [[164,55],[178,52],[189,54],[202,60],[216,77],[226,79],[219,93],[208,109],[201,125],[191,123],[181,103],[180,91],[165,86],[161,74]],
      [[169,52],[178,45],[187,45],[188,33],[199,19],[205,23],[198,43],[212,32],[244,20],[274,18],[311,26],[349,29],[355,41],[325,48],[307,63],[300,70],[285,74],[282,88],[273,77],[260,74],[252,84],[245,67],[228,61],[222,71],[207,65],[194,54],[178,58]],
      [[293,103],[311,99],[325,106],[334,119],[324,129],[309,123],[294,125],[290,114]],
    ];
    for (const points of continents) {
      ctx.beginPath();
      points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#d7e5cd60';
    ctx.lineWidth = .55;
    for (let x=0; x<360; x+=30) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,180); ctx.stroke(); }
    for (let y=15; y<180; y+=15) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(360,y); ctx.stroke(); }
  });
  const ring = place(MeshBuilder.CreateTorus('ring', { diameter: 1.0, thickness: 0.02, tessellation: 48 }, scene), root, 0, 0.5);
  ring.rotation.x = 0.4;
  ring.material = mats.get('#f6e05e', 0.8);
  dial(root,mats.get('#9a7348'),.46,.06,0,.03);
  dial(root,mats.get('#b89b6d'),.095,.20,0,.15);
  const meridian = place(MeshBuilder.CreateTorus('meridian', { diameter: .84, thickness: .025, tessellation: 48 }, scene),root,0,.5);
  meridian.rotation.z = 1.15;
  meridian.material = mats.get('#d6b278');
};

const rocket: Builder = (scene, root, mats, accent) => {
  const white = mats.get('#f7fafc');
  const body = place(MeshBuilder.CreateCylinder('body', { height: 0.85, diameter: 0.2, tessellation: 20 }, scene), root, 0, 0.55);
  body.material = white;
  const nose = place(MeshBuilder.CreateCylinder('nose', { height: 0.22, diameterTop: 0, diameterBottom: 0.2, tessellation: 20 }, scene), root, 0, 1.08);
  nose.material = mats.get('#2d3748');
  for (let i = 0; i < 4; i++) {
    const leg = place(MeshBuilder.CreateBox('leg', { width: 0.03, height: 0.28, depth: 0.03 }, scene), root, Math.cos((i * Math.PI) / 2) * 0.16, 0.12, Math.sin((i * Math.PI) / 2) * 0.16);
    leg.rotation.z = Math.cos((i * Math.PI) / 2) * 0.5;
    leg.rotation.x = -Math.sin((i * Math.PI) / 2) * 0.5;
    leg.material = mats.get('#4a5568');
  }
  const stripe = place(MeshBuilder.CreateCylinder('stripe', { height: 0.05, diameter: 0.205 }, scene), root, 0, 0.8);
  stripe.material = mats.get(accent, 0.6);
  dial(root,mats.get('#303d48'),.21,.11,0,.22);
  const bell = place(MeshBuilder.CreateCylinder('engine-bell',{diameterTop:.09,diameterBottom:.16,height:.12},scene),root,0,.095);
  bell.material = mats.get('#986a4c');
  for (const y of [.35,.66,.92]) dial(root,mats.get('#95a4b4'),.204,.013,0,y);
  strip(root,mats.get('#344455'),[.026,.54,.022],0,.54,-.101);
};

const vaccine: Builder = (scene, root, mats, accent) => {
  const barrel = place(MeshBuilder.CreateCylinder('barrel', { height: 0.6, diameter: 0.14 }, scene), root, 0, 0.5);
  barrel.material = mats.get('#e2e8f0', 0.1, 0.5);
  const liquid = place(MeshBuilder.CreateCylinder('liquid', { height: 0.35, diameter: 0.12 }, scene), root, 0, 0.42);
  liquid.material = mats.get(accent, 0.8);
  const plunger = place(MeshBuilder.CreateCylinder('plunger', { height: 0.3, diameter: 0.05 }, scene), root, 0, 0.92);
  plunger.material = mats.get('#a0aec0');
  const needle = place(MeshBuilder.CreateCylinder('needle', { height: 0.22, diameter: 0.012 }, scene), root, 0, 0.1);
  needle.material = mats.get('#cbd5e0');
  const vial = place(MeshBuilder.CreateCylinder('vial', { height: 0.25, diameter: 0.12 }, scene), root, 0.3, 0.13);
  vial.material = mats.get('#bee3f8', 0.2, 0.7);
  dial(root,mats.get('#678eaa'),.14,.055,.3,.28);
  dial(root,mats.get('#f5dfb8'),.124,.095,.3,.125);
  dial(root,mats.get('#90a1b5'),.22,.025,0,.80);
  dial(root,mats.get('#708092'),.14,.025,0,1.08);
};

const molecule: Builder = (scene, root, mats, accent) => {
  const path: Vector3[] = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    path.push(new Vector3(Math.sin(t * 13) * 0.3 * (1 - t * 0.3), 0.1 + t * 0.9, Math.cos(t * 9) * 0.25));
  }
  const tube = MeshBuilder.CreateTube('protein', { path, radius: 0.035, tessellation: 8 }, scene);
  tube.parent = root;
  tube.material = mats.get(accent, 0.6);
  for (let i = 0; i < path.length; i += 10) {
    const s = place(MeshBuilder.CreateSphere('atom', { diameter: 0.1, segments: 8 }, scene), root, path[i].x, path[i].y, path[i].z);
    s.material = mats.get('#f6e05e', 0.5);
  }
  const ribbon = MeshBuilder.CreateRibbon('folded-ribbon', { pathArray: [
    path, path.map((p, i) => p.add(new Vector3(.10 * Math.cos(i * .21), .025, .10 * Math.sin(i * .21)))),
  ], sideOrientation: Mesh.DOUBLESIDE }, scene);
  ribbon.parent = root;
  ribbon.material = mats.get('#be82ba');
};

const chat: Builder = (scene, root, mats, accent) => {
  const bubble = place(MeshBuilder.CreateBox('bubble', { width: 0.9, height: 0.55, depth: 0.12 }, scene), root, 0, 0.65);
  bubble.material = mats.get('#263b4a', 0.12);
  strip(root, mats.get('#76bbc4'), [.68,.34,.08], .08,.86,.10);
  strip(root, mats.get('#f6d79d'), [.39,.028,.012], .07,.98,.145);
  const tail = place(MeshBuilder.CreateCylinder('tail', { height: 0.22, diameterTop: 0, diameterBottom: 0.16, tessellation: 3 }, scene), root, -0.25, 0.32);
  tail.rotation.z = Math.PI;
  tail.material = bubble.material;
  for (const x of [-0.22, 0, 0.22]) {
    const dot = place(MeshBuilder.CreateSphere('dot', { diameter: 0.11, segments: 8 }, scene), root, x, 0.65, -0.07);
    dot.material = mats.get(accent, 1);
  }
};

const solar: Builder = (scene, root, mats) => {
  const panel = place(MeshBuilder.CreateBox('panel', { width: 0.9, height: 0.04, depth: 0.6 }, scene), root, 0, 0.35);
  panel.rotation.x = -0.5;
  panel.material = mats.get('#2b6cb0', 0.25);
  const trace = mats.get('#9abbcf', .1);
  for (let i=-3;i<=3;i++) strip(panel,trace,[.008,.005,.57],i*.105,.022,0);
  for (const z of [-.20,-.10,0,.10,.20]) strip(panel,trace,[.87,.005,.008],0,.023,z);
  const stand = place(MeshBuilder.CreateCylinder('stand', { height: 0.3, diameter: 0.04 }, scene), root, 0, 0.15);
  stand.material = mats.get('#a0aec0');
  const sun = place(MeshBuilder.CreateSphere('sun', { diameter: 0.25, segments: 16 }, scene), root, 0.25, 0.95, 0.2);
  sun.material = mats.get('#f6e05e', 1);
};

const scanner: Builder = (scene, root, mats, accent) => {
  const ring = place(MeshBuilder.CreateTorus('mri', { diameter: 0.8, thickness: 0.22, tessellation: 40 }, scene), root, 0, 0.55);
  ring.rotation.x = Math.PI / 2;
  ring.material = mats.get('#edf2f7');
  const inner = place(MeshBuilder.CreateTorus('mriGlow', { diameter: 0.62, thickness: 0.03, tessellation: 40 }, scene), root, 0, 0.55, -0.1);
  inner.rotation.x = Math.PI / 2;
  inner.material = mats.get(accent, 1);
  const bed = place(MeshBuilder.CreateBox('bed', { width: 0.3, height: 0.08, depth: 1.0 }, scene), root, 0, 0.38, -0.3);
  bed.material = mats.get('#a0aec0');
  strip(root,mats.get('#578499'),[.26,.025,.75],0,.438,-.29);
  strip(root,mats.get('#5c6872'),[.2,.26,.45],0,.19,-.4);
};

const capture: Builder = (scene, root, mats, accent) => {
  const unit = place(MeshBuilder.CreateBox('unit', { width: 0.9, height: 0.6, depth: 0.4 }, scene), root, 0, 0.4);
  unit.material = mats.get('#718096');
  for (const x of [-0.27, 0, 0.27]) {
    const fan = place(MeshBuilder.CreateCylinder('fan', { height: 0.03, diameter: 0.24, tessellation: 20 }, scene), root, x, 0.45, -0.21);
    fan.rotation.x = Math.PI / 2;
    fan.material = mats.get(accent, 0.7);
    for (let i=0;i<3;i++) {
      const blade = strip(root,mats.get('#394652'),[.18,.03,.015],x,.45,-.235);
      blade.rotation.z = i * Math.PI / 3;
    }
  }
  const tank = place(MeshBuilder.CreateCylinder('tank', { height: 0.35, diameter: 0.2 }, scene), root, 0, 0.88);
  tank.material = mats.get('#2d3748');
};

const battery: Builder = (scene, root, mats, accent) => {
  for (let i = 0; i < 6; i++) {
    const layer = place(MeshBuilder.CreateBox('layer', { width: 0.6, height: 0.1, depth: 0.4 }, scene), root, 0, 0.15 + i * 0.13);
    layer.material = i % 2 === 0 ? mats.get('#cbd5e0') : mats.get(accent, 0.6);
  }
  const cap = place(MeshBuilder.CreateBox('cap', { width: 0.15, height: 0.08, depth: 0.15 }, scene), root, 0, 0.98);
  cap.material = mats.get('#f6e05e', 0.5);
  for (const x of [-.235,.235]) strip(root,mats.get('#414d59'),[.042,.81,.43],x,.475,0);
  dial(root,mats.get('#c06e4c'),.10,.10,.18,.91);
};

const torus: Builder = (scene, root, mats, accent) => {
  const shell = place(MeshBuilder.CreateTorus('tokamak', { diameter: 0.85, thickness: 0.28, tessellation: 48 }, scene), root, 0, 0.5);
  shell.material = mats.get('#a0aec0', 0, 0.45);
  const plasma = place(MeshBuilder.CreateTorus('plasma', { diameter: 0.85, thickness: 0.1, tessellation: 48 }, scene), root, 0, 0.5);
  plasma.material = mats.get(accent, 1.2);
  const coil = mats.get('#ed8936', 0.3);
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    const c = place(MeshBuilder.CreateTorus('coil', { diameter: 0.36, thickness: 0.04, tessellation: 16 }, scene), root, Math.cos(t) * 0.425, 0.5, Math.sin(t) * 0.425);
    c.rotation.x = Math.PI / 2;
    c.rotation.y = -t;
    c.material = coil;
  }
  dial(root,mats.get('#45515c'),.9,.08,0,.09);
  dial(root,mats.get('#b47e51'),.18,.5,0,.35);
  for (const x of [-.30,.30]) strip(root,mats.get('#5d6972'),[.09,.31,.16],x,.26,0);
};

const robot: Builder = (scene, root, mats, accent) => {
  const head = place(MeshBuilder.CreateBox('head', { width: 0.5, height: 0.42, depth: 0.36 }, scene), root, 0, 0.75);
  head.material = mats.get('#e2e8f0');
  const face = place(MeshBuilder.CreatePlane('face', { width: 0.38, height: 0.28 }, scene), root, 0, 0.75, -0.185);
  face.material = mats.get('#0e1726', 0.2);
  for (const x of [-0.08, 0.08]) {
    const eye = place(MeshBuilder.CreateSphere('eye', { diameter: 0.06, segments: 8 }, scene), root, x, 0.78, -0.19);
    eye.material = mats.get(accent, 1);
  }
  const body = place(MeshBuilder.CreateCylinder('body', { height: 0.3, diameterTop: 0.3, diameterBottom: 0.2 }, scene), root, 0, 0.38);
  body.material = mats.get('#cbd5e0');
  const ant = place(MeshBuilder.CreateCylinder('ant', { height: 0.15, diameter: 0.02 }, scene), root, 0, 1.03);
  ant.material = mats.get('#a0aec0');
  const bulb = place(MeshBuilder.CreateSphere('bulb', { diameter: 0.07 }, scene), root, 0, 1.12);
  bulb.material = mats.get('#f6ad55', 1);
  for (const x of [-.21,.21]) {
    const arm = place(MeshBuilder.CreateCapsule('arm',{height:.24,radius:.054,tessellation:12},scene),root,x,.4);
    arm.rotation.z = Math.sign(x)*.28;
    arm.material = mats.get('#bdcfdb');
  }
  dial(root,mats.get('#334251'),.27,.055,0,.23);
};

const city: Builder = (scene, root, mats, accent) => {
  const base = place(MeshBuilder.CreateBox('base', { width: 1.0, height: 0.05, depth: 0.8 }, scene), root, 0, 0.03);
  base.material = mats.get('#2d3748');
  const heights = [0.5, 0.8, 0.35, 0.65, 0.95, 0.45, 0.7, 0.3];
  heights.forEach((h, i) => {
    const x = -0.36 + (i % 4) * 0.24;
    const z = i < 4 ? -0.18 : 0.18;
    const b = place(MeshBuilder.CreateBox('bld', { width: 0.16, height: h, depth: 0.16 }, scene), root, x, h / 2 + 0.05, z);
    b.material = i % 3 === 0 ? mats.get(accent, 0.5) : mats.get('#4a5568', 0.15);
    for (let y=.18;y<h;y+=.16) strip(root,mats.get('#eacb8d',.5),[.125,.022,.165],x,y,z);
  });
  const net = place(MeshBuilder.CreateTorus('net', { diameter: 1.1, thickness: 0.012, tessellation: 48 }, scene), root, 0, 0.9);
  net.material = mats.get(accent, 1);
  const satellite = strip(root, mats.get('#c49a5e'), [.13,.10,.12], .22,1.08,-.14);
  satellite.rotation.z = .24;
  for (const side of [-1,1]) {
    strip(satellite, mats.get('#4d7da8'), [.19,.018,.12], side*.17,0,0);
    strip(satellite, mats.get('#bfd5df'), [.012,.022,.12], side*.17,0,0);
  }
};

const crystal: Builder = (scene, root, mats, accent) => {
  const core = MeshBuilder.CreatePolyhedron('core', { type: 1, size: 0.28 }, scene);
  place(core, root, 0, 0.55);
  core.material = mats.get(accent, 1);
  dial(root,mats.get('#47515e'),.56,.07,0,.07);
  dial(root,mats.get('#b48855'),.40,.05,0,.13);
  for (const [r, tilt] of [[0.85, 0.5], [0.7, -0.9]] as const) {
    const ring = place(MeshBuilder.CreateTorus('ring', { diameter: r, thickness: 0.025, tessellation: 40 }, scene), root, 0, 0.55);
    ring.rotation.x = tilt;
    ring.material = mats.get('#f6e05e', 0.8);
  }
};

const BUILDERS: Record<ModelKind, Builder> = {
  phone,
  dna,
  brain,
  network,
  car,
  globe,
  rocket,
  vaccine,
  molecule,
  chat,
  solar,
  scanner,
  capture,
  battery,
  torus,
  robot,
  city,
  crystal,
};

export function buildModel(kind: ModelKind, scene: Scene, mats: MaterialBank, accent: string, name: string): TransformNode {
  const root = new TransformNode(`model-${name}`, scene);
  BUILDERS[kind](scene, root, mats, accent);
  if (name === 'robotaxi') {
    dial(root,mats.get('#bccbd2'),.17,.055,-.08,.574);
    dial(root,mats.get('#284557',.2),.15,.045,-.08,.624);
  } else if (name === 'bci') {
    const band = place(MeshBuilder.CreateTorus('sensor-band', { diameter: .73, thickness: .045, tessellation: 40 }, scene),root,0,.54);
    band.rotation.z = .24;
    band.material = mats.get('#e5d7b6');
    strip(root,mats.get('#30464b'),[.22,.13,.09],0,.55,-.36);
  } else if (name === 'gene-therapy') {
    dial(root,mats.get('#a9c5cd'),.69,.06,0,.03);
    dial(root,mats.get('#d3ad79'),.69,.04,0,1.08);
  }

  // The models move as rigid objects. Batch their small parts by finish so a
  // row of windows or an entire DNA strand can be drawn in one call.
  const finishes = new Map<StandardMaterial, Mesh[]>();
  for (const mesh of root.getChildMeshes()) {
    if (!(mesh instanceof Mesh) || !(mesh.material instanceof StandardMaterial)) continue;
    if (mesh.parent !== root) mesh.setParent(root);
    const parts = finishes.get(mesh.material) ?? [];
    parts.push(mesh);
    finishes.set(mesh.material, parts);
  }
  for (const parts of finishes.values()) {
    if (parts.length < 2) continue;
    const combined = Mesh.MergeMeshes(parts, true, true);
    if (combined) combined.parent = root;
  }
  return root;
}
