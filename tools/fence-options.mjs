// 生成「围栏侧面方案」对比图：A 现状纯色条 / B 现有围栏旋转 / C 新生成竖排瓦片
import fs from 'node:fs';
import { chromium } from 'playwright';

const ROOT = 'D:/Projs/Game-Agents/games/project-tidy';
const toB64 = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const imgs = {
  tile: toB64(`${ROOT}/.tmp-poses/fence-side-tile.png`),
  rot: toB64(`${ROOT}/.tmp-poses/fence-rot.png`),
  top: toB64(`${ROOT}/assets/farm/decor/decor-09.png`),
};

const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 900, height: 640 }, deviceScaleFactor: 2 });
await page.setContent('<html><body style="margin:0"><canvas id="c" width="900" height="640"></canvas></body></html>');

await page.evaluate(async (imgs) => {
  const c = document.getElementById('c');
  const x = c.getContext('2d');
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
  const [tile, rot, top] = await Promise.all([load(imgs.tile), load(imgs.rot), load(imgs.top)]);

  const panel = (px, title, draw) => {
    x.fillStyle = '#dff0c0'; x.fillRect(px, 0, 280, 640);
    x.fillStyle = '#3f5a2a'; x.font = 'bold 14px Consolas'; x.fillText(title, px + 10, 22);
    x.save(); x.beginPath(); x.rect(px + 10, 34, 240, 600); x.clip();
    draw(px + 10, 34, 240, 600);
    x.restore();
  };

  panel(10, 'A 现状：纯色木条', (px, py, w, h) => {
    x.fillStyle = '#b5804a'; x.fillRect(px, py, 16, h);
    x.strokeStyle = '#7a4f2a'; x.lineWidth = 2; x.strokeRect(px, py, 16, h);
  });

  panel(310, 'B 现有围栏旋转 90 度', (px, py, w, h) => {
    const tw = 110, th = tw * rot.height / rot.width;
    for (let y = py; y < py + h; y += th) x.drawImage(rot, px, y, tw, th);
  });

  panel(620, 'C 新生成竖排瓦片', (px, py, w, h) => {
    const tw = 110, th = tw * tile.height / tile.width;
    for (let y = py; y < py + h; y += th) x.drawImage(tile, px, y, tw, th);
  });

  const tw = 280, th = tw * top.height / top.width;
  x.drawImage(top, 310, 600, tw, th);
}, imgs);

await page.screenshot({ path: `${ROOT}/.tmp-poses/fence-options.png` });
await browser.close();
console.log('ok');
