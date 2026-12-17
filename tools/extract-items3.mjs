// 用「木色背景反选」分割成品图：木桌像素 = 背景，其余 = 物品
// 适用于我们这套「浅木桌面 + 白瓷盘/彩色食物」的效果图
// 用法: node tools/extract-items3.mjs [url] [outDir]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const url = process.argv[2] || 'http://127.0.0.1:5178/proto/_breakfast.png';
const outDir = process.argv[3] || path.join(PROJ, '.tmp-scene/extracted3');
await fs.mkdir(path.join(outDir, 'items'), { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 900, height: 1400 } });
await page.goto(url, { waitUntil: 'load' });

const res = await page.evaluate(() => {
  const img = document.images[0];
  const W = img.naturalWidth, H = img.naturalHeight;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, W, H).data;

  // 1) 木色判定：色相 20–50°、饱和度 0.15–0.45、明度 0.7–1
  const isWood = (p) => {
    const r = d[p] / 255, g = d[p + 1] / 255, b = d[p + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const v = mx, s = mx === 0 ? 0 : (mx - mn) / mx;
    let h = 0;
    if (mx !== mn) {
      if (mx === r) h = 60 * (((g - b) / (mx - mn)) % 6);
      else if (mx === g) h = 60 * ((b - r) / (mx - mn) + 2);
      else h = 60 * ((r - g) / (mx - mn) + 4);
    }
    if (h < 0) h += 360;
    return h >= 18 && h <= 52 && s >= 0.15 && s <= 0.46 && v >= 0.68;
  };

  // 2) 前景 = 非木色
  const fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) fg[i] = isWood(i * 4) ? 0 : 1;

  // 3) 只保留「远离图像边缘」的前景，去掉桌子暗角
  const border = 6;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < border || y < border || x >= W - border || y >= H - border) fg[y * W + x] = 0;
  }

  // 4) 形态学闭运算，把盘子内部填满
  const morph = (m, r, erode) => {
    const o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!erode) {
        if (!m[y * W + x]) continue;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < W && ny < H) o[ny * W + nx] = 1;
        }
      } else {
        let keep = 1;
        for (let dy = -r; dy <= r && keep; dy++) for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || !m[ny * W + nx]) { keep = 0; break; }
        }
        o[y * W + x] = keep;
      }
    }
    return o;
  };
  let mask = morph(fg, 3, false);
  mask = morph(mask, 3, true);

  // 5) 连通域
  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  const comps = [];
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || seen[i]) continue;
    let top = 0; stack[top++] = i; seen[i] = 1;
    let minX = W, minY = H, maxX = -1, maxY = -1, area = 0;
    while (top) {
      const idx = stack[--top];
      const x = idx % W, y = (idx - x) / W;
      area++;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        if (mask[ni] && !seen[ni]) { seen[ni] = 1; stack[top++] = ni; }
      }
    }
    comps.push({ minX, minY, maxX, maxY, area });
  }

  const kept = comps.filter(c => {
    const w = c.maxX - c.minX + 1, h = c.maxY - c.minY + 1;
    const fill = c.area / (w * h);
    return c.area > 2000 && w > 45 && h > 35 && w < W * 0.85 && fill > 0.15;
  }).sort((a, b) => (a.minY - b.minY) || (a.minX - b.minX));

  // 6) 抠图（用原始 fg，不用闭运算后的 mask，边缘更贴）
  const crops = [];
  for (const c of kept) {
    const pad = 2;
    const x0 = Math.max(0, c.minX - pad), y0 = Math.max(0, c.minY - pad);
    const w = Math.min(W, c.maxX + pad + 1) - x0, h = Math.min(H, c.maxY + pad + 1) - y0;
    const cc = document.createElement('canvas'); cc.width = w; cc.height = h;
    const g2 = cc.getContext('2d');
    const im2 = g2.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = (y0 + y) * W + (x0 + x);
      if (!fg[si]) continue;
      const di = (y * w + x) * 4;
      im2.data[di] = d[si * 4]; im2.data[di + 1] = d[si * 4 + 1]; im2.data[di + 2] = d[si * 4 + 2]; im2.data[di + 3] = 255;
    }
    g2.putImageData(im2, 0, 0);
    crops.push({ x: x0, y: y0, w, h, png: cc.toDataURL('image/png') });
  }

  const pv = document.createElement('canvas'); pv.width = W; pv.height = H;
  const p2 = pv.getContext('2d');
  p2.drawImage(img, 0, 0, W, H);
  p2.lineWidth = 3; p2.strokeStyle = '#ff3b30'; p2.fillStyle = '#ff3b30'; p2.font = 'bold 18px sans-serif';
  crops.forEach((c, i) => { p2.strokeRect(c.x, c.y, c.w, c.h); p2.fillText(String(i + 1), c.x + 3, c.y + 18); });

  return { W, H, crops, preview: pv.toDataURL('image/png'), comps: comps.length };
});

await browser.close();

const items = [];
for (let i = 0; i < res.crops.length; i++) {
  const c = res.crops[i];
  const name = `item-${String(i + 1).padStart(2, '0')}.png`;
  await fs.writeFile(path.join(outDir, 'items', name), Buffer.from(c.png.split(',')[1], 'base64'));
  items.push({ name, x: c.x, y: c.y, w: c.w, h: c.h,
    nx: +((c.x + c.w / 2) / res.W).toFixed(4),
    ny: +((c.y + c.h) / res.H).toFixed(4),
    nw: +(c.w / res.W).toFixed(4) });
}
await fs.writeFile(path.join(outDir, 'items.json'), JSON.stringify({ source: url, W: res.W, H: res.H, items }, null, 2));
await fs.writeFile(path.join(outDir, 'preview.png'), Buffer.from(res.preview.split(',')[1], 'base64'));
console.log(JSON.stringify({ items: items.length, comps: res.comps, outDir }, null, 1));
