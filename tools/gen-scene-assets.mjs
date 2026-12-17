// 按场景批量生成配套素材（绿幕出图 + 抠绿）。
// 用法: node tools/gen-scene-assets.mjs [场景key...]   不传则生成全部
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';

const BASE = 'flat cartoon game asset, thick dark outline, soft cel shading, clean solid shapes, pure chroma green background (#00FF00), single object centered, no text, no watermark';

// 每个场景一组：name → { size, prompt }
const SCENES = {
  farm: [
    { name: 'carport', w: 1024, h: 768, p: 'a wooden carport with a simple slanted roof supported by four posts, open sides, empty inside' },
    { name: 'hay-container', w: 1024, h: 768, p: 'a rectangular hay bale feeder made of wooden planks, open top, filled half with loose straw' },
    { name: 'scarecrow', w: 768, h: 1024, p: 'a friendly scarecrow on a wooden cross pole wearing a straw hat and patched shirt, arms out' },
  ],
  garage: [
    { name: 'sedan', w: 1024, h: 768, p: 'a small red compact sedan car, side view facing left' },
    { name: 'pickup', w: 1024, h: 768, p: 'a blue pickup truck with an empty open cargo bed, side view facing left' },
    { name: 'motorcycle', w: 1024, h: 768, p: 'a small vintage motorcycle, side view facing left' },
    { name: 'bicycle', w: 1024, h: 768, p: 'a simple city bicycle, side view facing left' },
    { name: 'oil-barrel', w: 768, h: 1024, p: 'a rusty metal oil barrel with two ribs, standing upright' },
    { name: 'tire-stack', w: 1024, h: 768, p: 'a stack of three car tires lying flat' },
    { name: 'toolbox', w: 1024, h: 768, p: 'an open red metal toolbox with a handle and a few wrenches sticking out' },
  ],
  pond: [
    { name: 'lily-pad', w: 1024, h: 768, p: 'a round green lily pad with a small pink water lily flower on one edge' },
    { name: 'reed', w: 512, h: 1024, p: 'a small clump of tall pond reeds with brown cattail heads' },
    { name: 'frog', w: 1024, h: 768, p: 'a small green cartoon frog sitting, side view facing left' },
    { name: 'fish', w: 1024, h: 768, p: 'a small orange cartoon fish, side view facing left' },
  ],
  home: [
    { name: 'pot', w: 1024, h: 768, p: 'a steel cooking pot with two handles and a lid' },
    { name: 'plate-stack', w: 1024, h: 768, p: 'a stack of three white ceramic plates seen from a slight angle' },
    { name: 'kettle', w: 768, h: 768, p: 'a metal stovetop kettle with a spout and handle' },
    { name: 'bread', w: 1024, h: 768, p: 'a rustic oval loaf of bread with scored top' },
    { name: 'broom', w: 512, h: 1024, p: 'a straw broom leaning upright with a wooden handle' },
    { name: 'chest', w: 1024, h: 768, p: 'a wooden storage chest with an open lid and metal clasps' },
  ],
  forest: [
    { name: 'leaf-pile', w: 1024, h: 768, p: 'a small pile of autumn leaves in orange and yellow' },
    { name: 'acorn', w: 512, h: 512, p: 'a single acorn with a textured cap' },
    { name: 'berry-basket', w: 1024, h: 768, p: 'a small wicker basket filled with red berries' },
    { name: 'bird-nest', w: 1024, h: 768, p: 'a small twig bird nest with three pale blue eggs inside' },
    { name: 'squirrel', w: 1024, h: 768, p: 'a small orange-brown cartoon squirrel standing on its hind legs, side view facing left' },
    { name: 'deer', w: 1024, h: 1024, p: 'a young spotted deer standing, side view facing left' },
  ],
};

const wanted = process.argv.slice(2);
const groups = wanted.length ? wanted : Object.keys(SCENES);

for (const group of groups) {
  const list = SCENES[group];
  if (!list) { console.warn('未知场景:', group); continue; }
  const outDir = path.join(PROJ, 'assets/props', group);
  await fs.mkdir(outDir, { recursive: true });
  for (const item of list) {
    const raw = path.join(outDir, item.name + '.png');
    try { await fs.access(raw); console.log(`[${group}/${item.name}] 已存在，跳过`); continue; } catch {}
    console.log(`[${group}/${item.name}] 生成中 …`);
    try {
      execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'generate',
        '-p', `${item.p}, ${BASE}`, '-m', 'minimax-h3-image',
        '-W', String(item.w), '-H', String(item.h), '-o', raw], { cwd: AIGC, stdio: 'inherit' });
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', raw,
        '-vf', 'colorkey=0x00FF00:0.30:0.08,format=rgba', '-y', raw.replace('.png', '-alpha.png')]);
      console.log(`[${group}/${item.name}] 完成`);
    } catch (e) {
      console.error(`[${group}/${item.name}] 失败: ${e.message.slice(0, 120)}`);
    }
  }
}
console.log('场景素材批次完成');
