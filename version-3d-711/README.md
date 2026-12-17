# 711 便利店 3D 收纳

固定机位 3D 便利店剖面（diorama）里的点选式收纳游戏。店里散落 25 件商品，玩家先点商品拿起，
再点对应类别的柜子放进去；类别不匹配时柜子拒绝并给出提示。25 件全部归位即通关。

- 引擎：`@forgeax/engine@0.7.0`（`game-3d` 模板创建，模板自带的 convoy 演示内容已全部删除）
- 平台：PC + Mobile（鼠标与触屏共用同一套 pointer 输入）；竖屏手机会提示横屏
- 规模：25 件商品 / 5 个类别 / 5 个柜子 / 单局约 60–90 秒

## 玩法

| 商品类别 | 柜子颜色 | 商品外形 |
|:--|:--|:--|
| 饮料 | 蓝 | 易拉罐（细圆柱，金属感） |
| 零食 | 橙 | 高瘦包装袋（长方体） |
| 便当 | 红 | 扁平餐盒（宽扁长方体） |
| 日用品 | 绿 | 细长瓶（细圆柱） |
| 甜品 | 品红 | 甜筒（圆锥） |

1. 点地上任意一件商品：它会升起、缓慢旋转，脚下出现黄圈，HUD 显示「手持 X · 点 Y柜」。
2. 点对应类别柜子：商品沿抛物线飞进柜内凹槽并缩放进格位，进度 +1。
3. 点错柜子：柜子不长亮，HUD 报错并**把正确柜子高亮 1.8 秒**，错放计数 +1，商品仍在手上。
4. 满 25 件后弹出结算卡（用时 / 错放次数）与「再来一局」。

交互细节：手持商品时点柜内**已收纳**的商品等同点该柜子；再点一次手上的商品可以放回地上。

## 目录

| 路径 | 作用 |
|:--|:--|
| `forge.json` | 三个插件根：`engine`（游戏）、`frontend`（HUD）、`build`（工程配置） |
| `assets/game.pack.ts` | Engine 根：只按 GUID 挂载 `assets/tidy` |
| `assets/tidy/tidy.pack.ts` | 玩法插件：拾取、归类、飞行动画、HUD 推送、`tidy.state` 读取投影 |
| `assets/tidy/store.ts` | 程序化场景：房间、5 个柜子、货架、收银台、25 件商品、相机与灯光 |
| `assets/tidy/catalog.ts` | 5 个类别与 25 件商品的确定性数据（颜色、外形、粗糙度） |
| `assets/tidy/protocol.ts` | 引擎根 ↔ 前端根的消息协议 |
| `assets/ui/ui.pack.ts` | Frontend 根：DOM HUD（进度、计时、图例、提示、通关面板） |
| `assets/build.pack.ts` | Build 根：只装工程配置，无网格作业 |
| `scripts/tidy-playthrough.mjs` | `project play` 真实输入验收：5 类各放 1 件 → 错放 1 次 → 收满通关 |
| `docs/engine-plan.md` | 能力采用表（需求 → 引擎能力 → 证据） |
| `docs/feedback.md` | 本机确认的引擎问题（0.6.0 无法产出 Pack、运行时改材质会崩帧） |

## 命令

```bash
pnpm exec forgeax project check --json          # 工程与依赖检查
pnpm typecheck                                  # tsc --noEmit
pnpm exec forgeax dev start --headless true     # 起开发宿主（look-dev 用）
pnpm exec forgeax dev look --json               # 抓一张带 HUD 的画面
pnpm exec forgeax project play scripts/tidy-playthrough.mjs --require-ui --json
pnpm exec forgeax project build --json          # 产出 dist/
pnpm exec forgeax project preview               # 本地静态预览（带 COOP/COEP）
```

验收脚本额外跑过移动竖屏取景：

```bash
pnpm exec forgeax project play scripts/tidy-playthrough.mjs --require-ui "--viewports=1280x720,414x896" --json
```

## 已验证

- `project check`：4 个 Pack 源通过。
- `project build`：229 个产物 / 26 MB，`dist/index.html` 可用。
- `project play`：9 步全绿，`placed 25/25`、`mistakes 1`、`phase won`，控制台与页面错误 0，
  1280×720 与 1280×600 两个视口的最终帧都通过。

## 已知限制

- **竖屏手机会提示横屏**：一排 5 个柜子加散落区本身就是宽幅舞台，竖屏会裁掉两侧柜子；
  相机已按宽高比自适应焦距与距离（宽屏 13.4 单位 → 竖屏约 25.5 单位），但竖屏下商品会小到
  不好点，所以直接提示横屏。
- **引擎固定 0.7.0**：0.6.0 在本机完全无法产出 Pack 资产（详见 `docs/feedback.md`）。
- **没有存档与联机**：单局玩法，`multiplayer.enabled` 关闭，`recommended_capabilities` 为空。
- 商品是程序化几何，没有贴图；同名品牌元素（711 三色条、数字标牌）是致敬式几何，不含商标素材。
