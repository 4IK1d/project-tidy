/* ============================================================================
 * project-tidy · 素材库
 * ----------------------------------------------------------------------------
 * 目标：美术资源可替换、可配置，且不碰游戏逻辑。
 *
 * 一个「素材包」= 一份 JSON：
 *   theme   颜色主题（纸面、墨线、箱子、地板）
 *   types[] 类别（决定收进哪个箱子），每类有 label 与 variants[]
 *   variant 一种款式：颜色 + ink + parts[]（圆角矩形并集 = 轮廓）
 *
 * 替换方式有三种，按侵入性从低到高：
 *   1) 改 JSON：换颜色、换尺寸、加款式 —— 不写代码；
 *   2) 加 sprite：variant 上写 "sprite": "art/apple.png"，渲染层优先画图，
 *      但碰撞仍用 parts，所以贴图与判定可以解耦；
 *   3) 改 assets.js 的 drawVariant：接整套图集/骨骼动画。
 *
 * 用法：
 *   <script src="engine/assets.js"></script>
 *   const pack = await AssetPack.load('assets.default.json');
 *   <script src="engine/levels.js"></script>
 *   const level = LevelGen.generate({ seed: 1, perType: 9 }, pack);
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AssetPack = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_THEME = {
    paper: '#f4e6cf', ink: '#5b4632', subInk: '#8d7a62', tray: '#dcd2bd',
    boxFace: '#fdfaf3', boxDone: '#e9f5ea', boxEdge: '#5b4632', boxDoneEdge: '#5aa86a',
    floorTop: '#f2e2c8', floorBottom: '#dfc59a', plankLine: 'rgba(150,120,80,.12)',
  };

  function clampNum(v, def) {
    const n = Number(v);
    return Number.isFinite(n) ? n : def;
  }

  /** 读进来的 JSON 一律过一遍，保证渲染层拿到的一定是合法结构 */
  function normalize(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const pack = {
      version: clampNum(src.version, 1),
      name: String(src.name || '未命名素材包'),
      theme: Object.assign({}, DEFAULT_THEME, src.theme || {}),
      types: [],
    };
    const types = Array.isArray(src.types) ? src.types : [];
    for (const t of types) {
      if (!t || !t.id) continue;
      const variants = (Array.isArray(t.variants) ? t.variants : []).map((v, i) => {
        const parts = (Array.isArray(v.parts) ? v.parts : []).map(p => ({
          x: clampNum(p.x, 0), y: clampNum(p.y, 0),
          w: Math.max(2, clampNum(p.w, 20)), h: Math.max(2, clampNum(p.h, 20)),
          rot: clampNum(p.rot, 0),
          rad: clampNum(p.rad, Math.min(clampNum(p.w, 20), clampNum(p.h, 20)) * 0.28),
        }));
        return {
          id: String(v.id || t.id + '-' + i),
          label: String(v.label || v.id || '款式' + i),
          color: String(v.color || '#cccccc'),
          ink: String(v.ink || '#666666'),
          sprite: v.sprite ? String(v.sprite) : null,
          plate: v.plate ? String(v.plate) : null,
          spriteW: v.spriteW ? clampNum(v.spriteW, 64) : null,
          spriteH: v.spriteH ? clampNum(v.spriteH, 64) : null,
          parts: parts.length ? parts : [{ x: 0, y: 0, w: 40, h: 40, rot: 0, rad: 10 }],
        };
      });
      pack.types.push({
        id: String(t.id),
        label: String(t.label || t.id),
        boxLabel: t.boxLabel ? String(t.boxLabel) : null,
        pen: t.pen ? String(t.pen) : null,
        junk: !!t.junk,
        color: String(t.color || '#cccccc'),
        color2: t.color2 ? String(t.color2) : null,
        variants: variants.length ? variants : [{
          id: t.id + '-0', label: '默认', color: '#cccccc', ink: '#666666',
          sprite: null, parts: [{ x: 0, y: 0, w: 40, h: 40, rot: 0, rad: 10 }],
        }],
      });
    }
    if (src.layout && Array.isArray(src.layout.slots)) {
      pack.layout = { mode: src.layout.mode || 'slots', slots: src.layout.slots.map(s => ({ nx: +s.nx, ny: +s.ny, d: +s.d })) };
    }
    if (Array.isArray(src.decor)) {
      pack.decor = src.decor
        .filter(d => d && d.sprite)
        .map(d => ({
          sprite: String(d.sprite),
          x: clampNum(d.x, 0), y: clampNum(d.y, 0),
          w: Math.max(16, clampNum(d.w, 60)),
          label: String(d.label || ''),
        }));
    }
    return pack;
  }

  function validate(pack) {
    const errors = [];
    if (!pack || !Array.isArray(pack.types) || !pack.types.length) errors.push('素材包没有任何 types');
    (pack.types || []).forEach((t, ti) => {
      if (!t.id) errors.push(`types[${ti}] 缺 id`);
      if (!t.variants || !t.variants.length) errors.push(`types[${ti}] (${t.id}) 没有 variants`);
      (t.variants || []).forEach((v, vi) => {
        if (!v.parts || !v.parts.length) errors.push(`types[${ti}].variants[${vi}] 没有 parts`);
        (v.parts || []).forEach((p, pi) => {
          if (!(p.w > 0 && p.h > 0)) errors.push(`types[${ti}].variants[${vi}].parts[${pi}] 宽高必须 > 0`);
        });
      });
    });
    return { ok: errors.length === 0, errors };
  }

  function variantOf(pack, typeId, vi) {
    const t = pack.types.find(x => x.id === typeId);
    if (!t) return null;
    return t.variants[((vi % t.variants.length) + t.variants.length) % t.variants.length];
  }

  function typeOf(pack, typeId) {
    return pack.types.find(x => x.id === typeId) || null;
  }

  function clone(pack) {
    return JSON.parse(JSON.stringify(pack));
  }

  async function load(url) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('素材包加载失败: ' + url + ' ' + res.status);
    const json = await res.json();
    const pack = normalize(json);
    const v = validate(pack);
    if (!v.ok) throw new Error('素材包校验失败: ' + v.errors.join('; '));

    return pack;
  }

  function fromJSON(json) {
    const pack = normalize(json);
    const v = validate(pack);
    if (!v.ok) throw new Error('素材包校验失败: ' + v.errors.join('; '));

    return pack;
  }

  return { normalize, validate, variantOf, typeOf, clone, load, fromJSON, DEFAULT_THEME };
});
