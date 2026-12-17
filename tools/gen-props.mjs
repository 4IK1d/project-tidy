// 生成三张场景素材：侧栏立柱、马厩、玉米筐（绿幕，便于色键）
// 用法: node tools/gen-props.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const OUT = path.join(PROJ, 'assets/props');
await fs.mkdir(OUT, { recursive: true });

const JOBS = [
  {
    name: 'fence-post',
    w: 512, h: 1024,
    prompt: 'a single tall wooden fence post standing upright, front view, centered, with two short horizontal rail stubs sticking out on the left and right at the same height, warm brown wood with darker grain lines, thick dark outline all around, flat cartoon game asset, pure chroma green background (#00FF00), no shadow, no ground, no grass, no text',
  },
  {
    name: 'stable',
    w: 1024, h: 1024,
    prompt: 'a small wooden horse stable seen from the front, open front showing a dark interior, red-brown plank walls, dark roof with visible shingles, a hay bale and a wooden bucket beside the door, thick dark outline, flat cartoon game asset, pure chroma green background (#00FF00), no text, no animals inside',
  },
  {
    name: 'corn-basket',
    w: 1024, h: 1024,
    prompt: 'a woven wicker basket seen from the front, wide open top, warm golden-brown woven texture with visible weave pattern and a rolled rim, empty inside, thick dark outline, flat cartoon game asset, pure chroma green background (#00FF00), no corn, no shadow, no text',
  },
];

for (const job of JOBS) {
  console.log(`[${job.name}] 生成中 …`);
  execFileSync('node', [
    path.join(AIGC, 'bin/aigc.mjs'), 'generate',
    '-p', job.prompt, '-m', 'minimax-h3-image',
    '-W', String(job.w), '-H', String(job.h),
    '-o', path.join(OUT, `${job.name}.png`),
  ], { cwd: AIGC, stdio: 'inherit' });
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', path.join(OUT, `${job.name}.png`),
    '-vf', 'colorkey=0x00FF00:0.30:0.08,format=rgba', '-y', path.join(OUT, `${job.name}-alpha.png`)]);
  console.log(`[${job.name}] 完成`);
}
console.log('三张素材完成');
