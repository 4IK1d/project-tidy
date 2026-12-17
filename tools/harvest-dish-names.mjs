// 从 360 搜索结果里抓菜名（用于扩充素材清单的词表）
// 用法: node tools/harvest-dish-names.mjs
import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const QUERIES = [
  '广式早茶点心名称大全 虾饺 烧卖 凤爪',
  '西餐菜名大全 前菜 主菜 甜点 汤',
  '烘焙糕点种类名称大全 面包 蛋糕 挞 派',
  '中式面点名称大全 包子 饺子 饼',
  '日式料理菜名大全 寿司 天妇罗 丼',
];

const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const out = [];

for (const q of QUERIES) {
  try {
    await page.goto('https://www.so.com/s?q=' + encodeURIComponent(q), { waitUntil: 'domcontentloaded', timeout: 35000 });
    await page.waitForTimeout(2200);
    const txt = await page.evaluate(() => document.body.innerText.replace(/\n{2,}/g, '\n'));
    out.push({ q, text: txt.slice(0, 4000) });
    console.log('OK', q, txt.length);
  } catch (e) {
    console.log('ERR', q, e.message.slice(0, 80));
  }
}

await fs.mkdir('.tmp-refs/dishes', { recursive: true });
await fs.writeFile('.tmp-refs/dishes/raw.json', JSON.stringify(out, null, 2));
console.log('已保存 .tmp-refs/dishes/raw.json');
await browser.close();
