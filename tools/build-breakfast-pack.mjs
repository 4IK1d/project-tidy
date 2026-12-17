// 生成「早餐桌」场景包：用空木桌底图 + 手工标注的 24 个摆位 + 现有餐桌素材
// 用法: node tools/build-breakfast-pack.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const TABLE = path.join(PROJ, 'assets/props/table');

// 手工标注的摆位（来自参考效果图 736×1280 上的盘子中心与直径）
// nx/ny 为归一化中心坐标，d 为归一化直径（相对图宽）
const SLOTS = [
  { nx: 0.557, ny: 0.082, d: 0.245 },
  { nx: 0.251, ny: 0.148, d: 0.258 },
  { nx: 0.856, ny: 0.176, d: 0.122 },
  { nx: 0.686, ny: 0.211, d: 0.109 },
  { nx: 0.543, ny: 0.250, d: 0.204 },
  { nx: 0.842, ny: 0.305, d: 0.285 },
  { nx: 0.333, ny: 0.309, d: 0.109 },
  { nx: 0.448, ny: 0.281, d: 0.149 },
  { nx: 0.129, ny: 0.355, d: 0.258 },
  { nx: 0.448, ny: 0.375, d: 0.245 },
  { nx: 0.639, ny: 0.426, d: 0.109 },
  { nx: 0.754, ny: 0.488, d: 0.190 },
  { nx: 0.265, ny: 0.477, d: 0.122 },
  { nx: 0.190, ny: 0.469, d: 0.136 },
  { nx: 0.143, ny: 0.547, d: 0.163 },
  { nx: 0.394, ny: 0.547, d: 0.177 },
  { nx: 0.543, ny: 0.570, d: 0.109 },
  { nx: 0.245, ny: 0.617, d: 0.177 },
  { nx: 0.448, ny: 0.656, d: 0.190 },
  { nx: 0.741, ny: 0.617, d: 0.272 },
  { nx: 0.591, ny: 0.742, d: 0.149 },
  { nx: 0.285, ny: 0.789, d: 0.272 },
  { nx: 0.618, ny: 0.875, d: 0.204 },
  { nx: 0.842, ny: 0.813, d: 0.231 },
];

// 可用的餐桌素材（已按真实厘米定尺寸）
const ITEMS = {
  'bread-loaf': { label: '面包', box: '面包篮', cm: 26 },
  cake: { label: '蛋糕', box: '蛋糕架', cm: 24 },
  teapot: { label: '茶壶', box: '茶壶架', cm: 20 },
  kettle: { label: '水壶', box: '水壶架', cm: 20 },
  cup: { label: '茶杯', box: '杯架', cm: 9 },
  cutlery: { label: '刀叉', box: '餐具盒', cm: 22 },
  'fruit-bowl': { label: '果盘', box: '果盘架', cm: 28 },
  napkin: { label: '餐巾', box: '餐巾筐', cm: 20 },
  'jam-jar': { label: '果酱罐', box: '果酱架', cm: 9 },
  'plate-stack': { label: '盘子', box: '碗柜', cm: 26 },
  pot: { label: '汤锅', box: '锅架', cm: 24 },
  candle: { label: '蜡烛', box: '烛台', cm: 18 },
  tablecloth: { label: '桌布', box: '布草柜', cm: 45 },
};

const pngSize = async (f) => {
  const b = await fs.readFile(f);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

const UNIT_PER_CM = 4.2;
const types = [];
for (const [name, meta] of Object.entries(ITEMS)) {
  const file = path.join(TABLE, `${name}-alpha.png`);
  try { await fs.access(file); } catch { continue; }
  const { w, h } = await pngSize(file);
  const scale = (meta.cm * UNIT_PER_CM) / Math.max(w, h);
  const sw = Math.round(w * scale), sh = Math.round(h * scale);
  types.push({
    id: name,
    label: meta.label,
    boxLabel: meta.box,
    pen: 'basket',
    variants: [{
      id: name, label: meta.label,
      color: '#c9a06b', ink: '#8f6c3c',
      sprite: `assets/props/table/${name}-alpha.png`,
      spriteW: sw, spriteH: sh,
      parts: [{ x: 0, y: 0, w: Math.round(sw * 0.9), h: Math.round(sh * 0.85), rot: 0, rad: 8 }],
    }],
  });
}

const pack = {
  version: 1,
  name: '早餐桌',
  theme: {
    scene: 'farm',
    bg: 'assets/scenes/levels/_bg-wood.png',
    bgCrop: 0,
    fence: false,
    shadow: false,
    zByBase: true,
    roomNames: ['早餐桌'],
    paper: '#f6ecd8', ink: '#4a3a28', subInk: '#6b5a45', tray: '#f0e2c8',
    boxFace: '#fbf7e4', boxDone: '#e6f3d2', boxEdge: '#8a6a3f', boxDoneEdge: '#5aa86a',
    floorTop: '#e8d3ae', floorBottom: '#d8bd93', plankLine: 'rgba(120,90,50,.12)',
  },
  decor: [],
  layout: { mode: 'slots', slots: SLOTS },
  types,
};

const out = path.join(PROJ, 'proto/scenes/breakfast.json');
await fs.writeFile(out, JSON.stringify(pack, null, 2));
console.log(`早餐桌: ${types.length} 类，${SLOTS.length} 个摆位 → proto/scenes/breakfast.json`);
