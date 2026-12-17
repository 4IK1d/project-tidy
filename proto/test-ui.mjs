// v4 交互回归：遮挡、暂存区开关、箱位换新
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
const ctx = await browser.newContext({ viewport: { width: 430, height: 860 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
await page.goto(process.env.PROTO_URL || 'http://127.0.0.1:5178/proto/');
await page.waitForTimeout(1200);

const out = {};

// 1) 遮挡：被压住的物品点不掉
out.blocked = await page.evaluate(async () => {
  const P = window.__proto;
  const it = P.state.items.find(i => !i.gone && i.covered > 0);
  if (!it) return { skipped: true };
  P.tap(it.x, it.y);
  await new Promise(r => setTimeout(r, 300));
  return { id: it.id, covered: it.covered, stillAlive: !P.item(it.id).gone };
});

// 2) 第 1 关：无暂存区，点最上层直接入箱
out.l1 = await page.evaluate(async () => {
  const P = window.__proto; P.jump(1); await new Promise(r => setTimeout(r, 200));
  const before = P.stats();
  const open = before.boxes.filter(b => !b.startsWith('empty')).map(b => b.split(':')[0]);
  const id = P.freeIds().map(i => P.item(i)).find(i => open.includes(i.type)).id;
  const it = P.item(id);
  P.tap(it.x, it.y);
  await new Promise(r => setTimeout(r, 450));
  return { trayMode: before.trayMode, type: it.type, before: before.boxes, after: P.stats().boxes };
});

// 3) 第 4 关：暂存区开启，点物品先进暂存区
out.l4 = await page.evaluate(async () => {
  const P = window.__proto; P.jump(4); await new Promise(r => setTimeout(r, 200));
  const before = P.stats();
  const id = P.freeIds()[0];
  const it = P.item(id);
  P.tap(it.x, it.y);
  await new Promise(r => setTimeout(r, 300));
  const t = P.trayInfo();
  return { trayMode: before.trayMode, traySize: t.size, usedAfterPick: t.used, type: it.type };
});

// 4) 箱位换新：把某个箱位收满，看类型是否变化
out.refill = await page.evaluate(async () => {
  const P = window.__proto; P.jump(1); await new Promise(r => setTimeout(r, 200));
  const start = P.stats();
  const openType = start.boxes[0].split(':')[0];
  const need = Number(start.boxes[0].split('/')[1]);
  let collected = 0;
  for (let i = 0; i < 40 && collected < need; i++) {
    const open = P.stats().boxes[0].split(':')[0];
    const cand = P.freeIds().map(x => P.item(x)).find(x => x.type === open);
    if (!cand) { P.tap(0, 0); await new Promise(r => setTimeout(r, 120)); continue; }
    P.tap(cand.x, cand.y);
    await new Promise(r => setTimeout(r, 400));
    collected++;
  }
  return { openType, need, collected, boxesAfter: P.stats().boxes };
});

await page.screenshot({ path: path.join(outdir, 'ui-v4.png') });
console.log(JSON.stringify({ out, errs }, null, 2));
await page.evaluate(() => window.__proto.jump(1));
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(outdir, 'v4-level1.png') });
await page.evaluate(() => window.__proto.jump(4));
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(outdir, 'v4-level4-tray.png') });
await browser.close();
