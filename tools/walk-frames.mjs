// 从走动画视频里等距抽 4 帧 → 抠绿 → 裁边 → 输出 4 张 PNG + 一张横向预览
// 用法: node tools/walk-frames.mjs <video.mp4> <outDir> [帧数=4]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const video = process.argv[2];
const outDir = process.argv[3] || '.tmp-poses/walk';
const count = Number(process.argv[4] || 4);
if (!video) { console.error('用法: node tools/walk-frames.mjs <video.mp4> <outDir> [帧数]'); process.exit(1); }

await fs.mkdir(outDir, { recursive: true });

// 1) 取时长
const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nk=1:nw=1', video], { encoding: 'utf8' }).trim();
const dur = Number(probe);
if (!dur || !isFinite(dur)) { console.error('读不到视频时长:', probe); process.exit(1); }

// 2) 等距取帧（避开首尾各 5%，首尾帧通常是静止/过渡）
const frames = [];
for (let i = 0; i < count; i++) {
  const t = dur * (0.05 + (0.9 * i) / Math.max(1, count - 1));
  const out = path.join(outDir, `walk-${i + 1}.png`);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(t), '-i', video, '-frames:v', '1', '-vf', 'colorkey=0x00FF00:0.30:0.08,format=rgba', '-y', out]);
  frames.push(out);
}

// 3) 统一画布并把 4 帧排成一张预览
const W = 256, H = 256;
for (const f of frames) {
  const tmp = f.replace('.png', '-fit.png');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', f, '-vf', `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`, '-y', tmp]);
  await fs.rename(tmp, f);
}
const sheet = path.join(outDir, 'walk-sheet.png');
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error',
  '-i', frames[0], '-i', frames[1], '-i', frames[2], '-i', frames[3],
  '-filter_complex', '[0][1][2][3]hstack=inputs=4', '-y', sheet]);

console.log(JSON.stringify({ duration: dur, frames, sheet }, null, 1));
