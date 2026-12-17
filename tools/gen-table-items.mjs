// 生成「餐桌」专用的新物件（绿幕），并按真实尺寸记录
// 用法: node tools/gen-table-items.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const OUT = path.join(PROJ, 'assets/props/table');
await fs.mkdir(OUT, { recursive: true });

const BASE = 'flat cartoon game asset, thick dark outline, soft cel shading, warm colors, single object centered, pure chroma green background (#00FF00), no text, no watermark, no shadow on the background';

// cm = 真实世界的典型尺寸（用于游戏内的相对大小）
const ITEMS = [
  { name: 'cake', cm: 24, p: 'a round frosted layer cake with a slice cut out, pink cream and a cherry on top, on a small cake stand' },
  { name: 'teapot', cm: 20, p: 'a ceramic teapot with a curved spout, a lid and a side handle, warm cream color with a blue rim' },
  { name: 'cup', cm: 9, p: 'a small ceramic teacup with a handle, warm cream color with a blue rim, seen from a slight angle' },
  { name: 'cutlery', cm: 22, p: 'a knife and a fork laid side by side, silver metal with simple handles' },
  { name: 'fruit-bowl', cm: 28, p: 'a shallow wooden fruit bowl filled with an apple, a pear and a bunch of grapes' },
  { name: 'tablecloth', cm: 90, p: 'a folded checkered tablecloth, red and white squares, neatly folded into a rectangle' },
  { name: 'napkin', cm: 20, p: 'a folded cloth napkin with a simple fabric band around it' },
  { name: 'candle', cm: 18, p: 'a short beeswax candle in a small brass holder with a tiny flame' },
  { name: 'bread-loaf', cm: 26, p: 'a rustic round sourdough loaf with a cross scored on top, golden brown crust, no slice cut' },
  { name: 'jam-jar', cm: 9, p: 'a small glass jam jar with a red checkered lid and a paper label' },
];

for (const it of ITEMS) {
  const out = path.join(OUT, `${it.name}.png`);
  try { await fs.access(out); console.log(it.name, '已存在，跳过'); continue; } catch {}
  console.log(it.name, `(${it.cm}cm) 生成中 …`);
  try {
    execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'generate',
      '-p', `${it.p}, ${BASE}`, '-m', 'minimax-h3-image',
      '-W', '1024', '-H', '1024', '-o', out], { cwd: AIGC, stdio: 'inherit' });
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', out,
      '-vf', 'colorkey=0x00FF00:0.30:0.08,format=rgba', '-y', out.replace('.png', '-alpha.png')]);
    console.log(it.name, '完成');
  } catch (e) { console.error(it.name, '失败', e.message.slice(0, 100)); }
}
console.log('餐桌物件批次完成');
