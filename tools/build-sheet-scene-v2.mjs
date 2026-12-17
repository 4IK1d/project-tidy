// 用「精灵图切件 + 真实厘米尺寸」重建早餐桌场景
// 尺寸来源：对照参考图（656×1164）逐件估算真实尺寸，再按 4.2 单位/厘米换算
// 用法: node tools/build-sheet-scene-v2.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const SRC = path.join(PROJ, '.tmp-src4/items');
const DEST = path.join(PROJ, 'assets/scenes/sheet-scene');

const UNIT_PER_CM = 6.4;   // 比场景基准 4.2 放大 1.5 倍，物件占屏更大

// 编号 → [中文名, 真实厘米（最长边）]
const ITEMS = {
  4: ['牛角包', 12], 5: ['牛角包', 12], 8: ['吐司整条', 26], 9: ['圆面包', 14],
  11: ['肉桂卷', 12], 17: ['面包条', 18], 146: ['法棍', 40],
  6: ['贝果', 11], 7: ['甜甜圈', 10], 16: ['粉甜甜圈', 10], 13: ['蓝莓塔', 10],
  14: ['草莓塔', 10], 15: ['巧克力蛋糕', 12], 20: ['蛋挞', 10], 21: ['草莓蛋糕片', 14],
  23: ['华夫饼', 12], 24: ['松饼塔', 14],
  74: ['草莓', 4], 75: ['蓝莓碗', 12], 76: ['树莓碗', 12], 78: ['香蕉', 20],
  80: ['番茄串', 10], 84: ['橙子', 8], 86: ['青苹果', 8], 87: ['红苹果', 8],
  88: ['葡萄串', 14], 89: ['西瓜片', 20], 92: ['梨', 9],
  64: ['牛奶盒', 10], 65: ['牛奶瓶', 9], 97: ['橙汁壶', 22], 99: ['牛奶壶', 18],
  103: ['咖啡杯', 9], 105: ['茶杯', 9], 108: ['果汁杯', 9], 102: ['咖啡壶', 16],
  114: ['果酱罐', 8], 116: ['蜂蜜罐', 8], 118: ['盐瓶', 5], 119: ['胡椒瓶', 5],
  121: ['橄榄油瓶', 20], 123: ['番茄酱瓶', 16], 127: ['坚果罐', 10],
  42: ['煎蛋', 12], 44: ['培根', 18], 45: ['香肠', 16], 53: ['汤碗', 16],
  54: ['酸奶碗', 16], 68: ['焦糖布丁', 10],
  32: ['白盘', 26], 38: ['白碗', 16], 70: ['黄油碟', 12], 138: ['叉子', 20],
  139: ['勺子', 18], 143: ['餐巾', 20],
};

const FAMILY = {
  bread: ['面包', '面包篮', [4, 5, 8, 9, 11, 17, 146]],
  pastry: ['糕点', '点心盘', [6, 7, 16, 13, 14, 15, 20, 21, 23, 24]],
  fruit: ['水果', '果盘', [74, 75, 76, 78, 80, 84, 86, 87, 88, 89, 92]],
  drink: ['饮品', '饮品柜', [64, 65, 97, 99, 102, 103, 105, 108]],
  jar: ['罐酱', '调料架', [114, 116, 118, 119, 121, 123, 127]],
  hot: ['热食', '餐盘', [42, 44, 45, 53, 54, 68]],
  ware: ['餐具', '餐具架', [32, 38, 70, 138, 139, 143]],
};

const pngSize = async (f) => {
  const b = await fs.readFile(f);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

const types = [];
for (const [famId, [label, boxLabel, ids]] of Object.entries(FAMILY)) {
  const variants = [];
  for (const id of ids) {
    const name = `item-${String(id).padStart(3, '0')}.png`;
    const file = path.join(DEST, 'items', name);
    let size;
    try { size = await pngSize(file); } catch { continue; }
    const [cn, cm] = ITEMS[id];
    const target = cm * UNIT_PER_CM;
    const k = target / Math.max(size.w, size.h);
    const sw = Math.max(8, Math.round(size.w * k));
    const sh = Math.max(8, Math.round(size.h * k));
    variants.push({
      id: `${famId}-${id}`, label: cn,
      color: '#d8a05a', ink: '#8f6c3c',
      sprite: `assets/scenes/sheet-scene/items/${name}`,
      spriteW: sw, spriteH: sh, plate: null,
      parts: [{ x: 0, y: 0, w: Math.round(sw * 0.9), h: Math.round(sh * 0.85), rot: 0, rad: 8 }],
    });
  }
  types.push({ id: famId, label, boxLabel, pen: 'basket', variants });
}

// 摆位：网格 + 抖动（7 列 × 8 行）
const slots = [];
const COLS = 6, ROWS = 8;
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    slots.push({
      nx: +((c + 0.5) / COLS + (((r * 31 + c * 17) % 9) - 4) * 0.007).toFixed(3),
      ny: +((r + 0.5) / ROWS + (((r * 13 + c * 29) % 9) - 4) * 0.006).toFixed(3),
      d: 0.13,
    });
  }
}

const pack = {
  version: 1,
  name: '早餐桌（实测尺寸版）',
  theme: {
    scene: 'farm',
    bg: 'assets/scenes/sheet-scene/bg-v2.png',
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
  layout: { mode: 'slots', slots },
  types,
};

await fs.writeFile(path.join(PROJ, 'proto/scenes/sheet-scene-v2.json'), JSON.stringify(pack, null, 2));
const nv = types.reduce((s, t) => s + t.variants.length, 0);
console.log(`实测尺寸场景: ${types.length} 类 / ${nv} 款 / ${slots.length} 摆位`);
for (const t of types) console.log(`  ${t.label}: ${t.variants.map(v => `${v.label}(${v.spriteW}x${v.spriteH})`).join(' ')}`);
