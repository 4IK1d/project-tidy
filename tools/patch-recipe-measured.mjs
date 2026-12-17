// 记录 2026-12-13 的多模型对比结果，并把 creature 变体的默认模型改成实测最好的那个
// 用法: node tools/patch-recipe.mjs
import fs from 'node:fs';

const p = 'D:/Projs/aigc-work/aigc-pack/recipes/game-assets/recipe.json';
const r = JSON.parse(fs.readFileSync(p, 'utf8'));
const cr = r.variants.creature;

cr.defaults = { model: 'minimax-h3-image', size: 1024, mode: 'single', steps: 6 };
cr.measured = {
  at: '2026-12-13',
  hardware: 'RTX 3080 10GB',
  input: 'games/project-tidy/assets/farm/items/items-15.png（橘猫站姿，垫白底 512²）',
  prompt: 'same animal as image 1, now lying down with legs tucked under the body, facing left, keep colors / thick outline / proportions',
  runs: [
    { model: 'klein', mode: 'edit', size: '768²', steps: 4, seconds: 13.4, verdict: '可用：物种与配色基本保住，线条略简，细节少' },
    { model: 'klein', mode: 'edit', size: '768²', steps: 4, seconds: 7.0, verdict: 'prompt 里强写「白猫」会覆盖参考图配色，说明颜色由文字优先，不能用来锁身份' },
    { model: 'minimax-h3-image', mode: 'edit', size: '1024²', steps: 6, seconds: 59.6, verdict: '最佳：造型干净、描边统一、配色与参考一致' },
    { model: 'hidream-o1', mode: 'edit', size: '1024²', steps: 50, seconds: 43.7, verdict: '不可用：把猫画成狮子，物种漂移' },
    { model: 'moss', mode: 't2i', size: '768²', steps: 12, seconds: 17.7, verdict: '不可用（姿势）：细线风格与本项目厚描边不符，且 t2i 无法锁同一只' }
  ],
  conclusion: '锁身份要「参考图 + 少写外貌词」；写「白猫」这类颜色词会覆盖参考图。质量最小化用 minimax，速度优先用 klein。',
};

cr.stylePresets = cr.stylePresets || {};
cr.stylePresets['farm-cartoon'] = {
  model: 'minimax-h3-image',
  lora: 'none',
  note: '厚描边卡通农场风；实测与本项目素材最接近，单张约 60 秒',
};
cr.stylePresets['farm-cartoon-fast'] = {
  model: 'klein',
  lora: 'none',
  note: '同风格的快速版，单张约 7–13 秒，细节较少，适合批量试姿势',
};

r.history = r.history || [];
r.history.push({
  at: '2026-12-13',
  by: 'project-tidy',
  change: 'creature 默认模型改为 minimax-h3-image；补 measured（4 个模型实测）与两个 farm-cartoon 预设',
});

fs.writeFileSync(p, JSON.stringify(r, null, 2));
console.log('creature.defaults:', JSON.stringify(cr.defaults));
console.log('measured runs:', cr.measured.runs.length);
console.log('presets:', Object.keys(r.variants.character.stylePresets).join(', '));
