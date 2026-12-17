// 羊的四足步态：把身体和腿分开，腿用代码画并旋转，保证对角步态正确
// 用法: node tools/sheep-rig.mjs [输出目录] [帧数=8] [画布=256]
// 输出: 每帧 PNG（透明底）+ 拼图 + GIF
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const outDir = process.argv[2] || path.join(PROJ, '.tmp-poses/sheep-rig');
const FRAMES = Number(process.argv[3] || 8);
const CANVAS = Number(process.argv[4] || 256);
const bodyPath = path.join(PROJ, 'assets/farm/items/items-07.png');

await fs.mkdir(outDir, { recursive: true });
const bodyBuf = await fs.readFile(bodyPath);
const bodyDataUrl = 'data:image/png;base64,' + bodyBuf.toString('base64');

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

const shots = await page.evaluate(async ({ bodyDataUrl, FRAMES, CANVAS }) => {
  // 1) 载入原图，去掉四条腿（腿是棕色的，毛是米白的）
  const img = new Image(); img.src = bodyDataUrl; await img.decode();
  const W = img.width, H = img.height;
  const srcCanvas = document.createElement('canvas'); srcCanvas.width = W; srcCanvas.height = H;
  const sc = srcCanvas.getContext('2d', { willReadFrequently: true });
  sc.drawImage(img, 0, 0);
  const id = sc.getImageData(0, 0, W, H); const d = id.data;

  const isBrown = (r, g, b, a) => a > 40 && r > 60 && r < 190 && g > 30 && g < 140 && b < 110 && r > g + 18 && g > b + 5;
  // 只在图片下半部分找腿，避免误伤脸（脸也是棕的）
  const yStart = Math.floor(H * 0.45);
  for (let y = yStart; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 4;
      if (isBrown(d[p], d[p + 1], d[p + 2], d[p + 3])) d[p + 3] = 0;
    }
  }
  sc.putImageData(id, 0, 0);

  // 2) 身体包围盒
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (d[(y * W + x) * 4 + 3] > 30) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  const bw = maxX - minX + 1, bh = maxY - minY + 1;

  // 3) 缩放到画布（保持比例，底部留出腿的空间）
  const legRoom = CANVAS * 0.26;
  const scale = Math.min((CANVAS * 0.86) / bw, (CANVAS - legRoom - 8) / bh);
  const dw = Math.round(bw * scale), dh = Math.round(bh * scale);
  const bodyX = Math.round((CANVAS - dw) / 2);
  const bodyY = Math.round(CANVAS - legRoom - dh);

  // 4) 四条腿的支点（相对身体框的比例）：近前/近后/远前/远后
  const hip = (fx, fy) => ({ x: bodyX + dw * fx, y: bodyY + dh * fy });
  const legs = [
    { id: 'far-hind', x: hip(0.26, 0.80).x, y: hip(0.26, 0.80).y, len: legRoom * 0.92, dark: true, phase: Math.PI },
    { id: 'far-fore', x: hip(0.72, 0.80).x, y: hip(0.72, 0.80).y, len: legRoom * 0.92, dark: true, phase: 0 },
    { id: 'near-hind', x: hip(0.32, 0.82).x, y: hip(0.32, 0.82).y, len: legRoom, dark: false, phase: 0 },
    { id: 'near-fore', x: hip(0.78, 0.82).x, y: hip(0.78, 0.82).y, len: legRoom, dark: false, phase: Math.PI },
  ];

  const LEG_W = Math.max(9, Math.round(CANVAS * 0.058));
  const OUTLINE = legDarkOutline();
  function legDarkOutline() { return '#4a2f18'; }
  const drawLeg = (ctx, leg, angle) => {
    const upper = leg.len * 0.55;
    const lower = leg.len * 0.5;
    const knee = angle * 0.35;                     // 小腿滞后一点，形成膝弯
    ctx.save();
    ctx.translate(leg.x, leg.y);
    ctx.rotate(angle);
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.5, CANVAS * 0.012);
    ctx.strokeStyle = OUTLINE;
    ctx.fillStyle = leg.dark ? '#7a4d26' : '#9c6631';
    // 大腿
    ctx.beginPath();
    ctx.roundRect(-LEG_W / 2, 0, LEG_W, upper, LEG_W * 0.4);
    ctx.fill(); ctx.stroke();
    // 小腿（带膝弯）
    ctx.translate(0, upper);
    ctx.rotate(knee);
    ctx.fillStyle = leg.dark ? '#6b4423' : '#8b5a2b';
    ctx.beginPath();
    ctx.roundRect(-LEG_W * 0.42, 0, LEG_W * 0.84, lower, LEG_W * 0.35);
    ctx.fill(); ctx.stroke();
    // 蹄
    ctx.fillStyle = '#3d2612';
    ctx.beginPath();
    ctx.roundRect(-LEG_W * 0.52, lower - LEG_W * 0.5, LEG_W * 1.04, LEG_W * 0.62, LEG_W * 0.25);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  };

  // 5) 逐帧：对角步态（前腿与对侧后腿同相）
  const out = [];
  for (let i = 0; i < FRAMES; i++) {
    const t = (i / FRAMES) * Math.PI * 2;
    const cv = document.createElement('canvas'); cv.width = CANVAS; cv.height = CANVAS;
    const ctx = cv.getContext('2d');
    const amp = 0.42;                         // 摆幅（弧度）
    for (const leg of legs) {
      const a = Math.sin(t + leg.phase) * amp;
      drawLeg(ctx, leg, a);
    }
    const bob = Math.sin(t * 2) * (CANVAS * 0.008);
    ctx.drawImage(srcCanvas, minX, minY, bw, bh, bodyX, bodyY + bob, dw, dh);
    out.push(cv.toDataURL('image/png'));
  }
  return { frames: out, bbox: [bw, bh], scale: +scale.toFixed(3) };
}, { bodyDataUrl, FRAMES, CANVAS });

await browser.close();

const files = [];
for (let i = 0; i < shots.frames.length; i++) {
  const f = path.join(outDir, `rig-${i + 1}.png`);
  await fs.writeFile(f, Buffer.from(shots.frames[i].split(',')[1], 'base64'));
  files.push(f);
}
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-framerate', '10', '-i', path.join(outDir, 'rig-%d.png'), '-loop', '0', '-y', path.join(outDir, 'rig-preview.gif')]);
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]`).join('')}hstack=inputs=${files.length}`, '-y', path.join(outDir, 'rig-sheet.png')]);

console.log(JSON.stringify({ dir: outDir, frames: files.length, bbox: shots.bbox, scale: shots.scale }, null, 1));
