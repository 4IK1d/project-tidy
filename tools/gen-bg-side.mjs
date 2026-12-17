// 生成「侧视」场景底图：上方是墙/远景，下方是台面/地面，物品立在中间
// 用法: node tools/gen-bg-side.mjs [场景...]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const OUT = path.join(PROJ, 'assets/bg');
await fs.mkdir(OUT, { recursive: true });

const BASE = 'side view game background, camera at eye level looking slightly down at the surface, wall or background fills the upper part and the horizontal surface fills the lower third, soft cel shading, muted colors, empty scene with no loose objects, no text, no watermark, no border, no characters';

const JOBS = {
  home: 'a farmhouse kitchen interior: warm wooden wall panelling with a small open shelf and hanging utensils on the wall, a wide marble counter running across the lower third with a visible front edge, empty counter',
  garage: 'a garage interior: grey concrete block wall with a metal shelving rack on the wall, a wide concrete floor slab running across the lower third with a painted line, empty floor',
  pond: 'a pond bank: tall reeds and grass along the horizon, calm green-blue water surface running across the lower two thirds with soft ripples, distant hills',
  forest: 'a forest clearing: several tree trunks and layered green foliage in the background, mossy brown forest floor running across the lower third with scattered leaves, empty ground',
  farm: 'a farmyard: red barn wall and wooden fence along the horizon under a soft sky, green grass field running across the lower two thirds with mowing stripes, empty field',
};

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(JOBS);

for (const name of names) {
  const out = path.join(OUT, `${name}-side.png`);
  try { await fs.access(out); console.log(name, '已存在，跳过'); continue; } catch {}
  console.log(name, '生成中 …');
  try {
    execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'generate',
      '-p', `${JOBS[name]}, ${BASE}`, '-m', 'minimax-h3-image',
      '-W', '832', '-H', '1216', '-o', out], { cwd: AIGC, stdio: 'inherit' });
    console.log(name, '完成');
  } catch (e) { console.error(name, '失败', e.message.slice(0, 100)); }
}
console.log('侧视底图完成');
