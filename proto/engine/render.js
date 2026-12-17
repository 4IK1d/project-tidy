/* ============================================================================
 * project-tidy · 绘制层
 * ----------------------------------------------------------------------------
 * 只做一件事：把「素材包里的一个款式」画到任意 2D 上下文。
 * 游戏页面和素材配置器共用这一份，保证「配置器里看到的就是游戏里跑的」。
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AssetRender = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /** 用一个款式里的所有部件拼出一条 path（局部坐标，未缩放） */
  function variantPath(ctx, variant) {
    ctx.beginPath();
    for (const p of variant.parts) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.translate(-p.x, -p.y);
      roundRectPath(ctx, p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, p.rad);
      ctx.restore();
    }
  }

  /**
   * 画一个款式。
   * opts: { alpha, dim, dimColor, shadow, lineWidth, image }
   *   dim  0~1，被压住时压一层浅色，让「能收的」跳出来
   */
  function drawVariant(ctx, variant, x, y, sc, rot, opts) {
    const o = opts || {};
    const alpha = o.alpha == null ? 1 : o.alpha;
    const dim = o.dim || 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.scale(sc, sc);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (o.shadow !== false) {
      ctx.save();
      const sw = (variant.spriteW || 60), shh = (variant.spriteH || 60);
      if (o.image) {
        // 贴地阴影：紧贴物件底部画两层（外层柔、内层实），用木色系而不是纯黑
        const baseY = shh * 0.5;                 // 物件底边
        ctx.fillStyle = '#5a3719';
        ctx.globalAlpha = alpha * 0.13;
        ctx.beginPath();
        ctx.ellipse(sw * 0.02, baseY, sw * 0.44, Math.max(3, shh * 0.075), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.globalAlpha = alpha * 0.26;
        ctx.ellipse(sw * 0.01, baseY, sw * 0.26, Math.max(2, shh * 0.045), 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = alpha * 0.15;
        ctx.fillStyle = '#2b1d10';
        ctx.beginPath();
        ctx.ellipse(3, 9, 28, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (variant.sprite && o.image) {
      const sprite = o.image.img ? o.image : { img: o.image, outline: null };
      const img = sprite.img;
      const w = variant.spriteW || img.width;
      const h = variant.spriteH || img.height;
      const edge = o.outline == null ? 0.5 : o.outline;   // 描边宽度（px）
      if (sprite.outline && edge > 0) {
        ctx.drawImage(sprite.outline, -w / 2 - edge, -h / 2 - edge, w + edge * 2, h + edge * 2);
      }
      ctx.globalAlpha = alpha * (dim > 0 ? 0.95 : 1);   // 被压住只轻微变淡，尽量保持原色
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.globalAlpha = alpha;
    } else {
      ctx.strokeStyle = variant.ink;
      ctx.lineWidth = o.lineWidth == null ? 5 : o.lineWidth;
      variantPath(ctx, variant);
      ctx.stroke();

      ctx.fillStyle = variant.color;
      variantPath(ctx, variant);
      ctx.fill();
    }

    if (dim > 0 && !(variant.sprite && o.image)) {
      // 只有程序化图形才盖浅色块；贴图模式已经用透明度表达了
      ctx.fillStyle = (o.dimColor || 'rgba(247,236,216,') + dim + ')';
      variantPath(ctx, variant);
      ctx.fill();
    }

    ctx.restore();
  }

  /** 给配置器用的缩略图：把款式缩放进一个方框 */
  function drawThumb(ctx, variant, cx, cy, size, opts) {
    const b = bounds(variant);
    const s = size / Math.max(b.w, b.h);
    drawVariant(ctx, variant, cx, cy, s, 0, Object.assign({ shadow: false, lineWidth: 3 }, opts || {}));
  }

  function bounds(variant) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of variant.parts) {
      const r = Math.SQRT1_2;
      const hw = Math.abs(p.w / 2 * Math.cos(p.rot || 0)) + Math.abs(p.h / 2 * Math.sin(p.rot || 0));
      const hh = Math.abs(p.w / 2 * Math.sin(p.rot || 0)) + Math.abs(p.h / 2 * Math.cos(p.rot || 0));
      minX = Math.min(minX, p.x - hw); maxX = Math.max(maxX, p.x + hw);
      minY = Math.min(minY, p.y - hh); maxY = Math.max(maxY, p.y + hh);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  return { drawVariant, drawThumb, variantPath, bounds };
});
