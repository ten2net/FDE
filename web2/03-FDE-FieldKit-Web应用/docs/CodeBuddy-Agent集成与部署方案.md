# CodeBuddy Agent SDK 集成与 Vercel 部署方案

> 状态：技术方案 + 落地顺序第 1–4 步已实施，方案 A 已上线并完成公网联调排错，静态/实时应答模式开关已上线（见文末「实施记录」）。
>
> 记录日期：2026-12-13；实施记录：2026-12-14。SDK、Vercel 限制和认证政策可能变化，实施前应重新核对官方文档并锁定依赖版本。

## 1. 结论

FieldKit 可以从当前本地知识应答引擎升级为具备查资料、生成文档和运行分析能力的 FDE Agent，现有 Vite/React 前端和 Node.js 后端适合接入 CodeBuddy Agent SDK。

但不能仅安装 SDK、部署到普通 Vercel Function，就认为 CodeBuddy 能稳定运行。推荐生产路径：

**Vercel 托管 React 前端 + 独立 Node 后端运行 CodeBuddy Agent SDK + 隔离任务工作区 + 持久化任务与文件存储。**

若希望计算也全部使用 Vercel，则采用 **Vercel Functions 负责任务编排，Vercel Sandbox 负责实际执行 CodeBuddy**，不建议由普通 Function 独自承担所有 Agent 工作。

## 2. 当前技术与环境核查

| 检查项 | 当前情况 | 判断 |
|---|---|---|
| FieldKit 前端 | Vite 6 + React 18 | 满足，无需更换框架 |
| 当前后端 | Node.js 原生 HTTP 服务 | 可扩展 Agent 接口 |
| 本机 Node | `v24.15.0` | 满足 SDK 要求的 Node `>=18.20` |
| 本机 CodeBuddy CLI | 已安装，版本 `2.191.0` | 满足本地开发前提 |
| TypeScript SDK | 官方包 `@tencent-ai/agent-sdk` | 可直接用于 Node |
| 查询时 SDK 版本 | `0.3.312` | 早期版本，需锁定并做升级回归 |
| SDK 发布状态 | 官方标记为 Preview | 接口和行为可能变化 |
| SDK 包体积 | npm 显示解压约 256.5 MB | 超过普通 Vercel Function 的 250 MB 常规上限 |
| FieldKit Vercel 配置 | 当前没有 `vercel.json` | 需要新增部署配置 |
| CodeBuddy API Key / OAuth | 尚未验证 | 实施前必须确认 |
| 团队服务成熟度 | 当前是本机协作版 | 不能直接暴露公网承载真实 Agent |

CodeBuddy Agent SDK 官方支持 TypeScript/JavaScript、流式消息、工具权限、Hook、会话、MCP 和资源限制，因此功能方向成立。

## 3. 推荐总体架构

```text
Vite/React AgentPanel
        │
        │ POST /api/agent/jobs
        │ SSE /api/agent/jobs/:id/events
        ▼
Node Agent API
  ├─ 用户认证、配额、限流
  ├─ 根据 faqId 读取行业上下文
  ├─ 构造服务端 system prompt
  ├─ CodeBuddy Agent SDK
  ├─ 工具权限与人工审批
  └─ 任务状态、日志、产物管理
        │
        ├─ PostgreSQL：用户、任务、会话、审计
        ├─ Redis/Queue：异步任务与并发控制
        └─ S3/Blob：生成的文档和分析结果
```

### 3.1 按 FAQ 获取上下文

不要把整个 `industries.json` 注入提示词，也不要完全信任浏览器提交的 `keyPoints`。浏览器只提交：

```json
{
  "industryId": "defense",
  "faqId": "defense-...-S2-1",
  "question": "请生成一份 POC 验收草案",
  "projectId": "project_..."
}
```

后端根据 `faqId` 找到数据，注入：

- 行业约束、价值场景、失败代价和非目标。
- 当前 FAQ 的 `answerPoints`。
- 学员项目中已确认的事实与待确认假设。
- FDE 输出规范、引用要求和 HITL 红线。

数据集中的实际字段是 `answerPoints`，当前远程 Agent payload 使用 `keyPoints`，后端必须显式映射，避免上下文为空。

### 3.2 扩展当前 Agent 协议

FieldKit 已有 `VITE_AGENT_API_URL` 和远程失败回退，可以保留。当前 `callRemote()` 只处理 `{ "answer": "Markdown 文本" }`，执行任务需升级为任务协议：

