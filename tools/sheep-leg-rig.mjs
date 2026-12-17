// 羊走：从原图里把四条腿「抠成独立小图」，再按对角步态旋转拼接
// 比纯代码画腿保真：腿的笔刷、颜色、蹄子都来自原画
// 用法: node tools/sheep-leg-rig.mjs [输出目录] [帧数=8] [画布=256]
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const outDir = process.argv[2] || path.join(PROJ, '.tmp-poses/sheep-legrig');
const FRAMES = Number(process.argv[3] || 8);
const CANVAS = Number(process.argv[4] || 256);
const bodyPath = path.join(PROJ, 'assets/farm/items/items-07.png');

await fs.mkdir(outDir, { recursive: true });
const bodyDataUrl = 'data:image/png;base64,' + (await fs.readFile(bodyPath)).toString('base64');

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

const result = await page.evaluate(async ({ bodyDataUrl, FRAMES, CANVAS }) => {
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

  // 1) 下半区域的棕色像素做连通域 → 每条腿一个块
  const yStart = Math.floor(H * 0.5);
  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  const comps = [];
  for (let y = yStart; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (seen[i] || !isBrown(i * 4)) continue;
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
          if (!seen[ni] && isBrown(ni * 4)) { seen[ni] = 1; stack[top++] = ni; }
        }
      }
      if (area > 400) comps.push({ minX, minY, maxX, maxY, area });
    }
  }
  comps.sort((a, b) => a.minX - b.minX);
  if (comps.length < 2) return { error: '没找到足够的腿', comps };

  // 2) 每条腿裁成小图（带透明边），并记录支点（顶部中点）
  const legImgs = comps.map(c => {
    const pad = 3;
    const x0 = Math.max(0, c.minX - pad), y0 = Math.max(0, c.minY - pad);
    const w = Math.min(W, c.maxX + pad + 1) - x0, h = Math.min(H, c.maxY + pad + 1) - y0;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d');
    cx.drawImage(src, x0, y0, w, h, 0, 0, w, h);
    const cid = cx.getImageData(0, 0, w, h); const dd = cid.data;
    for (let p = 0; p < dd.length; p += 4) {
      const inBox = ((p / 4) % w) >= (c.minX - x0) && ((p / 4) % w) <= (c.maxX - x0)
        && Math.floor((p / 4) / w) >= (c.minY - y0) && Math.floor((p / 4) / w) <= (c.maxY - y0);
      if (!inBox) dd[p + 3] = 0;
    }
    cx.putImageData(cid, 0, 0);
    return { canvas: cv, w, h, hipX: (c.minX + c.maxX) / 2 - x0, hipY: (c.minY - y0) };
  });

  // 3) 身体：抹掉腿部区域的像素
  const bodyCv = document.createElement('canvas'); bodyCv.width = W; bodyCv.height = H;
  const bc = bodyCv.getContext('2d');
  bc.drawImage(img, 0, 0);
  const bid = bc.getImageData(0, 0, W, H); const bd = bid.data;
  for (const c of comps) {
    for (let y = c.minY - 1; y <= c.maxY + 1; y++) {
      for (let x = c.minX - 1; x <= c.maxX + 1; x++) {
        const p = (y * W + x) * 4;
        if (bd[p + 3] > 0 && isBrown(p)) bd[p + 3] = 0;
      }
    }
  }
  bc.putImageData(bid, 0, 0);

  // 4) 身体包围盒与缩放
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (bd[(y * W + x) * 4 + 3] > 40) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const legRoom = CANVAS * 0.30;
  const scale = Math.min((CANVAS * 0.88) / bw, (CANVAS - legRoom - 6) / bh);
  const dw = Math.round(bw * scale), dh = Math.round(bh * scale);
  const bodyX = Math.round((CANVAS - dw) / 2);
  const bodyY = Math.round(CANVAS - legRoom - dh);

  // 5) 四腿分配到「远/近 × 前/后」，支点按身体框重新定位
  const legs = legImgs.slice(0, 4).map((leg, i) => ({
    img: leg,
    // i=0/1 左半（后腿），2/3 右半（前腿）；偶数远侧、奇数近侧
    x: bodyX + dw * (i < 2 ? (i === 0 ? 0.30 : 0.34) : (i === 2 ? 0.72 : 0.76)),
    y: bodyY + dh * 0.86,
    phase: (i < 2 ? Math.PI : 0) + (i % 2 ? 0 : Math.PI),
    dark: i % 2 === 0,
    scale,
  }));

  const out = [];
  for (let f = 0; f < FRAMES; f++) {
    const t = (f / FRAMES) * Math.PI * 2;
    const cv = document.createElement('canvas'); cv.width = CANVAS; cv.height = CANVAS;
    const ctx = cv.getContext('2d');
    const bob = Math.sin(t * 2) * CANVAS * 0.008;
    for (const leg of legs) {
      const a = Math.sin(t + leg.phase) * 0.38;
      ctx.save();
      ctx.translate(leg.x, leg.y + bob);
      ctx.rotate(a);
      ctx.globalAlpha = leg.dark ? 0.85 : 1;
      const s = leg.scale;
      ctx.drawImage(leg.img.canvas, -leg.img.hipX * s, -leg.img.hipY * s, leg.img.w * s, leg.img.h * s);
      ctx.restore();
    }
    ctx.drawImage(bodyCv, minX, minY, bw, bh, bodyX, bodyY + bob, dw, dh);
    out.push(cv.toDataURL('image/png'));
  }
  return { frames: out, legs: comps.length, bbox: [bw, bh], scale: +scale.toFixed(3) };
}, { bodyDataUrl, FRAMES, CANVAS });

await browser.close();
if (result.error) { console.error(result.error, result.comps); process.exit(1); }

const files = [];
for (let i = 0; i < result.frames.length; i++) {
  const f = path.join(outDir, `leg-${i + 1}.png`);
  await fs.writeFile(f, Buffer.from(result.frames[i].split(',')[1], 'base64'));
  files.push(f);
}
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-framerate', '10', '-i', path.join(outDir, 'leg-%d.png'), '-loop', '0', '-y', path.join(outDir, 'leg-preview.gif')]);
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]`).join('')}hstack=inputs=${files.length}`, '-y', path.join(outDir, 'leg-sheet.png')]);

console.log(JSON.stringify({ dir: outDir, frames: files.length, legs: result.legs, bbox: result.bbox, scale: result.scale }, null, 1));
