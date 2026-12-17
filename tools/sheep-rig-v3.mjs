// 羊走 v3：从原图取腿部配色，画带收窄的腿 + 蹄子，按对角相位旋转
// 用法: node tools/sheep-rig-v3.mjs [输出目录] [帧数=8] [画布=256]
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const outDir = process.argv[2] || path.join(PROJ, '.tmp-poses/sheep-rig-v3');
const FRAMES = Number(process.argv[3] || 8);
const CANVAS = Number(process.argv[4] || 256);
const bodyDataUrl = 'data:image/png;base64,' + (await fs.readFile(path.join(PROJ, 'assets/farm/items/items-07.png'))).toString('base64');

await fs.mkdir(outDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

const res = await page.evaluate(async ({ bodyDataUrl, FRAMES, CANVAS }) => {
  const img = new Image(); img.src = bodyDataUrl; await img.decode();
  const W = img.width, H = img.height;
  const src = document.createElement('canvas'); src.width = W; src.height = H;
  const sc = src.getContext('2d', { willReadFrequently: true });
  sc.drawImage(img, 0, 0);
  const data = sc.getImageData(0, 0, W, H).data;

  const isBrown = (p) => {
    const r = data[p], g = data[p + 1], b = data[p + 2], a = data[p + 3];
    return a > 60 && r > 55 && r < 200 && g > 25 && g < 150 && b < 120 && r > g + 12 && g >= b - 6;
  };

  // 1) 从原图下半部采样腿部主色 + 深色（蹄）
  const colors = [];
  for (let y = Math.floor(H * 0.62); y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 4;
      if (isBrown(p)) colors.push([data[p], data[p + 1], data[p + 2]]);
    }
  }
  const avg = colors.length ? colors.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]).map(v => Math.round(v / colors.length)) : [139, 90, 43];
  const legRGB = avg;
  const hoofRGB = [Math.round(avg[0] * 0.55), Math.round(avg[1] * 0.55), Math.round(avg[2] * 0.55)];
  const outline = 'rgba(58,36,18,0.95)';

  // 2) 抹掉原图的腿（下半区的棕色），保留身体
  const bodyCv = document.createElement('canvas'); bodyCv.width = W; bodyCv.height = H;
  const bc = bodyCv.getContext('2d');
  bc.drawImage(img, 0, 0);
  const bid = bc.getImageData(0, 0, W, H); const bd = bid.data;
  for (let y = Math.floor(H * 0.55); y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 4;
      const r = bd[p], g = bd[p + 1], b = bd[p + 2], a = bd[p + 3];
      const brownish = r > 55 && r < 205 && g > 20 && g < 155 && b < 125 && r > g + 8 && g >= b - 10;
      const darkEdge = r < 135 && g < 110 && b < 95;   // 腿的深色描边残留
      if (a > 0 && (brownish || darkEdge)) bd[p + 3] = 0;
    }
  }
  bc.putImageData(bid, 0, 0);

  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (bd[(y * W + x) * 4 + 3] > 40) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const legRoom = CANVAS * 0.30;
  const scale = Math.min((CANVAS * 0.90) / bw, (CANVAS - legRoom - 4) / bh);
  const dw = Math.round(bw * scale), dh = Math.round(bh * scale);
  const bodyX = Math.round((CANVAS - dw) / 2);
  const bodyY = Math.round(CANVAS - legRoom - dh);

  // 3) 腿：上宽下窄 + 蹄子 + 描边
  const legW = CANVAS * 0.062;
  const legLen = legRoom * 1.02;
  const drawLeg = (ctx, x, y, angle, dark) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const shade = dark ? 0.78 : 1;
    const fill = `rgb(${Math.round(legRGB[0] * shade)},${Math.round(legRGB[1] * shade)},${Math.round(legRGB[2] * shade)})`;
    const hoof = `rgb(${Math.round(hoofRGB[0] * shade)},${Math.round(hoofRGB[1] * shade)},${Math.round(hoofRGB[2] * shade)})`;
    const wTop = legW, wBottom = legW * 0.72, len = legLen * (dark ? 0.94 : 1);
    const hoofH = legW * 0.55;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.4, CANVAS * 0.011);
    ctx.strokeStyle = outline;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-wTop / 2, 0);
    ctx.lineTo(wTop / 2, 0);
    ctx.quadraticCurveTo(wTop / 2, len * 0.55, wBottom / 2, len - hoofH);
    ctx.lineTo(-wBottom / 2, len - hoofH);
    ctx.quadraticCurveTo(-wTop / 2, len * 0.55, -wTop / 2, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 蹄
    ctx.fillStyle = hoof;
    ctx.beginPath();
    ctx.roundRect(-wBottom / 2 - 1, len - hoofH, wBottom + 2, hoofH + 1, hoofH * 0.45);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  };

  const legs = [
    { fx: 0.24, fy: 0.84, phase: Math.PI, dark: true, len: 0.95 },
    { fx: 0.70, fy: 0.84, phase: 0, dark: true, len: 0.95 },
    { fx: 0.31, fy: 0.86, phase: 0, dark: false, len: 1 },
    { fx: 0.77, fy: 0.86, phase: Math.PI, dark: false, len: 1 },
  ];

  const out = [];
  for (let f = 0; f < FRAMES; f++) {
    const t = (f / FRAMES) * Math.PI * 2;
    const cv = document.createElement('canvas'); cv.width = CANVAS; cv.height = CANVAS;
    const ctx = cv.getContext('2d');
    const bob = Math.sin(t * 2) * CANVAS * 0.007;
    for (const leg of legs) {
      drawLeg(ctx, bodyX + dw * leg.fx, bodyY + dh * leg.fy + bob, Math.sin(t + leg.phase) * 0.50, leg.dark);
    }
    ctx.drawImage(bodyCv, minX, minY, bw, bh, bodyX, bodyY + bob, dw, dh);
    out.push(cv.toDataURL('image/png'));
  }
  return { frames: out, color: legRGB, hoof: hoofRGB, bbox: [bw, bh], scale: +scale.toFixed(3) };
}, { bodyDataUrl, FRAMES, CANVAS });

await browser.close();
const files = [];
for (let i = 0; i < res.frames.length; i++) {
  const f = path.join(outDir, `v3-${i + 1}.png`);
  await fs.writeFile(f, Buffer.from(res.frames[i].split(',')[1], 'base64'));
  files.push(f);
}
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-framerate', '10', '-i', path.join(outDir, 'v3-%d.png'), '-loop', '0', '-y', path.join(outDir, 'v3-preview.gif')]);
console.log(JSON.stringify({ dir: outDir, frames: files.length, legColor: res.color, hoofColor: res.hoof, bbox: res.bbox }, null, 1));