```json
{
  "jobId": "job_123",
  "status": "running"
}
```

前端通过 SSE 接收：

- `assistant.delta`：应答文本。
- `tool.started`：开始查资料或运行分析。
- `tool.completed`：工具结果摘要。
- `approval.required`：需要人工批准。
- `artifact.created`：文档或数据文件。
- `job.completed`：完成、耗时和费用。
- `job.failed`：可恢复错误。

生成文档不应只返回 Markdown，还应提供可下载产物、生成版本和来源记录。

### 3.3 工具分级开放

1. **查资料**：搜索、网页读取、知识库检索；限制域名、请求数和响应大小。
2. **生成文档**：只允许写入当前任务目录，产物上传对象存储。
3. **运行分析**：优先提供固定的 Python/SQL 分析工具，不直接开放任意 Bash。

不要照搬官方示例中的 `bypassPermissions`。生产环境至少使用：

- `allowedTools` 白名单。
- `canUseTool` 参数级审核。
- `maxTurns`、执行超时和费用上限。
- 每个任务独立工作目录。
- 高风险操作人工批准。
- 完整工具调用、模型/CLI/SDK 版本审计。

SDK 默认不加载用户的 MCP、Skills 和本地配置。FieldKit 的能力应由后端显式配置，不依赖部署机器上的个人 CodeBuddy 配置。

## 4. Vercel 部署路径

### 方案 A：Vercel 前端 + 独立 Node Agent 服务（推荐）

将 `server/` 部署到支持长期 Node 进程的环境，例如腾讯云 Lighthouse/CVM/CloudRun、其他 Docker 容器平台、虚拟机或企业内网服务器。

镜像中明确安装：

- Node.js。
- CodeBuddy CLI。
- 锁定版本的 `@tencent-ai/agent-sdk`。
- 分析所需的最小 Python 工具链。

环境配置示例：

```bash
CODEBUDDY_API_KEY=<服务端密钥>
CODEBUDDY_INTERNET_ENVIRONMENT=internal  # 中国版
CODEBUDDY_CODE_PATH=<镜像内 CLI 绝对路径>
```

`CODEBUDDY_API_KEY` 只能放服务端，绝不能使用 `VITE_` 前缀。企业场景优先评估官方 OAuth Client Credentials；该方式面向服务端和 CI/CD，但有企业版本要求。

该方案最容易保障：固定 CLI 版本、持久化任务、异步队列、并发限制、健康检查、网络策略、数据驻留和长时间任务。

### 方案 B：Vercel Functions + Vercel Sandbox

1. Function 接收请求、鉴权并创建任务。
2. 启动带 CodeBuddy CLI 的自定义 Sandbox 镜像。
3. 在 Sandbox 内运行 Agent、安装依赖、生成文档和执行分析。
4. 结果写入 Blob/数据库。
5. 停止 Sandbox，保留必要快照或 Drive。

Vercel Sandbox 官方定位是在隔离 Linux microVM 中运行 coding agent、命令和生成代码，支持自定义镜像、网络控制和持久化。

不能假设默认镜像一定包含所需版本的 CodeBuddy。应构建自定义镜像或快照，并加入启动检查：

```text
Node 可用 → CLI 可执行 → SDK 可加载 → API 认证成功 → 测试 query 成功
```

### 方案 C：直接运行普通 Vercel Function（不建议作为生产保障）

主要风险：

- SDK 解压约 256.5 MB，超过常规 250 MB Function 包限制。
- CLI 是 SDK 需要查找的可执行依赖，必须正确打包并具有执行权限。
- Function 文件系统不能作为可靠任务存储。
- 多轮 Session 不能依赖某一次 Function 实例的内存。
- 执行可能被运行时长中断。
- 多用户执行任意工具会放大安全与成本风险。

核查时 Vercel 官方限制为：普通 Function 常规解压上限 250 MB，大型 Function 是另一项 Beta 能力；Hobby 最长 300 秒，Pro/Enterprise 通常可配置到 800 秒。轻量问答可用方案 C 验证，但查资料、长任务、文档产物和分析的生产系统不应只依赖它。

## 5. 实施前必须确认

