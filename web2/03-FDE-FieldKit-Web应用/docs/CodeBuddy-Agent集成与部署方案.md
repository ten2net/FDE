# CodeBuddy Agent SDK 集成与 Vercel 部署方案

> 状态：技术方案与可行性分析，尚未实施。
>
> 记录日期：2026-12-13。SDK、Vercel 限制和认证政策可能变化，实施前应重新核对官方文档并锁定依赖版本。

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
