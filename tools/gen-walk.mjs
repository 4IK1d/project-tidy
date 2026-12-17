// 批量生成「4 帧走动」素材：绿幕出图 → 抠绿 → 规整 → 打包 manifest
// 用法: node tools/gen-walk.mjs <物种key> [物种key...]
// 约定: assets/farm/items/<key>.png 作为参考图，输出 assets/anim/walk/<key>/
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const ITEMS = path.join(PROJ, 'assets/farm/items');

// 物种 → 参考图 + 中文名 + 体型（决定画面里的腿长比例词）
const SPECIES = {
  'items-01': { name: '卡车', walk: false },
  'items-02': { name: '奶牛', walk: true, kind: 'cow' },
  'items-03': { name: '马', walk: true, kind: 'horse' },
  'items-05': { name: '山羊', walk: true, kind: 'goat' },
  'items-06': { name: '白鹅', walk: true, kind: 'goose' },
  'items-07': { name: '绵羊', walk: true, kind: 'sheep' },
  'items-08': { name: '猪', walk: true, kind: 'pig' },
  'items-09': { name: '驴', walk: true, kind: 'donkey' },
  'items-10': { name: '公鸡', walk: true, kind: 'rooster' },
  'items-11': { name: '母鸡', walk: true, kind: 'hen' },
  'items-12': { name: '白鸭', walk: true, kind: 'duck' },
  'items-13': { name: '兔', walk: true, kind: 'rabbit' },
  'items-14': { name: '狗', walk: true, kind: 'dog' },
  'items-15': { name: '猫', walk: true, kind: 'cat' },
  'items-16': { name: '小鸡', walk: true, kind: 'chick' },
};

const POSES = [
  'near-side foreleg forward and planted and far-side hind leg forward and planted, the other two legs lifted and tucked back',
  'all four legs gathered under the body, legs close together, body slightly lowered',
  'far-side foreleg forward and planted and near-side hind leg forward and planted, the other two legs lifted and tucked back',
  'all four legs gathered under the body, legs close together, body slightly raised',
];
const BIRD_POSES = [
  'one leg forward and planted, the other leg lifted and tucked up under the body',
  'both legs together under the body, body slightly lowered',
  'the other leg forward and planted, the first leg lifted and tucked up',
  'both legs together under the body, body slightly raised',
];

const keys = process.argv.slice(2).filter(k => SPECIES[k] && SPECIES[k].walk);
if (!keys.length) { console.error('用法: node tools/gen-walk.mjs ' + Object.keys(SPECIES).filter(k => SPECIES[k].walk).join(' ')); process.exit(1); }

async function sh(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    import('node:child_process').then(({ spawn }) => {
      const p = spawn(cmd, args, { stdio: 'inherit', ...opts });
      p.on('exit', c => (c === 0 ? resolve() : reject(new Error(cmd + ' exit ' + c))));
      p.on('error', reject);
    });
  });
}

for (const key of keys) {
  const sp = SPECIES[key];
  const outDir = path.join(PROJ, 'assets/anim/walk', sp.kind);
  await fs.mkdir(outDir, { recursive: true });
  const isBird = ['goose', 'rooster', 'hen', 'duck', 'chick'].includes(sp.kind);
  const poses = isBird ? BIRD_POSES : POSES;

  // 参考图垫绿底
  const ref = path.join(outDir, '_ref.png');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x00FF00:s=512x512',
    '-i', path.join(ITEMS, key + '.png'), '-filter_complex', '[0][1]overlay=(W-w)/2:(H-h)/2', '-frames:v', '1', '-y', ref]);

  for (let i = 0; i < 4; i++) {
    const raw = path.join(outDir, `_raw-${i + 1}.png`);
    const prompt = `same animal as image 1, side view facing left, keep the exact same colors, thick dark outline and body proportions as image 1, do not change the species, full body visible, pure chroma green background (#00FF00), flat cartoon game asset, walking cycle keyframe, correct gait with diagonal leg pairs (never move both legs on the same side forward at once): ${poses[i]}`;
    console.log(`[${sp.name}] 帧 ${i + 1}/4 …`);
    execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'edit', '-p', prompt, '-r', ref, '-m', 'minimax-h3-image', '-o', raw], { cwd: AIGC, stdio: 'inherit' });
    // 抠绿
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', raw, '-vf', 'colorkey=0x00FF00:0.30:0.08,format=rgba', '-y', path.join(outDir, `_alpha-${i + 1}.png`)]);
  }

  // 规整（统一高度、底部对齐）
  execFileSync('node', [path.join(HERE, 'normalize-frames.mjs'),
    ...([1, 2, 3, 4].map(i => path.join(outDir, `_alpha-${i}.png`))),
    outDir, '192', '150'], { stdio: 'inherit' });

  // 清理中间文件，产出统一命名
  const files = [];
  for (let i = 1; i <= 4; i++) {
    const src = path.join(outDir, `_alpha-${i}-norm.png`);
    const dst = path.join(outDir, `${sp.kind}-walk-${i}.png`);
    await fs.rename(src, dst);
    files.push(path.basename(dst));
    await fs.rm(path.join(outDir, `_raw-${i}.png`), { force: true });
    await fs.rm(path.join(outDir, `_alpha-${i}.png`), { force: true });
  }
  await fs.rm(ref, { force: true });
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-framerate', '8', '-i', path.join(outDir, sp.kind + '-walk-%d.png'), '-loop', '0', '-y', path.join(outDir, 'preview.gif')]);

  const manifest = { kind: sp.kind, label: sp.name, frames: files, fps: 8, note: '4 帧对角步态，由 minimax-h3-image 逐帧生成后抠绿规整' };
  await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`[${sp.name}] 完成 → ${outDir}`);
}
console.log('全部完成');
