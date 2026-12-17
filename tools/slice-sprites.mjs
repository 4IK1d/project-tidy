// 把两张精灵图切成单个素材：绿幕抠图 → 连通域 → 合并邻近块 → 导出 PNG + 清单
// 用法: node tools/slice-sprites.mjs
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const SRC = path.join(PROJ, 'assets/source');
const OUT = path.join(PROJ, 'assets/farm');

const sheets = [
  { file: 'sheetA-fixed.png', kind: 'decor' },
  { file: 'sheetB-movable.png', kind: 'items' },
];

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
await page.setContent('<html><body></body></html>');

const manifest = {};

for (const s of sheets) {
  const buf = await fs.readFile(path.join(SRC, s.file));
  const dataUrl = 'data:image/png;base64,' + buf.toString('base64');

  const res = await page.evaluate(async ({ dataUrl, kind }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(img, 0, 0);
    const src = c.getImageData(0, 0, W, H);
    const px = src.data;

    // 先抹掉右下角的水印（纯白大字），再抠绿幕
    const WM = { x0: 900, y0: 1120, x1: W, y1: H };
    for (let y = WM.y0; y < WM.y1; y++) {
      for (let x = WM.x0; x < WM.x1; x++) {
        const p = (y * W + x) * 4;
        if (px[p] > 170 && px[p + 1] > 170 && px[p + 2] > 170) {
          px[p] = 20; px[p + 1] = 240; px[p + 2] = 20; px[p + 3] = 255;
        }
      }
    }

    // 把抹过水印的像素写回画布，后续裁切都从这张干净图取
    const clean = document.createElement('canvas');
    clean.width = W; clean.height = H;
    clean.getContext('2d').putImageData(src, 0, 0);

    // 绿幕判定：绿通道明显高于红蓝，且足够亮
    const isGreen = (i) => {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      return g > 120 && g > r * 1.35 && g > b * 1.35;
    };

    const mask = new Uint8Array(W * H);
    for (let i = 0, p = 0; i < W * H; i++, p += 4) {
      mask[i] = (px[p + 3] > 8 && !isGreen(p)) ? 1 : 0;
    }

    // 连通域（8 邻域，迭代栈）
    const seen = new Uint8Array(W * H);
    const comps = [];
    const stack = new Int32Array(W * H);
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
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const ni = ny * W + nx;
            if (mask[ni] && !seen[ni]) { seen[ni] = 1; stack[top++] = ni; }
          }
        }
      }
      const w0 = maxX - minX + 1, h0 = maxY - minY + 1;
      if (area > 1200 && w0 > 40 && h0 > 40) comps.push({ minX, minY, maxX, maxY, area });
    }

    // 合并相邻块（部件被拆开的情况，如栅栏、车轮）
    const MERGE_PAD = 4;
    let merged = (kind === 'decor');
    while (merged) {
      merged = false;
      for (let i = 0; i < comps.length && !merged; i++) {
        for (let j = i + 1; j < comps.length; j++) {
          const a = comps[i], b = comps[j], pad = MERGE_PAD;
          const near = !(a.maxX + pad < b.minX || b.maxX + pad < a.minX ||
                         a.maxY + pad < b.minY || b.maxY + pad < a.minY);
          if (near) {
            a.minX = Math.min(a.minX, b.minX); a.minY = Math.min(a.minY, b.minY);
            a.maxX = Math.max(a.maxX, b.maxX); a.maxY = Math.max(a.maxY, b.maxY);
            a.area += b.area;
            comps.splice(j, 1); merged = true; break;
          }
        }
      }
    }

    comps.sort((p, q) => (Math.round(p.minY / 120) - Math.round(q.minY / 120)) || (p.minX - q.minX));

    // 裁切：外扩 6px，并把绿幕洗成透明
    const out = [];
    for (const cpt of comps) {
      const pad = 6;
      const x0 = Math.max(0, cpt.minX - pad), y0 = Math.max(0, cpt.minY - pad);
      const x1 = Math.min(W - 1, cpt.maxX + pad), y1 = Math.min(H - 1, cpt.maxY + pad);
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      const cc = document.createElement('canvas');
      cc.width = w; cc.height = h;
      const cx = cc.getContext('2d');
      cx.drawImage(clean, x0, y0, w, h, 0, 0, w, h);
      const id = cx.getImageData(0, 0, w, h);
      const d = id.data;
      for (let p = 0; p < d.length; p += 4) {
        const r = d[p], g = d[p + 1], b = d[p + 2];
        const green = g > 120 && g > r * 1.25 && g > b * 1.25;
        if (green) d[p + 3] = 0;
        else if (g > 110 && g > r * 1.05 && g > b * 1.05) {
          // 边缘去绿：把溢出的绿压回中性
          const k = Math.min(1, (g - Math.max(r, b)) / 60);
          d[p + 1] = Math.round(g - (g - (r + b) / 2) * k);
        }
      }
      cx.putImageData(id, 0, 0);
      out.push({ w, h, area: cpt.area, dataUrl: cc.toDataURL('image/png') });
    }
    return { W, H, items: out };
  }, { dataUrl, kind: s.kind });

  manifest[s.kind] = [];
  for (let i = 0; i < res.items.length; i++) {
    const it = res.items[i];
    const name = `${s.kind}-${String(i + 1).padStart(2, '0')}.png`;
    const b64 = it.dataUrl.split(',')[1];
    await fs.writeFile(path.join(OUT, s.kind, name), Buffer.from(b64, 'base64'));
    manifest[s.kind].push({ name, w: it.w, h: it.h, area: it.area });
  }
  console.log(`${s.file}: ${res.items.length} 块`);
}

await fs.writeFile(path.join(OUT, 'sliced.json'), JSON.stringify(manifest, null, 2), 'utf8');
console.log(JSON.stringify(manifest, null, 1).slice(0, 1200));
await browser.close();
