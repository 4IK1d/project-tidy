// 从 sheetA 里把「便便」单独切出来（绿幕 + 连通域，限定在便便所在区域）
// 用法: node tools/extract-poop.mjs
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const src = path.join(PROJ, 'assets/source/sheetA-fixed.png');
const buf = await fs.readFile(src);
const dataUrl = 'data:image/png;base64,' + buf.toString('base64');

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

const out = await page.evaluate(async (dataUrl) => {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0);
  const id = c.getImageData(0, 0, W, H); const px = id.data;

  // 只看便便所在的那块区域
  const R = { x0: 1740, y0: 900, x1: 1900, y1: 1050 };
  const isGreen = (p) => px[p + 1] > 120 && px[p + 1] > px[p] * 1.35 && px[p + 1] > px[p + 2] * 1.35;

  const seen = new Uint8Array(W * H);
  let best = null;
  const stack = new Int32Array(W * H);
  for (let y = R.y0; y < R.y1; y++) {
    for (let x = R.x0; x < R.x1; x++) {
      const i = y * W + x;
      if (seen[i] || isGreen(i * 4)) continue;
      let top = 0; stack[top++] = i; seen[i] = 1;
      let minX = W, minY = H, maxX = -1, maxY = -1, area = 0;
      while (top) {
        const idx = stack[--top];
        const xx = idx % W, yy = (idx - xx) / W;
        area++;
        if (xx < minX) minX = xx; if (xx > maxX) maxX = xx;
        if (yy < minY) minY = yy; if (yy > maxY) maxY = yy;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = xx + dx, ny = yy + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const ni = ny * W + nx;
          if (!seen[ni] && !isGreen(ni * 4)) { seen[ni] = 1; stack[top++] = ni; }
        }
      }
      if (area > 300 && (!best || area > best.area)) best = { minX, minY, maxX, maxY, area };
    }
  }
  if (!best) return null;

  const pad = 4;
  const x0 = Math.max(0, best.minX - pad), y0 = Math.max(0, best.minY - pad);
  const x1 = Math.min(W - 1, best.maxX + pad), y1 = Math.min(H - 1, best.maxY + pad);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const cc = document.createElement('canvas'); cc.width = w; cc.height = h;
  const cx = cc.getContext('2d');
  cx.drawImage(img, x0, y0, w, h, 0, 0, w, h);
  const cid = cx.getImageData(0, 0, w, h); const d = cid.data;
  for (let p = 0; p < d.length; p += 4) {
    const r = d[p], g = d[p + 1], b = d[p + 2];
    if (g > 120 && g > r * 1.25 && g > b * 1.25) d[p + 3] = 0;
  }
  cx.putImageData(cid, 0, 0);
  return { w, h, dataUrl: cc.toDataURL('image/png') };
}, dataUrl);

if (!out) { console.error('没找到便便'); process.exit(1); }
await fs.writeFile(path.join(PROJ, 'assets/farm/decor/poop.png'), Buffer.from(out.dataUrl.split(',')[1], 'base64'));
console.log(`poop.png ${out.w}x${out.h}`);
await browser.close();
