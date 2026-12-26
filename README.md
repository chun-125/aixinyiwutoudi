# 爱心衣物投递小程序

> 基于微信小程序 + 云开发的旧衣回收平台，提供 **「上门取件」** 与 **「社区就近投递」** 双模式投递服务，并配套众包点位上传、公益积分与社区交流。

## AI 协作说明

- 本人负责项目的整体架构、项目结构、核心页面和核心业务模块设计，以及最终审核验收。
- 具体代码由 AI 编程工具辅助实现；AI 在实现过程中也补充了部分辅助功能（如内容安全检测等）。
- README、数据字典等文档由 AI 根据已完成实现整理；如与代码有出入，以实际代码为准。
- 项目处于测试阶段，尚未正式发布，也没有真实用户数据。

---

## ✨ 项目亮点

| 亮点 | 说明 |
|---|---|
| **双模式投递** | 上门取件 + 社区就近投递，覆盖"大件想让人上门"与"小件顺路投递"两类场景 |
| **服务端权限模型** | 客户端只读公开集合，所有写操作收敛到云函数，按 4 类角色（用户 / 合作方 / 运营 / 回收员）断言；废弃明文账号密码，改用微信 openid 身份绑定 |
| **分级积分体系** | 当日首单保底 + 件数阶梯（1–3 件 3 分/件、4–10 件 4 分/件、11 件以上 5 分/件）+ 核验后延迟发放；配合确定性流水 ID 实现发放幂等，杜绝重复加分与"拆单刷分" |
| **LBS 点位检索** | 基于云数据库 `geoNear` 聚合实现附近点位查询；缺少地理索引时自动降级为内存距离计算，兼顾性能与可用性 |
| **UGC 治理闭环** | 发帖/评论接入微信内容安全检测；举报满 3 次自动转待复核；管理端支持下架与恢复 |
| **工程规模** | 11 个页面、40+ 云端接口、12 个数据库集合，约 **7 800 行**代码；附 README、数据字典与 30 条验收用例 |

---

## 📱 演示说明

> 本项目为个人设计作品，AI 辅助实现代码，**尚未正式发布**，暂无公开可用的在线体验入口。
> 如需查看实际效果（演示视频 / 界面截图），请通过仓库 Issue 联系作者。
> 项目已完成备案与审核后将在此补充体验方式。

<!-- 页面截图（补充后取消注释）
### 页面截图

| 页面 | 截图 |
|---|---|
| 地图找点 | ![地图](docs/images/screen-map.png) |
| 投递登记 | ![投递](docs/images/screen-deliver.png) |
| 管理端 | ![管理端](docs/images/screen-admin.png) |
-->

---

## 一、项目简介

传统旧衣回收存在三个痛点：**不知道附近哪有投递点**、**投递点满了跑空**、**只能等上门**。

本项目用小程序把三件事打通：

1. **找得到**：地图按距离展示附近投递点，状态（可投递 / 满箱 / 维护中）实时可见
2. **投得进**：扫码或手输 6 位投递码登记，上传照片，积分在核验回收后到账
3. **补得上**：用户可众包上传新点位、纠错、反馈状态，管理员审核后即时上架

---

## 二、功能清单

### 用户端

| 模块 | 功能 |
|---|---|
| 首页 | 双入口（社区投递 / 上门回收） |
| 社区投递 | 地图找点、关键词搜索、距离分组、手动选点、一键导航 |
| 点位详情 | 照片、评分、开放时间、满载度、导航、纠错、状态反馈 |
| 投递登记 | 投递码校验、分类+件数、现场照片（必传）、预估积分、幂等提交 |
| 上门取件 | 联系人/手机/地区/地址/日期/时段，地图选点，幂等提交 |
| 个人中心 | 积分与待发放、投递/预约/上传记录、头像昵称设置、管理入口 |
| 社区交流 | 帖子流、话题筛选、点赞、评论、发帖（图片+话题）、举报 |

### 管理端（`role = operator`）

