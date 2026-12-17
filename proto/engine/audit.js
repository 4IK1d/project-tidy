/**
 * 布局审核（audit）：检查一层关卡排布是否违反「物理/视觉逻辑」。
 *
 * 规则来自场景的 surface 定义：桌面是一个矩形区域，物品必须落在里面，
 * 且不能悬在桌面线之上（那样看起来像浮在空中或贴在墙上）。
 *
 * 用法:
 *   const report = Audit.run(items, { surfaceY: 240, left: 6, right: 384, bottom: 830 });
 *   report.ok           // true 表示全部合规
 *   report.violations   // [{ id, type, reason, fix }]
 */
(function (root) {
  const DEFAULTS = {
    // 允许的误差：物品底部比桌面线高这么多以内算「站在桌上」
    floatTolerance: 26,
    // 物品中心可以超出左右边界这么多
    sideTolerance: 14,
    // 底部不能低于这个 y（低于就是掉出桌面）
    bottomMargin: 6,
  };

  function footprintOf(item) {
    const hw = (item.spriteW || 60) * (item.scale || 1) / 2;
    const hh = (item.spriteH || 60) * (item.scale || 1) / 2;
    return {
      left: item.x - hw,
      right: item.x + hw,
      top: item.y - hh,
      bottom: item.y + hh,
      cx: item.x,
      cy: item.y,
    };
  }

  /**
   * @param {Array} items  关卡里的物品（需要 x/y/spriteW/spriteH/scale/type）
   * @param {Object} surface { surfaceY, left, right, bottom }
   * @param {Object} opts   覆盖默认容差
   */
  function run(items, surface, opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    const violations = [];
    if (!surface || typeof surface.surfaceY !== 'number') {
      return { ok: false, violations: [{ id: -1, type: 'config', reason: '场景没有定义 surfaceY' }], checked: 0 };
    }
    let checked = 0;
    for (const it of items || []) {
      if (!it || it.gone) continue;
      checked++;
      const f = footprintOf(it);

      // 规则 1：不能悬在桌面线之上
      if (f.bottom < surface.surfaceY - o.floatTolerance) {
        violations.push({
          id: it.id, type: it.type, rule: 'floating',
          reason: `悬空：底部 y=${Math.round(f.bottom)}，桌面线 y=${Math.round(surface.surfaceY)}`,
          fix: 'push-down',
        });
        continue;
      }

      // 规则 2：不能掉出桌面左右边界
      if (f.cx < surface.left - o.sideTolerance || f.cx > surface.right + o.sideTolerance) {
        violations.push({
          id: it.id, type: it.type, rule: 'off-table',
          reason: `出界：中心 x=${Math.round(f.cx)}，桌面范围 ${surface.left}–${surface.right}`,
          fix: 'push-in',
        });
        continue;
      }

      // 规则 3：不能掉出桌面底部
      if (surface.bottom && f.bottom > surface.bottom + o.bottomMargin) {
        violations.push({
          id: it.id, type: it.type, rule: 'below-edge',
          reason: `掉出桌沿：底部 y=${Math.round(f.bottom)}，桌沿 y=${surface.bottom}`,
          fix: 'push-up',
        });
      }
    }
    return { ok: violations.length === 0, violations, checked };
  }

  /** 按审核结果把物品挪回合法区域（就地修改） */
  function fix(items, surface, report, opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    const byId = new Map((items || []).map(i => [i.id, i]));
    let moved = 0;
    for (const v of (report && report.violations) || []) {
      const it = byId.get(v.id);
      if (!it) continue;
      const hw = (it.spriteW || 60) * (it.scale || 1) / 2;
      const hh = (it.spriteH || 60) * (it.scale || 1) / 2;
      if (v.fix === 'push-down') {
        it.y = surface.surfaceY + hh - o.floatTolerance * 0.5;
        moved++;
      } else if (v.fix === 'push-up') {
        it.y = (surface.bottom || surface.surfaceY) - hh - o.bottomMargin;
        moved++;
      } else if (v.fix === 'push-in') {
        it.x = Math.max(surface.left + hw, Math.min(surface.right - hw, it.x));
        moved++;
      }
    }
    return moved;
  }

  const api = { run, fix, footprintOf, DEFAULTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Audit = api;
})(typeof window !== 'undefined' ? window : globalThis);