1. **认证方式**：个人 API Key 还是企业 OAuth，额度和服务条款是否允许服务端多学员调用。
2. **网络区域**：Vercel 节点访问中国版 CodeBuddy 的延迟、稳定性、跨境数据要求，必须实测。
3. **SDK Preview 风险**：锁定精确版本，不使用无约束自动升级。
4. **数据合规**：行业约束、项目事实和上传资料是否会发送给第三方模型。
5. **成本**：模型调用、Sandbox/Function、对象存储和带宽分别计费，需要用户配额。
6. **可靠性**：SDK 可用不等于任务一定成功，需要超时、重试、取消、幂等和人工接管。
7. **服务安全**：当前 FieldKit 团队服务没有企业 SSO、TLS、限流和生产级高可用，不能直接公网开放。

## 6. 推荐落地顺序

先做一个最小垂直闭环：

> 选择一个 FAQ → 后端注入对应 `answerPoints` → Agent 查两份公开资料 → 生成带来源的 POC 草案 → 学员确认 → 下载文档。

建议拆分：

1. 本地 Node 服务接通 SDK，固定 CLI/SDK 版本，完成健康检查。
2. 增加 `faqId` 上下文映射、任务协议和 SSE 前端事件展示。
3. 仅开放查资料和文档生成，完成权限、引用、审计和人工确认。
4. 加入对象存储、持久化任务、配额、超时、取消和重试。
5. 部署方案 A，验证公网认证、网络、费用和故障恢复。
6. 最后再开放在隔离环境中的分析工具和多轮会话。

## 7. 官方资料