| 模块 | 功能 |
|---|---|
| 数据概览 | 待审点位、待核验投递、待接单、在线点位 |
| 点位审核 | 通过（事务写入点位）/ 驳回（必填原因） |
| 投递核验 | 填实际件数 → 按阶梯算分 → 发放积分（幂等） |
| 上门订单 | 完成回收，填实际重量 → 发放积分 |
| 内容管理 | 被举报/待复核帖子下架与恢复 |

---

## 三、技术栈

| 层 | 选型 |
|---|---|
| 前端 | 微信原生小程序（WXML / WXSS / JS） |
| 后端 | 微信云开发：云函数 `api`（单函数多模块） |
| 数据库 | 云开发 NoSQL（12 个集合） |
| 存储 | 云存储（头像、点位照片、投递凭证、帖子配图） |
| 地图 | 微信内置 `map` 组件 + `wx.getLocation` / `wx.openLocation` |
| 安全 | 服务端角色断言、内容安全 `security.msgSecCheck` |

**小程序 AppID**：`wx8c9ef337bf92c7a9`
**云开发环境**：`cloud1-0gjs36z49a1ec9c4`

---

## 四、目录结构

```
aiXinYiWuTouDi/
├── cloudfunctions/
│   └── api/                    主业务云函数（唯一后端入口）
│       ├── index.js            路由：按 module/action 分发
│       ├── config.js           集合清单、种子数据、引导管理员
│       ├── common/
│       │   ├── auth.js         用户查询与角色断言
│       │   ├── db.js           幂等初始化、历史数据修复
│       │   ├── enums.js        统一枚举（与前端 constants.js 一致）
│       │   ├── errors.js       错误码与 AppError
│       │   ├── points.js       积分规则与幂等发放
│       │   ├── response.js     统一响应体
│       │   └── secCheck.js     内容安全检查
│       └── modules/
│           ├── user.js         登录、资料、统计
│           ├── point.js        附近点位、详情、申请、小程序码
│           ├── deliver.js      投递码校验、预估、提交、记录
│           ├── pickup.js       上门订单
│           ├── review.js       点位评价
│           ├── community.js    帖子、评论、点赞、举报
│           ├── admin.js        审核、核验、派单、统计、内容管理
│           └── system.js       公开配置读取
├── miniprogram/
│   ├── app.js / app.json / app.wxss
│   ├── utils/
│   │   ├── api.js              云函数调用封装（统一错误/超时/loading）
│   │   ├── constants.js        枚举与文案（与 enums.js 一致）
│   │   ├── format.js           时间/距离/手机号格式化
│   │   └── upload.js           图片压缩 + 上传云存储
│   └── pages/
│       ├── index/              首页
│       ├── pickup/             上门取件
│       ├── me/                 个人中心
│       ├── community/
│       │   ├── index/          社区 Tab（投递入口 + 交流 + 发布）
│       │   ├── map/            地图找点
│       │   ├── detail/         点位详情
│       │   ├── deliver/        投递登记
│       │   ├── success/        投递成功
│       │   ├── discover/       新增点位 / 纠错 / 状态反馈
│       │   └── postDetail/     帖子详情 + 评论
│       └── admin/index/        管理端
└── docs/
    ├── 数据库与接口设计清单.md   设计稿（含迁移方案与验收用例）
    └── 数据字典.md              字段说明书
```

---

## 五、快速开始

### 1. 环境准备

- 微信开发者工具（稳定版即可）
- 已注册的小程序 AppID，且已开通**云开发**
- 基础库 **2.32.3 及以上**（项目当前跑在 3.x）

### 2. 导入项目

开发者工具 → 导入项目 → 选择 `aiXinYiWuTouDi` 目录 → 填入自己的 AppID。

### 3. 配置云环境 ID

打开 `miniprogram/app.js`，把 `env` 改成你自己的云环境 ID：

```js
wx.cloud.init({
  env: 'cloud1-0gjs36z49a1ec9c4', // ← 改成你的环境 ID
  traceUser: true,
})
```

