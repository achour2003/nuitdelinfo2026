// Downloads the CC0 Poly Haven models used as museum decor into public/models/.
// Usage: node scripts/fetch-models.mjs   (idempotent; skips files already present)
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';

// Textures were then downscaled to 512 px (JPEG q78) and each model packed into a single
// binary .glb (gltf-pipeline) to keep the repo light (~7 MB total).
export const MODELS = [
  'Sofa_01', 'modern_coffee_table_01', 'potted_plant_02', 'potted_plant_04', 'modern_ceiling_lamp_01',
  'mid_century_lounge_chair', 'Television_01', 'wooden_bookshelf_worn', 'metal_office_desk',
  'portable_cassette_player', 'vintage_video_camera', 'alarm_clock_01', 'ArmChair_01', 'side_table_01',
  'wall_clock',
];

const root = join(process.cwd(), 'public', 'models');
const exists = (p) => access(p).then(() => true, () => false);

async function download(url, path) {
  if (await exists(path)) return 0;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buf);
  return buf.length;
}

let total = 0;
for (const id of MODELS) {
  const info = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  const g = info.gltf['1k'].gltf;
  const dir = join(root, id);
  total += await download(g.url, join(dir, `${id}.gltf`));
  for (const [rel, f] of Object.entries(g.include)) total += await download(f.url, join(dir, rel));
  console.log('ok', id);
}
console.log(`downloaded ${(total / 1e6).toFixed(1)} MB`);
