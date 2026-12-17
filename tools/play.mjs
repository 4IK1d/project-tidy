// 点击「开始游戏」并在弹出的游戏页里连拍
// 用法: node play.mjs <url> <outdir>
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const url = process.argv[2];
const outdir = path.resolve(process.argv[3] || path.join(PROJ, 'assets/reference/raw/play'));
await fs.mkdir(outdir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--disable-blink-features=AutomationControlled', '--headless=new', '--autoplay-policy=no-user-gesture-required'],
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
page.on('console', m => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 160)));
ctx.on('page', p => logs.push('[newpage] ' + p.url().slice(0, 120)));

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
await page.waitForTimeout(4000);

// 点击开始游戏
try {
  const btn = page.getByText('开始游戏', { exact: true }).first();
  if (await btn.count()) { await btn.click({ timeout: 5000 }); logs.push('clicked 开始游戏'); }
} catch (e) { logs.push('click err ' + e.message); }
await page.waitForTimeout(6000);

const pages = ctx.pages();
const gp = pages[pages.length - 1];
const shot = async (p, name) => { try { await p.screenshot({ path: path.join(outdir, name) }); } catch (e) { logs.push('shot err ' + name); } };

await shot(gp, 'g00.png');
const ginfo = await gp.evaluate(() => ({
  url: location.href,
  title: document.title,
  canvases: [...document.querySelectorAll('canvas')].map(c => `${c.width}x${c.height}`),
  text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 400),
})).catch(() => null);

// 连点，模拟进入关卡
const taps = [[207, 800], [207, 500], [120, 400], [300, 400], [207, 650], [207, 300]];
let i = 1;
for (const [x, y] of taps) {
  await gp.mouse.click(x, y).catch(() => {});
  await gp.waitForTimeout(2200);
  await shot(gp, `g${String(i).padStart(2, '0')}.png`);
  i++;
}

await fs.writeFile(path.join(outdir, 'info.json'), JSON.stringify({ url, ginfo, logs: logs.slice(0, 60), pages: ctx.pages().map(p => p.url()) }, null, 2), 'utf8');
await browser.close();
console.log(JSON.stringify({ ginfo, logs: logs.slice(0, 30) }, null, 2));