> 环境 ID 在开发者工具顶部「云开发」→ 设置 → 环境 ID 里查看。

### 4. 部署云函数

右键 `cloudfunctions/api` → **上传并部署：云端安装依赖（不上传 node_modules）**。

> 首次部署如报 `函数处于 Creating 状态`，等 20 秒重试即可。

### 5. 首次运行（自动建库）

编译小程序，进入任意页面。首次调用 `api.user.login` 时会自动完成：

- 创建 12 个集合
- 写入 6 个贵阳示例点位（含投递码）
- 写入积分规则、首页文案等配置
- 若 `users` 为空，把第一个登录用户设为 `operator`

控制台会打印：

```
✅ 登录成功，角色：operator
🎉 数据库已自动初始化
```

### 6. 设置管理员

三种方式，任选：

| 方式 | 说明 |
|---|---|
| 自动（默认） | 系统没有管理员时，第一个登录的用户自动成为 `operator`，并写入 `system_configs['admin.openids']` |
| 控制台改字段 | 数据库 → `users` → 找到自己那条 → `role` 改为 `operator` |
| 配置名单 | 数据库 → `system_configs` → `admin.openids` 数组里加 openid |

> `bootstrap.firstUserAdmin` 置为 `false` 可关闭自动提升（上线前建议关闭）。

### 7. 建索引（可选但推荐）

云开发控制台 → 数据库 → 选集合 → 索引管理。**地理位置索引是"附近点位"走 `geoNear` 的前提**；不建也能用，代码会自动降级为内存距离计算（数据量小时无感知）。

| 集合 | 字段 | 类型 | 唯一 |
|---|---|---|---|
| `users` | `_openid` | 升序 | ✅ |
| `delivery_points` | `location` | **地理位置** | ❌ |
| `delivery_points` | `code` | 升序 | ✅ |
| `delivery_points` | `auditStatus` + `pointStatus` | 升序 + 升序 | ❌ |
| `deliver_records` | `recordNo` | 升序 | ✅ |
| `deliver_records` | `clientRequestId` | 升序 | ✅ |
| `deliver_records` | `_openid` + `createdAt` | 升序 + 降序 | ❌ |
| `pickup_orders` | `orderNo` | 升序 | ✅ |
| `pickup_orders` | `_openid` + `createdAt` | 升序 + 降序 | ❌ |
| `point_apply` | `status` + `createdAt` | 升序 + 降序 | ❌ |
| `points_log` | `userId` + `createdAt` | 升序 + 降序 | ❌ |

### 8. 集合权限

云开发控制台 → 数据库 → 集合 → **数据权限**。

| 权限档位 | 集合 |
|---|---|
| 所有用户可读 | `delivery_points`、`point_reviews`、`community_posts`、`post_comments`、`post_likes`、`system_configs` |
| 所有用户不可读写（仅管理端） | `users`、`point_apply`、`deliver_records`、`pickup_orders`、`points_log`、`post_reports` |

> 云函数不受集合权限限制，所以所有写操作必须走云函数。**不要**把任何集合设为"所有用户可写"。

---

## 六、云函数接口一览

调用方式：

```js
wx.cloud.callFunction({
  name: 'api',
  data: { module: 'point', action: 'nearby', payload: { lat: 26.65, lng: 106.63 } }
})
```

响应统一为 `{ code, msg, data }`，`code === 0` 表示成功。

