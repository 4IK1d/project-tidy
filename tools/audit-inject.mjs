// 在真实关卡里注入「悬空」物品，验证审核能抓到并修正
import { chromium } from 'playwright';

const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 430, height: 860 }, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
await page.goto('http://127.0.0.1:5178/proto/');
await page.waitForTimeout(5000);

const res = await page.evaluate(async () => {
  const P = window.__proto;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  P.jump(37);
  await wait(1200);

  const surface = P.state.surface;
  const baseOk = P.state.audit ? P.state.audit.ok : null;

  const it = P.state.items.find(i => !i.gone);
  const originalY = it.y;
  it.y = 280;                       // 挪到桌面线以上
  const flagged = P.runAudit();
  const rules = flagged.violations.map(v => v.rule + '#' + v.id);

  const fixed = window.Audit.fix(P.state.items, surface, flagged);
  const after = P.runAudit();

  return {
    surfaceY: Math.round(surface.surfaceY),
    baseOk,
    injectedId: it.id,
    originalY: Math.round(originalY),
    flaggedRules: rules,
    fixedCount: fixed,
    afterOk: after.ok,
    afterViolations: after.violations.length,
  };
});

console.log(JSON.stringify({ res, errs }, null, 1));
await browser.close();
