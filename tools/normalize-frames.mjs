// 把多张透明底姿势图规整成同一尺寸的帧：按 alpha 包围盒裁切 → 统一高度 → 底部居中放在同一画布
// 用法: node tools/normalize-frames.mjs <输入目录或文件...> <输出目录> [画布=256] [目标高度=200]
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const targetH = Number(args.pop() || 200);
const canvas = Number(args.pop() || 256);
const outDir = args.pop();
const inputs = args;

if (!inputs.length || !outDir) {
  console.error('用法: node tools/normalize-frames.mjs <png...> <输出目录> [画布] [目标高度]');
  process.exit(1);
}

await fs.mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

const results = [];
for (const src of inputs) {
  const buf = await fs.readFile(src);
  const dataUrl = 'data:image/png;base64,' + buf.toString('base64');
  const res = await page.evaluate(async ({ dataUrl, canvas, targetH }) => {
    const img = new Image(); img.src = dataUrl; await img.decode();
    const W = img.width, H = img.height;
    const src_ = document.createElement('canvas'); src_.width = W; src_.height = H;
    const sc = src_.getContext('2d', { willReadFrequently: true });
    sc.drawImage(img, 0, 0);
    const d = sc.getImageData(0, 0, W, H).data;
    let minX = W, minY = H, maxX = -1, maxY = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (d[(y * W + x) * 4 + 3] > 24) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) return null;
    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    const s = Math.min(canvas / bw, targetH / bh);
    const dw = Math.max(1, Math.round(bw * s)), dh = Math.max(1, Math.round(bh * s));
    const cv = document.createElement('canvas'); cv.width = canvas; cv.height = canvas;
    const cc = cv.getContext('2d');
    const dx = Math.round((canvas - dw) / 2);
    const dy = canvas - dh - 4;           // 底部留 4px 地面线
    cc.drawImage(img, minX, minY, bw, bh, dx, dy, dw, dh);
    return { dataUrl: cv.toDataURL('image/png'), bbox: [bw, bh], scale: +s.toFixed(3), at: [dx, dy] };
  }, { dataUrl, canvas, targetH });

  if (!res) { console.warn('跳过（全透明）:', src); continue; }
  const name = path.basename(src).replace(/\.png$/i, '') + '-norm.png';
  await fs.writeFile(path.join(outDir, name), Buffer.from(res.dataUrl.split(',')[1], 'base64'));
  results.push({ src, out: path.join(outDir, name), ...res });
}

await browser.close();
console.log(JSON.stringify(results.map(r => ({ out: r.out, bbox: r.bbox, scale: r.scale })), null, 1));
