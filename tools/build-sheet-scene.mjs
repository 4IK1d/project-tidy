// 用「绿幕精灵图切件」+「木桌底图」做一个关卡场景
// 素材：.tmp-src4/items/*.png（155 件）；底图：.tmp-src4/bg-table.png
// 用法: node tools/build-sheet-scene.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const SRC = path.join(PROJ, '.tmp-src4');
const DEST = path.join(PROJ, 'assets/scenes/sheet-scene');

await fs.mkdir(path.join(DEST, 'items'), { recursive: true });

const meta = JSON.parse(await fs.readFile(path.join(SRC, 'items/items.json'), 'utf8'));
const items = meta.items;
const W = meta.W, H = meta.H;

// 拷件 + 侧写尺寸
const size = async (f) => { const b = await fs.readFile(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(32 - 16) }; };
const sizes = {};
for (const it of items) {
  await fs.copyFile(path.join(SRC, 'items', it.name), path.join(DEST, 'items', it.name));
  const b = await fs.readFile(path.join(DEST, 'items', it.name));
  sizes[it.name] = { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
await fs.writeFile(path.join(DEST, 'bg-v2.png'), await fs.readFile(path.join(SRC, 'bg-table.png')));

// 按图集的行序切成 7 个「族」（精灵图本身就是按类别分行排的）
const FAMILIES = [
  { id: 'f1', label: '面包', box: '面包篮' },
  { id: 'f2', label: '糕点', box: '点心盘' },
  { id: 'f3', label: '餐具', box: '餐具架' },
  { id: 'f4', label: '熟食', box: '餐盘' },
  { id: 'f5', label: '水果', box: '果盘' },
  { id: 'f6', label: '饮品', box: '饮品柜' },
  { id: 'f7', label: '罐装', box: '调料架' },
];

const per = Math.ceil(items.length / FAMILIES.length);
const types = FAMILIES.map((fam, fi) => {
  const slice = items.slice(fi * per, (fi + 1) * per);
  return {
    id: fam.id,
    label: fam.label,
    boxLabel: fam.box,
    pen: 'basket',
    variants: slice.map((it, vi) => {
      const s = sizes[it.name];
      const k = 66 / Math.max(s.w, s.h);            // 归一：最长边 66 单位
      const sw = Math.max(10, Math.round(s.w * k));
      const sh = Math.max(10, Math.round(s.h * k));
      return {
        id: `${fam.id}-${vi}`,
        label: `${fam.label}${vi + 1}`,
        color: '#d8a05a', ink: '#8f6c3c',
        sprite: `assets/scenes/sheet-scene/items/${it.name}`,
        spriteW: sw, spriteH: sh,
        plate: null,
        parts: [{ x: 0, y: 0, w: Math.round(sw * 0.9), h: Math.round(sh * 0.85), rot: 0, rad: 8 }],
      };
    }),
  };
});

// 摆位：按参考图的「区域」生成（左上花、上中甜点盘、左中面包篮、右侧饮品、左下果板、中央煎锅、底部餐具）
// 网格 + 抖动：像参考图那样把整张桌子铺满，但位置不完全对齐
const slots = [];
const COLS = 7, ROWS = 9;
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const jx = (((r * 31 + c * 17) % 11) - 5) * 0.006;
    const jy = (((r * 13 + c * 29) % 11) - 5) * 0.005;
    slots.push({
      nx: +((c + 0.5) / COLS + jx).toFixed(3),
      ny: +((r + 0.5) / ROWS + jy).toFixed(3),
      d: 0.115 + ((r * 7 + c * 5) % 4) * 0.012,
    });
  }
}

const pack = {
  version: 1,
  name: '早餐桌（精灵图版）',
  theme: {
    scene: 'farm',
    bg: 'assets/scenes/sheet-scene/bg-v2.png',
    bgCrop: 0,
    fence: false,
    shadow: false,
    zByBase: true,
    roomNames: ['早餐桌'],
    paper: '#f6ecd8', ink: '#4a3a28', subInk: '#6b5a45', tray: '#f0e2c8',
    boxFace: '#fbf7e4', boxDone: '#e6f3d2', boxEdge: '#8a6a3f', boxDoneEdge: '#5aa86a',
    floorTop: '#f2e3c8', floorBottom: '#e3cfa9', plankLine: 'rgba(140,110,70,.10)',
  },
  decor: [],
  layout: { mode: 'slots', slots },
  types,
};

await fs.writeFile(path.join(PROJ, 'proto/scenes/sheet-scene.json'), JSON.stringify(pack, null, 2));
console.log(`精灵图场景: ${types.length} 类 / ${types.reduce((s, t) => s + t.variants.length, 0)} 款 / ${slots.length} 摆位`);
