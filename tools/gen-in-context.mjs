// 就地生成：把物品直接画进场景里，再用「场景 vs 空场景」的差分把它抠出来
// 这样物品自带场景的相机角度、光照和接触阴影，不会再「浮空」
// 用法: node tools/gen-in-context.mjs <物品英文名> <提示词> [输出名]
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const AIGC = 'D:/Projs/aigc-work/aigc-pack';
const BG = process.argv[4] || path.join(PROJ, 'assets/bg/home-side.png');   // 空场景
const name = process.argv[2];
const itemPrompt = process.argv[3];
const outName = process.argv[5] || name;
if (!name || !itemPrompt) { console.error('用法: node tools/gen-in-context.mjs <name> "<prompt>" [bg] [outName]'); process.exit(1); }

const work = path.join(PROJ, '.tmp-scene/in-context', outName);
await fs.mkdir(work, { recursive: true });
const withItem = path.join(work, 'scene.png');

// 1) 在空场景里画上这个物品
const prompt = `${itemPrompt}, lying flat on this exact wooden table, seen from the same camera angle as the table so it rests naturally on the surface, with a soft contact shadow under it, flat cartoon style with thick dark outline, keep the table and wall unchanged`;
console.log('[1/3] 就地生成 …');
execFileSync('node', [path.join(AIGC, 'bin/aigc.mjs'), 'edit',
  '-p', prompt, '-r', BG, '-m', 'minimax-h3-image', '-o', withItem], { cwd: AIGC, stdio: 'inherit' });

// 2) 差分抠图
console.log('[2/3] 差分抠图 …');
const toB64 = async p => 'data:image/png;base64,' + (await fs.readFile(p)).toString('base64');
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');
const res = await page.evaluate(async ({ a, b }) => {
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
  const [full, empty] = await Promise.all([load(a), load(b)]);
  const W = Math.min(full.width, empty.width), H = Math.min(full.height, empty.height);
  const c1 = document.createElement('canvas'); c1.width = W; c1.height = H;
  const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
  c1.getContext('2d').drawImage(full, 0, 0, W, H);
  c2.getContext('2d').drawImage(empty, 0, 0, W, H);
  const d1 = c1.getContext('2d').getImageData(0, 0, W, H).data;
  const d2 = c2.getContext('2d').getImageData(0, 0, W, H).data;

  let minX = W, minY = H, maxX = -1, maxY = -1;
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const p = i * 4;
    const diff = Math.abs(d1[p] - d2[p]) + Math.abs(d1[p + 1] - d2[p + 1]) + Math.abs(d1[p + 2] - d2[p + 2]);
    if (diff > 55) {
      mask[i] = 1;
      const x = i % W, y = (i - x) / W;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  // 去掉孤立噪点：只保留有 8 邻域邻居的像素
  const clean = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (!mask[i]) continue;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (mask[(y + dy) * W + (x + dx)]) n++;
    }
    if (n >= 2) clean[i] = 1;
  }
  const w = maxX - minX + 1, h = maxY - minY + 1;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d');
  const img = cx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = (minY + y) * W + (minX + x);
    if (!clean[si]) continue;
    const di = (y * w + x) * 4;
    img.data[di] = d1[si * 4]; img.data[di + 1] = d1[si * 4 + 1]; img.data[di + 2] = d1[si * 4 + 2]; img.data[di + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  return { w, h, x: minX, y: minY, W, H, png: cv.toDataURL('image/png') };
}, { a: await toB64(withItem), b: await toB64(BG) });

await browser.close();
if (!res) { console.error('没有检测到新增物件'); process.exit(1); }

const sprite = path.join(work, `${outName}-alpha.png`);
await fs.writeFile(sprite, Buffer.from(res.png.split(',')[1], 'base64'));
await fs.writeFile(path.join(work, `${outName}.json`), JSON.stringify({
  name: outName, sprite, box: { x: res.x, y: res.y, w: res.w, h: res.h }, canvas: { W: res.W, H: res.H },
}, null, 2));

// 3) 合成预览：把抠出来的物件贴回空场景，检查是否「坐得住」
console.log('[3/3] 预览 …');
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', BG, '-i', sprite,
  '-filter_complex', `overlay=${res.x}:${res.y}`, '-y', path.join(work, 'preview.png')]);
console.log(JSON.stringify({ sprite, w: res.w, h: res.h, at: [res.x, res.y], preview: path.join(work, 'preview.png') }, null, 1));
