// 审核餐桌场景：截图 + 输出 audit 报告
// 用法: node tools/audit-table.mjs
import { chromium } from 'playwright';

const OUT = 'D:/Projs/Game-Agents/games/project-tidy/proto/shots';
const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 430, height: 860 }, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
await page.goto('http://127.0.0.1:5178/proto/');
await page.waitForTimeout(5000);

const rows = [];
for (const lv of [37, 38, 39, 40]) {
  await page.evaluate(l => window.__proto.jump(l), lv);
  await page.waitForTimeout(1200);
  const a = await page.evaluate(() => window.__proto.audit());
  rows.push({
    lv,
    fixed: a.fixed,
    ok: a.report ? a.report.ok : null,
    violations: a.report ? a.report.violations.length : null,
    surfaceY: a.surface ? Math.round(a.surface.surfaceY) : null,
    sample: a.report ? a.report.violations.slice(0, 3).map(v => v.rule + ':' + v.id) : [],
  });
  if (lv === 37) await page.screenshot({ path: `${OUT}/table-37.png` });
}
console.log(JSON.stringify({ rows, errs }, null, 1));
await browser.close();
