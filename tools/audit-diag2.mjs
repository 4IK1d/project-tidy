// 诊断 2：跳转到第 37 关，看 startLevel 是否抛错
import { chromium } from 'playwright';

const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',
  args: ['--headless=new'],
});
const page = await browser.newPage({ viewport: { width: 430, height: 860 } });
const errs = [];
page.on('pageerror', e => errs.push('P:' + e.message.slice(0, 300)));
page.on('console', m => { if (m.type() === 'error') errs.push('C:' + m.text().slice(0, 300)); });
await page.goto('http://127.0.0.1:5178/proto/');
await page.waitForTimeout(5000);

const r = await page.evaluate(async () => {
  const P = window.__proto;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const out = {};
  try { P.jump(37); } catch (e) { out.jumpError = String(e).slice(0, 200); }
  await wait(1200);
  out.level = P.state.level;
  out.pack = P.stats().pack;
  out.audit = P.state.audit ? { ok: P.state.audit.ok, n: P.state.audit.violations.length } : null;
  out.surface = P.state.surface;
  return out;
});
console.log(JSON.stringify({ r, errs }, null, 1));
await browser.close();
