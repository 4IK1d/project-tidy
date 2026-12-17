// 用「模糊背景 + 差分」分割成品图里的物品（桌面有渐变时比固定阈值稳）
// 输出: items/*.png + items.json（含归一化位置）+ preview.png
// 用法: node tools/extract-items2.mjs <http图片地址> <输出目录>
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const url = process.argv[2] || 'http://127.0.0.1:5178/proto/_breakfast.png';
const outDir = process.argv[3] || path.join(PROJ, '.tmp-scene/extracted');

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

  // 原图
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, W, H).data;

  // 背景估计：缩到 1/12 再模糊放大（近似大尺度模糊）
  const sw = Math.max(8, Math.round(W / 12)), sh = Math.max(8, Math.round(H / 12));
  const small = document.createElement('canvas'); small.width = sw; small.height = sh;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  sctx.filter = 'blur(2px)';
  sctx.drawImage(img, 0, 0, sw, sh);
  const bgd = sctx.getImageData(0, 0, sw, sh).data;

  const bgAt = (x, y) => {
    const bx = Math.min(sw - 1, Math.floor(x / W * sw));
    const by = Math.min(sh - 1, Math.floor(y / H * sh));
    const p = (by * sw + bx) * 4;
    return [bgd[p], bgd[p + 1], bgd[p + 2]];
  };

  // 前景：与局部背景差异大，或接近纯白（盘子）
  const fg = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, p = i * 4;
      const [br, bg, bb] = bgAt(x, y);
      const dr = d[p] - br, dg = d[p + 1] - bg, db = d[p + 2] - bb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      const r = d[p] / 255, g = d[p + 1] / 255, b = d[p + 2] / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const v = mx, s = mx === 0 ? 0 : (mx - mn) / mx;
      if (dist > 26 || (v > 0.95 && s < 0.12)) fg[i] = 1;
    }
  }

  // 形态学闭运算（膨胀 2 次、腐蚀 2 次），把盘子边缘补齐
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
    comps.push({ minX, minY, maxX, maxY, area });
  }

  const stats = comps.map(c => {
    const w = c.maxX - c.minX + 1, h = c.maxY - c.minY + 1;
    return { w, h, area: c.area, fill: +(c.area / (w * h)).toFixed(2) };
  }).sort((a, b) => b.area - a.area).slice(0, 20);
  const kept = comps.filter(c => {
    const w = c.maxX - c.minX + 1, h = c.maxY - c.minY + 1;
    const fill = c.area / (w * h);
    return c.area > 1200 && w > 40 && h > 30 && w < W * 0.8 && h < H * 0.5 && fill > 0.15;
  }).sort((a, b) => (a.minY - b.minY) || (a.minX - b.minX));

  // 抠图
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

  // 预览
  const pv = document.createElement('canvas'); pv.width = W; pv.height = H;
  const p2 = pv.getContext('2d');
  p2.drawImage(img, 0, 0, W, H);
  p2.lineWidth = 3; p2.strokeStyle = '#ff3b30'; p2.fillStyle = '#ff3b30'; p2.font = 'bold 18px sans-serif';
  crops.forEach((c, i) => { p2.strokeRect(c.x, c.y, c.w, c.h); p2.fillText(String(i + 1), c.x + 3, c.y + 18); });

  return { W, H, crops, preview: pv.toDataURL('image/png'), comps: comps.length, stats };
});

await browser.close();

const items = [];
for (let i = 0; i < res.crops.length; i++) {
  const c = res.crops[i];
  const name = `item-${String(i + 1).padStart(2, '0')}.png`;
  await fs.writeFile(path.join(outDir, 'items', name), Buffer.from(c.png.split(',')[1], 'base64'));
  items.push({
    name, x: c.x, y: c.y, w: c.w, h: c.h,
    nx: +((c.x + c.w / 2) / res.W).toFixed(4),
    ny: +((c.y + c.h) / res.H).toFixed(4),
    nw: +(c.w / res.W).toFixed(4),
  });
}
await fs.writeFile(path.join(outDir, 'items.json'), JSON.stringify({ source: url, W: res.W, H: res.H, items }, null, 2));
await fs.writeFile(path.join(outDir, 'preview.png'), Buffer.from(res.preview.split(',')[1], 'base64'));
console.log(JSON.stringify({ items: items.length, comps: res.comps, stats: res.stats, outDir }, null, 1));
