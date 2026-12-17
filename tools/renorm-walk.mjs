// 重新规整走帧：按「包围盒宽度」缩放（宽度比高度稳定，腿张开不会改变宽度），底部对齐
// 用法: node tools/renorm-walk.mjs [目标宽度=140] [画布=192]
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const ROOT = path.join(PROJ, 'assets/anim/walk');
const TARGET_W = Number(process.argv[2] || 140);
const CANVAS = Number(process.argv[3] || 192);

const dirs = (await fs.readdir(ROOT, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name);
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

for (const kind of dirs) {
  const dir = path.join(ROOT, kind);
  const files = (await fs.readdir(dir)).filter(f => /-walk-\d\.png$/.test(f)).sort();
  if (!files.length) continue;
  for (const f of files) {
    const abs = path.join(dir, f);
    const dataUrl = 'data:image/png;base64,' + (await fs.readFile(abs)).toString('base64');
    const out = await page.evaluate(async ({ dataUrl, TARGET_W, CANVAS }) => {
      const img = new Image(); img.src = dataUrl; await img.decode();
      const W = img.width, H = img.height;
      const c0 = document.createElement('canvas'); c0.width = W; c0.height = H;
      const x0 = c0.getContext('2d', { willReadFrequently: true });
      x0.drawImage(img, 0, 0);
      const d = x0.getImageData(0, 0, W, H).data;
      let minX = W, minY = H, maxX = -1, maxY = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (d[(y * W + x) * 4 + 3] > 24) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
      if (maxX < 0) return null;
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      const s = Math.min(TARGET_W / bw, (CANVAS * 0.92) / bh);   // 以宽度为主，高度只兜底
      const dw = Math.round(bw * s), dh = Math.round(bh * s);
      const cv = document.createElement('canvas'); cv.width = CANVAS; cv.height = CANVAS;
      const c = cv.getContext('2d');
      c.drawImage(img, minX, minY, bw, bh, Math.round((CANVAS - dw) / 2), CANVAS - dh - 2, dw, dh);
      return { png: cv.toDataURL('image/png'), bw, bh, s: +s.toFixed(3) };
    }, { dataUrl, TARGET_W, CANVAS });
    if (!out) continue;
    await fs.writeFile(abs, Buffer.from(out.png.split(',')[1], 'base64'));
  }
  // 重出 GIF
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-framerate', '4', '-i', path.join(dir, kind + '-walk-%d.png'), '-loop', '0', '-y', path.join(dir, 'preview.gif')]);
  console.log(kind, 'ok');
}
await browser.close();
console.log('全部重规整完成');
