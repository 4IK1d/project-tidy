// 用「空图差分 + 深色描边」把完整场景拆成一个个物件（近似图层拆分）
// 用法: node tools/split-objects.mjs <full.png> <empty.png> [输出目录]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const fullPath = process.argv[2];
const emptyPath = process.argv[3];
const outDir = process.argv[4] || path.join(PROJ, '.tmp-scene');
if (!fullPath || !emptyPath) { console.error('用法: node tools/split-objects.mjs <full.png> <empty.png> [outDir]'); process.exit(1); }

const toB64 = async p => 'data:image/png;base64,' + (await fs.readFile(p)).toString('base64');
const full = await toB64(fullPath);
const empty = await toB64(emptyPath);

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

const res = await page.evaluate(async ({ full, empty }) => {
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
  const [a, b] = await Promise.all([load(full), load(empty)]);
  const W = Math.min(a.width, b.width), H = Math.min(a.height, b.height);
  const ca = document.createElement('canvas'); ca.width = W; ca.height = H;
  const cb = document.createElement('canvas'); cb.width = W; cb.height = H;
  ca.getContext('2d').drawImage(a, 0, 0, W, H);
  cb.getContext('2d').drawImage(b, 0, 0, W, H);
  const da = ca.getContext('2d').getImageData(0, 0, W, H).data;
  const db = cb.getContext('2d').getImageData(0, 0, W, H).data;

  // 1) 与空图有差异 = 属于物件
  const obj = new Uint8Array(W * H);
  const dark = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const p = i * 4;
    const d = Math.abs(da[p] - db[p]) + Math.abs(da[p + 1] - db[p + 1]) + Math.abs(da[p + 2] - db[p + 2]);
    obj[i] = d > 60 ? 1 : 0;
    const lum = 0.299 * da[p] + 0.587 * da[p + 1] + 0.114 * da[p + 2];
    dark[i] = lum < 75 ? 1 : 0;      // 深色描边
  }

  // 2) 去掉描边像素，只留「内部色块」，这样相邻物件会被各自的描边分开
  const inner = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) inner[i] = obj[i] && !dark[i] ? 1 : 0;

  // 3) 连通域（8 邻域）
  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  let comps = [];
  for (let i = 0; i < W * H; i++) {
    if (!inner[i] || seen[i]) continue;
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
        if (inner[ni] && !seen[ni]) { seen[ni] = 1; stack[top++] = ni; }
      }
    }
    if (area > 400) comps.push({ minX, minY, maxX, maxY, area });
  }

  // 4) 把「包围盒高度重叠」的碎片合并成同一个物件
  const overlap = (p, q) => {
    const ix = Math.max(0, Math.min(p.maxX, q.maxX) - Math.max(p.minX, q.minX));
    const iy = Math.max(0, Math.min(p.maxY, q.maxY) - Math.max(p.minY, q.minY));
    const inter = ix * iy;
    const minArea = Math.min((p.maxX - p.minX) * (p.maxY - p.minY), (q.maxX - q.minX) * (q.maxY - q.minY));
    return minArea > 0 && inter / minArea > 0.55;
  };
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < comps.length; i++) {
      for (let j = i + 1; j < comps.length; j++) {
        if (!overlap(comps[i], comps[j])) continue;
        const p = comps[i], q = comps[j];
        comps[i] = {
          minX: Math.min(p.minX, q.minX), minY: Math.min(p.minY, q.minY),
          maxX: Math.max(p.maxX, q.maxX), maxY: Math.max(p.maxY, q.maxY),
          area: p.area + q.area,
        };
        comps.splice(j, 1);
        merged = true;
        break outer;
      }
    }
  }
  comps = comps.filter(c => (c.maxX - c.minX) > 30 && (c.maxY - c.minY) > 30);
  comps.sort((p, q) => p.minY - q.minY || p.minX - q.minX);

  // 5) 预览：每个物件画一个彩色框
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.drawImage(a, 0, 0, W, H);
  const colors = ['#ff3b30', '#0a84ff', '#30d158', '#ffd60a', '#bf5af2', '#ff9f0a', '#64d2ff'];
  comps.forEach((bx, i) => {
    c.lineWidth = 3; c.strokeStyle = colors[i % colors.length];
    c.strokeRect(bx.minX, bx.minY, bx.maxX - bx.minX, bx.maxY - bx.minY);
    c.fillStyle = colors[i % colors.length];
    c.font = 'bold 20px sans-serif';
    c.fillText(String(i + 1), bx.minX + 3, bx.minY + 20);
  });

  // 6) 逐个抠成 PNG（只保留该框内、属于物件的像素）
  const crops = [];
  for (const bx of comps) {
    const w = bx.maxX - bx.minX + 1, h = bx.maxY - bx.minY + 1;
    const cc = document.createElement('canvas'); cc.width = w; cc.height = h;
    const cx = cc.getContext('2d');
    const src = cx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = (bx.minY + y) * W + (bx.minX + x);
      const di = (y * w + x) * 4;
      if (obj[si]) { src.data[di] = da[si * 4]; src.data[di + 1] = da[si * 4 + 1]; src.data[di + 2] = da[si * 4 + 2]; src.data[di + 3] = 255; }
    }
    cx.putImageData(src, 0, 0);
    crops.push({ w, h, x: bx.minX, y: bx.minY, png: cc.toDataURL('image/png') });
  }

  return { W, H, comps, crops, preview: cv.toDataURL('image/png') };
}, { full, empty });

await browser.close();
await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(path.join(outDir, 'split-preview.png'), Buffer.from(res.preview.split(',')[1], 'base64'));
await fs.mkdir(path.join(outDir, 'layers'), { recursive: true });
const meta = [];
for (let i = 0; i < res.crops.length; i++) {
  const c = res.crops[i];
  const name = `obj-${String(i + 1).padStart(2, '0')}.png`;
  await fs.writeFile(path.join(outDir, 'layers', name), Buffer.from(c.png.split(',')[1], 'base64'));
  meta.push({ name, x: c.x, y: c.y, w: c.w, h: c.h });
}
await fs.writeFile(path.join(outDir, 'layers.json'), JSON.stringify({ W: res.W, H: res.H, objects: meta }, null, 2));
console.log(JSON.stringify({ objects: meta.length, dir: path.join(outDir, 'layers') }, null, 1));
