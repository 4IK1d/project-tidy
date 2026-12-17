/**
 * 道具与失败判定
 * 运行：node games/project-tidy/version-yang/tests/props.cjs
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
  await page.waitForTimeout(300);

  // --- 撤销 ---
  const undo = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    newGame('normal', 7);
    await sleep(60);
    const it = S.items.find((x) => x.state === 'pile' && S.covered[x.id] === 0);
    pick(it);
    await sleep(60);
    const afterPick = { tray: S.tray.length, pile: S.items.filter((t) => t.state === 'pile').length };
    useUndo();
    await sleep(60);
    return {
      afterPick,
      tray: S.tray.length,
      pile: S.items.filter((t) => t.state === 'pile').length,
      undoLeft: S.props.undo,
      restored: it.state === 'pile',
    };
  });

  // --- 抖乱：类型多重集不变，但摆放顺序变了 ---
  const shuffle = await page.evaluate(() => {
    newGame('normal', 11);
    const types = S.items.filter((t) => t.state === 'pile').map((t) => t.type);
    const beforeSorted = types.slice().sort().join(',');
    const beforeOrder = types.join(',');
    useShuffle();
    const after = S.items.filter((t) => t.state === 'pile').map((t) => t.type);
    return {
      sameMultiset: beforeSorted === after.slice().sort().join(','),
      changed: beforeOrder !== after.join(','),
      left: S.props.shuffle,
    };
  });

  // --- 拿出三件：三件回到牌堆且都可点 ---
  const remove = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    newGame('normal', 13);
    await sleep(50);
    for (let i = 0; i < 3; i++) {
      const t = S.items.find((x) => x.state === 'pile' && S.covered[x.id] === 0);
      pick(t); await sleep(40);
    }
    const before = S.tray.length;
    const taken = S.tray.slice(-3).map((t) => t.id);
    useRemove();
    await sleep(60);
    const back = taken.map((id) => S.items[id]);
    return {
      before,
      afterTray: S.tray.length,
      allPile: back.every((t) => t.state === 'pile'),
      allFree: back.every((t) => S.covered[t.id] === 0),
      layersIncreased: back.every((t) => t.layer > 0),
      removeLeft: S.props.remove,
    };
  });
  await page.screenshot({ path: path.join(ROOT, 'shots', 't4-after-remove.png') });

  // --- 失败：塞到第 8 件 ---
  const lose = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    newGame('hard', 3);
    await sleep(50);
    const cnt = (t) => S.tray.filter((y) => y.type === t.type).length;
    const pickable = () => S.items.filter((x) => x.state === 'pile' && S.covered[x.id] === 0);
    for (let n = 0; n < 7; n++) {
      const c = pickable();
      const t = c.find((x) => cnt(x) === 0) || c.find((x) => cnt(x) === 1);
      if (!t) return { blocked: true, at: n };
      pick(t); await sleep(45);
    }
    const c = pickable();
    const t = c.find((x) => cnt(x) === 0) || c.find((x) => cnt(x) === 1);
    if (!t) return { blocked: true, at: 7 };
    pick(t); await sleep(120);
    return {
      status: S.status,
      tray: S.tray.length,
      overlay: document.getElementById('overlay').classList.contains('show'),
      title: document.getElementById('card-title').textContent,
    };
  });
  await page.screenshot({ path: path.join(ROOT, 'shots', 't5-lose.png') });

  console.log(JSON.stringify({ undo, shuffle, remove, lose, errors }, null, 2));
  await browser.close();
})();
