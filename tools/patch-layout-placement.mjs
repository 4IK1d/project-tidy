// 让关卡生成器支持「按摆位摆放」：场景包里有 layout.slots 时，物品落到这些槽位上
// 用法: node tools/patch-layout-placement.mjs
import fs from 'node:fs';

const p = 'D:/Projs/Game-Agents/games/project-tidy/proto/index.html';
let c = fs.readFileSync(p, 'utf8');

// 1) 场景表里加入早餐桌（第 61 关起）
const planOld = `  { from: 49, to: 60, key: 'forest', file: 'scenes/forest.json' },`;
const planNew = `  { from: 49, to: 60, key: 'forest', file: 'scenes/forest.json' },
  { from: 61, to: 999, key: 'breakfast', file: 'scenes/breakfast.json' },`;
if (c.includes(planOld)) { c = c.replace(planOld, planNew); console.log('scene plan extended'); }
else console.log('scene plan pattern not found');

// 2) 在物品创建后、遮挡计算前，按槽位摆放
const anchor = `  state.junk = new Set((lv.rules && lv.rules.junkTypes) || []);`;
const inject = `  // 有摆位表就按槽位放置（效果图布局），否则用随机堆叠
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

` + anchor;
if (c.includes(anchor)) { c = c.replace(anchor, inject); console.log('layout placement injected'); }
else console.log('anchor not found');

fs.writeFileSync(p, c);
