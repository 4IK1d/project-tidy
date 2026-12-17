# Engine capability plan — 711 便利店 3D 收纳

游戏形态：固定机位 3D 便利店剖面（diorama）。店里散落 25 件商品，玩家先点商品拿起，
再点对应类别的柜子放进去；类型不匹配时柜子拒绝并给出提示。全部分类正确即通关。

引擎版本：`@forgeax/engine@0.7.0`，模板 `game-3d`。
（模板创建于 0.6.0，但 0.6.0 在本机无法产出任何 Pack 资产，详见 `docs/feedback.md`；
升级后同一份代码通过 `project check` / `build` / `play`。）

## 能力采用表

### Need: 一个固定视角的 3D 便利店剖面场景
- Use: 场景树 + 程序化几何 + 标准 PBR 材质（`@forgeax/engine/scene`、`geometry`、`render`）
- Entry: `design` → 运行时 `assets.create(createBoxGeometry(...))` 生成地板、三面墙、货架、柜体；
  单机位相机写入 `Camera` + `Transform`，`setActiveCamera(world, camera)` 指定渲染相机
- Proof: `forgeax dev look` 的 PNG；`project play` 截图
- Defer: glTF/FBX 导入、`*.pack.json` 场景资产、ReflectionProbe
- Gap: 无。所有形体都由 `createBoxGeometry` / `createCylinderGeometry` / `createConeGeometry` / `createTorusGeometry` 覆盖

### Need: 便利店灯光明暗（明亮室内 + 冷白灯带 + 品牌色）
- Use: 标准渲染管线：`DirectionalLight`（唯一主光，开阴影）+ `Skylight` 环境 + `PointLight` 顶灯 + `Atmosphere`/透传相机色调映射
- Entry: `forgeax-engine-render-pipeline`；相机 `TONEMAP_ACES_FILMIC` + `ANTIALIAS_FXAA` + `BLOOM_ENABLED`
- Proof: 同一帧 PNG，按 visual self-review 六问逐条回答
- Defer: VolumetricFog、SSR、DOF、TAA、水体
- Gap: 无

### Need: 点击拾取商品与柜子
- Use: `pick()`（屏幕像素 → 最近实体 AABB）与 `InputSnapshot.pointerEvents`
- Entry: `@forgeax/engine/picking`、`@forgeax/engine/input`；视口尺寸取 `gameHost.drawingBufferSize()`
- Proof: `project play` 用归一化点击坐标真实点中商品和柜子，读投影断言 `held` / `placed` 变化
- Defer: `pickTriangle`、`pickVertex`、物理 raycast
- Gap: 无

### Need: 鼠标与触屏统一的点击输入
- Use: `InputSnapshot.pointerEvents`（`phase: 'down'`，含 `pointerType`）
- Entry: `forgeax-engine-app` 的 Input 契约；光标类游戏在 `apply` 里 `gameHost.setPointerLockAllowed(false)`
- Proof: 桌面点击与 `play.mouse.click` 都走同一路径；移动端靠 pointer 事件同一路径
- Defer: 虚拟摇杆、手势识别
- Gap: 无

### Need: 拿起/放下/飞入柜子的动画
- Use: 运行时 `world.set(entity, Transform, {...})` 逐帧写入位置与缩放
- Entry: `@forgeax/engine/ecs` Update 系统
- Proof: 画面内可见的悬停浮动与抛物线式飞入
- Defer: `AnimationPlayer`（本作无骨骼动画）、VFX 粒子
- Gap: 无。补间是自己写的最小实现（引擎没有 tween 原语，查过 `feature-catalog.md` 与 API index 无对应条目）

### Need: 柜面高亮与错误反馈
- Use: `assets.update(materialHandle, { emissive, baseColor })` 改单实例材质
- Entry: `@forgeax/engine/assets-runtime` `update`
- Proof: 错误时正确柜体发光的截图
- Defer: 自定义 WGSL surface shader
- Gap: 无

### Need: HUD、进度、计时、通关面板
- Use: 前端根插件直接操作 `gameHost.uiRoot` DOM，通过 `gameHost.port` 与引擎根通信
- Entry: `forgeax-engine-authoring` SKILL 的 “One engine plugin and one HUD” 契约
- Proof: `project play ... --require-ui` 通过；截图含 HUD
- Defer: `mountUi` + `guide.ui.html` 资产（模板自带的 UI 资产链路，本作不用）
- Gap: 无

### Need: 自动化验收
- Use: `gameHost.gameProjection.registerRead({ id: 'tidy.state', ... })` 暴露状态与屏幕坐标
- Entry: `forgeax-engine-cli` 的 `project play`
- Proof: `scripts/tidy-playthrough.mjs` 跑完 5 个类别各一次正确投放 + 一次错误投放
- Defer: `utils` 单元测试
- Gap: 无

### Need: 宽屏与窄屏都能看到整排柜子
- Use: 相机 `perspective({ fov, autoAspect: true })` + 每帧读 `gameHost.drawingBufferSize()` 重算机位
- Entry: `@forgeax/engine/render` 的 `Camera`；`cameraFraming(aspect)` 按横向可视宽度反解距离
- Proof: `project play --viewports=1280x720,414x896` 两个视口都通过最终帧门禁
- Defer: 双机位切换、UI 缩放适配表
- Gap: 竖屏下宽幅舞台必然缩小，因此 UI 侧用纯 CSS 媒体查询提示横屏，不做第二套布局

## 明确不做

- 不做第一/第三人称漫游：本作是固定机位点选，`setPointerLockAllowed(false)`。
- 不做物理刚体：商品不翻滚，位置由游戏逻辑直接写入，避免物理抖动影响点击。
- 不做联机：单人整理玩法，`multiplayer.enabled` 保持关闭。
- 不做外部模型/贴图：全部程序化，保证离线可构建、可上传。