| module | action | 说明 | 权限 |
|---|---|---|---|
| `user` | `login` | 登录 / 首建用户 / 自动初始化 | 登录即可 |
| | `getProfile` / `updateProfile` | 资料读写 | 本人 |
| | `getStats` / `listPointsLog` | 统计 / 积分明细 | 本人 |
| `point` | `nearby` | 附近点位（距离/搜索/分页） | 公开 |
| | `detail` | 点位详情 + 评价 | 公开 |
| | `createApply` | 新增 / 纠错 / 状态反馈 | 本人 |
| | `myApplies` | 我的上传记录 | 本人 |
| | `getQRCode` | 生成点位小程序码 | 运营/合作方 |
| `deliver` | `verifyCode` | 投递码校验 | 公开 |
| | `estimate` | 预估积分 | 登录 |
| | `submit` | 提交投递（必须带照片） | 登录 |
| | `list` / `detail` | 我的投递 | 本人 |
| `pickup` | `create` / `list` / `detail` / `cancel` | 上门订单 | 本人 |
| `review` | `create` / `list` | 点位评价 | 公开 |
| `community` | `feed` / `postDetail` | 帖子流 / 详情 | 公开 |
| | `createPost` / `comment` / `like` / `unlike` / `report` | 互动 | 登录 |
| `admin` | `ping` | 管理页进入校验 | 运营/回收员 |
| | `pendingApplies` / `auditApply` | 点位审核 | 运营 |
| | `listDeliverRecords` / `verifyDeliver` | 投递核验发分 | 运营/回收员 |
| | `listOrders` / `completeOrder` | 上门订单 | 运营/回收员 |
| | `stats` / `listUsers` / `setRole` | 统计与用户 | 运营 |
| | `listReportedPosts` / `hidePost` / `restorePost` | 内容管理 | 运营 |
| | `initDb` | 手动初始化（幂等） | 公开（仅首次有效） |
| `system` | `publicConfig` | 公开配置读取 | 公开 |

### 错误码

| code | 含义 |
|---|---|
| 0 | 成功 |
| 40001 | 参数错误 |
| 40101 | 未登录 / 用户不存在 |
| 40301 | 无权限 |
| 40401 | 资源不存在 |
| 40901 | 状态冲突 / 重复操作 |
| 42901 | 频率超限 |
| 50001 | 服务端异常 |
| 50002 | 第三方服务异常（内容安全等） |
| 50401 | 客户端请求超时（`utils/api.js` 20 秒兜底） |

---

## 七、关键设计说明

### 1. 权限模型（四层）

| 层 | 做法 |
|---|---|
| 客户端 | 只能读"所有用户可读"的集合，**不直连写库** |
| 云函数 | 唯一写入口，入口处 `getWXContext()` 取 openid → 查 `users` → 断言 `role` |
| 数据规则 | 集合权限按上表设置，杜绝"所有用户可写" |
| 前端 | 管理入口按 `role` 渲染，进页面再调 `admin.ping` 二次校验 |

### 2. 积分规则（`system_configs['points.rules']`）

```
points = min(当日首单保底 + Σ阶梯件数分, 单次封顶)
```

- 当日首单保底 10 分，**当天后续投递不再给保底**（防拆单刷分）
- 阶梯：1–3 件 3 分/件，4–10 件 4 分/件，11 件以上 5 分/件
- 单次封顶 200 分，每人每天最多 5 次计分
- 上门取件：`20 + 5 × 公斤`，封顶 100

**为什么这样设计**：旧规则"每次 10 分 + 每件 2 分"下，10 次单件（120 分）比一次 10 件（30 分）更划算，等于鼓励拆单。现规则下同一天：一次 5 件 = 27 分 > 分 5 次单件 = 22 分。

### 3. 积分发放时机

**提交投递不发分**，只有管理员核验回收后才入账：

```
submitted（0 分） → 运营核验填实际件数 → verified（发分）
                  ↘ rejected（判无效，不发分，必填原因）
```

发放走 `points_log` 的确定性 `_id`（`deliver_record_DJ2026...`），重复点击不会重复加分。

### 4. 幂等设计

| 场景 | 手段 |
|---|---|
| 重复提交投递/预约 | 前端生成 `clientRequestId`，服务端查询去重 |
| 重复发放积分 | `points_log._id = ${refType}_${refId}`，插入即唯一 |
| 重复点赞 | `post_likes._id = ${postId}_${userId}` |
| 重复评价 | `point_reviews._id = ${pointId}_${userId}_${yyyyMMdd}` |
| 重复初始化 | `system_configs['db.initialized']` 标记 + `createCollection` 忽略已存在 |

