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
- localStorage 持久化；核心功能无后端依赖，Agent/团队协作可选接入独立 Node 服务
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

完整的 CodeBuddy Agent SDK 技术可行性、任务协议、权限边界和 Vercel 部署路径见 [CodeBuddy Agent 集成与部署方案](docs/CodeBuddy-Agent集成与部署方案.md)（落地顺序第 1–4 步已实施）。

默认使用内置的「专家知识应答引擎」（基于每条问题预置的回答要点生成），完全离线可用。若要接入真实 Agent（任务协议 + SSE 流式）：

1. 设置 `VITE_AGENT_API_BASE=<你的后端地址>/api`（如 `https://your-api.example.com/api`）；本地 `npm run dev` 不设也能走 Vite proxy 到本机 4175
2. 前端 POST `/api/agent/jobs` 提交 `{ faqId, question, industryId, projectId }` → 返回 `{ jobId, status }`，再通过 `GET /api/agent/jobs/:id/events` 接收 SSE 事件（`assistant.delta` / `tool.*` / `approval.required` / `artifact.created` / `job.completed|failed`）
3. 后端按 `faqId` 从 `industries.json` 注入真实字段 `answerPoints`（不信任浏览器提交的 keyPoints），工具分级 + 人工审批 + 产物下载 + 队列/配额/超时/取消/重试/幂等均已实现
4. 详见 `src/agent.js` 的 `askAgentJob` 与 `server/agent.mjs`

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

## AI 创作向导：生成行业案例包

在「场景工作室」顶部的 **AI 创作向导** 中，依次选择国民经济一级门类 / 二级大类 / 三级中类（数据来自 `src/data/gbt4754-tree.json`，精简 GB/T 4754-2017），点击「生成案例包」。后端会以 `taskType=scenario-pack` 调用 Agent，注入 `fde-industry-pack` skill 规范，让 agent 产出**三产物**：

- `<slug>.fieldkit.json`：合法 `fieldkit-scenario/v1` 案例包，落盘到 `data/scenario-packs/`（宿主绑定挂载到容器），`GET /api/scenario-packs` 实时热加载，可在场景工作室「一键载入」；
- `preview.md`：对齐现有案例结构的 Markdown 预览产物（可在向导中下载）；
- `<slug>.workbench.json`：行业工作台配置（部门→岗位→关注点，无 faqs），落盘到 `data/workbench-packs/`。宿主运行 `npm run gen:industries`（即 `node scripts/gen-data.mjs`）后，配置按 `id` 去重合并进 `src/data/industries.json`，新行业即出现在「行业工作台」（每岗位自动生成 10 条 FAQ）。重复运行结果一致，内置 10 行业不会被覆盖。

生成任务对任务目录内的 `.fieldkit.json` / `.workbench.json` / `.md` 写入直通放行（有次数上限），普通问答任务仍走人工审批，不受影响。工作台配置目录与场景包目录一样需可写：首次部署若由 root 创建，先执行 `chown -R 1000:1000 data/workbench-packs data/scenario-packs`。

### Web 及时看到 + 自动入库

- **Web 及时看到**：后端 `GET /api/scenario-packs` 每次请求都实时扫描挂载目录；前端每 20 秒轮询一次（页面可见时），因此新生成的场景包无需手动刷新，≤20 秒自动出现在「可加载案例包」列表。生成向导在落盘后还会即时刷新一次。
- **自动入库（cron）**：宿主 root crontab 每 2 分钟运行 `scripts/auto-commit-packs.sh`，检测 `data/scenario-packs/*.fieldkit.json`、`data/workbench-packs/*.workbench.json` 与 `src/data/industries.json` 的变更，先跑 `npm run gen:industries` 重新生成工作台数据，再 `git add/commit/push origin main`。push 成功后触发 Vercel/Pages 重新部署，线上页面带上新数据。
  - 脚本用 `flock -n /tmp/fde-pack-git.lock` 防并发；只提交合法产物（排除 README 等说明文件）；commit 成功但 push 失败时保留本地提交，下次靠「补推本地领先提交」恢复。
  - 日志：`/var/log/fde-pack-autocommit.log`。
  - 部署时配置（root，一次性）：
    ```bash
    (crontab -l 2>/dev/null; echo '*/2 * * * * bash /data/wangf/fde_ws/FDE/web2/03-FDE-FieldKit-Web应用/scripts/auto-commit-packs.sh >> /var/log/fde-pack-autocommit.log 2>&1') | crontab -
    ```
  - 手动验证：`bash scripts/auto-commit-packs.sh`（无新产物时幂等退出）；`crontab -l` 查看任务。
