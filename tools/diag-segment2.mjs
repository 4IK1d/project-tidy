// 诊断：用 file:// 直接加载图片，避免 data URL 解码问题
import { chromium } from 'playwright';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:5178/proto/_breakfast.png';

const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new', '--allow-file-access-from-files'],
});
const page = await browser.newPage();
await page.goto(url, { waitUntil: 'load' });

const out = await page.evaluate(() => {
  const img = document.images[0];
  const W = img.naturalWidth, H = img.naturalHeight;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const data = cx.getImageData(0, 0, W, H).data;

  let plate = 0, food = 0, dark = 0, bg = 0;
  const fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const p = i * 4;
    const r = data[p] / 255, g = data[p + 1] / 255, b = data[p + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const v = mx, s = mx === 0 ? 0 : (mx - mn) / mx;
    const isPlate = v > 0.965 && s < 0.16;
    const isFood = s > 0.30 && v > 0.25;
    const isDark = v < 0.55;
    if (isPlate) plate++; else if (isFood) food++; else if (isDark) dark++; else bg++;
    if (isPlate || isFood || isDark) fg[i] = 1;
  }

  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  const comps = [];
  for (let i = 0; i < W * H; i++) {
    if (!fg[i] || seen[i]) continue;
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
        if (fg[ni] && !seen[ni]) { seen[ni] = 1; stack[top++] = ni; }
      }
    }
    comps.push({ minX, minY, maxX, maxY, area });
  }
  comps.sort((a, b) => b.area - a.area);
  return {
    size: [W, H], px: { plate, food, dark, bg }, comps: comps.length,
    top: comps.slice(0, 15).map(c => ({ a: c.area, w: c.maxX - c.minX + 1, h: c.maxY - c.minY + 1 })),
  };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
