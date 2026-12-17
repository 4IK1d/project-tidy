/* ============================================================================
 * 整理衣物 · 关卡生成器
 * ----------------------------------------------------------------------------
 * 与「羊了个羊」相同的是机制：层叠遮挡 + 7 格收纳 + 三件同类消除。
 * 不同的是几何：衣物是不规则形状、随机摆放、带旋转，遮挡关系按真实轮廓算，
 * 不再有网格，也不能用「矩形相交」近似成棋盘。
 *
 * 用法：
 *   浏览器：<script src="levels.js"></script>  → window.TidyGen
 *   Node  ：const TidyGen = require('./levels.js')
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TidyGen = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------------------------------------------------------- 随机数 */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------------ 衣物形状 */
  // 每件衣物 = 若干「圆角矩形部件」。部件的并集就是轮廓，
  // 所以既有 T 恤、裤子这种不规则外形，又让碰撞检测保持为 OBB × OBB。
  const R = (x, y, w, h, rot = 0, rad = null) => ({
    x, y, w, h, rot, rad: rad == null ? Math.min(w, h) * 0.2 : rad,
  });

  const GARMENTS = [
    { id: 'tee', name: 'T 恤', color: '#5d8fd6', ink: '#3d6aa6',
      parts: [R(0, 8, 50, 54, 0, 9), R(-33, -12, 30, 20, -0.5, 7), R(33, -12, 30, 20, 0.5, 7), R(0, -20, 24, 10, 0, 5)] },

    { id: 'shirt', name: '衬衫', color: '#f1eee4', ink: '#b3ab97',
      parts: [R(0, 8, 46, 54, 0, 8), R(-32, -10, 28, 18, -0.34, 6), R(32, -10, 28, 18, 0.34, 6), R(-8, -24, 12, 10, 0.3, 3), R(8, -24, 12, 10, -0.3, 3)] },

    { id: 'pants', name: '长裤', color: '#4a5c78', ink: '#32425c',
      parts: [R(0, -26, 48, 16, 0, 5), R(-12, 4, 21, 46, 0, 6), R(12, 4, 21, 46, 0, 6)] },

    { id: 'skirt', name: '短裙', color: '#d97fa2', ink: '#b25a7b',
      parts: [R(0, -20, 30, 14, 0, 4), R(0, -4, 42, 16, 0, 5), R(0, 14, 54, 20, 0, 6)] },

    { id: 'dress', name: '连衣裙', color: '#58a89a', ink: '#3d8074',
      parts: [R(0, -26, 30, 20, 0, 6), R(0, -10, 34, 12, 0, 4), R(0, 8, 52, 24, 0, 7)] },

    { id: 'sock', name: '袜子', color: '#e9b45f', ink: '#bf8a2f',
      parts: [R(0, -24, 20, 12, 0, 4), R(0, -6, 20, 26, 0, 5), R(9, 10, 24, 14, 0, 6)] },

    { id: 'hat', name: '帽子', color: '#9a7fc2', ink: '#74589c',
      parts: [R(0, -8, 38, 38, 0, 19), R(0, 13, 54, 9, 0, 4)] },

    { id: 'scarf', name: '围巾', color: '#d96b5a', ink: '#ad4638',
      parts: [R(0, -6, 74, 15, 0.05, 5), R(26, 18, 14, 26, 0.28, 5)] },

    { id: 'glove', name: '手套', color: '#6aa86a', ink: '#4a814a',
      parts: [R(0, 0, 24, 28, 0, 6), R(-16, 2, 10, 16, -0.55, 4), R(0, -16, 26, 10, 0, 3)] },

    { id: 'towel', name: '毛巾', color: '#c9b48a', ink: '#a08a60',
      parts: [R(0, 0, 74, 32, 0, 5)] },
  ];

  /* --------------------------------------------------- 羊的占地轮廓（2.5D） */
  // 羊是一个「身体 + 头」的圆团，三档尺寸让堆叠时不会像一堆完美的圆。
  const SHEEP_SHAPES = [
    { id: 'sheep-s', parts: [R(0, 2, 58, 44, 0, 21), R(26, -14, 22, 20, 0.2, 9)] },
    { id: 'sheep-m', parts: [R(0, 0, 64, 48, 0, 23), R(29, -16, 24, 21, 0.2, 10)] },
    { id: 'sheep-l', parts: [R(0, 0, 70, 52, 0, 25), R(32, -18, 26, 23, 0.2, 11)] },
  ];

  /* --------------------------------------------------------- 几何：OBB 层 */
  const cos = Math.cos, sin = Math.sin;

  /** 把衣物的某个部件变换到世界坐标，得到一个有向包围盒（OBB） */
  function partOBB(p, it) {
    const c = cos(it.angle), s = sin(it.angle);
    const px = p.x * it.scale, py = p.y * it.scale;
    const a = it.angle + p.rot;
    return {
      cx: it.x + px * c - py * s,
      cy: it.y + px * s + py * c,
      hw: (p.w * it.scale) / 2,
      hh: (p.h * it.scale) / 2,
      ux: cos(a), uy: sin(a),   // 长轴方向
      vx: -sin(a), vy: cos(a),  // 短轴方向
    };
  }

  /** 分离轴定理：两个 OBB 是否相交（共 4 条候选轴） */
  function obbOverlap(A, B) {
    const axes = [
      [A.ux, A.uy], [A.vx, A.vy],
      [B.ux, B.uy], [B.vx, B.vy],
    ];
    const dx = B.cx - A.cx, dy = B.cy - A.cy;
    for (let k = 0; k < 4; k++) {
      const ax = axes[k][0], ay = axes[k][1];
      const ra = Math.abs(A.ux * ax + A.uy * ay) * A.hw + Math.abs(A.vx * ax + A.vy * ay) * A.hh;
      const rb = Math.abs(B.ux * ax + B.uy * ay) * B.hw + Math.abs(B.vx * ax + B.vy * ay) * B.hh;
      if (Math.abs(dx * ax + dy * ay) > ra + rb) return false;
    }
    return true;
  }

  /** 点是否落在 OBB 内 */
  function obbHasPoint(A, px, py) {
    const dx = px - A.cx, dy = py - A.cy;
    const lx = dx * A.ux + dy * A.uy;
    const ly = dx * A.vx + dy * A.vy;
    return Math.abs(lx) <= A.hw && Math.abs(ly) <= A.hh;
  }

  function assignParts(it) {
    const shape = it.shape || GARMENTS[it.type % GARMENTS.length];
    it.parts = shape.parts.map((p) => partOBB(p, it));
    return it;
  }

  function itemsOverlap(a, b) {
    for (let i = 0; i < a.parts.length; i++) {
      for (let j = 0; j < b.parts.length; j++) {
        if (obbOverlap(a.parts[i], b.parts[j])) return true;
      }
    }
    return false;
  }

  function pointInItem(it, px, py) {
    for (let i = 0; i < it.parts.length; i++) if (obbHasPoint(it.parts[i], px, py)) return true;
    return false;
  }

  /* ------------------------------------------------------------- 摆放生成 */
  /**
   * 分「层」随机摆放：同一层内部互不重叠（保证一层里不会出现两个都压着对方
   * 却又都不算被压的怪状态），层与层之间随便叠，从而形成真实的衣堆。
   */
  function generate(opts) {
    const o = Object.assign(
      { seed: 1, count: 60, typeCount: 8, areaW: 820, areaH: 560,
        maxCover: 12, spread: 0.34, garmentScale: 1, maxAttempts: 260 },
      opts || {}
    );
    const rnd = mulberry32(o.seed);
    const count = o.count;
    const shapes = o.shapes || GARMENTS;
    // 类型数不能超过形状表长度；超过就取模复用形状
    o.typeCount = Math.max(3, Math.min(o.typeCount, GARMENTS.length));
    const cx = o.areaW / 2, cy = o.areaH / 2;
    const sp = o.spread == null ? 0.36 : o.spread;
    const spreadX = o.areaW * sp, spreadY = o.areaH * sp;

    // 近似正态：三次均匀分布求和，让衣物往中间堆
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;

    const items = [];
    const coverCount = new Array(count).fill(0);

    for (let i = 0; i < count; i++) {
      let best = null, bestExcess = Infinity;

      for (let attempt = 0; attempt < o.maxAttempts; attempt++) {
        const it = {
          id: i,
          type: Math.floor(rnd() * o.typeCount),
          shape: shapes[Math.floor(rnd() * shapes.length)],  // 占地轮廓与类型无关
          layer: i,                              // 后丢的在上
          angle: (rnd() - 0.5) * 0.52,           // ±15°，轮廓不整齐
          scale: o.garmentScale * (0.82 + rnd() * 0.22),  // 尺寸也有差异
          x: cx + gauss() * spreadX,
          y: cy + gauss() * spreadY,
        };
        assignParts(it);

        // 上限：每件衣物最多被 maxCover 件压住，否则整堆会变成一根柱子
        let excess = 0, hits = 0;
        for (const other of items) {
          if (!itemsOverlap(it, other)) continue;
          hits++;
          if (coverCount[other.id] >= o.maxCover) excess++;
        }
        if (excess === 0) { best = it; bestExcess = 0; break; }
        if (excess < bestExcess) { bestExcess = excess; best = it; }
      }

      for (const other of items) if (itemsOverlap(best, other)) coverCount[other.id]++;
      items.push(best);
    }

    // 遮挡关系：后丢的压先丢的，按真实轮廓判定
    const covers = items.map(() => []);
    const covered = items.map(() => 0);
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (itemsOverlap(items[i], items[j])) {
          covers[j].push(i);
          covered[i]++;
        }
      }
    }
    items.forEach((it, k) => { it.covers = covers[k]; });

    const order = removalOrder(items, covers, covered, rnd);
    assignTypes(items, order, o.typeCount, rnd);

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const it of items) {
      for (const p of it.parts) {
        const ex = Math.abs(p.ux) * p.hw + Math.abs(p.vx) * p.hh;
        const ey = Math.abs(p.uy) * p.hw + Math.abs(p.vy) * p.hh;
        minX = Math.min(minX, p.cx - ex); maxX = Math.max(maxX, p.cx + ex);
        minY = Math.min(minY, p.cy - ey); maxY = Math.max(maxY, p.cy + ey);
      }
    }

    return { items, covers, covered, order, area: { w: o.areaW, h: o.areaH },
             bounds: { minX, minY, maxX, maxY },
             meta: { typeCount: o.typeCount, maxCover: o.maxCover,
                     freeAtStart: covered.filter((c) => c === 0).length } };
  }

  /* -------------------------------------------------------------- 求解顺序 */
  function removalOrder(items, covers, covered, rnd) {
    const n = items.length;
    const left = covered.slice();
    const gone = new Uint8Array(n);
    const free = [];
    for (let i = 0; i < n; i++) if (left[i] === 0) free.push(i);
    const order = [];
    while (order.length < n) {
      if (!free.length) throw new Error('遮挡图有环');
      const k = Math.floor(rnd() * free.length);
      const id = free[k];
      free[k] = free[free.length - 1]; free.pop();
      if (gone[id] || left[id] !== 0) continue;
      gone[id] = 1;
      order.push(id);
      for (const p of covers[id]) if (--left[p] === 0) free.push(p);
    }
    return order;
  }

  /** 沿求解顺序每连续 3 件同型 → 保证有解，且托盘峰值只需 2 格 */
  function assignTypes(items, order, typeCount, rnd) {
    for (let i = 0; i < order.length; i += 3) {
      const t = Math.floor(i / 3) % typeCount;
      for (let k = i; k < Math.min(i + 3, order.length); k++) items[order[k]].type = t;
    }
  }

  /* ------------------------------------------------------------------- bot */
  function runBot(items, covers, covered) {
    const n = items.length;
    const left = covered.slice();
    const gone = new Uint8Array(n);
    const tray = new Map();
    let total = 0, maxTray = 0, remain = n;
    const free = [];
    for (let i = 0; i < n; i++) if (left[i] === 0) free.push(i);
    const initialFree = free.length;

    while (remain > 0) {
      const reach = new Map();
      for (const id of free) if (!gone[id]) reach.set(items[id].type, (reach.get(items[id].type) || 0) + 1);
      const cnt = (t) => tray.get(t) || 0;

      let pick = -1;
      for (const id of free) if (!gone[id] && cnt(items[id].type) === 2) { pick = id; break; }
      if (pick < 0) {
        let best = -1, bestR = -1;
        for (const id of free) {
          if (gone[id] || cnt(items[id].type) !== 1) continue;
          const r = reach.get(items[id].type) || 0;
          if (r > bestR) { bestR = r; best = id; }
        }
        pick = best;
      }
      if (pick < 0 && total < 7) {
        let best = -1, bestR = -1;
        for (const id of free) {
          if (gone[id] || cnt(items[id].type) !== 0) continue;
          const r = reach.get(items[id].type) || 0;
          if (r > bestR) { bestR = r; best = id; }
        }
        pick = best;
      }
      if (pick < 0) break;

      const idx = free.indexOf(pick);
      free[idx] = free[free.length - 1]; free.pop();
      gone[pick] = 1; remain--;
      for (const p of covers[pick]) if (--left[p] === 0) free.push(p);

      const t = items[pick].type;
      const c = cnt(t) + 1;
      tray.set(t, c); total++;
      if (c === 3) { tray.set(t, 0); total -= 3; }
      maxTray = Math.max(maxTray, total);
    }
    return { win: remain === 0, maxTray, initialFree, remaining: remain + total };
  }

  return { GARMENTS, SHEEP_SHAPES, generate, runBot, pointInItem, itemsOverlap, assignParts, mulberry32 };
});
