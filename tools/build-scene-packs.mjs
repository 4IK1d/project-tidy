// 把 assets/props/<场景组>/ 里生成的贴图打包成可直接进游戏的素材包
// 用法: node tools/build-scene-packs.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const PROPS = path.join(PROJ, 'assets/props');
const OUT = path.join(PROJ, 'proto/scenes');

// 每个道具 → 中文名 + 容器名 + 容器样式
const META = {
  farm: {
    label: '农场院子',
    short: '农场',
    items: {
      carport: { label: '车棚', box: '停车场', pen: 'shed' },
      'hay-container': { label: '草料槽', box: '草料槽', pen: 'basket' },
      scarecrow: { label: '稻草人', box: '谷仓角', pen: 'shed' },
    },
  },
  garage: {
    label: '停车场与农机棚',
    short: '停车场',
    items: {
      sedan: { label: '小汽车', box: '车库', pen: 'shed' },
      pickup: { label: '皮卡', box: '车库', pen: 'shed' },
      motorcycle: { label: '摩托', box: '车棚', pen: 'shed' },
      bicycle: { label: '自行车', box: '自行车架', pen: 'shed' },
      'oil-barrel': { label: '油桶', box: '油桶架', pen: 'basket' },
      'tire-stack': { label: '轮胎', box: '轮胎架', pen: 'basket' },
      toolbox: { label: '工具箱', box: '工具架', pen: 'basket' },
    },
  },
  pond: {
    label: '池塘湿地',
    short: '池塘',
    items: {
      fish: { label: '鱼', box: '鱼篓', pen: 'basket' },
      frog: { label: '青蛙', box: '蛙笼', pen: 'pen' },
      'lily-pad': { label: '荷叶', box: '荷塘', pen: 'basket' },
      reed: { label: '芦苇', box: '苇筐', pen: 'basket' },
    },
  },
  home: {
    label: '农舍餐桌',
    short: '餐桌',
    items: {
      'plate-stack': { label: '盘子', box: '碗柜', pen: 'shed', cm: 26 },
      'bread-loaf': { label: '面包', box: '面包篮', pen: 'basket', cm: 26 },
      cake: { label: '蛋糕', box: '蛋糕架', pen: 'basket', cm: 24 },
      teapot: { label: '茶壶', box: '茶壶架', pen: 'basket', cm: 20 },
      kettle: { label: '水壶', box: '水壶架', pen: 'basket', cm: 20 },
      cup: { label: '茶杯', box: '杯架', pen: 'basket', cm: 9 },
      cutlery: { label: '餐具', box: '餐具盒', pen: 'basket', cm: 22 },
      'fruit-bowl': { label: '果盘', box: '果盘架', pen: 'basket', cm: 28 },
      tablecloth: { label: '桌布', box: '布草柜', pen: 'shed', cm: 45 },
      napkin: { label: '餐巾', box: '餐巾筐', pen: 'basket', cm: 20 },
      candle: { label: '蜡烛', box: '烛台', pen: 'basket', cm: 18 },
      'jam-jar': { label: '果酱罐', box: '果酱架', pen: 'basket', cm: 9 },
      pot: { label: '汤锅', box: '锅架', pen: 'basket', cm: 24 },
    },
  },
  forest: {
    label: '森林',
    short: '森林',
    items: {
      acorn: { label: '橡果', box: '橡果筐', pen: 'basket' },
      'berry-basket': { label: '浆果', box: '浆果篮', pen: 'basket' },
      'bird-nest': { label: '鸟巢', box: '树杈', pen: 'basket' },
      'leaf-pile': { label: '落叶', box: '落叶堆', pen: 'basket' },
      squirrel: { label: '松鼠', box: '树洞', pen: 'pen' },
      deer: { label: '小鹿', box: '林间空地', pen: 'pen' },
    },
  },
};

const pngSize = async (file) => {
  const b = await fs.readFile(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

await fs.mkdir(OUT, { recursive: true });

for (const [group, meta] of Object.entries(META)) {
  const dir = path.join(PROPS, group === 'home' ? 'table' : group);
  let files = [];
  try { files = (await fs.readdir(dir)).filter(f => f.endsWith('-alpha.png')); } catch { continue; }
  if (!files.length) { console.log(group, '跳过（没有素材）'); continue; }

  const entries = [];
  for (const f of files) {
    const key = f.replace('-alpha.png', '');
    const m = meta.items[key];
    if (!m) { console.warn(group, '未配置中文名，跳过:', key); continue; }
    const { w, h } = await pngSize(path.join(dir, f));
  // 餐桌场景的贴图优先级：压缩+裁边 > 裁边 > 压缩 > 原图
  const dirName = group === "home" ? "table" : group;
  const base = f.replace("-alpha.png", "");
  const candidates = group === "home"
    ? [`${base}-sq-trim.png`, `${base}-trim.png`, `${base}-sq.png`, f]
    : [f];
  let used = candidates[0];
  for (const cand of candidates) {
    try { await fs.access(path.join(PROPS, dirName, cand)); used = cand; break; } catch {}
  }
  const dims = await pngSize(path.join(PROPS, dirName, used));
  entries.push({ key, m, w: dims.w, h: dims.h, sprite: "assets/props/" + dirName + "/" + used });
  }
  if (!entries.length) continue;

  const UNIT_PER_CM = 4.2;                               // 真实尺寸映射：28cm 的果盘 ≈ 118 单位
  const maxW = Math.max(...entries.map(e => e.w));
  const K = 118 / maxW;                                  // 没有 cm 时的兜底
  const types = entries.map(e => {
    let sw, sh;
    if (e.m.cm) {
      // 按「最长边」换算，避免细长物件（刀叉、蜡烛）被拉得过高
      const longPx = Math.max(e.w, e.h);
      const scale = (e.m.cm * UNIT_PER_CM) / longPx;
      sw = Math.round(e.w * scale);
      sh = Math.round(e.h * scale);
    } else {
      sw = Math.round(e.w * K);
      sh = Math.round(e.h * K);
    }
    return {
      id: e.key,
      label: e.m.label,
      boxLabel: e.m.box,
      pen: e.m.pen,
      variants: [{
        id: e.key,
        label: e.m.label,
        color: '#c9a06b',
        ink: '#8f6c3c',
        sprite: e.sprite,
        spriteW: sw,
        spriteH: sh,
        parts: [{ x: 0, y: 0, w: Math.round(sw * 0.92), h: Math.round(sh * 0.88), rot: 0, rad: 8 }],
      }],
    };
  });

  const pack = {
    version: 1,
    name: meta.label,
    theme: {
      scene: 'farm',
      bg: 'assets/bg/' + group + '-side.png',
      bgCrop: group === 'home' ? 0 : 0.34,
      fence: false,
      shadow: group === 'home' ? false : true,
      roomNames: [meta.short || meta.label],
      paper: '#dcedc2', ink: '#3f5a2a', subInk: '#5f7a45', tray: '#dbe9c0',
      boxFace: '#fbf7e4', boxDone: '#e6f3d2', boxEdge: '#5b6f3a', boxDoneEdge: '#5aa86a',
      floorTop: '#bfe08a', floorBottom: '#8fc35a', plankLine: 'rgba(70,110,40,.16)',
    },
    decor: [],
    types,
  };

  const file = path.join(OUT, group + '.json');
  await fs.writeFile(file, JSON.stringify(pack, null, 2));
  console.log(`${group}: ${types.length} 类 → proto/scenes/${group}.json`);
}