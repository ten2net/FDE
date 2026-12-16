# Markdown 字段 → fieldkit-scenario/v1 映射

JSON 顶层固定：`{ "schemaVersion": "fieldkit-scenario/v1", "industry": {...} }`。校验函数是 `web2/03-FDE-FieldKit-Web应用/src/scenario-validation.mjs` 的 `validateScenarioPack`（前后端共用）。生成后务必用它自检，errors 必须为空。

## industry 对象字段清单

| 字段 | 类型 | 必填 | 来源（Markdown） |
|---|---|---|---|
| `id` | string | 是 | 行业 slug（小写连字符）或 `custom-xxx` |
| `code` | string | 否 | 两位编号（如 `11`）或 `CUSTOM` |
| `name` | string | 是 | H1 中的行业名（去掉 `NN` 与冒号后段） |
| `title` | string | 否 | H1 整行去掉 `NN ` 前缀 |
| `modeShort` | string | 是 | 元信息「主模式」短句 |
| `constraints` | string[] | 是 | 场景速览「硬约束」行（按分号/顿号拆成数组，至少 1 条） |
| `scenarios` | string[] | 是 | 场景速览「价值场景（按价值排）」行（拆 ①②③④，至少 1 条） |
| `baseline` | string | 否 | 「业务基线」行；无则取九步中的基线数字，标 `[需确认]` |
| `failure` | string | 否 | 「失败代价」行；无则从失败点表归纳 |
| `nonGoals` | string[] | 否 | 「非目标」行拆数组 |
| `stakeholders` | string | 是 | 决策链角色，写成「使用：…\n买单：…\n审批：…\n一票否决：…」 |
| `faqs` | object[] | 是 | 九步提示词 + 完成标准，见下表（至少 1 条） |

> 首尾一致：`constraints[0]` 应等于元信息「首要硬约束」的核心内容；`baseline`/`failure` 中的数字与 `[需确认]` 必须与 Markdown 逐字一致。

## faqs 生成规则

每条 FAQ 对应某一步、某个干系人角色的一次追问：

| faq 字段 | 取值 |
|---|---|
| `id` | `faq-<唯一串>`（如 `faq-s1-a1` 或时间戳） |
| `stage` | 九步之一：`S1` 客户画像、`S2` 需求拆解、`S3` 方案生成、`S4` 技术选型、`S5` 落地实施、`S6` POC 与验收、`S7` 交付上线、`S8` ROI 度量、`S9` 推广扩量 |
| `role` | 该问题提问的干系人角色（如「合规总监」「一线工程师」「业务负责人」） |
| `question` | 对应步骤 `【问什么】` 中的一条，或该角色最关心的问题，用干系人口吻提问 |
| `answerPoints` | 对应步骤 `【提什么要求】` 与「完成标准」逐条转成要点（≥1 条非空），即后端注入给 agent 的评分要点 |

量下限：至少覆盖 S1–S9 九个阶段各 1 条（共 ≥9 条）；每个高频价值场景可再加 1 条。详细撰写规则见 `faq-authoring.md`。

## 校验自检命令

```bash
cd web2/03-FDE-FieldKit-Web应用
node -e "import('./src/scenario-validation.mjs').then(m=>console.log(m.validateScenarioPack(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')))))" data/scenario-packs/<slug>.fieldkit.json
```

输出 `[]` 表示通过。常见错误：`schemaVersion` 写错、`name`/`modeShort` 空、`constraints` 或 `scenarios` 空数组、`stakeholders` 空、FAQ 缺 `role`/`question`/`answerPoints`。

## 行业 → 工作台配置映射（第三产物 workbench.json）

工作台配置是 `scripts/industries-config.mjs` 的 `INDUSTRIES` 元素 JSON 化，与场景包共享事实但 schema 不同：

| workbench 字段 | 来源 | 与场景包的关系 |
|---|---|---|
| `id` | slug | 必须与 `.fieldkit.json` 的 `industry.id` 一致 |
| `code` | 编号 | 从 `13` 起顺延（docs 已到 12、工作台内置到 10）；不作为去重键 |
| `name` / `title` / `mode` / `modeShort` | H1 + 元信息「主模式」 | `name`/`modeShort` 与场景包逐字一致；`mode` 为完整描述 |
| `constraints` / `scenarios` / `baseline` / `failure` / `nonGoals` | 场景速览表 | 与场景包逐字一致；各给满 4 条（FAQ 模板依赖 `{c1..c4}`/`{s1..s4}`） |
| `depts` | 场景速览「决策链」+ 九步角色 | 新字段，按「使用/买单/审批/IT/合规」分组；`roles` 为 `[name, focus]` 二元组 |

**不写 `faqs`、`roleCount`、`faqCount`**——由 `scripts/gen-data.mjs` 自动为每个岗位生成 10 条 FAQ（S1–S9）。`focus` 写成可注入 `{focus}` 占位符的关注点短句（如「把关场景优先级与合规红线」）。完整规则见 `workbench-config.md`。
