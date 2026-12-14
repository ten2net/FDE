# FDE FieldKit · 前台作战工具箱

> 面向国际化 FDE（Forward Deployed Engineer）培训与实战的平台：把行业洞察、干系人应答、模拟演练与项目交付物连成闭环。产品路线见 [ROADMAP.md](ROADMAP.md)。

## 一句话价值

**选行业 → 看问题 → 问 Agent → 进演练 → 做项目**，把 FDE 的沟通、判断与交付能力练成肌肉记忆。

## 七层能力

| 层级 | 模块 | 说明 |
|---|---|---|
| L1 知识 | 行业工作台 | 10 行业 × 97 岗位 × 970 条干系人高频问题，按部门/岗位/九阶段分类浏览，支持筛选与全局检索 |
| L2 交互 | FDE Agent | 每条问题一键咨询，返回结构化应答（结论先行 / 应答要点 / 落地话术 / 提醒），离线可用 |
| L3 训练 | 模拟演练场 | 角色扮演作答，按业务判断、证据量化、风险边界、行动建议四维反馈；弱项加入复练 |
| L4 沉淀 | 学习进度 | 收藏、浏览足迹、九阶段掌握度与成绩趋势；旧记录自动迁移，全部学习数据可导出 |
| L5 交付 | 实战项目 | 行业模板初始化项目简报，区分事实与假设，记录目标、基线、干系人和九阶段检查，导出 Markdown/JSON |
| L6 创作 | 场景工作室 | 无代码编辑行业案例、决策链、问题与评分要点，多轮追问试演，校验并导入导出案例包 |
| L7 协作 | 团队工作区 | 本地团队账号、组织与角色权限、项目快照、评论、导师签署和审计日志 |

## 数据来源

基于 [FDE OPS 知识库](https://fde.luckybrother.cc/)「16-fde-workflow 行业落地实战」01–10 十份行业案例（脱敏教学示例）提炼，覆盖：

证券投资 / 军工船舶科研院所 / 新能源汽车 / 生物医药与 CRO / 离散制造与工业装备 / 零售快消 / 电力能源 / 医疗健康 / 政务服务 / 物流供应链

九个落地阶段：客户画像 → 需求拆解 → 方案生成 → 技术选型 → 落地实施 → POC与验收 → 交付上线 → ROI度量 → 推广扩量。

## 技术栈

- **Vite 6 + React 18**（纯前端，可静态部署，开箱即用）
- **lucide-react** 矢量图标
- localStorage 持久化，无后端依赖
- 单页 + hash 路由（`#/ind/defense`、`#/project`、`#/studio`、`#/practice`、`#/progress`），链接可分享

## 运行

```bash
npm install --registry=https://registry.npmjs.org/
npm run dev        # 开发，默认 http://localhost:5173
npm run build      # 生产构建，产物在 dist/
npm run preview    # 预览构建产物
```

> 注：当前环境 npm 默认镜像（腾讯源）会拦截远程 tarball，安装时用官方源参数。

## 本地团队协作（V0.5，可选）

另开终端运行 `npm run team`，再运行 `npm run dev`。Vite 会将 `/api` 代理到 `127.0.0.1:4175`。团队页支持注册登录、创建组织、添加已注册导师/学员、发布当前项目快照、评论、评审签署和审计。

团队数据保存在 `.data/team.json`（已忽略提交）。服务默认只监听本机；如需其他开发地址，用 `FIELDKIT_ORIGIN` 指定前端来源，用 `VITE_TEAM_API_URL` 指定浏览器 API 地址。该版本没有企业 SSO、TLS、限流和生产级高可用，**不得直接暴露公网或存放真实敏感数据**。不启动团队服务时，其余功能仍可纯静态离线使用。

## 接入真实 Agent（可选）

完整的 CodeBuddy Agent SDK 技术可行性、任务协议、权限边界和 Vercel 部署路径见 [CodeBuddy Agent 集成与部署方案](docs/CodeBuddy-Agent集成与部署方案.md)（当前仅为方案，尚未实施）。

默认使用内置的「专家知识应答引擎」（基于每条问题预置的回答要点生成），完全离线可用。若要接入真实大模型：

1. 在 `.env` 设置 `VITE_AGENT_API_URL=<你的后端地址>`
2. 后端接收 `{ question, stage, industry, context, keyPoints, history }`，返回 `{ answer }`（Markdown 文本）
3. 详见 `src/agent.js` 的 `callRemote`（含鉴权与 payload 约定占位）

## 目录结构

```
fde-toolbox/
├── src/
│   ├── App.jsx              # 应用框架与首页/工作台/Agent/演练/进度/检索
│   ├── ScenarioStudio.jsx   # V0.4 场景工作室与多轮追问试演
│   ├── scenario.js          # 案例包 schema、结构校验和追问策略
│   ├── learning.js          # 学习数据迁移与统一备份
│   ├── ProjectView.jsx      # 实战项目工作区与交付物导出
│   ├── project.js           # 项目简报、完整度和逐题要点反馈逻辑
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
