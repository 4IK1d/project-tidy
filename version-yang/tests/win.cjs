/**
 * 端到端：按生成器的构造顺序点完整局，验证「一定有解」在真实 UI 里成立
 * 运行：node games/project-tidy/version-yang/tests/win.cjs [level]
 */
const { chromium } = require('playwright');
const path = require('path');

const EXE = process.env.PW_CHROME ||
  (process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe');
const ROOT = path.resolve(__dirname, '..');
const LEVEL = process.argv[2] || 'normal';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  const page = await browser.newPage({ viewport: { width: 420, height: 820 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto('file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
  await page.waitForTimeout(300);
  await page.evaluate((lv) => newGame(lv, 20261212), LEVEL);
  await page.waitForTimeout(200);

  const total = await page.evaluate(() => S.order.length);
  let stuck = -1;
  for (let i = 0; i < total; i++) {
    const ok = await page.evaluate((idx) => {
      const it = S.items[S.order[idx]];
      if (it.state !== 'pile' || S.covered[it.id] !== 0) return false;
      pick(it);
      return true;
    }, i);
    if (!ok) { stuck = i; break; }
    await page.waitForTimeout(190);
  }
  await page.waitForTimeout(500);

  const res = await page.evaluate(() => ({
    status: S.status,
    left: S.items.filter((t) => t.state !== 'gone').length,
    tray: S.tray.length,
    done: S.done,
    steps: S.steps,
    overlay: document.getElementById('overlay').classList.contains('show'),
    title: document.getElementById('card-title').textContent,
  }));
  await page.screenshot({ path: path.join(ROOT, 'shots', 't3-win.png') });
  console.log(JSON.stringify({ level: LEVEL, total, stuck, res, errors }, null, 2));
  await browser.close();
})();
