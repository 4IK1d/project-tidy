// 生成 3 张「美食场景」完整图（只出图，不拆素材）
// 用法: node tools/gen-food-scenes.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const OUT = path.join(PROJ, 'assets/scenes/food');
await fs.mkdir(OUT, { recursive: true });

const COMMON = 'single coherent illustration, vertical composition, warm inviting light from the upper left, soft contact shadows under every object, objects resting naturally on the surface and overlapping each other correctly with the nearer object in front, flat cartoon style with thick dark outlines, rich warm colors, highly detailed prop arrangement, no text, no watermark, no people';

const SCENES = [
  {
    name: 'bakery-window',
    p: 'a bakery shop window seen from the street at a slight angle: a glass display case filled with layered cakes, cupcakes with swirl frosting, croissants, baguettes in a basket, macarons on a tiered stand, a small chalkboard price sign, warm wooden shelves behind, crumbs and a paper bag on the counter',
  },
  {
    name: 'french-table',
    p: 'a French bistro dining table seen from 30 degrees above: white linen tablecloth, a baguette in a basket, a plate of steak frites, a bowl of onion soup with melted cheese, a glass of red wine, a carafe of water, small butter dish, folded napkin, silver cutlery on both sides, a candle in a brass holder',
  },
  {
    name: 'medieval-table',
    p: 'a medieval tavern wooden table seen from 30 degrees above: rough dark oak planks, a wooden trencher with roast chicken, a round cheese wheel, a loaf of black bread, a clay jug of ale, wooden tankards, a bunch of grapes, a knife with a bone handle, a candle in an iron holder, scattered crumbs and a linen cloth',
  },
];

for (const s of SCENES) {
  const out = path.join(OUT, `${s.name}.png`);
  try { await fs.access(out); console.log(s.name, '已存在，跳过'); continue; } catch {}
  console.log(s.name, '生成中 …');
  try {
    execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'generate',
      '-p', `${s.p}, ${COMMON}`, '-m', 'minimax-h3-image',
      '-W', '832', '-H', '1216', '-o', out], { cwd: AIGC, stdio: 'inherit' });
    console.log(s.name, '完成');
  } catch (e) { console.error(s.name, '失败', e.message.slice(0, 120)); }
}
console.log('美食场景完成');
