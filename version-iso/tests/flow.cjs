/**
 * 端到端：三档通关（按构造顺序）+ 三道具 + 失败判定
 * 运行：node games/project-tidy/version-iso/tests/flow.cjs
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
  await page.waitForTimeout(400);

  // ---------- 通关 ----------
  const wins = {};
  for (const lv of ['easy', 'normal', 'hard']) {
    await page.evaluate((l) => newGame(l, 20261212), lv);
    await page.waitForTimeout(150);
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
      await page.waitForTimeout(200);
    }
    await page.waitForTimeout(450);
    wins[lv] = await page.evaluate(() => ({
      status: S.status, left: S.items.filter((t) => t.state !== 'gone').length,
      tray: S.tray.length, done: S.done,
      overlay: document.getElementById('overlay').classList.contains('show'),
    }));
    wins[lv].stuck = stuck;
  }
  await page.screenshot({ path: path.join(ROOT, 'shots', 'i3-win.png') });

  // ---------- 道具 ----------
  const props = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    newGame('normal', 7);
    await sleep(60);
    const first = S.items.find((x) => x.state === 'pile' && S.covered[x.id] === 0);
    pick(first); await sleep(60);
    const picked = { tray: S.tray.length, pile: S.items.filter((t) => t.state === 'pile').length };
    useUndo(); await sleep(60);
    const undone = { tray: S.tray.length, pile: S.items.filter((t) => t.state === 'pile').length, left: S.props.undo, back: first.state === 'pile' };

    const t1 = S.items.filter((t) => t.state === 'pile').map((t) => t.type);
    useShuffle();
    const t2 = S.items.filter((t) => t.state === 'pile').map((t) => t.type);

    for (let i = 0; i < 3; i++) {
      const t = S.items.find((x) => x.state === 'pile' && S.covered[x.id] === 0);
      pick(t); await sleep(40);
    }
    const before = S.tray.length;
    const ids = S.tray.slice(-3).map((t) => t.id);
    useRemove(); await sleep(60);
    return {
      picked, undone,
      shuffle: { same: t1.slice().sort().join() === t2.slice().sort().join(), changed: t1.join() !== t2.join() },
      remove: {
        before, after: S.tray.length,
        allPile: ids.every((id) => S.items[id].state === 'pile'),
        allFree: ids.every((id) => S.covered[id] === 0),
        left: S.props.remove,
      },
    };
  });

  // ---------- 失败 ----------
  const lose = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    newGame('hard', 5);
    await sleep(60);
    const cnt = (t) => S.tray.filter((y) => y.type === t.type).length;
    const free = () => S.items.filter((x) => x.state === 'pile' && S.covered[x.id] === 0);
    for (let n = 0; n < 7; n++) {
      const c = free();
      const t = c.find((x) => cnt(x) === 0) || c.find((x) => cnt(x) === 1);
      if (!t) return { blocked: true, at: n };
      pick(t); await sleep(45);
    }
    const c = free();
    const t = c.find((x) => cnt(x) === 0) || c.find((x) => cnt(x) === 1);
    if (!t) return { blocked: true, at: 7 };
    pick(t); await sleep(140);
    return {
      status: S.status, tray: S.tray.length,
      overlay: document.getElementById('overlay').classList.contains('show'),
      title: document.getElementById('card-title').textContent,
    };
  });
  await page.screenshot({ path: path.join(ROOT, 'shots', 'i4-lose.png') });

  console.log(JSON.stringify({ wins, props, lose, errors }, null, 2));
  await browser.close();
})();
