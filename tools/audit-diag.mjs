// 诊断：确认 Audit 是否加载、startLevel 是否执行到审核步骤
import { chromium } from 'playwright';

const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 430, height: 860 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 300)));
page.on('console', m => { if (m.type() === 'error') errs.push('C:' + m.text().slice(0, 200)); });
await page.goto('http://127.0.0.1:5178/proto/');
await page.waitForTimeout(5000);
const r = await page.evaluate(() => {
  const P = window.__proto;
  return {
    auditLoaded: typeof window.Audit,
    stateAudit: P.state.audit ? 'has' : 'null',
    surface: P.state.surface,
    level: P.state.level,
  };
});
console.log(JSON.stringify({ r, errs }, null, 1));
await browser.close();
