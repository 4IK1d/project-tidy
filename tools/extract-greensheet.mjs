// 从绿幕精灵图里切出所有物件（绿幕抠图 + 连通域 + 裁边），并输出清单
// 用法: node tools/extract-greensheet.mjs <图> <输出目录>
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const src = process.argv[2];
const outDir = process.argv[3] || path.join(PROJ, '.tmp-src4/items');
if (!src) { console.error('用法: node tools/extract-greensheet.mjs <图> <outDir>'); process.exit(1); }
await fs.mkdir(outDir, { recursive: true });

// 复制到 proto 下，用本地 http 加载（避免 file:// 与 data URL 的解码/跨域问题）
const protoDir = path.join(PROJ, 'proto');
const tmpName = '_sheet_input.png';
await fs.copyFile(src, path.join(protoDir, tmpName));
const url = `http://127.0.0.1:5178/proto/${tmpName}`;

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

  // 绿幕判定：g 明显高于 r、b
  const isGreen = (p) => {
    const r = d[p], g = d[p + 1], b = d[p + 2];
    return g > 90 && g > r * 1.28 && g > b * 1.28 && r < 190;
  };
  const fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) fg[i] = isGreen(i * 4) ? 0 : 1;

  // 闭运算：填掉物件内部的绿色空隙（盘子中央等）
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
  let mask = morph(fg, 2, false);
  mask = morph(mask, 2, true);

  // 连通域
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
    if (area > 200) comps.push({ minX, minY, maxX, maxY, area });
  }
  comps.sort((a, b) => (Math.round(a.minY / 40) - Math.round(b.minY / 40)) || (a.minX - b.minX));

  // 裁切（保留原始颜色，绿幕像素透明）
  const crops = [];
  for (const c of comps) {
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

  return { W, H, crops };
});

await browser.close();
await fs.rm(path.join(protoDir, tmpName), { force: true });

const items = [];
for (let i = 0; i < res.crops.length; i++) {
  const c = res.crops[i];
  const name = `item-${String(i + 1).padStart(3, '0')}.png`;
  await fs.writeFile(path.join(outDir, name), Buffer.from(c.png.split(',')[1], 'base64'));
  items.push({ name, x: c.x, y: c.y, w: c.w, h: c.h });
}
await fs.writeFile(path.join(outDir, 'items.json'), JSON.stringify({ source: src, W: res.W, H: res.H, items }, null, 2));
console.log(JSON.stringify({ count: items.length, outDir }, null, 1));
