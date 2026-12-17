// 一次性：把 game-assets 配方里不适合当前项目的默认值改掉，并新增「动物姿势」变体
// 用法: node tools/patch-recipe.mjs
import fs from 'node:fs';

const p = 'D:/Projs/aigc-work/aigc-pack/recipes/game-assets/recipe.json';
const r = JSON.parse(fs.readFileSync(p, 'utf8'));
const c = r.variants.character;

// 1) posePrompt 去掉 armor 这种「角色专用」措辞，改成通用
c.posePrompt = 'same character as image 1, now {pose}, keep the same colors, line weight and body proportions as image 1, full body visible, same camera distance and framing, plain pure white background, game asset style';

// 2) 新增「动物姿势」变体
r.variants.creature = {
  label: '动物姿势（单只，保持同一只）',
  promptTemplate: 'flat cartoon game asset, single {subject}, {pose}, thick dark outline, soft cel shading, plain pure white background, full body, no text, no watermark',
  posePrompt: 'same animal as image 1, now {pose}, keep the exact same colors, thick dark outline, body proportions and facing direction as image 1, full body visible, same camera distance and framing, plain pure white background, flat cartoon game asset',
  singlePrompt: 'flat cartoon game asset, single {subject}, {pose}, thick dark outline, soft cel shading, plain pure white background, full body from head to paws, centered, no background scenery, no text',
  poseDescriptions: {
    $comment: '动物姿势代号 → 自然语言；water 只能游水、nest 只能蹲窝，生成时按 surface 过滤',
    stand: 'standing on all fours, facing left',
    lie: 'lying down with legs tucked under the body, facing left',
    sit: 'sitting upright on hind legs, facing left',
    graze: 'head lowered grazing grass, facing left',
    peck: 'standing and pecking the ground, head down, facing left',
    perch: 'perched and resting on a wooden fence, facing left',
    swim: 'floating on water, body half submerged, facing left',
  },
  defaults: { model: 'klein', size: 512, mode: 'single', steps: 6, seed: 20261213 },
  postprocess: ['matte:auto', 'trim', 'normalize'],
  acceptance: ['主体完整、四角透明', '配色与描边粗细和参考图一致', '脚底接触点落在地面基线上'],
};

// 3) 新增风格 preset
c.stylePresets['farm-cartoon'] = {
  model: 'klein',
  lora: 'none',
  note: '厚描边、软阴影的卡通农场风，和 project-tidy 现有素材同风格；klein 支持 edit，可保持同一只动物',
};

r.history = r.history || [];
r.history.push({
  at: '2026-12-13',
  by: 'project-tidy',
  change: 'posePrompt 去 armor 化；新增 creature 变体与 farm-cartoon 预设（为农场收纳项目做多姿势素材）',
});

fs.writeFileSync(p, JSON.stringify(r, null, 2));
console.log('variants:', Object.keys(r.variants).join(', '));
console.log('presets:', Object.keys(c.stylePresets).join(', '));
console.log('creature.poses:', Object.keys(r.variants.creature.poseDescriptions).join(', '));
