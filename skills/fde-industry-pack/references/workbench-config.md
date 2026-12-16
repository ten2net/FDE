# 行业工作台配置（workbench.json）编写规则

第三产物 `<slug>.workbench.json` 是 FieldKit「行业工作台」的源数据配置，格式等价于 `scripts/industries-config.mjs` 中 `INDUSTRIES` 数组的一个元素（JSON 化）。`scripts/gen-data.mjs` 会读取 `data/workbench-packs/*.workbench.json`，按 `id` 去重后合并进内置 10 行业，再生成 `src/data/industries.json`（每岗位 10 条 FAQ）。

## 完整模板

```json
{
  "id": "medical-device",
  "code": "13",
  "name": "医疗器械",
  "title": "医疗器械：图纸/注册资料知识库 + 质量 Agent + HITL",
  "mode": "受控文档 RAG（注册资料/图纸/标准）+ 质量问答助手（强制引用）+ 合规风控 Agent（HITL）",
  "modeShort": "受控文档 RAG + 质量 Agent",
  "constraints": ["合规红线", "数据分级", "离线或内网部署", "审计留痕"],
  "scenarios": ["注册资料检索", "图纸版本核对", "质量问答", "新员工培训"],
  "baseline": "检索耗时、一次解决率 [需确认]",
  "failure": "用错版本图纸/注册资料导致质量事故 [需确认]",
  "nonGoals": ["不自动对外发布", "不替代质量负责人终审"],
  "depts": [
    { "name": "研发质量条线", "roles": [
      ["质量工程师", "日常检索注册资料与图纸，关注版本与引用准确"],
      ["法规事务专员", "关注注册资料合规口径与生效窗口"]
    ]},
    { "name": "生产制造条线", "roles": [
      ["工艺工程师", "关注工艺文件版本与现场可执行性"]
    ]},
    { "name": "信息技术条线", "roles": [
      ["IT 负责人", "负责内网隔离、权限接入与审计"]
    ]}
  ]
}
```

## 字段要点

- **id**：slug，必须与 `.fieldkit.json` 的 `industry.id` 完全一致（这是合并去重键）。
- **code**：两位字符串，从 `'13'` 起顺延（docs 已到 12、工作台内置到 10），仅作展示，不参与幂等。
- **constraints / scenarios**：各给满 **4 条**。`gen-data.mjs` 的 FAQ 模板用 `{c1..c4}`/`{s1..s4}` 注入，条目不足会出现占位文本。
- **depts**：数组，每个部门 `{name, roles}`；`roles` 必须是 `[name, focus]` **二元组数组**（`gen-data.mjs:130` 用 `([name, focus])` 解构），不是对象，也不要写 `faqs`。
- **focus**：关注点短句，会注入 FAQ 模板的 `{focus}` 占位符。写成「岗位日常关心什么」，如「把关场景优先级与合规红线」「关注版本与引用准确」。
- **不写** `faqs` / `roleCount` / `faqCount`——由 `gen-data.mjs` 自动生成。

## depts 设计原则

按决策链分组，覆盖「使用 / 买单 / 审批 / IT / 合规」五类角色：
- 每个部门 2–5 个岗位，总计建议 8–15 个岗位（每个岗位生成 10 条 FAQ，岗位数直接决定工作台题量）。
- 岗位名要具体（如「质量工程师」而非「用户」），focus 要能区分同部门不同岗位的关注点。
- 高监管行业务必单列「合规/法务/保密」部门，其岗位 focus 写明一票否决职责。

## 一致性闸门

三份产物（Markdown / `.fieldkit.json` / `.workbench.json`）的 `name`、`modeShort`、`constraints`、`scenarios`、`baseline`、`failure`、数字与 `[需确认]` 必须逐字一致；`id` 在三份中一致。
