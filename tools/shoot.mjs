// 一次性抓图脚本：打开 H5 页面/游戏，输出截图与结构信息
// 用法: node shoot.mjs <url> <outdir> [--click x,y] [--wait ms]
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const url = process.argv[2];
const outdir = (process.argv[3] ? path.resolve(process.argv[3]) : path.join(PROJ, 'assets/reference/raw'));
await fs.mkdir(outdir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--disable-blink-features=AutomationControlled', '--headless=new'],
});
const ctx = await browser.newContext({
  viewport: { width: 414, height: 896 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  locale: 'zh-CN',
});
const page = await ctx.newPage();
const logs = [];
page.on('console', m => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 200)));
page.on('requestfailed', r => logs.push(`[failed] ${r.url()}`.slice(0, 200)));

let resp = null;
try { resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }); } catch (e) { logs.push('goto err: ' + e.message); }
await page.waitForTimeout(5000);

const info = await page.evaluate(() => ({
  title: document.title,
  finalUrl: location.href,
  canvases: [...document.querySelectorAll('canvas')].map(c => ({ w: c.width, h: c.height, cls: c.className })),
  iframes: [...document.querySelectorAll('iframe')].map(f => f.src),
  bodyText: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 600),
}));

await page.screenshot({ path: path.join(outdir, 'shot-00.png') });

// 依次尝试点击屏幕中央与下半屏，模拟进入游戏
const taps = [[207, 700], [207, 450], [207, 780], [100, 300], [320, 300]];
let i = 1;
for (const [x, y] of taps) {
  await page.mouse.click(x, y).catch(() => {});
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(outdir, `shot-${String(i).padStart(2, '0')}.png`) });
  i++;
}

await fs.writeFile(path.join(outdir, 'info.json'), JSON.stringify({ url, status: resp?.status(), info, logs: logs.slice(0, 80) }, null, 2), 'utf8');
await browser.close();
console.log(JSON.stringify({ status: resp?.status(), info }, null, 2));
