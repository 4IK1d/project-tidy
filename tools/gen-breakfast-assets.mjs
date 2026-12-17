// 生成早餐桌需要的食物素材 + 空盘（盘托）
// 用法: node tools/gen-breakfast-assets.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const OUT = path.join(PROJ, 'assets/props/breakfast');
await fs.mkdir(OUT, { recursive: true });

const BASE = 'top-down view looking straight down, flat cartoon style, thick dark brown outline, warm flat colors, single object centered and filling 75 percent of the frame, NO cast shadow, NO ground, pure chroma green background (#00FF00), no text, no watermark';

const ITEMS = [
  { name: 'plate-empty', p: 'a clean empty round white ceramic dinner plate with a thin rim, seen from directly above' },
  { name: 'croissant', p: 'two golden butter croissants with flaky layers, one slightly overlapping the other, seen from directly above' },
  { name: 'cookies', p: 'six round chocolate chip cookies arranged in a loose circle, seen from directly above' },
  { name: 'tart', p: 'three small fruit tarts with blueberry and apricot filling and a lattice top, seen from directly above' },
  { name: 'pie', p: 'a rustic round lattice-top cherry pie with golden crust, seen from directly above' },
  { name: 'peanuts', p: 'a small white bowl filled with roasted peanuts, seen from directly above' },
  { name: 'olives', p: 'a small grey bowl filled with green olives, seen from directly above' },
  { name: 'cherry-tomatoes', p: 'a small white bowl filled with bright red cherry tomatoes, seen from directly above' },
  { name: 'blueberries', p: 'a small white bowl filled with dark blueberries, seen from directly above' },
  { name: 'sauce-dish', p: 'a tiny white ceramic sauce dish filled with dark chocolate sauce, seen from directly above' },
  { name: 'butter-dish', p: 'a tiny white ceramic dish with a block of yellow butter, seen from directly above' },
  { name: 'mochi-tray', p: 'a small square white tray holding six round white rice cakes, seen from directly above' },
];

for (const it of ITEMS) {
  const out = path.join(OUT, `${it.name}.png`);
  try { await fs.access(out); console.log(it.name, '已存在，跳过'); continue; } catch {}
  console.log(it.name, '生成中 …');
  try {
    execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'generate',
      '-p', `${it.p}, ${BASE}`, '-m', 'minimax-h3-image',
      '-W', '1024', '-H', '1024', '-o', out], { cwd: AIGC, stdio: 'inherit' });
    console.log(it.name, '完成');
  } catch (e) { console.error(it.name, '失败', e.message.slice(0, 120)); }
}
console.log('早餐素材批次完成');
