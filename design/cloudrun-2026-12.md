# 微信云托管接入方案（2026-12-12）

对应文档：CLI 工具 <https://developers.weixin.qq.com/minigame/dev/wxcloudrun/src/guide/cli/>（页面标注最后编辑 2026-08-24）；小程序调用 <https://developers.weixin.qq.com/minigame/dev/wxcloudrun/src/development/call/mini.html>（同日期）；容器内微信信息 <https://developers.weixin.qq.com/minigame/dev/wxcloudrun/src/development/weixin/>（同日期）。

## 0. 结论

**结论 1：我们现在的原型是纯单机，接云托管只在三种需求下有意义——「每日一堆」的种子、排行榜、关卡/素材远程热更（置信度：高）。**
玩法本身不需要服务端：遮挡判定、箱子队列、得分都能在本地算完。真正需要服务端的是「所有人都玩同一堆」和「跨用户比较」，这两件事没有后端做不了。

**结论 2：接入路径已经跑通，最小闭环是「一个零依赖 Node 服务 + 一条 CLI 部署命令 + 一次 callContainer 调用」（置信度：高，本仓库 `server/` 已在本地实测）。**
CLI 只要三步：`wxcloud login` → `wxcloud service:create` → `wxcloud run:deploy`；客户端只要在 `app.js` 里 `wx.cloud.init()` 一次，之后用 `wx.cloud.callContainer` 代替 `wx.request`。

**结论 3：能走 `callContainer` 就不要走公网域名（置信度：高，官方原文列举了四条优势）。**
走内网不消耗公网流量、不需要在小程序后台配「服务器域名」、天然免疫 DDoS、且后端能直接从 header 拿到 openid。代价是客户端基础库必须 ≥ 2.23.0，并且要在后台把「基础库最低版本」调到 2.23.0 以上。

---

## 1. CLI 能力速查

| 能力 | 命令 | 关键参数 | 备注 |
|---|---|---|---|
| 安装 | `npm install -g @wxcloud/cli` | 需先装 npm |  |
| 取密钥 | 控制台 → 设置 → CLI 密钥 | 需**账号管理员扫码**，密钥只显示一次 | 多环境可建多把 |
| 登录 | `wxcloud login -a <appId> -k <privateKey>` |  | `wxcloud logout` 退出 |
| 列环境 | `wxcloud env:list [--json]` |  | 返回 EnvId、Alias |
| 列服务 | `wxcloud service:list -e <envId> [-s <name>] [--json]` |  |  |
| 列版本 | `wxcloud version:list -e <envId> -s <name> [--json]` |  |  |
| 建服务 | `wxcloud service:create -e <envId> -s <name> [--isPublic]` | `--isPublic` 开公网 | 内部调用可不开 |
| 部署 | `wxcloud run:deploy [PATH] -e <envId> -s <name> --containerPort 80` | `--dockerfile`、`--targetDir`、`--releaseType FULL\|GRAY`、`--envParams`、`--override`、`--detach`、`--noConfirm` | 发布后默认 100% 接现网 |
| 回滚 | `wxcloud run:rollback -e <envId> -s <name> -v <version>` |  |  |
| 传文件 | `wxcloud storage:upload <path> -e <envId> -m storage\|staticstorage -r <remotePath>` | `-c` 并发数 | 对象存储 / 静态资源 |

官方给的两个完整示例，可以直接照抄：

```bash
# 本地代码 + Dockerfile，端口 80
wxcloud run:deploy --targetDir=. --dockerfile=Dockerfile --containerPort=80 \
  --envId=<envId> --serviceName=tidy-api

# 沿用上次的目录与端口配置，跳过二次确认
wxcloud run:deploy --noConfirm --envId=<envId> --serviceName=tidy-api --override
```

---

## 2. 接入步骤（从零到可调用）

| 步 | 做什么 | 在哪 | 产出 |
|---|---|---|---|
| 1 | 开通云托管、创建环境 | 微信云托管控制台（用小程序账号登录） | EnvId |
| 2 | 生成 CLI 密钥 | 控制台 → 设置 → CLI 密钥（管理员扫码） | privateKey |
| 3 | 登录并确认环境 | `wxcloud login` → `wxcloud env:list` | 登录态 |
| 4 | 创建服务 | `wxcloud service:create -e <envId> -s tidy-api` | 服务名 |
| 5 | 部署代码 | `wxcloud run:deploy --targetDir=. --dockerfile=Dockerfile --containerPort=80 -e <envId> -s tidy-api` | 版本号 + 默认可访问域名 |
| 6 | 关掉公网访问 | 控制台 → 服务设置 | 只允许小程序内网调用 |
| 7 | 调最低基础库 | 小程序后台 → 设置 → 功能设置 → 基础库最低版本 ≥ 2.23.0 | 否则 `callContainer` 不可用 |
| 8 | 客户端接上 | `wx.cloud.init()` + `wx.cloud.callContainer` | 打通 |

第 6 步不是必须，但官方明确建议：如果服务只有自家小程序会调，就关掉公网访问。

---

## 3. 服务端拿到的东西

