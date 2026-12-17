// 生成农场素材包：每个物种独立成类，箱位用「圈/棚/窝」命名
// 用法: node tools/build-farm-pack.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const FARM = path.join(PROJ, 'assets/farm');

const sliced = JSON.parse(await fs.readFile(path.join(FARM, 'sliced.json'), 'utf8'));
const mapping = JSON.parse(await fs.readFile(path.join(FARM, 'mapping.json'), 'utf8'));
// 换色暂时关闭：设 USE_RECOLOR = true 即可恢复换色款
const USE_RECOLOR = false;
let recolor = [];
if (USE_RECOLOR) {
  try { recolor = JSON.parse(await fs.readFile(path.join(FARM, 'recolor.json'), 'utf8')); } catch {}
}

const SKIP = new Set(['17', '18']);   // 带生成器水印，暂不使用

// 每个物种 = 一个类别；boxLabel 就是它对应的圈/棚/窝
const SPECIES = {
  cow:     { label: '奶牛', boxLabel: '牛圈',   pen: 'pen', color: '#c8a06b', ink: '#8f6c3c' },
  horse:   { label: '马',   boxLabel: '马厩',   pen: 'shed', color: '#a9764a', ink: '#77502f' },
  goat:    { label: '山羊', boxLabel: '山羊圈', pen: 'pen', color: '#cfc4b4', ink: '#94897a' },
  sheep:   { label: '绵羊', boxLabel: '羊圈',   pen: 'pen', color: '#efe3cf', ink: '#a8967c' },
  pig:     { label: '猪',   boxLabel: '猪圈',   pen: 'pen', color: '#f0a8b2', ink: '#b5707a' },
  donkey:  { label: '驴',   boxLabel: '驴棚',   pen: 'shed', color: '#9c9a97', ink: '#6e6c69' },
  goose:   { label: '白鹅', boxLabel: '鹅棚',   pen: 'pen', color: '#f2eee4', ink: '#b3ac9c' },
  chicken: { label: '鸡', boxLabel: '鸡笼', pen: 'chicken', color: '#d9a35e', ink: '#a3763c' },

  duck:    { label: '白鸭', boxLabel: '鸭棚',   pen: 'pen', color: '#f0ece2', ink: '#b2a998' },

  rabbit:  { label: '兔',   boxLabel: '兔窝',   pen: 'pen', color: '#efe9df', ink: '#b0a696' },
  dog:     { label: '狗',   boxLabel: '狗窝',   pen: 'shed', color: '#c08a5a', ink: '#8c6038' },
  cat:     { label: '猫',   boxLabel: '猫窝',   pen: 'shed', color: '#d9a35e', ink: '#a3763c' },
  truck:   { label: '卡车', boxLabel: '车库',   pen: 'shed', color: '#d15a4a', ink: '#8f3a2e' },
  tractor: { label: '拖拉机', boxLabel: '农机棚', pen: 'shed', color: '#3f7fc4', ink: '#2a5c93' },
  corn:    { label: '玉米', boxLabel: '玉米筐', pen: 'basket', color: '#e8c14a', ink: '#a8892a' },
  carrot:  { label: '胡萝卜', boxLabel: '胡萝卜筐', pen: 'basket', color: '#e08a4c', ink: '#a85f2c' },
  pumpkin: { label: '南瓜', boxLabel: '南瓜筐', pen: 'basket', color: '#e8973c', ink: '#a8641c' },
  wheat:   { label: '麦穗', boxLabel: '麦穗筐', pen: 'basket', color: '#dfc15a', ink: '#a08a28' },
  poop:    { label: '便便', boxLabel: '粑粑筐', pen: 'basket', color: '#8a5a30', ink: '#5a3a1c' },
  mushroom:{ label: '蘑菇', boxLabel: '蘑菇筐', pen: 'basket', color: '#d15a4a', ink: '#8f3a2e' },
  rock:    { label: '石头', boxLabel: '石堆',   pen: 'basket', color: '#9aa3ad', ink: '#6c757f' },
};

const KEY_TO_SPECIES = {
  '01': 'truck', '02': 'cow', '03': 'horse', '04': 'tractor', '05': 'goat',
  '06': 'goose', '07': 'sheep', '08': 'pig', '09': 'donkey', '10': 'chicken',
  '11': 'chicken', '12': 'duck', '13': 'rabbit', '14': 'dog', '15': 'cat', '16': 'chicken',
};

const fit = (w, h) => {
  const maxW = Math.max(...sliced.items.map(r => r.w));
  const K = 118 / maxW;
  return { w: Math.round(w * K), h: Math.round(h * K) };
};

const byType = {};
const addVariant = (speciesId, v) => {
  (byType[speciesId] = byType[speciesId] || []).push(v);
};

// 1) 可移动元素
sliced.items.forEach((rec, i) => {
  const key = String(i + 1).padStart(2, '0');
  const m = mapping.items[key];
  const species = KEY_TO_SPECIES[key];
  if (!m || !species || SKIP.has(key)) return;
  const size = fit(rec.w, rec.h);
  addVariant(species, {
    id: key, label: m.label,
    color: SPECIES[species].color, ink: SPECIES[species].ink,
    sprite: `assets/farm/items/${rec.name}`,
    spriteW: size.w, spriteH: size.h,
    parts: [{ x: 0, y: 0, w: Math.round(size.w * 0.92), h: Math.round(size.h * 0.9), rot: 0, rad: 10 }],
  });
});

