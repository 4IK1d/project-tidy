import { definePack, definePackageId } from '@forgeax/engine/pack/source';
import type { Plugin } from '@forgeax/engine/plugin';
import { ok } from '@forgeax/engine/types';

import { COMMAND_CHANNEL, HUD_CHANNEL, type HudState } from '../tidy/protocol.ts';

/**
 * Frontend root: a DOM HUD for the tidy game.
 *
 * Deliberately avoids the template's `mountUi` asset pipeline — the whole HUD is one inline
 * stylesheet plus a handful of nodes, and it must stay `pointer-events: none` so taps reach the
 * WebGPU canvas underneath.
 */

const STYLE = `
.tidy-hud {
  position: fixed; inset: 0; pointer-events: none;
  font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
  color: #f4f6fb; user-select: none; -webkit-user-select: none;
}
.tidy-hud .tidy-top {
  position: absolute; top: 16px; left: 50%; transform: translateX(-50%);
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  width: min(760px, calc(100vw - 32px));
}
.tidy-hud .tidy-brand {
  display: flex; align-items: baseline; gap: 10px;
  font-size: 15px; letter-spacing: .14em; text-transform: uppercase;
  color: rgba(244,246,251,.72);
  text-shadow: 0 1px 12px rgba(0,0,0,.75);
}
.tidy-hud .tidy-brand b { font-size: 24px; letter-spacing: .04em; color: #fff; }
.tidy-hud .tidy-brand b em { font-style: normal; color: #ff8a1f; }
.tidy-hud .tidy-brand b i { font-style: normal; color: #2fd06a; }
.tidy-hud .tidy-brand b s { text-decoration: none; color: #ff3b46; }
.tidy-hud .tidy-panel {
  display: flex; align-items: center; gap: 12px;
  padding: 9px 16px; border-radius: 999px;
  background: rgba(12,16,26,.62); border: 1px solid rgba(255,255,255,.12);
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 8px 26px rgba(0,0,0,.35);
  font-size: 13px; font-variant-numeric: tabular-nums;
}
.tidy-hud .tidy-count b { font-size: 17px; color: #6fe38f; }
.tidy-hud .tidy-bar {
  position: relative; width: 140px; height: 6px; border-radius: 999px;
  background: rgba(255,255,255,.16); overflow: hidden;
}
.tidy-hud .tidy-bar i {
  position: absolute; inset: 0 auto 0 0; width: 0%;
  background: linear-gradient(90deg, #35d06a, #9be36f);
  transition: width .25s ease;
}
.tidy-hud .tidy-sep { width: 1px; height: 16px; background: rgba(255,255,255,.18); }
.tidy-hud .tidy-mistakes b { color: #ff8a8a; }
.tidy-hud .tidy-toast {
  position: absolute; top: 118px; left: 50%; transform: translate(-50%, -6px);
  max-width: min(620px, calc(100vw - 40px));
  padding: 9px 18px; border-radius: 12px; font-size: 15px; font-weight: 600;
  background: rgba(18,22,34,.82); border: 1px solid rgba(255,255,255,.14);
  box-shadow: 0 10px 30px rgba(0,0,0,.4);
  opacity: 0; transition: opacity .18s ease, transform .18s ease;
}
.tidy-hud .tidy-toast[data-show="1"] { opacity: 1; transform: translate(-50%, 0); }
.tidy-hud .tidy-toast[data-kind="ok"] { border-color: rgba(90,230,140,.6); color: #b7f7c9; }
.tidy-hud .tidy-toast[data-kind="error"] { border-color: rgba(255,110,110,.65); color: #ffc9c9; }
.tidy-hud .tidy-toast[data-kind="info"] { border-color: rgba(140,190,255,.55); color: #cfe3ff; }
.tidy-hud .tidy-legend {
  position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%);
  display: flex; flex-wrap: wrap; justify-content: center; gap: 8px;
  width: min(880px, calc(100vw - 24px));
}
.tidy-hud .tidy-chip {
  display: flex; align-items: center; gap: 7px;
  padding: 7px 13px; border-radius: 999px; font-size: 13px;
  background: rgba(12,16,26,.62); border: 1px solid rgba(255,255,255,.12);
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 6px 18px rgba(0,0,0,.3);
  font-variant-numeric: tabular-nums; white-space: nowrap;
}
.tidy-hud .tidy-chip[data-active="1"] { border-color: var(--c); box-shadow: 0 0 0 1px var(--c), 0 6px 18px rgba(0,0,0,.35); }
.tidy-hud .tidy-dot { width: 10px; height: 10px; border-radius: 3px; background: var(--c); box-shadow: 0 0 10px var(--c); }
.tidy-hud .tidy-chip b { color: #fff; }
.tidy-hud .tidy-hint {
  position: absolute; left: 50%; bottom: 70px; transform: translateX(-50%);
  max-width: min(760px, calc(100vw - 32px)); text-align: center;
  padding: 7px 16px; border-radius: 10px;
  font-size: 14px; font-weight: 600; color: #eef2ff;
  background: rgba(12,16,26,.66); border: 1px solid rgba(255,255,255,.1);
  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
  box-shadow: 0 6px 18px rgba(0,0,0,.3);
  opacity: 0; transition: opacity .2s ease;
}
.tidy-hud .tidy-hint[data-show="1"] { opacity: 1; }
.tidy-hud .tidy-rotate {
  position: absolute; inset: 0; display: none;
  align-items: center; justify-content: center; text-align: center;
  background: rgba(6,9,16,.86); pointer-events: none;
  padding: 0 28px; line-height: 1.9; z-index: 20;
}
.tidy-hud .tidy-rotate b { display: block; font-size: 20px; color: #b7f7c9; margin-bottom: 6px; }
.tidy-hud .tidy-rotate span { font-size: 13px; color: rgba(244,246,251,.72); }
/* The diorama is a wide stage: a phone held upright would crop the outer cabinets. */
@media (orientation: portrait) and (max-width: 900px) {
  .tidy-hud .tidy-rotate { display: flex; }
}
.tidy-hud .tidy-win {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  background: rgba(6,9,16,.55); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px);
  opacity: 0; pointer-events: none; transition: opacity .3s ease;
}
.tidy-hud .tidy-win[data-show="1"] { opacity: 1; pointer-events: auto; }
.tidy-hud .tidy-card {
  padding: 26px 34px; border-radius: 18px; text-align: center;
  background: rgba(16,20,32,.92); border: 1px solid rgba(255,255,255,.16);
  box-shadow: 0 26px 70px rgba(0,0,0,.55);
}
.tidy-hud .tidy-card h2 { margin: 0 0 10px; font-size: 24px; letter-spacing: .06em; color: #b7f7c9; }
.tidy-hud .tidy-card p { margin: 0 0 18px; font-size: 14px; color: rgba(244,246,251,.78); line-height: 1.7; }
.tidy-hud .tidy-card button {
  /* No pointer-events override here: while the win layer is hidden the whole card stays
     click-through, otherwise the invisible restart button swallows taps aimed at the store. */
  cursor: pointer;
  padding: 10px 26px; border-radius: 999px; border: 0;
  font-size: 15px; font-weight: 700; color: #08130c;
  background: linear-gradient(135deg, #4fe08a, #a8ef6b);
  box-shadow: 0 8px 22px rgba(70,220,140,.35);
  font-family: inherit;
}
.tidy-hud .tidy-card button:active { transform: translateY(1px); }
@media (max-width: 760px) {
  .tidy-hud .tidy-top { top: 10px; gap: 6px; width: calc(100vw - 16px); }
  .tidy-hud .tidy-brand { font-size: 12px; letter-spacing: .1em; }
  .tidy-hud .tidy-brand b { font-size: 19px; }
  .tidy-hud .tidy-panel { padding: 7px 12px; gap: 9px; font-size: 12px; }
  .tidy-hud .tidy-bar { width: 84px; }
  .tidy-hud .tidy-toast { top: 96px; font-size: 13px; padding: 8px 13px; }
  .tidy-hud .tidy-legend { bottom: 10px; gap: 6px; width: calc(100vw - 12px); }
  .tidy-hud .tidy-chip { font-size: 11px; padding: 6px 9px; gap: 5px; }
  .tidy-hud .tidy-hint { bottom: 74px; font-size: 12px; padding: 6px 12px; }
}
`;

