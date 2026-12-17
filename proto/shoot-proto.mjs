// 截图并自动通关 v2（无暂存区 / 层叠遮挡）
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const outdir = path.join(HERE, 'shots');
await fs.mkdir(outdir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const ctx = await browser.newContext({ viewport: { width: 430, height: 860 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 300)));
await page.goto(process.env.PROTO_URL || 'http://127.0.0.1:5178/proto/');
await page.waitForTimeout(1800);   // 等开场 toast 消失

const start = await page.evaluate(() => window.__proto.stats());
await page.screenshot({ path: path.join(outdir, 'p1-start.png') });

// 逐件收最上层，直到通关或卡住；中途截一张
const result = await page.evaluate(async () => {
  const P = window.__proto;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const trail = [];
  let midShot = false;
  for (let n = 0; n < 120; n++) {
    const st = P.stats();
    if (st.won) break;
    const free = P.freeIds();
    if (!free.length) { trail.push('STUCK'); break; }
    const it = P.item(free[0]);
    P.tap(it.x, it.y);
    await wait(360);
    trail.push(`${it.type}#${it.id}`);
    if (!midShot && trail.length === 12) { midShot = true; window.__mid = true; break; }
  }
  return { stats: P.stats(), trail, midShot };
});

await page.waitForTimeout(300);
await page.screenshot({ path: path.join(outdir, 'p2-mid.png') });

// 继续收完
const fin = await page.evaluate(async () => {
  const P = window.__proto;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let n = 0; n < 120; n++) {
    const st = P.stats();
    if (st.won) break;
    const free = P.freeIds();
    if (!free.length) break;
    const it = P.item(free[0]);
    P.tap(it.x, it.y);
    await wait(360);
  }
  return P.stats();
});
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(outdir, 'p4-after-autoplay.png') });

console.log(JSON.stringify({
  start,
  mid: result.stats,
  end: fin,
  firstHalf: result.trail.length,
  stuck: result.trail.includes('STUCK'),
  first6: result.trail.slice(0, 6),
}, null, 2));
await browser.close();
