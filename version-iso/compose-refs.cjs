/**
 * 把下载到的参考图拼成一张带标注的对照表
 * 用法：node compose-refs.cjs
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const ITEMS = [
  { f: 'refs/sheep-2.webp', t: 'Quaternius · Low Poly Sheep', s: '3D 模型 / CC0 / poly.pizza' },
  { f: 'refs/sheep-1.webp', t: 'Poly by Google · Sheep', s: '3D 模型 / CC-BY / poly.pizza' },
  { f: 'refs/oga-vector-sheep.png', t: 'Vector Dog & Sheep', s: '矢量分层 / CC0 / OpenGameArt' },
  { f: 'refs/oga-little-lamb.png', t: 'Little Lamb (64×64)', s: '像素精灵表 / CC0 / OpenGameArt' },
  { f: 'refs/oga-animated-sheep.png', t: 'Animated Sheep', s: '3D 渲染帧 / GPL 3.0 / OpenGameArt' },
  { f: 'refs/oga-lpc-farm.png', t: 'LPC style farm animals', s: '像素 / 授权待核 / OpenGameArt' },
];

(async () => {
  const exe = process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
  const browser = await chromium.launch({ executablePath: exe });
  const page = await browser.newPage({ viewport: { width: 100, height: 100 } });

  const srcs = ITEMS.map((it) => ({
    src: 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'shots', it.f)).toString('base64'),
    t: it.t, s: it.s,
  }));

  const dataUrl = await page.evaluate(async (items) => {
    const CELL_W = 400, CELL_H = 300, COLS = 3;
    const rows = Math.ceil(items.length / COLS);
    const cv = document.createElement('canvas');
    cv.width = CELL_W * COLS; cv.height = CELL_H * rows;
    const c = cv.getContext('2d');
    c.fillStyle = '#181310';
    c.fillRect(0, 0, cv.width, cv.height);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const cx = (i % COLS) * CELL_W, cy = Math.floor(i / COLS) * CELL_H;
      const im = await new Promise((r) => { const m = new Image(); m.onload = () => r(m); m.src = it.src; });

      // 图：等比放进 400×210 的框
      const boxW = CELL_W - 24, boxH = 200;
      const k = Math.min(boxW / im.width, boxH / im.height);
      const w = im.width * k, h = im.height * k;
      c.drawImage(im, cx + (CELL_W - w) / 2, cy + 12 + (boxH - h) / 2, w, h);

      c.fillStyle = 'rgba(255,255,255,.92)';
      c.font = '600 15px "PingFang SC","Microsoft YaHei",sans-serif';
      c.fillText(it.t, cx + 12, cy + 240);
      c.fillStyle = 'rgba(255,255,255,.55)';
      c.font = '12px "PingFang SC","Microsoft YaHei",sans-serif';
      c.fillText(it.s, cx + 12, cy + 262);

      c.strokeStyle = 'rgba(255,255,255,.08)';
      c.strokeRect(cx + 6, cy + 6, CELL_W - 12, CELL_H - 12);
    }
    return cv.toDataURL('image/png');
  }, srcs);

  await browser.close();
  fs.writeFileSync(path.join(ROOT, 'shots/refs-sheet.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('wrote shots/refs-sheet.png');
})();