const MARKUP = `
<div class="tidy-top">
  <div class="tidy-brand">
    <b><em>7</em><i>1</i><s>1</s></b>
    <span>便利店 · 收纳挑战</span>
  </div>
  <div class="tidy-panel">
    <span class="tidy-count"><b data-part="placed">0</b> / <span data-part="total">25</span> 已收纳</span>
    <span class="tidy-bar"><i data-part="progress"></i></span>
    <span class="tidy-sep"></span>
    <span data-part="time">0.0s</span>
    <span class="tidy-sep"></span>
    <span class="tidy-mistakes">错放 <b data-part="mistakes">0</b></span>
  </div>
</div>
<div class="tidy-toast" data-part="toast" data-kind="info" data-show="0"></div>
<div class="tidy-hint" data-part="hint" data-show="0"></div>
<div class="tidy-legend" data-part="legend"></div>
<div class="tidy-win" data-part="win" data-show="0">
  <div class="tidy-card">
    <h2>全部收好了</h2>
    <p data-part="win-stats"></p>
    <button type="button" data-part="restart">再来一局</button>
  </div>
</div>
<div class="tidy-rotate">
  <div>
    <b>请把手机横过来</b>
    <span>横向屏幕才能看到整排收纳柜 · Rotate to landscape</span>
  </div>
</div>
`;

