// 摆位改造：同类物品均匀分散到整张桌子，而不是随机落位
// 规则：把物品按类型分组，用「步长互质」的走位把同类拉开，保证每类都能凑齐且在桌上分散
// 用法: node tools/patch-slot-spread.mjs
import fs from 'node:fs';

const p = 'D:/Projs/Game-Agents/games/project-tidy/proto/index.html';
let c = fs.readFileSync(p, 'utf8');

const old = `  // 有摆位表就按槽位放置（效果图布局），否则用随机堆叠
  if (PACK.layout && PACK.layout.slots && PACK.layout.slots.length) {
    const slots = PACK.layout.slots.slice();
    const used = new Set();
    for (const it of state.items) {
      let idx = -1;
      for (let k = 0; k < slots.length; k++) {
        const j = (Math.floor(Math.random() * slots.length) + k) % slots.length;
        if (!used.has(j)) { idx = j; break; }
      }
      if (idx < 0) break;
      used.add(idx);
      const s = slots[idx];
      it.x = s.nx * W;
      it.y = s.ny * H;
      // 按槽位直径缩放：物品最长边 ≈ 槽位直径 × W
      const target = s.d * W * 0.92;
      const longest = Math.max(it.spriteW, it.spriteH);
      if (longest > 0) it.scale = target / longest;
      it.parts = itemParts(it);
    }
  }
`;

const neu = `  // 有摆位表就按槽位放置：同类物品要「凑得齐、又分散」
  if (PACK.layout && PACK.layout.slots && PACK.layout.slots.length) {
    const slots = PACK.layout.slots.slice();
    // 槽位按行打散：从中间开始向两侧交替，避免同类挤在一角
    const stride = (() => {
      let s = Math.max(2, Math.round(slots.length / 3));
      while (gcd(s, slots.length) !== 1) s++;
      return s;
    })();
    // 物品按类型分组，同一类的物品依次落到「跨步」的槽位上
    const byType = new Map();
    for (const it of state.items) {
      if (!byType.has(it.type)) byType.set(it.type, []);
      byType.get(it.type).push(it);
    }
    let cursor = 0;
    const order = [];
    // 轮转取件：每种类型各取一件，保证同类之间隔着别的类型
    let remaining = [...byType.values()];
    while (remaining.some(list => list.length)) {
      for (const list of remaining) {
        if (list.length) order.push(list.shift());
      }
      remaining = remaining.filter(list => list.length);
    }
    for (const it of order) {
      const idx = (cursor * stride) % slots.length;
      cursor++;
      const s = slots[idx];
      it.x = s.nx * W;
      it.y = s.ny * H;
      const target = s.d * W * 0.92;
      const longest = Math.max(it.spriteW, it.spriteH);
      if (longest > 0) it.scale = target / longest;
      it.parts = itemParts(it);
    }
  }

  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
`;

if (c.includes(old)) { c = c.replace(old, neu); console.log('slot spread installed'); }
else console.log('pattern not found');

fs.writeFileSync(p, c);