- **注意**：cron 必须 root 运行（仓库根属 root、凭据在 `/root/.ssh`）。`docs/16` 的 Markdown 正文不自动提交，人工补正文流程仍走下方 `publish-scenario-packs.sh`。

**发布到线上知识库（宿主侧完成，后端不碰 git）**：容器内无 git 凭据，向导生成只让 FieldKit 场景即时生效；要让 GitHub Pages 上的 Dashboard 也更新，按以下步骤：

1. 在场景工作室试演复核生成的案例包；
2. 运行 `bash scripts/publish-scenario-packs.sh` 查看待发布清单（默认 dry-run）；
3. 按 `skills/fde-industry-pack/references/pack-template.md` 人工补全 `docs/16-fde-workflow行业落地实战/NN-行业名.md` 的九步正文，并更新该目录 `README.md` 表格与根 `_sidebar.md` 的 `**16 fde-workflow 行业落地实战**` 轨道；
4. 确认无误后运行 `bash scripts/publish-scenario-packs.sh --commit` 提交推送（走已配置 SSH over 443 remote）。脚本不会自动提交半成品。

## 部署（方案 A：Vercel 前端 + 独立 Node Agent 服务）

前端静态托管在 Vercel，Agent API 运行在独立 Node 服务（容器）。两者通过 HTTPS 通信，令牌只留在服务端。

### 1. 后端（你的服务器 / 虚拟机）

```bash
cp .env.example .env
# 填写 CODEBUDDY_API_KEY、FIELDKIT_ORIGIN（= Vercel 前端域名）等
docker compose up -d --build
curl http://127.0.0.1:4175/api/healthz   # {"ok":true,...}
```

- 镜像固定 Node 22、CodeBuddy CLI `2.191.1`、`@tencent-ai/agent-sdk@0.3.313`，非 root 运行。
- `.data/` 挂载为卷：任务队列、产物、团队数据重启不丢。
- `data/scenario-packs/` 绑定挂载为案例包自动加载目录；容器以 node(uid 1000) 运行，宿主该目录需可写——首次部署若由 root 创建，请先执行 `chown -R 1000:1000 data/scenario-packs`，否则向导生成的案例包无法自动落盘（任务会记录 `pack.invalid` 的 EACCES 错误）。
- 生产务必设 `CODEBUDDY_API_KEY`（个人 API Key）或改用企业 OAuth；`FIELDKIT_ORIGIN` 设为 Vercel 域名以通过 CORS。
- 生产务必显式设置 `CODEBUDDY_MODEL`（或 `AGENT_MODEL`）为该 API Key 账户支持的模型 ID（如 `deepseek-v4.1-flash`）；API Key 账户的默认模型可能不可用，表现为 CLI 报 `model ... service info not found`。
- 详细环境变量见 `.env.example`；认证/权限/网络区域/合规注意事项见方案文档第 4、5 节。

### 2. 前端（Vercel）

1. 在 Vercel 新建项目，Root Directory 设为 `web2/03-FDE-FieldKit-Web应用`（框架 Vite，配置见 `vercel.json`）。
2. 在 Vercel 项目环境变量设置 `VITE_AGENT_API_BASE=https://<你的后端域名>/api`。
3. 在 GitHub 仓库 Secrets 配置：
   - `VERCEL_TOKEN`（Vercel → Settings → Tokens）
   - `VERCEL_ORG_ID`、`VERCEL_PROJECT_ID`（项目 `.vercel/project.json` 或 `vercel link` 后获取）
   - `FIELDKIT_AGENT_API_BASE`（同 `VITE_AGENT_API_BASE`）
4. 推送到 `main` 会触发 `.github/workflows/fieldkit-vercel.yml` 构建部署；也可在 Actions 手动触发。

> 未配置上述 Secrets 时，CI 会跳过/失败但不影响本地开发；纯静态功能仍可用。真正的公网部署由你在 Vercel 与服务器上完成，本仓库不直接推送生产环境。

### 3. 验证清单

- `GET /api/healthz` 公开健康检查返回 200。
- 登录后在 Agent 面板提问，观察 SSE 事件与流式渲染；需要写文档时确认审批卡片出现并可批准/拒绝。
- Vercel 域名访问前端无 CORS 报错；浏览器控制台无 `VITE_` 密钥泄露（服务端密钥绝不以 `VITE_` 开头）。
- 服务器重启后 `.data` 仍在，中断任务可在控制台恢复。

## 设计说明

- 所有量化指标均为教学值，涉及现场网络、密级、介质的参数一律标 `[需确认]`
- Agent 输出定位为「内部草稿 + 要点」，对外结论一律走 HITL 人工复核
- 本工具是培训与沟通辅助，不构成任何行业合规、法律或投资/医疗建议
