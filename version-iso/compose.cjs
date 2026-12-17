// 把多张截图横向拼成一张，用于角度对照
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const files = process.argv.slice(2);
if (!files.length) { console.error('用法: node compose.cjs a.png b.png ...'); process.exit(1); }

(async () => {
  const exe = process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe';
  const browser = await chromium.launch({ executablePath: exe });
  const page = await browser.newPage({ viewport: { width: 100, height: 100 } });

  const imgs = files.map((f) => 'data:image/png;base64,' + fs.readFileSync(path.resolve(ROOT, f)).toString('base64'));

  const dataUrl = await page.evaluate(async (srcs) => {
    const ims = await Promise.all(srcs.map((s) => new Promise((res) => {
      const i = new Image(); i.onload = () => res(i); i.src = s;
    })));
    const w = ims[0].width, h = ims[0].height;
    const cv = document.createElement('canvas');
    cv.width = w * ims.length; cv.height = h;
    const c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
    ims.forEach((im, i) => c.drawImage(im, i * w, 0));
    return cv.toDataURL('image/png');
  }, imgs);

  await browser.close();
  fs.writeFileSync(path.resolve(ROOT, 'shots/rot-compare.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('wrote shots/rot-compare.png');
})();
