// 用「已完成拆件」的素材包生成场景：26 个元素 + 干净桌面 + 精确摆位
// 源：D:/Projs/aigc-work/aigc-pack/outputs/element_decompose_food_final
// 用法: node tools/build-fruit-scene.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const SRC = 'D:/Projs/aigc-work/aigc-pack/outputs/element_decompose_food_final';
const DEST = path.join(PROJ, 'assets/scenes/food-decompose');

await fs.mkdir(path.join(DEST, 'elements'), { recursive: true });

const manifest = JSON.parse(await fs.readFile(path.join(SRC, 'manifest.json'), 'utf8'));
const canvasW = manifest.canvas.w, canvasH = manifest.canvas.h;

// 拷素材
await fs.copyFile(path.join(SRC, 'background_clean.png'), path.join(DEST, 'bg.png'));
for (const a of manifest.assets) {
  await fs.copyFile(path.join(SRC, a.file), path.join(DEST, 'elements', `element_${String(a.id).padStart(2, '0')}.png`));
}

// 游戏内尺寸：以画布宽 370 单位为准，等比换算
const UNIT_W = 370;
const k = UNIT_W / canvasW;

const types = manifest.assets.map(a => {
  const sw = Math.max(8, Math.round(a.size.w * k));
  const sh = Math.max(8, Math.round(a.size.h * k));
  return {
    id: `e${String(a.id).padStart(2, '0')}`,
    label: `点心${a.id}`,
    boxLabel: `点心${a.id}筐`,
    pen: 'basket',
    variants: [{
      id: `e${String(a.id).padStart(2, '0')}`,
      label: `点心${a.id}`,
      color: '#d8a05a', ink: '#8f6c3c',
      sprite: `assets/scenes/food-decompose/elements/element_${String(a.id).padStart(2, '0')}.png`,
      spriteW: sw, spriteH: sh,
      parts: [{ x: 0, y: 0, w: Math.round(sw * 0.9), h: Math.round(sh * 0.85), rot: 0, rad: 8 }],
    }],
  };
});

// 摆位：直接用 manifest 的 pivot（归一化）
const slots = manifest.assets.map(a => ({
  nx: +(a.pivot[0] / canvasW).toFixed(4),
  ny: +(a.pivot[1] / canvasH).toFixed(4),
  d: +((a.size.w / canvasW)).toFixed(4),
}));

const pack = {
  version: 1,
  name: '点心桌（拆件版）',
  theme: {
    scene: 'farm',
    bg: 'assets/scenes/food-decompose/bg.png',
    bgCrop: 0,
    fence: false,
    shadow: false,
    zByBase: true,
    roomNames: ['点心桌'],
    paper: '#f6ecd8', ink: '#4a3a28', subInk: '#6b5a45', tray: '#f0e2c8',
    boxFace: '#fbf7e4', boxDone: '#e6f3d2', boxEdge: '#8a6a3f', boxDoneEdge: '#5aa86a',
    floorTop: '#f2e3c8', floorBottom: '#e3cfa9', plankLine: 'rgba(140,110,70,.10)',
  },
  decor: [],
  layout: { mode: 'slots', slots },
  types,
};

await fs.writeFile(path.join(PROJ, 'proto/scenes/food-decompose.json'), JSON.stringify(pack, null, 2));
console.log(`拆件场景: ${types.length} 个元素，${slots.length} 个摆位 → proto/scenes/food-decompose.json`);
