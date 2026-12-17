// 给现有素材批量换色：乘法着色 + 保留描边（深色像素不动）
// 用法: node tools/recolor-sprites.mjs
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const FARM = path.join(PROJ, 'assets/farm');
const mapping = JSON.parse(await fs.readFile(path.join(FARM, 'mapping.json'), 'utf8'));

// 要换色的款式 -> 目标色（乘法着色，保留明暗）
const TINTS = {
  '07': [{ suffix: 'gray', label: '绵羊·灰', tint: '#9fa6ad' }, { suffix: 'brown', label: '绵羊·棕', tint: '#b98a5a' }],
  '02': [{ suffix: 'dark', label: '奶牛·黑', tint: '#8a8f96' }],
  '11': [{ suffix: 'white', label: '母鸡·白', tint: '#f0ece2' }, { suffix: 'dark', label: '母鸡·麻', tint: '#a9865f' }],
  '08': [{ suffix: 'dark', label: '猪·黑', tint: '#9c8f8a' }],
  '13': [{ suffix: 'gray', label: '兔·灰', tint: '#a8a8a8' }, { suffix: 'brown', label: '兔·棕', tint: '#b58a63' }],
  '14': [{ suffix: 'black', label: '狗·黑', tint: '#8d8d8d' }],
  '15': [{ suffix: 'white', label: '猫·白', tint: '#efe9df' }],
  '03': [{ suffix: 'dark', label: '马·深棕', tint: '#8f6a4a' }],
};

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

const out = [];
for (const [key, tints] of Object.entries(TINTS)) {
  const srcPath = path.join(FARM, 'items', `items-${key}.png`);
  const buf = await fs.readFile(srcPath);
  const dataUrl = 'data:image/png;base64,' + buf.toString('base64');

  for (const t of tints) {
    const res = await page.evaluate(async ({ dataUrl, tint }) => {
      const img = new Image(); img.src = dataUrl; await img.decode();
      const W = img.width, H = img.height;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.drawImage(img, 0, 0);
      const id = c.getImageData(0, 0, W, H); const d = id.data;
      const tr = parseInt(tint.slice(1, 3), 16), tg = parseInt(tint.slice(3, 5), 16), tb = parseInt(tint.slice(5, 7), 16);

      for (let p = 0; p < d.length; p += 4) {
        const a = d[p + 3];
        if (a < 12) continue;
        const r = d[p], g = d[p + 1], b = d[p + 2];
        const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (l < 0.24) continue;                    // 描边和深色阴影保持原样
        // 乘法着色：保留原明暗，只换色相
        const k = 0.35 + 0.65 * l;
        d[p]     = Math.min(255, tr * k + r * 0.12);
        d[p + 1] = Math.min(255, tg * k + g * 0.12);
        d[p + 2] = Math.min(255, tb * k + b * 0.12);
      }
      c.putImageData(id, 0, 0);
      return cv.toDataURL('image/png');
    }, { dataUrl, tint: t.tint });

    const name = `items-${key}-${t.suffix}.png`;
    await fs.writeFile(path.join(FARM, 'items', name), Buffer.from(res.split(',')[1], 'base64'));
    out.push({ base: key, name, label: t.label });
  }
}

await fs.writeFile(path.join(FARM, 'recolor.json'), JSON.stringify(out, null, 2), 'utf8');
console.log(out.map(o => o.label + ' -> ' + o.name).join('\n'));
console.log('共 ' + out.length + ' 张');
await browser.close();
