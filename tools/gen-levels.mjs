// 批量生成关卡 -> levels/*.json，并打印一张可直接贴进文档的表
// 用法: node tools/gen-levels.mjs [数量=12] [起始关=1]
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const LevelGen = require(path.join(PROJ, 'proto/engine/levels.js'));
const pack = require(path.join(PROJ, 'proto/assets.default.json'));

const count = Number(process.argv[2] || 12);
const from = Number(process.argv[3] || 1);
const outDir = path.join(PROJ, 'levels');
await fs.mkdir(outDir, { recursive: true });

// 与游戏页一致的难度曲线：类别 6→8、每类 3→5、第 4 关起开暂存区
function opts(n) {
  return {
    seed: 20261212 + (n - 1) * 7919,
    typeCount: Math.min(8, 6 + Math.floor((n - 1) / 3)),
    perType: Math.min(5, 3 + Math.floor((n - 1) / 4)),
    boxCount: 3,
    junk: n >= 3 ? (n >= 9 ? 2 : 1) : 0,
    tray: n >= 4,
    traySize: 7,
    pile: { x: 10, y: 252, w: 370, h: 578 },
    scale: [0.62, 1.42],
    rotation: 1.0,
  };
}

const rows = [];
for (let i = 0; i < count; i++) {
  const n = from + i;
  const level = LevelGen.generate(opts(n), pack);
  const s = LevelGen.stats(level, pack);
  const file = path.join(outDir, `level-${String(n).padStart(2, '0')}.json`);
  await fs.writeFile(file, JSON.stringify(level, null, 2), 'utf8');
  rows.push({
    no: n, name: level.name, total: s.total, types: s.typeCount, junk: level.meta.junkCount || 0,
    perType: s.perType, free: s.freeAtStart, maxBlocked: s.maxBlocked,
    tray: s.tray, solvable: s.solvable, seed: level.seed,
  });
}

console.log('| 关 | 场景 | 物品 | 类别 | 干扰 | 每类 | 暂存区 | 开局可收 | 峰值被压 | 可解 |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
console.log(`| ${r.no} | ${r.name} | ${r.total} | ${r.types} | ${r.junk} | ${r.perType} | ${r.tray ? '开' : '关'} | ${r.free} | ${r.maxBlocked} | ${r.solvable ? '是' : '否'} |`);
}
const totals = rows.map(r => r.total);
const frees = rows.map(r => r.free);
console.log('');
console.log(`份数=${rows.length} 物品范围=${Math.min(...totals)}–${Math.max(...totals)} 开局可收范围=${Math.min(...frees)}–${Math.max(...frees)} 全部可解=${rows.every(r => r.solvable)}`);
console.log('输出目录: ' + outDir);