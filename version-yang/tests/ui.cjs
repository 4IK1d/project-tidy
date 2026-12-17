/**
 * UI 冒烟：打开原型、截图、点几下、检查状态与报错
 * 运行：node games/project-tidy/version-yang/tests/ui.cjs
 */
const { chromium } = require('playwright');
const path = require('path');

const EXE = process.env.PW_CHROME ||
  (process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe');
const ROOT = path.resolve(__dirname, '..');

(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  const page = await browser.newPage({ viewport: { width: 420, height: 820 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ROOT, 'shots', 't1-start.png') });

  const start = await page.evaluate(() => ({
    items: S.items.length,
    free: S.covered.filter((c) => c === 0).length,
    tray: S.tray.length,
    left: document.getElementById('hud-left').textContent,
  }));

  // 点 12 件当前可点的衣物
  let clicks = 0;
  for (let i = 0; i < 12; i++) {
    const ok = await page.evaluate(() => {
      const it = S.items.find((x) => x.state === 'pile' && S.covered[x.id] === 0);
      if (!it) return false;
      // 用第一个部件的中心作为点击点：衣物原点可能落在轮廓外（比如裤子两腿之间）
      const c = it.parts[0];
      const p = { x: c.cx * view.scale + view.ox, y: c.cy * view.scale + view.oy };
      const hit = hitItem(p.x, p.y);
      if (!hit) return false;
      pick(hit);
      return true;
    });
    if (!ok) break;
    clicks++;
    await page.waitForTimeout(220);
  }
  await page.screenshot({ path: path.join(ROOT, 'shots', 't2-playing.png') });

  const after = await page.evaluate(() => ({
    tray: S.tray.length,
    left: document.getElementById('hud-left').textContent,
    slot: document.getElementById('hud-slot').textContent,
    status: S.status,
    done: S.done,
  }));

  console.log(JSON.stringify({ start, clicks, after, errors }, null, 2));
  await browser.close();
})();
