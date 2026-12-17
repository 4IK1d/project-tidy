// 修 farm 配方的 defaults / entry，并把单只姿势的调用方式写清楚
// 用法: node games/project-tidy/tools/patch-farm-recipe.mjs
import fs from 'node:fs';

const p = 'D:/Projs/aigc-work/aigc-pack/recipes/game-assets-farm/recipe.json';
const r = JSON.parse(fs.readFileSync(p, 'utf8'));
const v = r.variants.creature;

v.defaults = { model: 'minimax-h3-image', size: 512, mode: 'single', steps: 6, cols: 1, rows: 1, tolerance: 28 };
v.entry = 'node bin/aigc.mjs edit -p "<见 posePrompt>" -r <ref.png> -m minimax-h3-image -o out.png';
r.entry = 'node bin/aigc.mjs edit -p "<见 posePrompt>" -r <ref.png> -m minimax-h3-image -o out.png';

r.pitfalls = r.pitfalls || [];
r.pitfalls.push({
  id: 'single-pose-use-edit-not-game-assets',
  note: 'game-assets 是给「网格雪碧图」用的包装（要求 cols/rows、走 sheet.py 切片）；单只动物换姿势直接用 edit 子命令，参数少、可控。',
});

r.history = r.history || [];
r.history.push({
  at: '2026-12-13',
  by: 'project-tidy',
  change: '补 defaults（size/cols/rows/tolerance）；entry 改为 edit 子命令；补一条 pitfall',
});

fs.writeFileSync(p, JSON.stringify(r, null, 2));
console.log('defaults:', JSON.stringify(v.defaults));
console.log('entry:', r.entry);
