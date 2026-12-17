// 诊断某个关卡卡住时的状态：还有几件、几件露出、箱位要什么、暂存区情况
import { chromium } from 'playwright';

const lv = Number(process.argv[2] || 37);
const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 430, height: 860 } });
await page.goto('http://127.0.0.1:5178/proto/');
await page.waitForTimeout(5000);

const r = await page.evaluate(async (lvl) => {
  const P = window.__proto;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  P.jump(lvl);
  await wait(300);
  for (let i = 0; i < 160; i++) {
    const st = P.stats();
    if (st.won) break;
    const open = st.boxes.filter(b => !b.startsWith('empty')).map(b => b.split(':')[0]);
    const free = P.freeIds().map(id => P.item(id));
    const target = free.find(x => open.includes(x.type));
    if (target) { const pt = P.pointOf(target.id); P.tap(pt[0], pt[1]); await wait(130); continue; }
    const t = P.trayInfo();
    if (t && t.used < t.size && free.length) { const f = free[0]; const pt = P.pointOf(f.id); P.tap(pt[0], pt[1]); await wait(130); continue; }
    break;
  }
  const st = P.stats();
  const S = P.state;
  const freeTypes = P.freeIds().map(id => S.items[id].type);
  const covered = S.items.filter(i => !i.gone && i.covered > 0).map(i => ({ t: i.type, c: i.covered }));
  return {
    left: st.left, boxes: st.boxes, tray: st.tray, remaining: st.remaining,
    freeTypes, coveredCount: covered.length,
    stuck: S.stuck, auditOk: S.audit ? S.audit.ok : null,
  };
}, lv);

console.log(JSON.stringify(r, null, 1));
await browser.close();
