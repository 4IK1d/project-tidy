/* ============================================================================
 * project-tidy · 关卡生成器 v2
 * ----------------------------------------------------------------------------
 * 输入：素材包（提供每类物体的部件形状）+ 生成参数
 * 输出：关卡 JSON（只有类型/款式/坐标/旋转/缩放/层号 + 规则）
 *
 * v2 的变化（对应路线图 P0-1）：
 *   1. 每关参与的「类别数」从固定 3 改成 6–8，为「箱位循环补货」提供池子；
 *   2. 关卡只声明初始开放哪 3 个箱位，后续补货由运行时按剩余量决定；
 *   3. rules 里带 tray 开关，第一章关、第二章起开。
 *
 * 用法：
 *   浏览器：<script src="engine/levels.js"></script> → window.LevelGen
 *   Node  ：const LevelGen = require('./levels.js')
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LevelGen = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ROOMS = ['厨房', '客厅', '卧室', '书房', '阳台', '浴室', '储藏间', '儿童房', '玄关', '地下室'];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const cos = Math.cos, sin = Math.sin;

  function partOBB(p, it) {
    const c = cos(it.angle), s = sin(it.angle);
    const px = p.x * it.scale, py = p.y * it.scale;
    const a = it.angle + p.rot;
    return {
      cx: it.x + px * c - py * s,
      cy: it.y + px * s + py * c,
      hw: (p.w * it.scale) / 2,
      hh: (p.h * it.scale) / 2,
      ux: cos(a), uy: sin(a), vx: -sin(a), vy: cos(a),
    };
  }

  function obbOverlap(A, B) {
    const axes = [[A.ux, A.uy], [A.vx, A.vy], [B.ux, B.uy], [B.vx, B.vy]];
    const dx = B.cx - A.cx, dy = B.cy - A.cy;
    for (let k = 0; k < 4; k++) {
      const ax = axes[k][0], ay = axes[k][1];
      const ra = Math.abs(A.ux * ax + A.uy * ay) * A.hw + Math.abs(A.vx * ax + A.vy * ay) * A.hh;
      const rb = Math.abs(B.ux * ax + B.uy * ay) * B.hw + Math.abs(B.vx * ax + B.vy * ay) * B.hh;
      if (Math.abs(dx * ax + dy * ay) > ra + rb) return false;
    }
    return true;
  }

  function obbContains(A, px, py) {
    const dx = px - A.cx, dy = py - A.cy;
    return Math.abs(dx * A.ux + dy * A.uy) <= A.hw && Math.abs(dx * A.vx + dy * A.vy) <= A.hh;
  }

  function variantOfItem(item, pack) {
    const type = pack.types.find(t => t.id === item.type);
    if (!type) return null;
    return type.variants[((item.variant % type.variants.length) + type.variants.length) % type.variants.length];
  }

  function partsOf(item, pack) {
    const v = variantOfItem(item, pack);
    return v ? v.parts.map(p => partOBB(p, item)) : [];
  }

  function itemsOverlap(a, b, pack) {
    const pa = partsOf(a, pack), pb = partsOf(b, pack);
    for (const x of pa) for (const y of pb) if (obbOverlap(x, y)) return true;
    return false;
  }

  /* ---------------------------------------------------------------- 生成 */
  function generate(opts, pack) {
    const o = Object.assign({
      seed: 1,
      typeCount: 6,        // 本关参与多少「类别」
      junk: 0,             // 其中几个类别是「没有箱位」的干扰物
      visibleMin: 1,       // 每个类别在顶层至少放几件（简单关用 2）
      perType: 4,          // 每个类别多少件
      boxCount: 3,         // 初始开放几个箱位
      tray: false,         // 是否启用暂存区
      traySize: 7,
      pile: { x: 10, y: 228, w: 370, h: 600 },
      scale: [0.62, 1.42],
      rotation: 1.0,
      maxCover: 3,
      attempts: 90,
      margin: 12,
      name: null,
    }, opts || {});

    if (!pack || !pack.types || !pack.types.length) throw new Error('LevelGen.generate 需要素材包');
    const rnd = mulberry32(o.seed);

    // 从素材包里挑本关用到的类别
    const all = pack.types.map(t => t.id);
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    const types = all.slice(0, Math.min(o.typeCount, all.length));

    const bag = [];
    for (const t of types) for (let i = 0; i < o.perType; i++) bag.push(t);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }

    const pile = o.pile;
    const cx = pile.x + pile.w / 2;
    const cy = pile.y + pile.h * 0.54;
    const densityK = Math.sqrt(bag.length / 27);
    const Rx = pile.w * 0.40 * densityK;
    const Ry = pile.h * 0.38 * densityK;
    const scatter = () => {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd());
      return { x: Math.cos(a) * r * Rx, y: Math.sin(a) * r * Ry };
    };

    const items = [];
    for (let i = 0; i < bag.length; i++) {
      const typeId = bag[i];
      const type = pack.types.find(t => t.id === typeId);
      let best = null, bestExcess = Infinity;

      for (let attempt = 0; attempt < o.attempts; attempt++) {
        const p = scatter();
        const it = {
          id: i, type: typeId,
          variant: Math.floor(rnd() * type.variants.length),
          layer: i,
          x: cx + p.x,
          y: cy + p.y,
          angle: (rnd() - 0.5) * o.rotation,
          scale: o.scale[0] + rnd() * (o.scale[1] - o.scale[0]),
        };
        const half = 62 * it.scale;
        it.x = Math.max(pile.x + o.margin + half, Math.min(pile.x + pile.w - o.margin - half, it.x));
        it.y = Math.max(pile.y + 20 + half, Math.min(pile.y + pile.h - o.margin - half, it.y));

        let excess = 0;
        for (const other of items) {
          if (!itemsOverlap(it, other, pack)) continue;
          if (other.coverCount >= o.maxCover) excess++;
        }
        if (excess === 0) { best = it; break; }
        if (excess < bestExcess) { bestExcess = excess; best = it; }
      }
      best.coverCount = 0;
      for (const other of items) if (itemsOverlap(best, other, pack)) other.coverCount = (other.coverCount || 0) + 1;
      items.push(best);
    }

    // 干扰类别：素材包里标了 junk 的类别永远不开箱位，只能丢弃
    const isJunk = (id) => {
      const t = pack.types.find(x => x.id === id);
      return !!(t && t.junk);
    };
    const junkTypes = types.filter(isJunk);
    const junkCount = junkTypes.length;
    const boxTypes = types.filter(t => !isJunk(t));

    // 初始箱位：从可收类别里抽 3 个（第三个锁广告由运行时处理）
    const boxPool = boxTypes.slice();
    for (let i = boxPool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [boxPool[i], boxPool[j]] = [boxPool[j], boxPool[i]];
    }
    const boxes = boxPool.slice(0, Math.min(o.boxCount, boxPool.length)).map(t => ({ type: t }));

    // 顶层分配：把「每类至少 visibleMin 件」优先放进去，保证开局看得见
    if (o.visibleMin > 1) {
      const topN = Math.min(items.length, types.length * o.visibleMin);
      const pool = [];
      for (const t of types) for (let i = 0; i < o.visibleMin && pool.length < topN; i++) pool.push(t);
      const rest = [];
      const used = {};
      for (const t of bag) {
        used[t] = (used[t] || 0) + 1;
      }
      for (const t of pool) used[t]--;
      for (const t of Object.keys(used)) for (let i = 0; i < used[t]; i++) rest.push(t);
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      const start = items.length - pool.length;
      for (let k = 0; k < items.length; k++) {
        const t = k >= start ? pool[k - start] : rest[k];
        if (!t) continue;
        items[k].type = t;
        const type = pack.types.find(x => x.id === t);
        items[k].variant = Math.floor(rnd() * type.variants.length);
      }
    }

    return {
      id: 'lv-' + o.seed,
      seed: o.seed,
      name: o.name || ('混乱的' + (((pack.theme && pack.theme.roomNames) || ROOMS)[Math.floor(rnd() * (((pack.theme && pack.theme.roomNames) || ROOMS).length))])),
      rules: { tray: !!o.tray, traySize: o.traySize, junkTypes },
      types: types.map(t => ({ type: t, count: o.perType })),
      boxes,
      items: items.map((it, k) => ({
        id: it.id, type: it.type, variant: it.variant,
        x: Math.round(it.x * 10) / 10,
        y: Math.round(it.y * 10) / 10,
        angle: Math.round(it.angle * 1000) / 1000,
        scale: Math.round(it.scale * 1000) / 1000,
        layer: it.layer,
      })),
      meta: {
        total: items.length,
        typeCount: types.length,
        junkCount,
        perType: o.perType,
        boxCount: boxes.length,
        tray: !!o.tray,
      },
    };
  }

  /* ------------------------------------------------------------ 可解性求解 */
  /**
   * 用同一套规则跑一遍贪心：能收的直接收，收不了的先放暂存区，箱子满了补下一个类别。
   * 判定用部件 OBB（近似），比运行时的像素判定宽松，所以只作为「生成期保底」。
   */
  function solve(level, pack, opts) {
    const o = opts || {};
    const noise = o.noise || 0;          // 模拟「乱点」的概率
    let rnd = mulberry32(o.seed || 12345);
    const junk = new Set((level.rules && level.rules.junkTypes) || []);
    const items = level.items.map(it => ({ ...it, covers: [], covered: 0, gone: false, inTray: false }));
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        if (!itemsOverlap(a, b, pack)) continue;
        const [lo, hi] = a.layer < b.layer ? [a, b] : [b, a];
        hi.covers.push(lo.id); lo.covered++;
      }
    }

    const remaining = {};
    for (const t of level.types) {
      if (!junk.has(t.type)) remaining[t.type] = t.count;
    }
    const traySize = level.rules && level.rules.tray ? level.rules.traySize : 0;
    const tray = [];
    const boxes = (level.boxes || []).map(b => ({ type: b.type, need: Math.min(3, remaining[b.type] || 1), got: 0 }));
    let steps = 0, guard = 0;

    const freeList = () => items.filter(i => !i.gone && !i.inTray && i.covered === 0);
    const refill = (box) => {
      const busy = new Set(boxes.filter(b => b !== box && b.type).map(b => b.type));
      const pool = Object.keys(remaining).filter(t => remaining[t] > 0 && !busy.has(t) && t !== box.type);
      const alt = pool[0] || Object.keys(remaining).find(t => remaining[t] > 0 && t !== box.type) || null;
      box.type = alt; box.got = 0; box.need = alt ? Math.min(3, remaining[alt]) : 0;
    };

    while (guard++ < 2000) {
      const alive = items.filter(i => !i.gone && !i.inTray);
      if (!alive.length) {
        // 场上清空，暂存区里若还有就靠箱子收尾（这里简化：暂存区里的都算已收）
        return { win: Object.values(remaining).every(v => v === 0), steps };
      }

      // 1) 垃圾直接丢
      const junkFree = freeList().find(i => junk.has(i.type));
      if (junkFree) { junkFree.gone = true; for (const p of junkFree.covers) items[p].covered--; steps++; continue; }

      // 2) 有对应箱子的直接收（有一定概率乱点，模拟玩家失误）
      let acted = false;
      if (noise > 0 && rnd() < noise) {
        const free = freeList();
        if (free.length) {
          const pick = free[Math.floor(rnd() * free.length)];
          const box = boxes.find(b => b.type === pick.type && b.got < b.need);
          if (box) {
            pick.gone = true; for (const pp of pick.covers) items[pp].covered--;
            remaining[pick.type]--; box.got++; steps++;
            if (box.got >= box.need) refill(box);
          } else if (tray.length < traySize) {
            pick.inTray = true; tray.push(pick.type); steps++;
          } else {
            return { win: false, steps, reason: 'tray-full' };
          }
          continue;
        }
      }
      for (const box of boxes) {
        if (!box.type || box.got >= box.need) continue;
        const it = freeList().find(i => i.type === box.type);
        if (!it) continue;
        it.gone = true;
        for (const p of it.covers) items[p].covered--;
        remaining[it.type]--; box.got++; steps++;
        if (box.got >= box.need) refill(box);
        acted = true; break;
      }
      if (acted) continue;

      // 3) 箱子不满又没货：换箱
      let swapped = false;
      for (const box of boxes) {
        if (!box.type || box.got >= box.need) continue;
        const has = freeList().some(i => i.type === box.type);
        if (has) continue;
        refill(box); swapped = true; break;
      }
      if (swapped) continue;

      // 4) 塞暂存区
      if (tray.length < traySize) {
        const it = freeList()[0];
        if (it) { it.inTray = true; tray.push(it.type); steps++; continue; }
      }
      return { win: false, steps };
    }
    return { win: false, steps };
  }
  /* -------------------------------------------------------------- 统计/校验 */
  function buildGraph(level, pack) {
    const items = level.items;
    const covers = items.map(() => []);
    const covered = items.map(() => 0);
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (itemsOverlap(items[i], items[j], pack)) {
          const [low, high] = items[i].layer < items[j].layer ? [i, j] : [j, i];
          covers[high].push(low);
          covered[low]++;
        }
      }
    }
    return { covers, covered };
  }

  /** 每次收最上层，收敛即视为可解；同时给出峰值并发被压数 */
  function simulate(level, pack) {
    const { covers, covered } = buildGraph(level, pack);
    const left = covered.slice();
    const removed = new Array(left.length).fill(false);
    const free = [];
    for (let i = 0; i < left.length; i++) if (left[i] === 0) free.push(i);

    let steps = 0, remain = left.length;
    let maxBlocked = left.filter(c => c > 0).length;
    while (remain > 0) {
      if (!free.length) return { solvable: false, steps, maxBlocked, reason: '遮挡图有环' };
      const id = free.pop();
      if (removed[id] || left[id] !== 0) continue;
      removed[id] = true; steps++; remain--;
      for (const p of covers[id]) if (--left[p] === 0) free.push(p);
      const blocked = left.filter(c => c > 0).length;
      if (blocked > maxBlocked) maxBlocked = blocked;
    }
    return { solvable: remain === 0, steps, maxBlocked, freeAtStart: covered.filter(c => c === 0).length };
  }

  function stats(level, pack) {
    const s = simulate(level, pack);
    return Object.assign({
      id: level.id, name: level.name, seed: level.seed,
      total: level.items.length,
      typeCount: level.types ? level.types.length : 0,
      perType: level.types && level.types[0] ? level.types[0].count : 0,
      boxCount: level.boxes ? level.boxes.length : 0,
      tray: !!(level.rules && level.rules.tray),
    }, s);
  }

  return {
    generate, simulate, solve, stats, buildGraph, itemsOverlap,
    partsOf, partOBB, obbOverlap, obbHasPoint: obbContains, variantOfItem,
    mulberry32, ROOMS,
  };
});
