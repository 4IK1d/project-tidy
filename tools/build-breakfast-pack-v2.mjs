// 重新生成「早餐桌」场景包：新食物素材 + 盘托 + 均匀 24 槽位
// 用法: node tools/build-breakfast-pack-v2.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const DIR = path.join(PROJ, 'assets/props/breakfast');

// 24 个槽位：上中下各 8 个，三档直径（大 0.20 / 中 0.145 / 小 0.10）
const SLOTS = [];
const rows = [
  { y: 0.10, xs: [0.16, 0.38, 0.62, 0.84] },
  { y: 0.22, xs: [0.27, 0.50, 0.73] },
  { y: 0.34, xs: [0.13, 0.36, 0.60, 0.85] },
  { y: 0.46, xs: [0.25, 0.50, 0.75] },
  { y: 0.58, xs: [0.14, 0.38, 0.62, 0.86] },
  { y: 0.70, xs: [0.26, 0.50, 0.74] },
  { y: 0.82, xs: [0.16, 0.38, 0.62, 0.84] },
];
let n = 0;
for (const r of rows) {
  for (const x of r.xs) {
    const d = (n % 3 === 0) ? 0.20 : (n % 3 === 1 ? 0.145 : 0.10);
    SLOTS.push({ nx: +x.toFixed(3), ny: +r.y.toFixed(3), d });
    n++;
  }
}

// 物品定义：厘米尺寸 + 是否放盘上
const ITEMS = [
  { name: 'croissant', label: '可颂', box: '面包篮', cm: 14, plate: true },
  { name: 'cookies', label: '饼干', box: '饼干罐', cm: 20, plate: true },
  { name: 'tart', label: '水果挞', box: '挞盘', cm: 18, plate: true },
  { name: 'pie', label: '樱桃派', box: '派盘', cm: 24, plate: true },
  { name: 'mochi-tray', label: '麻薯', box: '点心盒', cm: 18, plate: false },
  { name: 'peanuts', label: '花生', box: '坚果碗', cm: 12, plate: false },
  { name: 'olives', label: '橄榄', box: '小菜碗', cm: 12, plate: false },
  { name: 'cherry-tomatoes', label: '圣女果', box: '小菜碗', cm: 12, plate: false },
  { name: 'blueberries', label: '蓝莓', box: '果碗', cm: 11, plate: false },
  { name: 'sauce-dish', label: '巧克力酱', box: '酱料碟', cm: 8, plate: false },
  { name: 'butter-dish', label: '黄油', box: '黄油碟', cm: 8, plate: false },
];

const pngSize = async (f) => {
  const b = await fs.readFile(f);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

const UNIT_PER_CM = 4.2;
const types = [];
for (const it of ITEMS) {
  const file = path.join(DIR, `${it.name}-alpha.png`);
  try { await fs.access(file); } catch { console.warn('缺素材:', it.name); continue; }
  const { w, h } = await pngSize(file);
  const scale = (it.cm * UNIT_PER_CM) / Math.max(w, h);
  const sw = Math.round(w * scale), sh = Math.round(h * scale);
  types.push({
    id: it.name,
    label: it.label,
    boxLabel: it.box,
    pen: 'basket',
    variants: [{
      id: it.name, label: it.label,
      color: '#d8a05a', ink: '#8f6c3c',
      sprite: `assets/props/breakfast/${it.name}-alpha.png`,
      spriteW: sw, spriteH: sh,
      plate: it.plate ? 'assets/props/breakfast/plate-empty-alpha.png' : null,
      parts: [{ x: 0, y: 0, w: Math.round(sw * 0.9), h: Math.round(sh * 0.85), rot: 0, rad: 8 }],
    }],
  });
}

const pack = {
  version: 1,
  name: '早餐桌',
  theme: {
    scene: 'farm',
    bg: 'assets/scenes/levels/_bg-wood-v2.png',
    bgCrop: 0,
    fence: false,
    shadow: true,
    zByBase: true,
    roomNames: ['早餐桌'],
    paper: '#f6ecd8', ink: '#4a3a28', subInk: '#6b5a45', tray: '#f0e2c8',
    boxFace: '#fbf7e4', boxDone: '#e6f3d2', boxEdge: '#8a6a3f', boxDoneEdge: '#5aa86a',
    floorTop: '#f2e3c8', floorBottom: '#e3cfa9', plankLine: 'rgba(140,110,70,.10)',
  },
  decor: [],
  layout: { mode: 'slots', slots: SLOTS },
  types,
};

await fs.writeFile(path.join(PROJ, 'proto/scenes/breakfast.json'), JSON.stringify(pack, null, 2));
console.log(`早餐桌 v2: ${types.length} 类，${SLOTS.length} 个槽位`);
