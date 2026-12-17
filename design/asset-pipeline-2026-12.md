# 素材怎么生成（羊圈原型）

抓取/生成日期：2026-12-12。本文里凡是标注「实测」的数字都来自本仓库脚本的真实输出；标注「未核到」的是我没有验证过的部分。

## 结论

[判断] 三句话：游戏里现在的羊是**程序化画的**（零依赖、参数化、上限低）；要上像样的美术，先用「**1 张底图 + 程序化变色**」而不是按类型出 10 张；真正吃工时的不是出图，而是**切图、抠底、锚点、缩到 40px 还认得出**这四道工序。

这句话的边界是：本机没有可用的 ComfyUI（`127.0.0.1:8188` 连不上，`C:\` `D:\` 下也没有安装目录），所以「AI 出图」这一段我没有实跑，只验证了出图之后的整条链路。

## 要哪些素材

| 类别 | 数量 | 现在怎么来的 | 上线要什么 |
|---|---|---|---|
| 羊 | 10 个类型 | Canvas 路径程序化拼 | 1 张底模 + 10 个染色版本 |
| 道具图标 | 3 个（撤回/惊群/放出） | 纯文字按钮 | 3 张 64×64 图标 |
| 栏位 | 7 格底板 | Canvas 圆角矩形 | 1 张九宫格底板 |
| 场地 | 地砖、栅栏、干草垛、木棚 | Canvas 路径 | 1 张等距地砖 + 3 件装饰 |
| UI | 按钮/HUD | CSS | 可沿用 |
| 音效 | 3–5 个 | 无 | 点击、三连、失败、入场 |

## 三条路线

| 路线 | 做法 | 成本（我的估算） | 一致性风险 | 适用阶段 |
|---|---|---|---|---|
| A 程序化（现状） | Canvas 路径 + 调色板 | 已投入，改风格约 0.5 人日 | 无 | 验证机制、调数值 |
| B 1 张底图 + 变色 | 出 1 张羊 → 抠底 → 按类型染色 | 约 1 人日（含调参） | 低：10 个类型同源，不会串味 | 首个能给人看的版本 |
| C 每类各出 1 张 | 10 次出图，靠 img2img + 固定种子保持风格 | 3–5 人日 | 高：这一条最容易翻车 | 有美术预算、要出买量素材时 |
| D 素材库 / 外包 | 买一套等距农场包，或外包 3–5 天 | 钱换时间 | 低 | 要商业化上线时 |

B 之所以是默认建议：这个游戏里「类型」只需要**颜色可辨**，不需要每类长得不一样。羊的轮廓统一反而是优点——玩家看的是毛色，不是羊的品种。

## B 的具体做法（可复现）

### 1. 出图

- 模型：SDXL 或 Flux，512×512 起步。
- **纯色背景**（品红 `#ff00ff` 或纯绿），不要白底：白底和羊毛同色，抠不干净。
- 光照方向固定为左上，和场地的高光一致；不要画投影（阴影由引擎画，见 `drawSheepAt`）。
- 提示词（英文，实测未跑，属于建议）：

  ```
  cute chibi sheep, standing, three-quarter view, fluffy round body,
  tiny legs, dark face, plain magenta background, soft light from upper left,
  game asset, centered, no shadow
  ```

  负向：`shadow, text, watermark, multiple sheep, photorealistic, busy background`

- 出 6 张挑 1 张，固定种子，记录在 `assets/raw/` 里。

### 2. 抠底

`prep-sprites` 的 `--key=auto` 会取四角像素，四角一致才抠，容差默认 26。**这条对 AI 图不一定成立**：AI 常在背景里画渐变或轻微噪点。四角不一致时工具不会抠（保护机制），这时要么重出图，要么用 BiRefNet/rembg 先出带 alpha 的 PNG，再用 `--key=none`。

### 3. 切图、裁边、缩放、锚点、变色

```bash
# 单张底图 → 10 个类型
node tools/prep-sprites.mjs \
  --in=assets/raw/sheep.png --grid=1x1 --names=sheep \
  --out=games/project-tidy/version-iso/assets/sprites \
  --size=160 \
  --tint="#f3ece0,#cfe0f5,#f7dbe6,#dcefd0,#f8e6c0,#e2d6f5,#f8d8c8,#cdeee8,#f0d8d0,#dcdce4"
```

工具做五件事：切格 → 抠色 → 裁透明边 → 等比缩放进 `size` → 按调色板染色。染色默认 `luma` 模式：只染亮度高于 0.45 的像素，所以脸和腿保持深色，羊毛变类型色。`--tint-mode=flat` 是旧的整片着色，会把五官也染掉，只适合纯剪影。

输出：

```
assets/sprites/sheep_0.png … sheep_9.png
assets/sprites/manifest.js     ← window.SPRITE_MANIFEST，file:// 下也能加载
assets/sprites/manifest.json   ← 同一份数据，给别的工具用
assets/sprites/_contact.png    ← 10 个类型排一行，用来肉眼核对
```

`manifest.js` 而不是只写 JSON，是因为 `file://` 下 `fetch` 一个本地 JSON 会被 CORS 拦掉，而 `<script src>` 不会。

### 4. 接进游戏

打开 `index.html?sprites=1` 才加载贴图包，默认走程序化绘制。这样没素材时不会报错、也不会出现破图。

```js
const sp = SPRITES && SPRITES[type];
if (sp && sp.img.complete) {
  ctx.drawImage(sp.img, x - w / 2, y - w * sp.anchor.y, w, w);
}
```

锚点是**脚底中心**（归一化 0–1），因为叠放和飞行都要对齐地面接触点；如果按图片中心对齐，羊会看起来浮在空中。

## 质量闸门

[判断] 四条，缺一条这批图就白出：

1. **40px 可辨**：手机上一只羊在屏幕上大约 40–55px，把 `_contact.png` 缩到 40px 再看还剩几个类型分得清。这是最容易翻车的一条。
2. **锚点一致**：10 张的脚底必须在同一归一化位置，否则飞行和叠放会飘。
3. **无底色残留**：抠图容差过小会留一圈品红边，过大会把羊毛啃掉。
4. **明度差**：RGB 色差够不够是次要的，灰度下能分开才重要——色弱玩家和暗屏都靠这个。

## 实测记录

本仓库脚本的真实输出（2026-12-12）：

- `node tools/make-test-sheet.mjs tools/tmp/sheep1.png --single` → 256×256 单羊测试图（品红底）。
- `node tools/prep-sprites.mjs --in=tools/tmp/sheep1.png --grid=1x1 --tint=<10 色>` → `count: 10`，`keyed: true`，产出 `sheep_0..9.png` 与 `_contact.png`；contact sheet 上 10 个类型的羊毛色不同、脸和腿保持深色。
- 游戏内 `?sprites=1` 加载 10 张，`SPRITES` 有 10 个键，渲染无报错，控制台 `errors: []`。

截图见 `games/project-tidy/version-iso/shots/i5-sprites.png`（用的是上面这套合成测试图，不是真美术）。

## 风险与未核到

- **AI 出图的一致性完全没验证**：本机没有跑通 ComfyUI，10 个类型能不能保持同一只羊的体型、只是毛色不同，我没有实测。
- **抠图对复杂背景不可靠**：纯色底以外的图（带阴影、渐变、环境光）需要 BiRefNet 这类模型，`--key=auto` 做不到。
- **成本是我按经验给的估算**，没有实际排期数据支撑。
- 素材版权：如果走 D 路线（素材库/外包），授权要写进 `assets/` 的 `SOURCES.md`，目前仓库里只有 `assets/reference/` 有来源记录，游戏素材目录还没有。
