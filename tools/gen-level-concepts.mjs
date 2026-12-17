// 按选定的实拍参考生成「关卡效果图」：9:16、俯视、盘碗分开摆放便于点击
// 用法: node tools/gen-level-concepts.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const OUT = path.join(PROJ, 'assets/scenes/levels');
const REFS = path.join(PROJ, '.tmp-refs');

await fs.mkdir(OUT, { recursive: true });

const COMMON = 'repaint this table as a vertical 9:16 top-down game scene: keep the same style of bowls and plates and the same kinds of dishes, arrange them so every container is fully visible with a small gap between neighbours instead of overlapping, cream or warm wood table surface filling the whole frame, flat cartoon style with thick dark outlines, warm light from the upper left, soft shadow under each container, no hands, no people, no chopsticks in use, no text, no watermark';

const JOBS = [
  { name: 'chinese-round-table', ref: path.join(REFS, 'feast/f2.jpg'), extra: 'about twenty round plates and bowls of Chinese home cooking arranged in concentric circles' },
  { name: 'hotpot-spread', ref: path.join(REFS, 'dense2/y0.jpg'), extra: 'a ring of twenty small plates of sliced meat, vegetables, mushrooms and meatballs surrounding a central hotpot' },
  { name: 'korean-small-dishes', ref: path.join(REFS, 'feast/f40.jpg'), extra: 'twenty small Korean side dishes in shallow bowls scattered evenly across a pale wooden table' },
  { name: 'indian-thali', ref: path.join(REFS, 'dense/x0.jpg'), extra: 'a dozen small steel bowls of curries and rice grouped around flatbreads on a dark wooden table' },
  { name: 'korean-bbq-topdown', ref: path.join(REFS, 'dense2/y12.jpg'), extra: 'a strict top-down view of a Korean barbecue table: a central round grill surrounded by plates of raw beef, lettuce leaves and small sauce dishes' },
];

for (const j of JOBS) {
  const out = path.join(OUT, `${j.name}.png`);
  try { await fs.access(out); console.log(j.name, '已存在，跳过'); continue; } catch {}
  console.log(j.name, '生成中 …');
  try {
    execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'edit',
      '-p', `${j.extra}, ${COMMON}`, '-r', j.ref, '-m', 'minimax-h3-image',
      '-W', '720', '-H', '1280', '-o', out], { cwd: AIGC, stdio: 'inherit' });
    console.log(j.name, '完成');
  } catch (e) { console.error(j.name, '失败', e.message.slice(0, 120)); }
}
console.log('关卡效果图完成');
