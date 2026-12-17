// 截取各场景的当前画面，用于人工检查
// 用法: node tools/shot-scenes.mjs
import { chromium } from 'playwright';

const OUT = 'D:/Projs/Game-Agents/games/project-tidy/proto/shots';
const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 430, height: 860 }, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
await page.goto('http://127.0.0.1:5178/proto/');
await page.waitForTimeout(5000);

const levels = [4, 13, 25, 37, 49];
for (const lv of levels) {
  await page.evaluate(l => window.__proto.jump(l), lv);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/side-${lv}.png` });
  const s = await page.evaluate(() => ({ pack: window.__proto.stats().pack, total: window.__proto.stats().total }));
  console.log(lv, JSON.stringify(s));
}
console.log('errs:', JSON.stringify(errs));
await browser.close();
