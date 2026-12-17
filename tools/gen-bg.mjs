// 生成各场景的底图（俯视/平铺风，不含任何物件）
// 用法: node tools/gen-bg.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const OUT = path.join(PROJ, 'assets/bg');
await fs.mkdir(OUT, { recursive: true });

const BASE = 'flat cartoon game background, soft cel shading, muted colors, top-down slightly tilted view, empty scene with no objects, no animals, no text, no watermark, no border';

const JOBS = [
  { name: 'pond', p: 'a calm pond surface with green-blue water, faint ripples and a few lily pads only at the far edges, muddy bank visible at the borders' },
  { name: 'garage', p: 'a paved concrete yard, grey asphalt with faint tire marks, oil stains and painted parking lines' },
  { name: 'forest', p: 'forest floor seen from above, moss patches, dirt path, scattered fallen leaves and small twigs' },
  { name: 'home', p: 'a farmhouse wooden floor seen from above, warm brown planks with visible grain and a woven rug corner' },
  { name: 'farm', p: 'a green farm meadow seen from above, mowed grass with faint mowing stripes' },
];

for (const j of JOBS) {
  const out = path.join(OUT, j.name + '.png');
  try { await fs.access(out); console.log(j.name, '已存在，跳过'); continue; } catch {}
  console.log(j.name, '生成中 …');
  try {
    execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'generate',
      '-p', `${j.p}, ${BASE}`, '-m', 'minimax-h3-image',
      '-W', '768', '-H', '1280', '-o', out], { cwd: AIGC, stdio: 'inherit' });
  } catch (e) { console.error(j.name, '失败', e.message.slice(0, 100)); }
}
console.log('底图完成');
