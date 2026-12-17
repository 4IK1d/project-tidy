// 生成素材图：单个样例 + 全量图集 + 带标注的预览图
// 用法: node tools/make-assets.mjs
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, '..');
const pack = require(path.join(PROJ, 'proto/assets.default.json'));
const outDir = path.join(PROJ, 'assets/sprites');
await fs.mkdir(outDir, { recursive: true });

const CELL = 256;                 // 单格 256×256（@2x 后即 512 视觉）
const cols = 8;
const rows = pack.types.length;   // 8 类，每类 4 款横排
const W = CELL * cols, H = CELL * rows;

const html = `<!doctype html><html><body style="margin:0;background:transparent">
<canvas id="atlas" width="${W}" height="${H}"></canvas>
<canvas id="sample" width="512" height="512"></canvas>
<canvas id="preview" width="1400" height="1220"></canvas>
<script>
const PACK = ${JSON.stringify(pack)};
const CELL = ${CELL}, COLS = ${cols}, ROWS = ${rows};

/* 把圆角矩形部件画成「有体积」的块：底层阴影 → 主渐变 → 顶部高光 → 深色描边 */
/** 只追加路径，不 beginPath —— 否则每个部件都会把前一个擦掉 */
function partPath(c, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

function pathParts(c, parts) {
  c.beginPath();
  for (const p of parts) {
    c.save();
    c.translate(p.x, p.y); c.rotate(p.rot || 0); c.translate(-p.x, -p.y);
    partPath(c, p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, p.rad);
    c.restore();
  }
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) * k));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) * k));
  const b = Math.max(0, Math.min(255, (n & 255) * k));
  return 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
}

/** 画一件素材：cx,cy 为格子中心，scale 控制占格比例 */
function drawAsset(c, variant, cx, cy, size, opts) {
  const o = opts || {};
  const box = 120;                    // 设计尺寸：约 120 单位
  const s = size / box;
  c.save();
  c.translate(cx, cy);
  c.scale(s, s);

  // 落地阴影
  if (o.shadow !== false) {
    c.save();
    c.globalAlpha = 0.18;
    c.filter = 'blur(6px)';
    c.fillStyle = '#3b2414';
    c.beginPath(); c.ellipse(4, 34, 46, 20, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  const parts = variant.parts;

  // 1) 外描边（深色，画粗一层）
  c.lineJoin = 'round';
  c.strokeStyle = shade(variant.ink, 0.55);
  c.lineWidth = 9;
  pathParts(c, parts); c.stroke();

  // 2) 主体渐变填充（左上亮 → 右下暗）
  const g = c.createLinearGradient(-50, -50, 50, 60);
  g.addColorStop(0, shade(variant.color, 1.18));
  g.addColorStop(0.5, variant.color);
  g.addColorStop(1, shade(variant.color, 0.78));
  c.fillStyle = g;
  pathParts(c, parts); c.fill();

  // 3) 内描边高光（左上）
  c.save();
  pathParts(c, parts); c.clip();
  c.strokeStyle = 'rgba(255,255,255,.55)';
  c.lineWidth = 6;
  c.translate(-2.5, -3);
  pathParts(c, parts); c.stroke();
  c.restore();

  // 4) 顶部反光
  c.save();
  pathParts(c, parts); c.clip();
  c.globalAlpha = 0.30;
  c.fillStyle = '#fff';
  c.beginPath(); c.ellipse(-14, -26, 26, 14, -0.5, 0, Math.PI * 2); c.fill();
  c.restore();

  // 5) 轮廓描边（细，压在填充上）
  c.strokeStyle = variant.ink;
  c.lineWidth = 4.5;
  pathParts(c, parts); c.stroke();

  c.restore();
}

/* ---------------- 图集 ---------------- */
const atlas = document.getElementById('atlas');
const ac = atlas.getContext('2d');
ac.clearRect(0, 0, atlas.width, atlas.height);
PACK.types.forEach((t, r) => {
  t.variants.forEach((v, i) => {
    const cx = i * CELL + CELL / 2;
    const cy = r * CELL + CELL / 2;
    drawAsset(ac, v, cx, cy, CELL * 0.78);
  });
});

/* ---------------- 单件样例（苹果 512） ---------------- */
const sample = document.getElementById('sample');
const sc = sample.getContext('2d');
sc.clearRect(0, 0, 512, 512);
drawAsset(sc, PACK.types[0].variants[0], 256, 256, 420);

/* ---------------- 带标注的预览 ---------------- */
const pv = document.getElementById('preview');
const pc = pv.getContext('2d');
pc.fillStyle = '#f4e6cf'; pc.fillRect(0, 0, pv.width, pv.height);
pc.fillStyle = '#6b5a45'; pc.font = 'bold 26px sans-serif';
pc.fillText('素材图集预览 · 8 类 × 4 款 · 单格 256×256', 40, 52);
pc.font = '16px sans-serif'; pc.fillStyle = '#8d7a62';
pc.fillText('每格安全区 256，主体占 78%，外扩 16px 留给描边与投影', 40, 80);

const cellW = 160, cellH = 132, startX = 40, startY = 112;
PACK.types.forEach((t, r) => {
  pc.fillStyle = '#4a3a28'; pc.font = 'bold 18px sans-serif';
  pc.fillText(t.label, startX, startY + r * cellH + 22);
  t.variants.forEach((v, i) => {
    const cx = startX + 90 + i * cellW;
    const cy = startY + r * cellH + 40;
    drawAsset(pc, v, cx, cy, 104, { shadow: true });
    pc.fillStyle = '#8d7a62'; pc.font = '13px sans-serif'; pc.textAlign = 'center';
    pc.fillText(v.label, cx, cy + 56);
    pc.textAlign = 'left';
  });
});
pc.fillStyle = '#a89680'; pc.font = '14px sans-serif';
pc.fillText('生成：node tools/make-assets.mjs · 数据源：proto/assets.default.json', 40, pv.height - 30);
</script></body></html>`;

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: W + 40, height: H + 40 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
await page.waitForTimeout(400);

async function shot(sel, file, transparent) {
  const el = await page.$(sel);
  await el.screenshot({ path: path.join(outDir, file), omitBackground: !!transparent });
  const st = await fs.stat(path.join(outDir, file));
  return `${file} ${(st.size / 1024).toFixed(0)}KB`;
}

const out = [];
out.push(await shot('#atlas', 'items-atlas-2048x2048.png', true));
out.push(await shot('#sample', 'sample-apple-512.png', true));
out.push(await shot('#preview', 'preview-labeled.png', false));
console.log(out.join('\n'));
await browser.close();