容器里不需要自己解析登录态，微信会把用户信息放在 header 上：

| header | 含义 |
|---|---|
| `X-WX-OPENID` | 小程序用户 OpenID（资源复用场景没有，改看 `X-WX-FROM-OPENID`） |
| `X-WX-APPID` | 小程序 AppID |
| `X-WX-UNIONID` | UnionID（满足获取条件时才有） |
| `X-WX-ENV` | 云环境 ID |
| `X-WX-SOURCE` | 本次调用的触发来源 |

环境变量里还有 `CBR_ENV_ID`，以及模板部署自动开通 MySQL 时的 `MYSQL_USERNAME` / `MYSQL_PASSWORD` / `MYSQL_ADDRESS`。

**注意**：header 可能被框架转成小写或驼峰，接入第一天先把 header 打出来看一眼。另外拿不到昵称和手机号，需要拿 OpenID 再去换。

---

## 4. 客户端写法

```js
// app.js
App({
  onLaunch() {
    wx.cloud.init();               // 全局一次即可，可以填空
  }
});

// 业务里
const res = await wx.cloud.callContainer({
  config: { env: 'prod-01' },      // 云托管环境 ID
  path: '/daily-seed',             // 业务路径
  method: 'GET',
  header: { 'X-WX-SERVICE': 'tidy-api' }   // 服务名
});
```

`callContainer` 的参数与 `wx.request` 基本一致，只多了 `config.env` 和 `X-WX-SERVICE` 两项必填。

---

## 5. 我们需要的三个接口（已实现，本地可跑）

`server/index.js` 是零依赖的 Node 原生 http 服务，已经跑通：

| 接口 | 方法 | 作用 | 实测返回 |
|---|---|---|---|
| `/health` | GET | 探活 | `{"ok":true,"env":null,"ts":...}` |
| `/daily-seed?date=2026-12-12` | GET | 每日一堆的种子（同日同种子） | `{"date":"2026-12-12","seed":2052296695}` |
| `/score` | POST | 上报成绩，读 `X-WX-OPENID` | `{"ok":true,"rank":1,"total":1}` |
| `/rank?limit=5` | GET | 排行榜 | 返回 top 列表与自己的成绩条数 |

本地跑法：

```bash
cd games/project-tidy/server
PORT=5188 node index.js
curl http://127.0.0.1:5188/daily-seed?date=2026-12-12
```

**它现在把成绩存在进程内存里，重启即清空**，只适合验证链路。上生产要换成 MySQL（云托管模板会自动注入 `MYSQL_*`）或 Redis。

---

## 6. 三种方案怎么选

| 方案 | 适合什么 | 成本 | 我们的判断 |
|---|---|---|---|
| 云托管（本文） | 需要自定义逻辑：每日种子、排行榜、远程配置、支付回调 | 需写服务端 + 运维一个容器；按资源计费（定价未核到） | 「每日一堆 + 排行榜」选它 |
| 云开发（CloudBase） | 只要数据库 + 云函数，不想要容器 | 更低，按调用量计费 | 如果只存成绩，这个更轻 |
| 微信自带「得分存储」「存档服务」 | 只要排行榜/存档，不想自建后端 | 零后端 | 先查这两个能力是否够；本次未核到细节 |

**建议路径**：先确认微信自带的「得分存储」能不能满足排行榜（省一个服务）；如果要做「每日一堆 + 关卡热更」，再上云托管。

---

## 7. 落地计划

**阶段 0（半天）：把 `server/` 部署上去，只验证 `/health`。** 目的是打通 CLI 链路，确认登录、建服务、部署、回滚都能走通，不写业务。

**阶段 1（1 天）：接 `/daily-seed`。** 客户端启动时请求当天种子，把 `LevelGen.generate({seed})` 的输入换成它；本地缓存当天结果，避免重试。这一步能把「每日一堆」做出来，且不需要数据库。

**阶段 2（2–3 天）：接 `/score` + `/rank`。** 换 MySQL，成绩表按 `(openid, date, level, score)` 存；排行榜按当天分数排。注意防刷：服务端要校验 `X-WX-SOURCE` 存在，并对同一 openid 做频率限制。

**阶段 3（可选）：关卡热更。** 把 `levels/*.json` 传到静态资源存储，客户端启动时拉取版本号，变了才下载。比发版快，但要多一套版本管理。

---

## 8. 风险与未核到

1. **定价没查到**：官方「产品计费」页这次没取到具体价格与免费额度，只能确认有计费体系与资源包。上量前必须自己算一遍。
2. **基础库门槛**：`callContainer` 要求 ≥ 2.23.0，且要在后台设最低版本；老版本用户会拿不到数据，需要降级方案（走公网域名或本地兜底）。
3. **内存存储不是持久化**：现在的 `server/` 重启就清空，不能直接上线。
4. **防刷未做**：现在只校验 OpenID 存在，没有频率限制与签名校验，排行榜会被刷。
5. **微信自带「得分存储」「存档服务」的具体能力未核到**：如果它们够用，可以省掉整个服务端。
6. **首次部署的镜像构建时间、冷启动表现**：没有实测数据。