export const hud: Plugin.Object<{}> = {
  name: 'tidy/hud',
  inject: ['gameHost'],
  apply(ctx) {
    const host = ctx.gameHost;
    if (!host) throw new Error('tidy/hud requires the gameHost service');

    ctx.effect(function* () {
      const root = host.uiRoot;
      if (!root) throw new Error('tidy/hud requires gameHost.uiRoot in the presentation realm');
      const doc = root.ownerDocument ?? document;

      const layer = doc.createElement('div');
      layer.className = 'tidy-hud';
      const style = doc.createElement('style');
      style.textContent = STYLE;
      const body = doc.createElement('div');
      body.innerHTML = MARKUP;
      layer.append(style, body);
      root.appendChild(layer);

      const part = <T extends HTMLElement>(name: string) => layer.querySelector<T>(`[data-part="${name}"]`);
      const placedText = part('placed');
      const totalText = part('total');
      const progress = part('progress');
      const timeText = part('time');
      const mistakesText = part('mistakes');
      const toast = part('toast');
      const hint = part('hint');
      const legend = part('legend');
      const win = part('win');
      const winStats = part('win-stats');
      const restartButton = part('restart');

      let chips = new Map<number, HTMLElement>();
      let lastMessageId = -1;
      let toastTimer: ReturnType<typeof setTimeout> | undefined;

      const port = host.presentationPort ?? host.port;

      const renderLegend = (state: HudState) => {
        if (legend && chips.size !== state.categories.length) {
          legend.replaceChildren();
          chips = new Map();
          for (const category of state.categories) {
            const chip = doc.createElement('span');
            chip.className = 'tidy-chip';
            chip.style.setProperty('--c', category.color);
            chip.innerHTML =
              `<span class="tidy-dot"></span><span>${category.name}</span>` +
              `<b data-part="chip-count">0/${category.total}</b>`;
            legend.appendChild(chip);
            chips.set(category.id, chip);
          }
        }
        for (const category of state.categories) {
          const chip = chips.get(category.id);
          if (!chip) continue;
          const count = chip.querySelector<HTMLElement>('[data-part="chip-count"]');
          if (count) count.textContent = `${category.placed}/${category.total}`;
          const done = category.placed >= category.total;
          chip.style.opacity = done ? '0.55' : '1';
          chip.dataset.active = state.heldCategory === category.id ? '1' : '0';
        }
      };

      const render = (state: HudState) => {
        if (placedText) placedText.textContent = String(state.placed);
        if (totalText) totalText.textContent = String(state.total);
        if (progress) progress.style.width = `${state.total === 0 ? 0 : (state.placed / state.total) * 100}%`;
        if (timeText) timeText.textContent = `${state.elapsedSec.toFixed(1)}s`;
        if (mistakesText) mistakesText.textContent = String(state.mistakes);

        renderLegend(state);

        if (toast) {
          const message = state.message;
          if (message && message.id !== lastMessageId) {
            lastMessageId = message.id;
            toast.textContent = message.text;
            toast.dataset.kind = message.kind;
            toast.dataset.show = '1';
            if (toastTimer !== undefined) clearTimeout(toastTimer);
            toastTimer = setTimeout(() => {
              if (toast) toast.dataset.show = '0';
            }, 2200);
          } else if (!message && lastMessageId !== -1) {
            lastMessageId = -1;
          }
        }

        if (hint) {
          if (state.held && state.phase === 'playing') {
            const target = state.categories.find((category) => category.id === state.heldCategory);
            hint.textContent = `手持 ${state.held} · 点 ${target?.name ?? ''}柜`;
            hint.dataset.show = '1';
          } else if (state.phase === 'playing') {
            hint.textContent = '点一件地上的商品，再点对应的柜子';
            hint.dataset.show = '1';
          } else {
            hint.dataset.show = '0';
          }
        }

        if (win) win.dataset.show = state.phase === 'won' ? '1' : '0';
        if (winStats && state.phase === 'won') {
          winStats.textContent = `用时 ${state.elapsedSec.toFixed(1)} 秒 · 错放 ${state.mistakes} 次`;
        }
      };

      const onRestart = () => {
        port?.postMessage({ channel: COMMAND_CHANNEL, command: 'restart' });
      };
      restartButton?.addEventListener('click', onRestart);

      const receive = (event: MessageEvent) => {
        const data = event.data as { channel?: string; state?: HudState } | undefined;
        if (!data || data.channel !== HUD_CHANNEL || !data.state) return;
        render(data.state);
      };
      port?.addEventListener('message', receive);
      port?.start();

      yield () => {
        restartButton?.removeEventListener('click', onRestart);
        port?.removeEventListener('message', receive);
        if (toastTimer !== undefined) clearTimeout(toastTimer);
        layer.remove();
      };
    });
  },
};

export default definePack({
  schemaVersion: '2.0.0',
  plugins: true,
  packageId: definePackageId('019fb7ce-3d00-7000-8000-000000000000'),
  build: () =>
    ok({
      'plugin/host': {
        kind: 'plugin',
        module: { specifier: './ui.pack.ts', export: 'hud' },
        config: {},
      },
    }),
});
