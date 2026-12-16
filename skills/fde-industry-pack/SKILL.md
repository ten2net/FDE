---
name: fde-industry-pack
description: Use when 用户给出行业名称，要求生成 FDE 行业案例包/行业落地实战文档/FieldKit 可加载场景包或行业工作台配置，或把行业案例转成 .fieldkit.json / workbench.json。
---

# FDE Industry Pack

## Overview

按行业名称产出**三产物**，共享同一份事实：① 结构对齐 `docs/16-fde-workflow行业落地实战/` 现有案例的 Markdown 案例包；② `fieldkit-scenario/v1` JSON（`<slug>.fieldkit.json`），可被 FieldKit「场景工作室」自动加载；③ 行业工作台配置（`<slug>.workbench.json`），供 FieldKit「行业工作台」生成部门→岗位→FAQ 数据。三份产物中的 name/constraints/scenarios/baseline/failure/数字与 `[需确认]` 标记必须逐字一致。

本 skill 只负责「生成案例包」这一件事。执行真实的九步交付请改用 `fde-workflow` skill。

## When to Use

- 用户给出行业名（如「医疗器械」「跨境电商」「钢铁冶金」），要一份 FDE 行业落地案例包/实战文档。
- 用户要把已有行业案例转成 FieldKit 场景包（`.fieldkit.json`）或行业工作台配置（`.workbench.json`）。
- 用户要新增 FieldKit 行业工作台的行业/岗位/FAQ 数据。
- 用户要「按现有案例包的格式再来一篇」。
- **不要用**：用户要针对真实客户执行客户画像/需求拆解/选型/POC 等交付任务 → 那是 `fde-workflow`。用户只是问概念、术语 → 查 `docs/` 知识库。

## Core Pattern

1. **定要素**：读 `references/industry-archetypes.md`，由行业名推导主模式、硬约束、客户类型、价值场景、决策链角色、失败代价、非目标。已知 10 行业直接取词典值；新行业按「监管强度 × 数据敏感度 × 离线要求 × 失误代价」四轴推导。
2. **写九步**：读 `references/pack-template.md`，产出 9 个固定步骤（名称不可改：客户画像、需求拆解、方案生成、技术选型、落地实施、POC 与验收、交付上线、ROI 度量、推广扩量），每步含三段式提示词块（`【问什么】`/`【下什么任务】`/`【提什么要求】`）+ `**完成标准**：`。
3. **落本体**：第 3 步按 `references/ontology-rules.md` 写本体四件套——对象 → 属性约束 → 链接 → 动作 → 最后接数据源，顺序不可反。
4. **产 JSON**：读 `references/field-to-schema.md`，把同一份事实映射为 `industry` 对象，按 `references/faq-authoring.md` 补足 S1–S9 九阶段 FAQ（每条 `answerPoints` 必须非空）。
5. **产工作台配置**：读 `references/workbench-config.md`，把同一事实投影为 `industries-config.mjs` 可用的行业配置对象——`depts[].roles` 必须是 `[name, focus]` 二元组（不写 faqs，由 gen-data.mjs 生成），`constraints`/`scenarios` 各给满 4 条，`code` 从 13 起顺延，`id` 与 `.fieldkit.json` 一致。
6. **一致性闸门**：逐条比对三产物的 constraint/scenario/baseline/failure/数字/`[需确认]`，以及 `id`/行业名一致；任何不一致先修正再交付。

## Implementation

### 产物路径

- Markdown：`docs/16-fde-workflow行业落地实战/NN-行业短名.md`（NN 为下一个可用两位编号；这是正式入库时才写，生成预览时输出到用户指定位置即可）。
- 场景包 JSON：`web2/03-FDE-FieldKit-Web应用/data/scenario-packs/<slug>.fieldkit.json`。放入该目录（或容器 `.data/scenario-packs/`）后，FieldKit 后端 `GET /api/scenario-packs` 会实时扫描、校验并列出，前端「场景工作室」可一键载入——这就是自动加载。
- 工作台配置 JSON：`web2/03-FDE-FieldKit-Web应用/data/workbench-packs/<slug>.workbench.json`。宿主运行 `node scripts/gen-data.mjs` 时会被合并进 `src/data/industries.json`，使该行业出现在「行业工作台」（每岗位 10 条 FAQ 自动生成）。

