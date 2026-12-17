# 餐桌场景素材尺寸表（2026-12-16）

这份表是「餐桌」场景所有可收纳物件的真实尺寸、贴图像素与游戏内单位的对照，用于核对比例是否合理。

## 一、换算规则

| 项 | 值 | 说明 |
|---|---|---|
| 真实尺寸 | 厘米 | 按现实里同类器物的常见尺寸登记（盘子 26cm、茶杯 9cm 这类） |
| 换算系数 | **4.2 单位/cm** | 桌面宽 370 单位 ≈ 88cm，和一张双人餐桌接近 |
| 贴图缩放 | 按**最长边**换算 | 避免刀叉、蜡烛这类细长件被拉得过高 |
| 透明留白 | 全部裁掉 | 贴图底边 = 物件真实底边，阴影/落地位置才对 |
| 视角 | 统一 30° 俯视 | 所有物件用同一句相机描述生成 |
| 阴影 | 关闭 | 由贴图自身的明暗表达，渲染层不再画椭圆 |

## 二、尺寸表

| 类别 | 箱位 | 真实尺寸 | 贴图像素 | 游戏内（宽×高） | 贴图文件 |
|---|---|---|---|---|---|
| 果盘 | 果盘架 | 28cm | 696×628 | 118×106 | `assets/props/table/fruit-bowl-alpha.png` |
| 面包 | 面包篮 | 26cm | 765×557 | 109×80 | `assets/props/table/bread-loaf-alpha.png` |
| 盘子（一摞） | 碗柜 | 26cm | 923×617 | 109×73 | `assets/props/table/plate-stack-alpha.png` |
| 汤锅 | 锅架 | 24cm | 864×583 | 101×68 | `assets/props/table/pot-alpha.png` |
| 蛋糕 | 蛋糕架 | 24cm | 904×699 | 101×78 | `assets/props/table/cake-alpha.png` |
| 刀叉 | 餐具盒 | 22cm | 437×877 | 46×92 | `assets/props/table/cutlery-alpha.png` |
| 茶壶 | 茶壶架 | 20cm | 685×485 | 84×59 | `assets/props/table/teapot-alpha.png` |
| 水壶 | 水壶架 | 20cm | 735×802 | 77×84 | `assets/props/table/kettle-alpha.png` |
| 餐巾 | 餐巾筐 | 20cm | 878×555 | 84×53 | `assets/props/table/napkin-alpha.png` |
| 蜡烛 | 烛台 | 18cm | 505×810 | 47×76 | `assets/props/table/candle-alpha.png` |
| 桌布（折叠） | 布草柜 | 45cm | 944×480 | 189×96 | `assets/props/table/tablecloth-alpha.png` |
| 茶杯 | 杯架 | 9cm | 814×611 | 38×28 | `assets/props/table/cup-alpha.png` |
| 果酱罐 | 果酱架 | 9cm | 503×723 | 26×38 | `assets/props/table/jam-jar-alpha.png` |

## 三、明显偏大或偏小的三件

| 类别 | 问题 | 建议 |
|---|---|---|
| 盘子 | 26cm 换算出 109 单位，三摞并排就铺满桌面 | 降到 22cm（92 单位） |
| 桌布 | 45cm 折叠布仍有 189 单位宽，压过其他物件 | 降到 32cm，或改成背景层 |
| 果盘 | 28cm 是整桌最宽件，视觉中心被它抢走 | 降到 24cm（101 单位） |

## 四、生成参数（可复现）

- 模型：`minimax-h3-image`（aigc-pack），1024×1024，6 步
- 模板：`<物件描述>, resting on a horizontal plane, camera 30 degrees above the surface looking down, single object centered and filling about 70 percent of the frame, flat cartoon style, thick dark outline, soft cel shading, warm colors, NO cast shadow, NO drop shadow, NO ground, pure chroma green background`
- 后处理：`ffmpeg colorkey=0x00FF00:0.30:0.08` 抠绿 → `tools/trim-alpha.py` 裁掉 alpha 留白
- 脚本：`tools/gen-table-items-v2.mjs`（生成）、`tools/trim-alpha.py`（裁边）、`tools/build-scene-packs.mjs`（出包）

## 五、验证方式

```bash
node tools/build-scene-packs.mjs          # 重新出包，控制台会打印每类尺寸
node -e "const h=require('./proto/scenes/home.json'); h.types.forEach(t=>console.log(t.label, t.variants[0].spriteW+'x'+t.variants[0].spriteH))"
```

浏览器打开 `http://127.0.0.1:5178/proto/?level=37` 看实际画面。
