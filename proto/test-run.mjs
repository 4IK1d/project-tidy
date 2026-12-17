// 连跑 N 关：每关自动通关，输出一张表（同时用作 P0-5 对比实验的执行器）
// 用法: node proto/test-run.mjs [关数=20]
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const outdir = path.join(HERE, 'shots');
await fs.mkdir(outdir, { recursive: true });
const levels = Number(process.argv[2] || 20);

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

const rows = [];
for (let n = 1; n <= levels; n++) {
  const res = await page.evaluate(async (lvl) => {
    const P = window.__proto;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    P.jump(lvl);
    await wait(200);
    const start = P.stats();
    let steps = 0, picks = 0, deposits = 0, discards = 0, fails = null, maxTray = 0;
    const t0 = performance.now();
    let lastSig = '', same = 0;

    for (let i = 0; i < 260; i++) {
      const st = P.stats();
      const ti = P.trayInfo(); if (ti && ti.used > maxTray) maxTray = ti.used;
      if (st.won) break;
      const sig = st.left + '|' + (st.tray || '') + '|' + st.boxes.join(',');
      if (sig === lastSig) { same++; if (same > 10) { fails = { reason: 'no-progress', st }; break; } }
      else { same = 0; lastSig = sig; }

      const openTypes = st.boxes.filter(b => !b.startsWith('empty')).map(b => b.split(':')[0]);
      const freeNow = P.freeIds().map(id => P.item(id));
      const junkFree = freeNow.filter(x => (st.junkTypes || []).includes(x.type));

      // 1) 露出来的垃圾先丢掉
      if (junkFree.length) {
        const jp = P.pointOf(junkFree[0].id) || [junkFree[0].x, junkFree[0].y];
        P.tap(jp[0], jp[1]); await wait(360); discards++; continue;
      }

      // 2) 暂存区里能放的先放
      let did = false;
      if (st.trayMode) {
        const t = P.trayInfo();
        for (let s = 0; s < t.size; s++) {
          const d = P.trayDetail(s);
          if (!d || !openTypes.includes(d.type)) continue;
          const bi = P.boxIndexOf(d.type);
          if (bi < 0) continue;
          const sp = P.slotPos(s); P.tap(sp[0], sp[1]); await wait(30);
          const bp = P.boxPos(bi); P.tap(bp[0], bp[1]); await wait(100);
          deposits++; did = true; break;
        }
      }
      if (did) { steps++; continue; }

      // 3) 优先捡开放箱位的类别
      const target = freeNow.find(x => openTypes.includes(x.type));
      if (target) {
        const pt = P.pointOf(target.id) || [target.x, target.y];
        P.tap(pt[0], pt[1]); await wait(st.trayMode ? 180 : 400); picks++; steps++; continue;
      }

      // 4) 没有可收的：暂存区还有空位就把挡路的先挪进去（新规则：没箱子才进暂存区）
      const tinfo = P.trayInfo();
      if (tinfo && tinfo.used < tinfo.size && freeNow.length) {
        const park = freeNow[0];
        const pp = P.pointOf(park.id) || [park.x, park.y];
        P.tap(pp[0], pp[1]); await wait(200); picks++; steps++; continue;
      }
      await wait(400);
      if (P.stats().won) break;
      fails = { reason: 'stalled', st: P.stats() };
      break;
    }

    const end = P.stats();
    return {
      level: lvl, name: start.name, total: start.total, types: start.types,
      tray: start.trayMode, maxTray, junk: start.junkTypes.length,
      steps, picks, deposits, discards,
      won: end.won, fails: fails ? fails.reason : null,
      ms: Math.round(performance.now() - t0),
    };  }, n);
  rows.push(res);
  // 顺手过一关，保持状态真实
  await page.evaluate(() => { if (window.__proto.stats().won) window.__proto.next(); });
}

console.log('| 关 | 场景 | 物品 | 类别 | 峰值暂存 | 步数 | 用时(ms) | 结果 |');
console.log('|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  console.log(`| ${r.level} | ${r.name} | ${r.total} | ${r.types} | ${r.tray ? r.maxTray + '/7' : '关'} | ${r.steps} | ${r.ms} | ${r.won ? '通关' : '卡住/失败'} |`);
}
const wonCount = rows.filter(r => r.won).length;
console.log('');
console.log(`通关 ${wonCount}/${rows.length}，平均步数 ${(rows.reduce((a, r) => a + r.steps, 0) / rows.length).toFixed(1)}，平均用时 ${Math.round(rows.reduce((a, r) => a + r.ms, 0) / rows.length)}ms`);
if (errs.length) console.log('页面错误: ' + JSON.stringify(errs.slice(0, 5)));
await page.screenshot({ path: path.join(outdir, 'run-last.png') });
await browser.close();
