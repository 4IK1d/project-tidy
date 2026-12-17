// Run: pnpm exec forgeax project play scripts/tidy-playthrough.mjs --require-ui --json
//
// Real-input journey for the 711 tidy game:
//   1. pick one product per category and shelve it in the matching cabinet,
//   2. prove a wrong cabinet is rejected (product stays in hand, mistakes +1),
//   3. shelve everything left and reach the "won" phase.
//
// Click points come from the game's own `tidy.state` read projection, so the script never
// hard-codes screen coordinates. PlayContext reference:
// skills/forgeax-engine-authoring/references/api/play.md

const READ = 'tidy.state';
const CATEGORY_NAMES = ['饮料', '零食', '便当', '日用品', '甜品'];

/** @param {import('@forgeax/engine/devkit').PlayContext} play */
export default async function playthrough(play) {
  const readState = () => play.state(READ);
  const waitHeld = () => play.waitFor((s) => s.held !== null, { read: READ, timeoutMs: 10_000 });

  /**
   * Click an unplaced product (optionally of one category), then click the cabinet that matches
   * whatever the game actually put in hand. Returns the state after the placement landed.
   */
  async function shelveOne(play, category) {
    const before = await readState();
    const product = before.targets.products.find(
      (candidate) => !candidate.placed && (category === undefined || candidate.category === category),
    );
    if (!product) throw new Error(`no unplaced product${category === undefined ? '' : ` in category ${category}`}`);
    await play.mouse.click([product.x, product.y]);
    const held = await waitHeld();
    if (held.heldCategory === null) throw new Error('held a product without a category');
    const cabinet = before.targets.cabinets[held.heldCategory];
    if (!cabinet) throw new Error(`no cabinet target for category ${held.heldCategory}`);
    await play.mouse.click([cabinet.x, cabinet.y]);
    const after = await play.waitFor((s) => s.placed === before.placed + 1, { read: READ, timeoutMs: 10_000 });
    if (after.held !== null) throw new Error('the hand must be empty after a successful shelve');
    return after;
  }

  const boot = await play.step('boot', async () => {
    const state = await play.waitFor((s) => s.total === 25 && s.phase === 'playing', {
      read: READ,
      timeoutMs: 40_000,
    });
    return { total: state.total, placed: state.placed };
  });
  if (boot.total !== 25) throw new Error(`expected 25 products, got ${boot.total}`);

  for (let category = 0; category < CATEGORY_NAMES.length; category += 1) {
    await play.step(
      `shelve-${CATEGORY_NAMES[category]}`,
      async () => {
        const state = await shelveOne(play, category);
        return state.placed;
      },
      {
        setup: async () => {
          await play.waitFor((s) => s.phase === 'playing', { read: READ, timeoutMs: 20_000 });
        },
      },
    );
  }

  const mistakes = await play.step('wrong-cabinet-is-rejected', async () => {
    const before = await readState();
    const product = before.targets.products.find((candidate) => !candidate.placed && candidate.category === 1);
    if (!product) throw new Error('no 零食 left to misplace');
    await play.mouse.click([product.x, product.y]);
    const held = await waitHeld();
    // A 零食 does not belong in the 饮料 cabinet.
    const wrongCabinet = before.targets.cabinets[0];
    await play.mouse.click([wrongCabinet.x, wrongCabinet.y]);
    const after = await play.waitFor((s) => s.mistakes === before.mistakes + 1, { read: READ, timeoutMs: 10_000 });
    if (after.placed !== before.placed) throw new Error('a wrong cabinet must not shelve the product');
    if (after.held !== held.held) throw new Error('a rejected drop must keep the product in hand');
    // Put it back so the finish step starts with an empty hand.
    const inHand = after.targets.products.find((candidate) => candidate.name === after.held);
    if (!inHand) throw new Error('the held product is missing from the projection');
    await play.mouse.click([inHand.x, inHand.y]);
    const dropped = await play.waitFor((s) => s.held === null, { read: READ, timeoutMs: 10_000 });
    return dropped.mistakes;
  });

  const finished = await play.step('finish-the-store', async () => {
    let state = await readState();
    let guard = 0;
    while (state.placed < state.total && guard < 40) {
      state = await shelveOne(play, undefined);
      guard += 1;
    }
    const won = await play.waitFor((s) => s.phase === 'won', { read: READ, timeoutMs: 10_000 });
    if (won.placed !== won.total) throw new Error(`won with ${won.placed}/${won.total} placed`);
    return { placed: won.placed, total: won.total, elapsedSec: Number(won.elapsedSec.toFixed(1)) };
  });

  // Frame capture runs last: switching the capture viewport reloads the page, which would wipe the
  // progress this journey just proved.
  await play.step('evidence-frame', async () => {
    try {
      await play.screenshot('won');
      return 'captured';
    } catch (cause) {
      return `capture-skipped: ${cause instanceof Error ? cause.message.slice(0, 160) : String(cause)}`;
    }
  });

  return { boot, mistakes, finished };
}
