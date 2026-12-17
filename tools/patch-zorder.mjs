// 让餐桌场景按「底边」决定遮挡顺序：近的（底边更靠下）挡住远的
// 用法: node tools/patch-zorder.mjs
import fs from 'node:fs';

const p = 'D:/Projs/Game-Agents/games/project-tidy/proto/index.html';
let c = fs.readFileSync(p, 'utf8');

const oldSort = `function drawPile(ts) {
  const alive = state.items.filter(it => !it.gone)
    .sort((a, b) => a.layer - b.layer || a.y - b.y);`;

const newSort = `function baseOf(it) { return it.y + it.spriteH * it.scale / 2; }

/** 谁挡谁：平铺场景（餐桌）按底边排序，近的在前；其它场景按图层 */
function isBehind(a, b) {
  if (PACK && PACK.theme && PACK.theme.zByBase) {
    const d = baseOf(a) - baseOf(b);
    if (Math.abs(d) > 0.5) return d < 0;
    return a.layer < b.layer;
  }
  return a.layer < b.layer;
}

function drawPile(ts) {
  const alive = state.items.filter(it => !it.gone)
    .sort((a, b) => (isBehind(a, b) ? -1 : 1));`;

if (c.includes(oldSort)) { c = c.replace(oldSort, newSort); console.log('drawPile sorted by base'); }
else console.log('drawPile pattern not found');

let n = 0;
c = c.replaceAll('      const [lo, hi] = a.layer < b.layer ? [a, b] : [b, a];', '      const [lo, hi] = isBehind(a, b) ? [a, b] : [b, a];');
c = c.replaceAll('    const [lo, hi] = a.layer < b.layer ? [a, b] : [b, a];', '    const [lo, hi] = isBehind(a, b) ? [a, b] : [b, a];');
n = (c.match(/isBehind\(a, b\) \? \[a, b\]/g) || []).length;

fs.writeFileSync(p, c);
console.log('occlusion comparisons patched:', n);
