# FDE FieldKit · 前台作战工具箱

> 面向 FDE（Forward Deployed Engineer）培训与实战的平台：把 10 个行业的干系人洞察、应答话术与落地方法论，变成可查、可问、可练的能力。

## 一句话价值

**选行业 → 看问题 → 问 Agent → 进演练**，把 FDE 的沟通与判断力练成肌肉记忆。

## 四层能力

| 层级 | 模块 | 说明 |
|---|---|---|
| L1 知识 | 行业工作台 | 10 行业 × 97 岗位 × 970 条干系人高频问题，按部门/岗位/九阶段分类浏览，支持筛选与全局检索 |
| L2 交互 | FDE Agent | 每条问题一键咨询，返回结构化应答（结论先行 / 应答要点 / 落地话术 / 提醒），离线可用 |
| L3 训练 | 模拟演练场 | 系统扮演干系人发问，学员作答，Agent 按要点评分并给参考答案，形成练习闭环 |
| L4 沉淀 | 学习进度 | 收藏、浏览足迹、演练成绩趋势，构成个人能力画像；数据本地持久化 |

## 数据来源

基于 [FDE OPS 知识库](https://fde.luckybrother.cc/)「16-fdeworker 行业落地实战」01–10 十份行业案例（脱敏教学示例）提炼，覆盖：

证券投资 / 军工船舶科研院所 / 新能源汽车 / 生物医药与 CRO / 离散制造与工业装备 / 零售快消 / 电力能源 / 医疗健康 / 政务服务 / 物流供应链

九个落地阶段：客户画像 → 需求拆解 → 方案生成 → 技术选型 → 落地实施 → POC与验收 → 交付上线 → ROI度量 → 推广扩量。

## 技术栈

- **Vite 6 + React 18**（纯前端，可静态部署，开箱即用）
- **lucide-react** 矢量图标
- localStorage 持久化，无后端依赖
- 单页 + hash 路由（`#/ind/defense`、`#/practice`、`#/progress`），链接可分享

## 运行

```bash
npm install --registry=https://registry.npmjs.org/
npm run dev        # 开发，默认 http://localhost:5173
npm run build      # 生产构建，产物在 dist/
npm run preview    # 预览构建产物
```

> 注：当前环境 npm 默认镜像（腾讯源）会拦截远程 tarball，安装时用官方源参数。

## 接入真实 Agent（可选）

默认使用内置的「专家知识应答引擎」（基于每条问题预置的回答要点生成），完全离线可用。若要接入真实大模型：

1. 在 `.env` 设置 `VITE_AGENT_API_URL=<你的后端地址>`
2. 后端接收 `{ question, stage, industry, context, keyPoints, history }`，返回 `{ answer }`（Markdown 文本）
3. 详见 `src/agent.js` 的 `callRemote`（含鉴权与 payload 约定占位）

## 目录结构

```
fde-toolbox/
├── src/
│   ├── App.jsx              # 全部视图与交互（首页/工作台/Agent/演练/进度/检索）
│   ├── agent.js             # Agent 应答引擎（本地 + 远程接入占位）
│   ├── styles.css           # 设计系统与样式
│   └── data/industries.json # 生成的数据集（10 行业 / 97 岗位 / 970 问题）
├── scripts/
│   ├── industries-config.mjs # 10 行业手工提炼配置（部门/岗位/场景要素）
│   └── gen-data.mjs          # 数据集生成器（九阶段模板 + 要素注入）
├── index.html
└── package.json
```

## 扩展行业 / 增补问题

1. 在 `scripts/industries-config.mjs` 增加行业配置（部门→岗位，场景要素）
2. 或在 `scripts/gen-data.mjs` 的问题模板库 `T` 中增补各阶段问法
3. 运行 `node scripts/gen-data.mjs` 重新生成 `src/data/industries.json`
4. 数据为确定性生成（稳定哈希选题），可复现

## 设计说明

- 所有量化指标均为教学值，涉及现场网络、密级、介质的参数一律标 `[需确认]`
- Agent 输出定位为「内部草稿 + 要点」，对外结论一律走 HITL 人工复核
- 本工具是培训与沟通辅助，不构成任何行业合规、法律或投资/医疗建议