### 5. 图片上传

`utils/upload.js`：`wx.compressImage` 压缩到 70% → `wx.cloud.uploadFile`。

```
avatar/{ts}_{i}.jpg          头像
point/qr/{pointId}.png       点位小程序码
apply/{ts}_{i}.jpg           点位申请照片
deliver/{ts}_{i}.jpg         投递凭证
post/{ts}_{i}.jpg            帖子配图
```

### 6. 内容安全

发帖与评论走 `security.msgSecCheck`（v2，风险等级 `risky` 直接拒绝）；接口不可用时**降级放行并记日志**，避免开发期卡住发布。帖子被举报满 3 次自动转 `pending` 隐藏。

---

## 八、常见问题

| 现象 | 原因 | 解决 |
|---|---|---|
| 页面白屏、报 `@babel/runtime/helpers/... is not defined` | 开了「ES6 转 ES5 + 增强编译」，但没装 `@babel/runtime` | 已在 `project.config.json` 关闭 `es6`/`enhance`；若仍报错，在「详情 → 本地设置」取消勾选这两项 |
| 昵称显示 `[object Object]` | `input type="nickname"` 选微信昵称时 `detail.value` 是对象 | 已修复（`pickNickName` 兼容对象），重新保存一次昵称即可覆盖旧值 |
| 地图页报"需要在 app.json 中声明 permission.scope.userLocation" | 缺定位权限声明 | 已在 `app.json` 补齐 `permission` 与 `requiredPrivateInfos` |
| 模拟器点导航报 `ERR_UNKNOWN_URL_SCHEME` | 模拟器没有地图 App | 真机预览正常；代码已在模拟器下降级为"复制地址" |
| 集合不存在 / 点赞评论报错 | 新增集合未被创建 | 已修复：每次初始化都会补建集合；也可在云函数里手动调 `admin.initDb` |
| `showLoading 与 hideLoading 必须配对` | 重复关闭 loading | 已改为标志位判断，仅在确实显示时关闭 |
| 附近点位为空 | 点位是旧数据（`auditStatus: '通过'` 且无 `deleted` 字段） | 登录时 `normalizePoints` 会自动修复；也可手动改字段 |
| GitHub 推送失败 `Connection was reset` | 网络不稳 | 重试即可，仓库已配置为可重试提交 |

---

## 九、开发约定

### 新增一个接口

1. 在 `cloudfunctions/api/modules/<module>.js` 写 `async function action(ctx, payload)`
2. 加入该文件 `module.exports`
3. 前端用 `api.call('<module>', '<action>', payload)`
4. 更新本文档「接口一览」与 `docs/数据字典.md`

### 新增一个集合

1. 加到 `cloudfunctions/api/config.js` 的 `COLLECTIONS`
2. 在云开发控制台设置数据权限
3. 更新 `docs/数据字典.md`
4. 已初始化的库无需手动执行——下次登录会自动补建

### 枚举必须双处同步

`cloudfunctions/api/common/enums.js` 与 `miniprogram/utils/constants.js` 的取值必须完全一致，改一处必须改另一处。

---

## 十、版本与回退

| 标签 | 含义 |
|---|---|
| `v0.1-baseline` | 改造前的原始代码 |
| `v0.5-stable` | 全链路可用版本（头像昵称用相册+弹窗实现） |

```bash
git reset --hard v0.5-stable   # 回到稳定版
git checkout main              # 回到最新
```

---

## 十一、文档索引

| 文档 | 内容 |
|---|---|
| [docs/数据字典.md](docs/数据字典.md) | 12 个集合的字段、类型、枚举、索引、配置键 |
| [docs/数据库与接口设计清单.md](docs/数据库与接口设计清单.md) | 设计稿：集合设计、接口契约、迁移方案、30 条验收用例 |
| [docs/简历项目描述.md](docs/简历项目描述.md) | 简历用项目描述、面试追问与答法 |
