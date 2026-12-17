// 风格校准：用从参考图提炼的「配色 + 描边 + 光照」重画 3 件素材，和参考图并排比对
// 用法: node tools/gen-style-test.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const OUT = path.join(PROJ, '.tmp-style');
await fs.mkdir(OUT, { recursive: true });

// 从参考图提炼的风格描述
const STYLE = 'in the exact art style of a warm hand-drawn cartoon food illustration: amber and golden brown color palette, saturated warm colors, thick 5px dark chocolate brown outlines, soft cel shading with a warm highlight on the upper left of each shape, subtle inner shadow, slight paper grain texture, no pastel pink, no neon, no flat vector look';

const ITEMS = [
  { name: 'plate', p: 'a round white ceramic dinner plate with a thin warm-grey rim, seen from directly above' },
  { name: 'croissant', p: 'two golden butter croissants with flaky layers, seen from directly above' },
  { name: 'cookies', p: 'six chocolate chip cookies with visible chips, arranged loosely, seen from directly above' },
];

for (const it of ITEMS) {
  const out = path.join(OUT, `${it.name}.png`);
  console.log(it.name, '生成中 …');
  execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'generate',
    '-p', `${it.p}, ${STYLE}, centered, filling 80 percent of the frame, pure chroma green background (#00FF00), no cast shadow, no text`,
    '-m', 'minimax-h3-image', '-W', '1024', '-H', '1024', '-o', out], { cwd: AIGC, stdio: 'inherit' });
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', out,
    '-vf', 'colorkey=0x00FF00:0.30:0.08,format=rgba', '-y', path.join(OUT, `${it.name}-alpha.png`)]);
}
console.log('风格测试素材完成');
