// 检测成品图里的「盘子/碗」位置（白瓷盘 = 高明度低饱和），输出可用的摆位槽
// 用法: node tools/detect-slots.mjs [url] [outJson]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const url = process.argv[2] || 'http://127.0.0.1:5178/proto/_breakfast.png';
const outJson = process.argv[3] || path.join(PROJ, '.tmp-scene/slots.json');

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

  // 白瓷：明度高、饱和度低
  const white = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const p = i * 4;
    const r = d[p] / 255, g = d[p + 1] / 255, b = d[p + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const v = mx, s = mx === 0 ? 0 : (mx - mn) / mx;
    if (v > 0.93 && s < 0.18) white[i] = 1;
  }
  // 闭运算填补盘内食物造成的空洞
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
  let mask = morph(white, 4, false);
  mask = morph(mask, 4, true);

  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  const blobs = [];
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
    const w = maxX - minX + 1, h = maxY - minY + 1;
    if (area > 3500 && w > 60 && h > 50 && w < W * 0.8 && h < H * 0.4) {
      blobs.push({ x: minX, y: minY, w, h, area, cx: Math.round((minX + maxX) / 2), cy: Math.round((minY + maxY) / 2) });
    }
  }
  blobs.sort((a, b) => a.cy - b.cy || a.cx - b.cx);

  // 预览：画圆
  const pv = document.createElement('canvas'); pv.width = W; pv.height = H;
  const p2 = pv.getContext('2d');
  p2.drawImage(img, 0, 0, W, H);
  p2.lineWidth = 3; p2.strokeStyle = '#00b34a'; p2.fillStyle = '#00b34a'; p2.font = 'bold 16px sans-serif';
  blobs.forEach((b, i) => {
    p2.beginPath();
    p2.ellipse(b.cx, b.cy, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
    p2.stroke();
    p2.fillText(String(i + 1), b.cx - 8, b.cy + 6);
  });
  return { W, H, blobs, preview: pv.toDataURL('image/png') };
});

await browser.close();
await fs.writeFile(outJson, JSON.stringify({
  source: url, W: res.W, H: res.H,
  slots: res.blobs.map((b, i) => ({
    index: i + 1,
    nx: +(b.cx / res.W).toFixed(4),
    ny: +(b.cy / res.H).toFixed(4),
    nw: +(b.w / res.W).toFixed(4),
    nh: +(b.h / res.H).toFixed(4),
    diameterPx: b.w,
  })),
}, null, 2));
await fs.writeFile(path.join(path.dirname(outJson), 'slots-preview.png'), Buffer.from(res.preview.split(',')[1], 'base64'));
console.log(JSON.stringify({ slots: res.blobs.length, outJson, preview: path.join(path.dirname(outJson), 'slots-preview.png') }, null, 1));
