// 把餐桌场景的贴图做一次「竖向压缩」，模拟 30° 俯视下物体的透视缩短
// 平放件压缩少（0.95），立放件压缩多（0.80）
// 用法: node tools/squash-table-items.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const DIR = path.join(PROJ, 'assets/props/table');

const FLAT = new Set(['plate-stack', 'cutlery', 'napkin', 'tablecloth', 'fruit-bowl']);
const FACTOR_FLAT = 0.95;
const FACTOR_STAND = 0.80;

const files = (await fs.readdir(DIR)).filter(f => f.endsWith('-alpha.png'));
for (const f of files) {
  const name = f.replace('-alpha.png', '');
  if (name.endsWith('-sq')) continue;
  const factor = FLAT.has(name) ? FACTOR_FLAT : FACTOR_STAND;
  const src = path.join(DIR, f);
  const dst = path.join(DIR, name + '-sq.png');
  // 先读出高度再算目标高度
  const buf = await fs.readFile(src);
  const h = buf.readUInt32BE(20);
  const w = buf.readUInt32BE(16);
  const newH = Math.max(8, Math.round(h * factor));
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', src,
    '-vf', `scale=${w}:${newH}:flags=lanczos`, '-y', dst]);
  console.log(name, `${w}x${h} → ${w}x${newH} (×${factor})`);
}
console.log('竖向压缩完成');
