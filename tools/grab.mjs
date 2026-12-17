// 打开页面，收集所有图片资源（含 CSS 背景图）、页面文本、并保存整页截图
// 用法: node grab.mjs <url> <outdir> <tag>
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const [url, outdirArg, tag] = process.argv.slice(2);
const outdir = path.resolve(outdirArg || path.join(PROJ, 'assets/reference/raw/grab'));
await fs.mkdir(outdir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new', '--disable-blink-features=AutomationControlled'],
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
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
await page.waitForTimeout(4500);
// 滚动触发懒加载
await page.evaluate(async () => {
  for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
  window.scrollTo(0, 0);
});
await page.waitForTimeout(1500);

const data = await page.evaluate(() => {
  const imgs = [...document.images].map(i => ({ src: i.currentSrc || i.src, w: i.naturalWidth, h: i.naturalHeight, alt: i.alt }));
  const bgs = [];
  for (const el of document.querySelectorAll('*')) {
    const bg = getComputedStyle(el).backgroundImage;
    if (bg && bg !== 'none' && bg.includes('url(')) bgs.push(bg.slice(0, 300));
  }
  return { title: document.title, url: location.href, imgs, bgs, text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 1500) };
});
await page.screenshot({ path: path.join(outdir, `${tag}.png`), fullPage: true });
await fs.writeFile(path.join(outdir, `${tag}.json`), JSON.stringify(data, null, 2), 'utf8');
await browser.close();
console.log(JSON.stringify({ title: data.title, imgCount: data.imgs.length, big: data.imgs.filter(i => i.w >= 300).slice(0, 30) }, null, 2));
