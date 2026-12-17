// 从一张「成品效果图」里把每件物品抠出来，同时记录它在图里的位置
// 前提：物品之间基本不重叠，背景是相对均匀的桌面
// 用法: node tools/extract-scene-items.mjs <scene.png> <输出目录>
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const src = process.argv[2];
const outDir = process.argv[3] || path.join(PROJ, '.tmp-scene/extracted');
if (!src) { console.error('用法: node tools/extract-scene-items.mjs <scene.png> <outDir>'); process.exit(1); }

await fs.mkdir(path.join(outDir, 'items'), { recursive: true });
const dataUrl = 'data:image/png;base64,' + (await fs.readFile(src)).toString('base64');

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

const res = await page.evaluate(async ({ dataUrl }) => {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const W = img.width, H = img.height;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const data = cx.getImageData(0, 0, W, H).data;

  // 1) 背景色：取四角平均
  const corners = [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]];
  let br = 0, bg = 0, bb = 0;
  for (const [x, y] of corners) { const p = (y * W + x) * 4; br += data[p]; bg += data[p + 1]; bb += data[p + 2]; }
  br /= 4; bg /= 4; bb /= 4;

  // 2) 前景掩码：与背景色差异够大，或明显偏亮/偏暗（盘子、阴影）
  // HSV 判定：桌面是暖色低饱和中高明度；白瓷盘 = 超高明度；食物 = 高饱和或暗色描边
  const fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const p = i * 4;
    const r = data[p] / 255, g = data[p + 1] / 255, b = data[p + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const v = mx, s = mx === 0 ? 0 : (mx - mn) / mx;
    const isPlate = v > 0.965 && s < 0.16;      // 白瓷
    const isFood = s > 0.30 && v > 0.25;        // 有色食物
    const isDark = v < 0.55;                    // 描边/深色酱汁
    if (isPlate || isFood || isDark) fg[i] = 1;
  }

  // 3) 闭运算：先膨胀再腐蚀，把盘子边缘的碎点连起来
  const dil = (m, r) => {
    const o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!m[y * W + x]) continue;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) o[ny * W + nx] = 1;
      }
    }
    return o;
  };
  const ero = (m, r) => {
    const o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let keep = 1;
      for (let dy = -r; dy <= r && keep; dy++) for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || !m[ny * W + nx]) { keep = 0; break; }
      }
      o[y * W + x] = keep;
    }
    return o;
  };
  const closed = ero(dil(dil(fg, 2), 2), 3);

  // 4) 连通域
  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  const comps = [];
  for (let i = 0; i < W * H; i++) {
    if (!closed[i] || seen[i]) continue;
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
        if (closed[ni] && !seen[ni]) { seen[ni] = 1; stack[top++] = ni; }
      }
    }
    comps.push({ minX, minY, maxX, maxY, area });
  }

  // 5) 过滤：太小的是噪点；贴边的可能是桌面暗角
  let kept = comps.filter(c => {
    const w = c.maxX - c.minX + 1, h = c.maxY - c.minY + 1;
    return c.area > 2500 && w > 50 && h > 40 && w < W * 0.9 && h < H * 0.6;
  });
  kept.sort((a, b) => (a.minY - b.minY) || (a.minX - b.minX));

  // 6) 逐个裁切（保留原始像素，透明背景）
  const crops = [];
  for (const c of kept) {
    const pad = 2;
    const x0 = Math.max(0, c.minX - pad), y0 = Math.max(0, c.minY - pad);
    const w = Math.min(W, c.maxX + pad + 1) - x0, h = Math.min(H, c.maxY + pad + 1) - y0;
    const cc = document.createElement('canvas'); cc.width = w; cc.height = h;
    const g2 = cc.getContext('2d');
    const img2 = g2.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = (y0 + y) * W + (x0 + x);
      if (!fg[si]) continue;
      const di = (y * w + x) * 4;
      img2.data[di] = data[si * 4];
      img2.data[di + 1] = data[si * 4 + 1];
      img2.data[di + 2] = data[si * 4 + 2];
      img2.data[di + 3] = 255;
    }
    g2.putImageData(img2, 0, 0);
    crops.push({ x: x0, y: y0, w, h, png: cc.toDataURL('image/png') });
  }

  // 7) 预览：画框
  const pv = document.createElement('canvas'); pv.width = W; pv.height = H;
  const p2 = pv.getContext('2d');
  p2.drawImage(img, 0, 0, W, H);
  p2.lineWidth = 3; p2.strokeStyle = '#ff3b30'; p2.fillStyle = '#ff3b30'; p2.font = 'bold 18px sans-serif';
  crops.forEach((c, i) => { p2.strokeRect(c.x, c.y, c.w, c.h); p2.fillText(String(i + 1), c.x + 3, c.y + 18); });

  return { W, H, bg: [Math.round(br), Math.round(bg), Math.round(bb)], crops, preview: pv.toDataURL('image/png') };
}, { dataUrl });

await browser.close();

const items = [];
for (let i = 0; i < res.crops.length; i++) {
  const c = res.crops[i];
  const name = `item-${String(i + 1).padStart(2, '0')}.png`;
  await fs.writeFile(path.join(outDir, 'items', name), Buffer.from(c.png.split(',')[1], 'base64'));
  items.push({
    name, x: c.x, y: c.y, w: c.w, h: c.h,
    // 归一化：中心 x、底边 y、宽度占比
    nx: +((c.x + c.w / 2) / res.W).toFixed(4),
    ny: +((c.y + c.h) / res.H).toFixed(4),
    nw: +(c.w / res.W).toFixed(4),
  });
}
await fs.writeFile(path.join(outDir, 'items.json'), JSON.stringify({ source: src, W: res.W, H: res.H, bg: res.bg, items }, null, 2));
await fs.writeFile(path.join(outDir, 'preview.png'), Buffer.from(res.preview.split(',')[1], 'base64'));
console.log(JSON.stringify({ items: items.length, outDir, preview: path.join(outDir, 'preview.png') }, null, 1));
