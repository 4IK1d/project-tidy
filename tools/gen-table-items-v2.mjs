// 用统一模板重生成餐桌物件：同一相机角度、同一构图、无自带阴影
// 用法: node tools/gen-table-items-v2.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const OUT = path.join(PROJ, 'assets/props/table-v2');
await fs.mkdir(OUT, { recursive: true });

// 统一模板：30° 俯视、居中、占画面 70%、无阴影（阴影由渲染层画）
const TEMPLATE = (subject) =>
  `${subject}, resting on a horizontal plane, camera 30 degrees above the surface looking down so the object is slightly foreshortened, ` +
  `single object centered and filling about 70 percent of the frame, flat cartoon style, thick dark outline, soft cel shading, warm colors, ` +
  `NO cast shadow, NO drop shadow, NO ground, no text, no watermark, pure chroma green background (#00FF00)`;

const ITEMS = {
  'plate-stack': { cm: 26, s: 'a stack of three white ceramic dinner plates' },
  'bread-loaf': { cm: 26, s: 'a rustic round sourdough bread loaf with a cross scored on top' },
  cake: { cm: 24, s: 'a round frosted layer cake with one slice cut out, pink cream and a cherry on top' },
  teapot: { cm: 20, s: 'a ceramic teapot with a curved spout, a lid and a side handle, cream with a blue rim' },
  kettle: { cm: 20, s: 'a metal stovetop kettle with a spout and an arched handle' },
  cup: { cm: 9, s: 'a small ceramic teacup with a handle, cream with a blue rim' },
  cutlery: { cm: 22, s: 'a silver table fork and a silver knife lying side by side' },
  'fruit-bowl': { cm: 28, s: 'a shallow wooden bowl filled with an apple, a pear and a bunch of grapes' },
  tablecloth: { cm: 45, s: 'a folded checkered tablecloth in red and white squares' },
  napkin: { cm: 20, s: 'a folded cloth napkin with a simple fabric band' },
  candle: { cm: 18, s: 'a short beeswax candle in a small brass holder with a tiny flame' },
  'jam-jar': { cm: 9, s: 'a small glass jam jar with a red checkered lid and a paper label' },
  pot: { cm: 24, s: 'a steel cooking pot with two handles and a lid' },
};

for (const [name, def] of Object.entries(ITEMS)) {
  const out = path.join(OUT, `${name}.png`);
  try { await fs.access(out); console.log(name, '已存在，跳过'); continue; } catch {}
  console.log(name, '生成中 …');
  try {
    execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'generate',
      '-p', TEMPLATE(def.s), '-m', 'minimax-h3-image', '-W', '1024', '-H', '1024', '-o', out],
      { cwd: AIGC, stdio: 'inherit' });
    console.log(name, '完成');
  } catch (e) { console.error(name, '失败', e.message.slice(0, 120)); }
}
console.log('统一模板批次完成');
