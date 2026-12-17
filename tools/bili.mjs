// B 站搜索 -> 打开视频 -> 连拍截帧
// 用法: node bili.mjs <keyword> <outdir> [maxVideos]
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const kw = process.argv[2] || '疯狂收杂物';
const outdir = path.resolve(process.argv[3] || path.join(PROJ, 'assets/reference/raw/bili'));
const maxVideos = Number(process.argv[4] || 2);
await fs.mkdir(outdir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME || 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  locale: 'zh-CN',
});
const page = await ctx.newPage();

await page.goto('https://search.bilibili.com/all?keyword=' + encodeURIComponent(kw), { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
await page.waitForTimeout(5000);

const vids = await page.evaluate(() => {
  const out = [];
  for (const a of document.querySelectorAll('a[href*="/video/BV"]')) {
    const href = a.getAttribute('href') || '';
    const m = href.match(/\/video\/(BV[0-9A-Za-z]+)/);
    if (!m) continue;
    const title = (a.getAttribute('title') || a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!out.find(x => x.bv === m[1])) out.push({ bv: m[1], title, href: 'https://www.bilibili.com/video/' + m[1] });
  }
  return out.slice(0, 12);
});
await fs.writeFile(path.join(outdir, 'list.json'), JSON.stringify(vids, null, 2), 'utf8');
console.log('videos:', JSON.stringify(vids.slice(0, 6), null, 2));

let v = 0;
for (const item of vids.slice(0, maxVideos)) {
  v++;
  const p = await ctx.newPage();
  await p.goto(item.href, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await p.waitForTimeout(4000);
  // 关掉可能出现的登录弹窗
  await p.keyboard.press('Escape').catch(() => {});
  // 点击播放器
  await p.mouse.click(640, 380).catch(() => {});
  await p.waitForTimeout(2500);
  for (let i = 0; i < 8; i++) {
    await p.screenshot({ path: path.join(outdir, `v${v}-${String(i).padStart(2, '0')}.png`) });
    await p.waitForTimeout(1800);
    // 尝试点击画面推进（有些是拖拽玩法演示）
    if (i % 2 === 1) await p.mouse.click(640, 380).catch(() => {});
  }
  await p.close();
}
await browser.close();
console.log('done');