- [CodeBuddy Agent SDK 官方文档](https://www.codebuddy.cn/docs/cli/sdk)
- [Vercel Functions Limits](https://vercel.com/docs/functions/limitations)
- [Vercel Sandbox 文档](https://vercel.com/docs/vercel-sandbox)

以上环境数值是核查时快照，不构成未来版本仍适用的保证。

## 8. 实施记录

### 8.1 第 1 步：本地 Node 服务接通 SDK（2026-12-14 已完成）

实现位置：`server/agent.mjs` + `server/index.mjs`，SDK 以精确版本 `@tencent-ai/agent-sdk@0.3.313` 安装（package.json 锁定，不用自动升级）。

- 依赖：本机 Node v24.15.0；CodeBuddy CLI 2.191.1；SDK 0.3.313。
- 认证：当前本机走 CLI 已登录态（`auth: cli-login`），未设置 `CODEBUDDY_API_KEY`。生产按方案 4.1 改用服务端 API Key 或企业 OAuth。
- 接口：
  - `GET /api/agent/health`：返回 Node/SDK/CLI/环境/认证方式版本信息。
  - `POST /api/agent/probe`：一次性最小 query，验证 CLI 可执行且认证可用。
  - `POST /api/agent/jobs`：`{ faqId, question, projectId }` → `{ jobId, status: 'running' }`。
  - `GET /api/agent/jobs/:id`：任务状态 + `events[]` + `answer`（SSE 的前身，待第 2 步升级）。
- 安全约束：`permissionMode: 'default'`、`tools: []`（最小闭环禁用全部内置工具）、`maxTurns=3`、`maxBudgetUsd=0.5`、`environment: 'internal'`；不加载用户本机 MCP/Skills/配置；不传浏览器提交的 `keyPoints`，按 `faqId` 从 `industries.json` 的 `depts[].roles[].faqs[]` 读取真实字段 `answerPoints` 注入 system prompt。
- 任务落盘：`.data/agent-jobs/<jobId>/job.json` 与 `answer.md`（已 gitignore）。

实测结果（证券投资 FAQ `securities-387148072-S1-0`）：

- health 正常；SDK 最小 query 返回「收到」，cost 无异常。
- 完整任务 `subtype=success`、`turns=3`、`duration≈72s`，answer 约 1857 字，按 FDE 八段规范输出，含 `[需确认]` 标注与 HITL 红线。
- 结论：本地闭环（faqId → 后端注入 answerPoints → SDK 生成带规范应答）跑通；但单次 60–75s 延迟偏高，第 2 步应改为 SSE 实时推送 delta，并评估 `/api/agent/probe` 与任务并发时的 CLI 子进程资源占用。

### 8.2 第 2 步：任务协议升级为 SSE（2026-12-14 已完成）

- 后端新增 `GET /api/agent/jobs/:id/events`（`text/event-stream`），事件带递增 `seq`（即 SSE `id:`），支持 `Last-Event-ID` 断线重连；任务终态推 `done` 并关闭，15s 心跳防代理超时。
- 事件类型：`job.started`、`assistant.delta`、`job.result`、`job.completed`、`job.failed`、`done`。任务创建支持可选 `faqId`，自由追问（仅 `industryId`）也能用。
- SDK 开启 `includePartialMessages: true`，后端监听 `stream_event` 的 `text_delta` 逐段推送；完整 `assistant` 消息不再重复推送，仅在无增量时用 `result` 兜底。
- EventSource 不能自定义 header，故 `authenticated()` 支持 `?token=` 作为 SSE 专用回退（普通接口仍走 Authorization header）。
- 前端 `src/agent.js` 新增 `askAgentJob()`：POST 建任务 → EventSource 收事件 → `onEvent`/`onStatus` 回调；SSE 中断自动回退轮询（按 seq 去重）。`askAgent()` 在配置 `VITE_AGENT_API_URL`/`VITE_AGENT_API_BASE` 时优先走任务协议，否则本地回退。
- 前端 `AgentPanel` 流式渲染：先插入空消息占位，`assistant.delta` 逐段累加并 `mdToHtml` 更新，配 streaming 光标；SSE  unavailable 时回退本地整段。
- 配置：默认走本站 `/api`（vite proxy 到 node 服务），可用 `VITE_AGENT_API_BASE` 覆盖。

实测：SSE 响应 `200 text/event-stream`；单个任务收到 79 个事件，其中 77 条 `assistant.delta` 逐段到达（每段 10–17 字，间隔 20–30ms），终态 `job.result(subtype=success)` + `job.completed`。前端 `npm run build` 通过。

### 8.3 第 3 步：工具分级开放与人工审批（2026-12-14 已完成）

`server/agent.mjs` 实现工具分级（对应 3.3 节）：

- 工具集：`SAFE_TOOLS={Read,Glob,Grep}`、`WEB_TOOLS={WebSearch,WebFetch}`、`DOC_TOOLS={Write,Edit,NotebookEdit}`、`APPROVAL_TOOLS={Bash,PowerShell}`。
- **不自动放行任何工具**（`allowedTools: []`）：全部由 `canUseTool` 统一裁决，避免白名单遗漏造成安全边界不一致。
- 参数级审核：Read/Glob/Grep 的绝对路径须落在任务目录内；WebFetch 校验域名白名单（`AGENT_WEB_ALLOWED_DOMAINS`，空=不限）与请求数上限（`AGENT_MAX_WEB_REQUESTS=8`，URL/query 长度 ≤2000）；Write/Edit 的 `file_path` 必须落在任务目录内（防路径穿越）；Bash 等一律走人工审批。
- **人工审批 HITL**：高风险工具推 `approval.required` 事件（含 approvalId/reason/input），`canUseTool` 等待 `POST /api/agent/jobs/:id/approvals {approvalId, decision}` 或超时（`AGENT_APPROVAL_TIMEOUT_MS=120000`），超时/拒绝默认 deny。推 `approval.decided` / `approval.timeout`。
- 产物与下载：`PostToolUse` hook 检测 Write/Edit 成功推 `artifact.created`；`GET /api/agent/jobs/:id/artifacts/:name`（带 token）下载，文件名做路径穿越校验。
- 审计与事件：`PreToolUse`/`PostToolUse` hook 推 `tool.started` / `tool.completed`（工具名/参数摘要/耗时/结果摘要）；job 内 `audit[]` 记录 `tool.permission_check`、`approval.decision`、`result`。
- 每任务独立 `cwd`（`.data/agent-jobs/<jobId>`），`settingSources: []` 不加载用户本机 MCP/Skills/配置；`maxTurns=6`、`maxBudgetUsd=0.5`。

前端：`agent.js` 新增 `submitApproval()`、`artifactUrl()`，SSE 具名事件补齐新类型；`AgentPanel` 渲染工具活动条、审批确认卡片（允许/拒绝）、产物下载链接，配 CSS。

实测（让 Agent 写 `note.md`）：SSE 事件序列 `job.started → tool.started(Read) → tool.completed → tool.started(Write) → approval.required → approval.decided(allow) → tool.completed → artifact.created → job.result(success) → job.completed`；产物下载 200，内容正确；审计链完整。另一次测试确认模型用绝对路径 `/data/.../note.md` 时被 `isPathInsideTask` 拒绝，证明隔离生效。

### 8.4 第 4 步：对象存储、队列恢复、可靠性（2026-12-14 已完成）

- **存储抽象层** `server/artifact-store.mjs`：`ArtifactStore` 接口（put/get/exists/list/delete），`LocalArtifactStore` 默认写 `.data/agent-jobs/<id>/`；`S3ArtifactStore` 骨架预留（env `AGENT_ARTIFACT_STORE=s3`、`AGENT_S3_*`，动态 import `@aws-sdk/client-s3`，未安装给明确提示）。health 返回 `artifactStore`。
- **持久化队列**：`queue.json` 保存 `pending`/`active` FIFO；`AGENT_MAX_CONCURRENT=2` 全局并发，任务状态 `queued→running→completed/failed/cancelled/interrupted` 每次变更即落盘。启动 `recoverOnBoot()` 把遗留 `running/queued` 标为 `interrupted` 并追加 `job.interrupted`（不自动重跑，避免半状态副作用）；`POST /api/agent/jobs/:id/resume` 显式恢复（仅 owner，且仅 interrupted/failed 可恢复）。
- **配额/限流**：`quotas.json` 按用户记每日计数（跨日重置）；`AGENT_USER_CONCURRENCY=1`、`AGENT_DAILY_QUOTA=20`，超限返回 429。取消时立即从活跃集合移除、释放并发名额。
- **超时/取消/重试/幂等**：`AGENT_JOB_TIMEOUT_MS=180000` 到时用 `AbortController` + `query.interrupt()` 中断并推 `job.timeout`；`POST /api/agent/jobs/:id/cancel` 推 `job.cancelled`；可恢复错误按 `AGENT_MAX_RETRIES=1` 自动重试并推 `job.retry`（重试清空增量避免前端重复累加）；`AGENT_IDEMPOTENT_WINDOW_MS=60000` 内相同 `(user, faqId, question)` 或自定义 `idempotencyKey` 返回既有任务。
- **前端**：SSE 补齐新事件类型；AgentPanel 显示任务状态徽标（排队/执行中/重试/取消/超时）与运行中「取消」按钮；`agent.js` 新增 `cancelJob()`。
- **认证**：保留兼容——`CODEBUDDY_API_KEY` 存在则 api-key 模式，否则沿用本机 CLI 登录态（`auth: cli-login`，仅适合本地开发；生产切换见方案 4.1）。

实测：health 显示 queue/quotas/reliability/store 配置；启动恢复把伪造的 running 任务标为 `interrupted`；相同请求两次返回同一 jobId 且第二次 `idempotent:true`；第 2 个并发请求 429；取消后状态 `cancelled` 且再建任务恢复 202；产物下载 200 内容正确；非 owner resume 403。前端 `npm run build` 通过。

### 8.5 方案 A 部署配置（2026-12-14 已就绪）

前端 Vercel + 独立 Node Agent 服务的配置已生成，真正上线由用户在 Vercel 与服务器上完成（本仓库不直接推送生产环境）：

- 后端：`Dockerfile`（Node 22、CodeBuddy CLI `2.191.1`、`@tencent-ai/agent-sdk@0.3.313`、最小 Python 工具链、非 root、固定 `CODEBUDDY_CODE_PATH=/usr/local/bin/codebuddy`、`/api/healthz` 健康检查）+ `docker-compose.yml`（`.env` 注入、`.data` 卷持久化、内存限制）。
- 前端：`vercel.json`（Vite 构建、SPA rewrite、安全响应头）；`.github/workflows/fieldkit-vercel.yml` 推送 `main` 时用 Vercel CLI 构建部署（Secrets：`VERCEL_TOKEN`/`VERCEL_ORG_ID`/`VERCEL_PROJECT_ID`/`FIELDKIT_AGENT_API_BASE`）。
- 配置模板：`.env.example`（仅键名，含认证、CORS、队列/配额/超时/工具策略、S3 存储）。
- README 新增「部署（方案 A）」章节与验证清单；第 55 行"尚未实施"已更新。
- `server/index.mjs` 新增公开 `GET /api/healthz`（无认证，供容器健康检查）。

校验：`docker compose config --quiet`、vercel.json JSON、workflow YAML、带 `VITE_AGENT_API_BASE` 的前端 `npm run build` 均通过；Docker 镜像实际构建通过，并在容器内验证 `/api/healthz` 200、`auth=api-key`、`cli=/usr/local/bin/codebuddy`。

容器内实测踩坑与修复（重要）：

- SDK 以 `<CLI bin 父目录>/dist/codebuddy-headless.js` 定位无头入口；全局 npm 安装的 CLI 把 dist 放在包目录里，导致容器报 `Cannot find module '/usr/local/dist/codebuddy-headless.js'` / `CLI process stdout closed unexpectedly`。Dockerfile 已补 `ln -s $(npm root -g)/@tencent-ai/codebuddy-code/dist /usr/local/dist`。在旧镜像容器里手动加该软链后，容器内 SDK probe 返回 `subtype=success`、结果「收到」，证明修复有效。
- API Key 账户的默认模型可能不可用（CLI 报 `model ... service info not found`）。必须显式设置 `CODEBUDDY_MODEL`/`AGENT_MODEL` 为该账户支持的模型 ID（如 `deepseek-v4.1-flash`）；`agent.mjs` 已支持这两个环境变量（AGENT_MODEL 优先）。

### 8.6 公网联调排错（2026-12-15，三处前端/部署修复）

方案 A 上线后，两个前端域名访问 Agent 先后报三种错，逐一定位并修复：

1. **`Failed to fetch`（自定义域名 `fieldkit.luckybrother.cc`）** → CORS 白名单只配了 Vercel 域名。后端 `FIELDKIT_ORIGIN` 改为**逗号分隔多域名**（`https://fde-2zpr.vercel.app,https://fieldkit.luckybrother.cc`），`index.mjs` 与 `agent.mjs` 均按请求 `Origin` 回显匹配值（SSE 与产物下载的 CORS 头同步修复）。
2. **`创建任务失败 (401)`（Vercel 域名）** → Agent 接口原本在团队登录认证之后，未登录用户无 `fdekit_team_token` 导致 401。将 `/api/agent/*` 路由**移到认证之前**，未登录用户用 `anon:<IP>` 身份参与既有配额/限流；团队/项目 API 仍需登录（实测无 token 访问 `/api/state` 仍 401）。
3. **`（无应答内容）`（两域名）** → 前端 `consumeEvents` 的 `namedTypes` **漏了 `assistant.delta`**：EventSource 只对列表中的具名事件注册 `addEventListener`，`onmessage` 只处理匿名事件，导致后端 148–380 段 delta 全部丢失、`acc` 始终为空。补上 `assistant.delta` 后部署验证通过。

部署侧同时修正（本环境实测）：

- Tunnel 按现有 `vibe-astock` 的成熟模式改用**凭据文件 + `config.yml` + `network_mode: service:agent-api`**（`cloudflared tunnel create fieldkit-api` + `route dns fieldkit-api fieldkit-api.luckybrother.cc`），不再用 token；`protocol: http2` 规避本机 QUIC/IPv6 不通；`agent-api` 用 host 网络规避 Docker bridge 地址池耗尽。
- 权限修复：宿主机 `.data` 改为 UID 1000（容器 node 用户）可写；新建的凭据 JSON 从 400 改为 644（容器内非 root 可读）；`FIELDKIT_ORIGIN` 修正为双域名。
- 公网端到端实测：`/api/healthz` 200；两域名 CORS 预检均回显自身；匿名建任务 202；公网任务 `completed`、answer 约 721 字；按前端监听逻辑统计可收到 380 个 delta。Vercel 重新部署后新 bundle 含 `assistant.delta` 监听。
- CI 另修一处：`fieldkit-vercel.yml` 的 `working-directory` 与 Vercel 项目 Root Directory 重复拼接，导致 `web2/.../web2/...` 路径不存在；去掉后 `Deploy FieldKit Web to Vercel` 由 failure 转 success。

### 8.7 应答模式开关（2026-12-15）

静态话术与实时 Agent 共存，默认静态：

- `agent.js` 新增 `getAgentMode`/`setAgentMode`（localStorage key `fdekit_agent_mode`，`'local'|'remote'`，**默认 `local`**）与 `isRemoteConfigured()`（是否配了 `VITE_AGENT_API_BASE`/`URL`）。`askAgent({mode})` 按模式在本地逐题话术表（110 证券 + 9 行业手写话术）与远程 SSE 任务协议间切换。
- AgentPanel 头部加「静态话术 / 实时 Agent」切换按钮（偏好持久化）；未配置后端时「实时 Agent」禁用并提示。两种模式的消息都保留在会话里。
- 实测：两域名前端均加载含 `fdekit_agent_mode` 的新 bundle（`index-DqiEymKg.js`），Vercel 部署 success。

### 8.8 下一步（生产化与增强）

待做（需用户操作环境）：TLS/企业 SSO、公网认证与 Vercel→中国版 CodeBuddy 网络/延迟/合规实测、模型/沙箱/存储计费与配额对账、日志审计集中化、S3 产物正式接入与生命周期、灰度与回滚。第 6 节分析工具（固定 Python/SQL，隔离环境）与多轮会话仍可作为后续增强。