完整入库（可选）时同步 `docs/16-.../README.md` 表格与根 `_sidebar.md` 轨道 `**16 fde-workflow 行业落地实战**`（`_sidebar.md` 是图谱唯一数据源）。

### JSON 模板（schemaVersion 固定为 fieldkit-scenario/v1）

```json
{
  "schemaVersion": "fieldkit-scenario/v1",
  "industry": {
    "id": "<slug 或 custom-xxx>",
    "code": "<两位编号或 CUSTOM>",
    "name": "<行业名称>",
    "title": "<行业名称：核心 AI 形态>",
    "modeShort": "<落地模式短句>",
    "constraints": ["<硬约束1>", "<硬约束2>"],
    "scenarios": ["<价值场景1>", "<价值场景2>"],
    "baseline": "<业务基线，带 [需确认]>",
    "failure": "<失败代价>",
    "nonGoals": ["<非目标1>"],
    "stakeholders": "使用：…\n买单：…\n审批：…\n一票否决：…",
    "faqs": [
      { "id": "faq-xxx", "stage": "S1", "role": "<干系人角色>", "question": "<问题>", "answerPoints": ["<要点1>", "<要点2>"] }
    ]
  }
}
```

字段与 Markdown 的对应关系、FAQ 数量下限、stage 取值见 `references/field-to-schema.md` 与 `references/faq-authoring.md`。

### 工作台配置模板（字段 = industries-config.mjs 的 INDUSTRIES 元素）

```json
{
  "id": "<slug，与 .fieldkit.json 的 industry.id 一致>",
  "code": "<两位编号，从 13 起>",
  "name": "<行业短名>",
  "title": "<行业名称：核心 AI 形态>",
  "mode": "<落地模式完整描述>",
  "modeShort": "<落地模式短句>",
  "constraints": ["<硬约束1>", "<硬约束2>", "<硬约束3>", "<硬约束4>"],
  "scenarios": ["<价值场景1>", "<价值场景2>", "<价值场景3>", "<价值场景4>"],
  "baseline": "<业务基线，带 [需确认]>",
  "failure": "<失败代价>",
  "nonGoals": ["<非目标1>", "<非目标2>"],
  "depts": [
    { "name": "<部门>", "roles": [["<岗位名>", "<岗位关注点 focus>"], ["<岗位名2>", "<focus2>"]] }
  ]
}
```

注意：`depts[].roles` 是 `[name, focus]` 二元组（不是对象），不写 `faqs`；`constraints`/`scenarios` 给满 4 条。详见 `references/workbench-config.md`。

### 容器内生成的落盘约束

容器内 agent 受 `canUseTool` 限制，只能写任务工作目录（产物经 artifactStore 落盘）。经 AI 向导生成时，后端会把合法产物自动复制到挂载卷：`.fieldkit.json` → `/app/.data/scenario-packs/`（场景工作室即时生效），`.workbench.json` → `/app/.data/workbench-packs/`（宿主运行 `node scripts/gen-data.mjs` 合并后工作台生效）。在仓库根本地执行 skill 时可直接写到 `web2/.../data/` 下对应子目录。

### 参考文件

- `references/pack-template.md`：Markdown 骨架与九步固定名称
- `references/field-to-schema.md`：Markdown 字段 → JSON 字段映射
- `references/ontology-rules.md`：本体四件套规则
- `references/industry-archetypes.md`：行业要素词典与推导法
- `references/faq-authoring.md`：FAQ 生成规则
- `references/workbench-config.md`：行业工作台配置模板与 depts/roles 设计原则

## 常见错误

- 编造具体数字/客户名：所有未给数字标 `[需确认]`，声明为教学合成值。
- 改写九步名称或漏步：九个名称固定，顺序固定。
- FAQ 缺 `answerPoints` 或 stage 不在 S1–S9：`validateScenarioPack` 会直接判失败。
- 漏产第三份 `workbench.json`，或 `depts[].roles` 写成对象而非 `[name, focus]` 二元组。
- 只产 Markdown 忘产 JSON，或三处数字/约束/`id` 不一致。
- 第 3 步本体跳过「数据源」或顺序错（必须对象→属性约束→链接→动作→数据源）。
- 正式入库时忘记同步 `_sidebar.md`，导致 Dashboard 图谱不更新。
