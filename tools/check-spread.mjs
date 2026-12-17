// 检查早餐桌关卡的摆放：每类几件、位置是否分散
import { chromium } from 'playwright';

const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 430, height: 860 }, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
await page.goto('http://127.0.0.1:5178/proto/?level=61', { waitUntil: 'load' });
await page.waitForTimeout(6000);

const info = await page.evaluate(() => {
  const S = window.__proto.state;
  const cnt = {};
  const pos = {};
  for (const it of S.items) {
    cnt[it.type] = (cnt[it.type] || 0) + 1;
    (pos[it.type] = pos[it.type] || []).push([Math.round(it.x), Math.round(it.y)]);
  }
  return { total: S.items.length, cnt, pos };
});
await page.screenshot({ path: 'D:/Projs/Game-Agents/games/project-tidy/proto/shots/breakfast-v3.png' });
console.log(JSON.stringify({ info, errs }, null, 1).slice(0, 1500));
await browser.close();
