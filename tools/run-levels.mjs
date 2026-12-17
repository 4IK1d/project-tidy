// 快速跑指定关卡范围，输出通过情况（用于验证某个场景是否可玩）
// 用法: node tools/run-levels.mjs 37 40
import { chromium } from 'playwright';

const from = Number(process.argv[2] || 1);
const to = Number(process.argv[3] || from);
const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 430, height: 860 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
await page.goto('http://127.0.0.1:5178/proto/');
await page.waitForTimeout(5000);

const rows = [];
for (let lv = from; lv <= to; lv++) {
  const r = await page.evaluate(async (lvl) => {
    const P = window.__proto;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    P.jump(lvl);
    await wait(300);
    let steps = 0, won = false;
    for (let i = 0; i < 160; i++) {
      const st = P.stats();
      if (st.won) { won = true; break; }
      const open = st.boxes.filter(b => !b.startsWith('empty')).map(b => b.split(':')[0]);
      const free = P.freeIds().map(id => P.item(id));
      const target = free.find(x => open.includes(x.type));
      if (target) {
        const pt = P.pointOf(target.id) || [target.x, target.y];
        P.tap(pt[0], pt[1]); await wait(130); steps++; continue;
      }
      const t = P.trayInfo();
      if (t && t.used < t.size && free.length) {
        const f = free[0]; const pt = P.pointOf(f.id) || [f.x, f.y];
        P.tap(pt[0], pt[1]); await wait(130); steps++; continue;
      }
      break;
    }
    const st = P.stats();
    return { lv: lvl, pack: st.pack, total: st.total, left: st.left, steps, won };
  }, lv);
  rows.push(r);
}
console.log(JSON.stringify({ rows, errs }, null, 1));
await browser.close();
