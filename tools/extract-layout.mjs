// 从「完整场景图」与「同场景空图」的差异里提取物件位置（替代图层拆分的第一步）
// 用法: node tools/extract-layout.mjs <full.png> <empty.png> [输出目录]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const fullPath = process.argv[2];
const emptyPath = process.argv[3];
const outDir = process.argv[4] || path.join(PROJ, '.tmp-scene');
if (!fullPath || !emptyPath) { console.error('用法: node tools/extract-layout.mjs <full.png> <empty.png> [outDir]'); process.exit(1); }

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

  // 1) 差异掩码
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const p = i * 4;
    const d = Math.abs(da[p] - db[p]) + Math.abs(da[p + 1] - db[p + 1]) + Math.abs(da[p + 2] - db[p + 2]);
    mask[i] = d > 60 ? 1 : 0;
  }
  // 2) 膨胀 2 像素，把同一物件被描边切开的碎片连起来
  const dil = new Uint8Array(W * H);
  const R = 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!mask[y * W + x]) continue;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H) dil[ny * W + nx] = 1;
    }
  }
  // 3) 连通域
  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  const boxes = [];
  for (let i = 0; i < W * H; i++) {
    if (!dil[i] || seen[i]) continue;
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
        if (dil[ni] && !seen[ni]) { seen[ni] = 1; stack[top++] = ni; }
      }
    }
    if (area > 2500) boxes.push({ minX, minY, maxX, maxY, area });
    // 同时统计这块区域的覆盖率，用于后面的占位网格
  }
  boxes.sort((p, q) => q.area - p.area);

  // 4) 预览图：把框画在原图上
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.drawImage(a, 0, 0, W, H);
  c.lineWidth = 4; c.strokeStyle = '#ff3b30'; c.font = 'bold 22px sans-serif'; c.fillStyle = '#ff3b30';
  boxes.forEach((bx, i) => {
    c.strokeRect(bx.minX, bx.minY, bx.maxX - bx.minX, bx.maxY - bx.minY);
    c.fillText(String(i + 1), bx.minX + 4, bx.minY + 22);
  });

  // 5) 占位网格：12 列 × 16 行，统计每格被物件占据的比例
  const GX = 12, GY = 16;
  const cells = [];
  for (let gy = 0; gy < GY; gy++) for (let gx = 0; gx < GX; gx++) {
    const x0 = Math.floor(gx * W / GX), x1 = Math.floor((gx + 1) * W / GX);
    const y0 = Math.floor(gy * H / GY), y1 = Math.floor((gy + 1) * H / GY);
    let hit = 0, tot = 0;
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { tot++; if (mask[y * W + x]) hit++; }
    const occ = tot ? hit / tot : 0;
    cells.push({ gx, gy, occ: +occ.toFixed(2), cx: Math.round((x0 + x1) / 2), cy: Math.round((y0 + y1) / 2) });
  }
  c.save();
  for (const cell of cells) {
    if (cell.occ < 0.25) continue;
    const cw = W / GX, chh = H / GY;
    c.fillStyle = 'rgba(0,180,90,' + (0.15 + cell.occ * 0.35) + ')';
    c.fillRect(cell.gx * cw, cell.gy * chh, cw, chh);
  }
  c.restore();

  return {
    W, H, cells,
    boxes: boxes.map((bx, i) => ({
      index: i + 1,
      cx: Math.round((bx.minX + bx.maxX) / 2),
      baseY: bx.maxY,
      w: bx.maxX - bx.minX + 1,
      h: bx.maxY - bx.minY + 1,
      area: bx.area,
      nx: +(((bx.minX + bx.maxX) / 2) / W).toFixed(3),
      ny: +(bx.maxY / H).toFixed(3),
      nw: +((bx.maxX - bx.minX + 1) / W).toFixed(3),
    })),
    preview: cv.toDataURL('image/png'),
  };
}, { full, empty });

await browser.close();
await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(path.join(outDir, 'layout-preview.png'), Buffer.from(res.preview.split(',')[1], 'base64'));
await fs.writeFile(path.join(outDir, 'layout.json'), JSON.stringify({ W: res.W, H: res.H, boxes: res.boxes, cells: res.cells }, null, 2));
const occupied = res.cells.filter(c => c.occ >= 0.25).length;
console.log(JSON.stringify({ components: res.boxes.length, occupiedCells: occupied, totalCells: res.cells.length, preview: path.join(outDir, 'layout-preview.png') }, null, 1));