// 抓一个 JS 渲染的文档页，输出正文与相关链接（用于取证）
// 用法: node tools/fetch-doc.mjs <url> [maxChars]
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.argv[2];
const max = Number(process.argv[3] || 4000);
const HERE = path.dirname(fileURLToPath(import.meta.url));

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  locale: 'zh-CN',
});
const page = await ctx.newPage();
await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
await page.waitForTimeout(2500);

const out = await page.evaluate(() => {
  const main = document.querySelector('article, main, .doc-content, #doc-content') || document.body;
  const links = [...document.querySelectorAll('a[href]')]
    .map(a => ({ t: (a.textContent || '').trim().slice(0, 40), h: a.getAttribute('href') }))
    .filter(x => x.h && /mini-game|docs\/resource/.test(x.h))
    .slice(0, 60);
  return { title: document.title, text: (main.innerText || '').replace(/\n{3,}/g, '\n\n'), links };
});
console.log(JSON.stringify({ title: out.title, text: out.text.slice(0, max), linkCount: out.links.length }, null, 2));
console.log('--- links ---');
for (const l of out.links) console.log((l.t || '-') + '  ' + l.h);
await browser.close();
