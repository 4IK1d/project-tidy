/**
 * 生成器体检：验证「构造顺序一定可解」+ 采样难度
 * 运行：node games/project-tidy/version-yang/bench.cjs --seeds=120
 */
const path = require('path');
const T = require(path.join(__dirname, 'levels.js'));

const CONFIGS = [
  { name: '简单 45 / 6 类', count: 45, typeCount: 6 },
  { name: '中等 60 / 8 类', count: 60, typeCount: 8 },
  { name: '困难 75 / 10 类', count: 75, typeCount: 10 },
];

/** 按构造顺序回放：每一步都必须可点，托盘不得超过 7 */
function replay(level, cap = 7) {
  const left = level.covered.slice();
  const tray = new Map();
  let total = 0, peak = 0;
  for (const id of level.order) {
    if (left[id] !== 0) return { ok: false, reason: `item ${id} 仍被压住` };
    for (const p of level.covers[id]) left[p]--;
    const t = level.items[id].type;
    const c = (tray.get(t) || 0) + 1;
    tray.set(t, c);
    total++;
    if (c === 3) { tray.set(t, 0); total -= 3; }
    peak = Math.max(peak, total);
    if (total > cap) return { ok: false, reason: '托盘溢出' };
  }
  return { ok: true, peak };
}

function main() {
  const arg = process.argv.find((a) => a.startsWith('--seeds='));
  const seeds = arg ? Number(arg.split('=')[1]) : 120;

  console.log('=== 构造自检 ===');
  let bad = 0, peak = 0, t0 = Date.now();
  for (const cfg of CONFIGS) {
    for (let s = 0; s < seeds; s++) {
      const lv = T.generate({ seed: s, count: cfg.count, typeCount: cfg.typeCount });
      const r = replay(lv);
      if (!r.ok) { bad++; console.log('不可解', cfg.name, s, r.reason); }
      peak = Math.max(peak, r.peak || 0);
    }
  }
  console.log(`${CONFIGS.length * seeds} 个关卡，不可解 ${bad} 个；保障路径托盘峰值 ${peak} / 7`);
  console.log(`平均生成耗时 ${((Date.now() - t0) / (CONFIGS.length * seeds)).toFixed(1)} ms/关`);

  console.log('\n=== 规模与开局 ===');
  console.log('配置\t件数\t初始可点\t平均被压');
  for (const cfg of CONFIGS) {
    let free = 0, cov = 0;
    for (let s = 0; s < 20; s++) {
      const lv = T.generate({ seed: s, count: cfg.count, typeCount: cfg.typeCount });
      free += lv.covered.filter((c) => c === 0).length;
      cov += lv.covered.reduce((a, b) => a + b, 0) / lv.covered.length;
    }
    console.log(`${cfg.name}\t${cfg.count}\t${(free / 20).toFixed(1)}\t${(cov / 20).toFixed(1)}`);
  }

  console.log(`\n=== 贪心 bot 胜率（每格 ${seeds} 种子）===`);
  for (const cfg of CONFIGS) {
    let win = 0, tray = 0, free = 0;
    for (let s = 0; s < seeds; s++) {
      const lv = T.generate({ seed: s, count: cfg.count, typeCount: cfg.typeCount });
      const r = T.runBot(lv.items, lv.covers, lv.covered);
      if (r.win) win++;
      tray += r.maxTray;
      free += r.initialFree;
    }
    console.log(`${cfg.name}\t胜率 ${(win / seeds * 100).toFixed(1)}%\t平均峰值托盘 ${(tray / seeds).toFixed(2)}\t初始可点 ${(free / seeds).toFixed(1)}`);
  }
}

main();