// 2) 换色变体
for (const r of recolor) {
  const species = KEY_TO_SPECIES[r.base];
  if (!species) continue;
  const list = byType[species] || [];
  const base = list.find(v => v.id === r.base);
  if (!base) continue;
  const suffix = r.name.replace(/^items-\d+-/, '').replace(/\.png$/, '');
  list.push({ ...base, id: r.base + '-' + suffix, label: r.label, sprite: `assets/farm/items/${r.name}` });
}

// 3) 玉米（从固定元素里切出来的单件）
try {
  const cornBuf = await fs.readFile(path.join(FARM, 'decor/corn.png'));
  const cw = cornBuf.readUInt32BE(16), ch = cornBuf.readUInt32BE(20);
  const size = fit(cw, ch);
  addVariant('corn', {
    id: 'corn', label: '玉米', color: SPECIES.corn.color, ink: SPECIES.corn.ink,
    sprite: 'assets/farm/decor/corn.png', spriteW: size.w, spriteH: size.h,
    parts: [{ x: 0, y: 0, w: Math.round(size.w * 0.9), h: Math.round(size.h * 0.94), rot: 0, rad: 8 }],
  });
} catch (e) {}

// 4) 杂物
const smallItem = (id, label, file, w, h) => {
  const size = fit(w, h);
  const sp = SPECIES[id] || SPECIES.poop;
  return {
    id, label, color: sp.color, ink: sp.ink,
    sprite: `assets/farm/decor/${file}`,
    spriteW: size.w, spriteH: size.h,
    parts: [{ x: 0, y: 0, w: size.w, h: size.h, rot: 0, rad: 8 }],
  };
};
const cropItem = async (id, file, w, h) => {
  const buf = await fs.readFile(path.join(FARM, 'decor', file));
  const cw = buf.readUInt32BE(16), ch = buf.readUInt32BE(20);
  const size = fit(cw, ch);
  addVariant(id, {
    id, label: SPECIES[id].label, color: SPECIES[id].color, ink: SPECIES[id].ink,
    sprite: 'assets/farm/decor/' + file, spriteW: size.w, spriteH: size.h,
    parts: [{ x: 0, y: 0, w: Math.round(size.w * 0.92), h: Math.round(size.h * 0.86), rot: 0, rad: 8 }],
  });
};
await cropItem('carrot', 'decor-11.png');
await cropItem('pumpkin', 'decor-15.png');
await cropItem('wheat', 'decor-10.png');

byType.poop = [smallItem('poop', '便便', 'poop.png', 104, 108)];
byType.rock = [smallItem('rock', '石头', 'decor-08.png', 124, 116)];
byType.mushroom = [smallItem('mushroom', '蘑菇', 'decor-14.png', 135, 146)];

const types = Object.keys(byType).map(id => ({
  id,
  label: SPECIES[id].label,
  boxLabel: SPECIES[id].boxLabel,
  pen: SPECIES[id].pen || null,
  junk: !!SPECIES[id].junk,
  variants: byType[id],
}));

// 5) 固定元素（围栏改成整圈画，这里只留建筑与田地）
const DECOR = [
  { sprite: 'decor-01.png', x: 92,  y: 386, w: 118, label: '谷仓' },
  { sprite: 'decor-05.png', x: 58,  y: 496, w: 58,  label: '水井' },
  { sprite: 'decor-06.png', x: 334, y: 520, w: 66,  label: '草垛' },
  { sprite: 'decor-11.png', x: 62,  y: 772, w: 78,  label: '胡萝卜地' },
  { sprite: 'decor-10.png', x: 320, y: 786, w: 78,  label: '麦田' },
  { sprite: 'decor-13.png', x: 196, y: 812, w: 58,  label: '花丛' },
];

const pack = {
  version: 4,
  name: '农场收纳包 · ' + types.length + ' 类 ' + types.reduce((a, t) => a + t.variants.length, 0) + ' 款',
  theme: {
    scene: 'farm',
    bg: 'assets/bg/farm-side.png',
    fence: false,
    roomNames: ['谷仓', '牧场', '鸡舍', '果园', '菜地', '马厩', '羊圈', '农舍', '晒谷场', '草垛区'],
    paper: '#dcedc2',
    ink: '#3f5a2a',
    subInk: '#5f7a45',
    tray: '#dbe9c0',
    boxFace: '#fbf7e4',
    boxDone: '#e6f3d2',
    boxEdge: '#5b6f3a',
    boxDoneEdge: '#5aa86a',
    floorTop: '#bfe08a',
    floorBottom: '#8fc35a',
    plankLine: 'rgba(70,110,40,.16)',
  },
  decor: DECOR.map(d => ({ sprite: `assets/farm/decor/${d.sprite}`, x: d.x, y: d.y, w: d.w, label: d.label })),
  types,
};

await fs.writeFile(path.join(PROJ, 'proto/assets.farm.json'), JSON.stringify(pack, null, 2), 'utf8');
console.log('types:', types.map(t => `${t.id}(${t.variants.length})`).join(' '));
console.log('decor:', pack.decor.length, '→ proto/assets.farm.json');