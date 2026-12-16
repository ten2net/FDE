// 行业本体（Ontology）建模范例数据
// 设计依据：docs/13-读懂Ontology系列/02-本体究竟是什么.md、06-本体最常见的8种翻车方式.md、
//           docs/10-概念课程/04-生产系统设计/10-Ontology语义层.md
// 场景与约束来自 src/data/industries.json（证券投资），faqId 均为真实存在的问题 id。
// 每个本体元素含四段说明：why（为什么这样建）/ source（数据源）/ permission（权限边界）/ hitl（HITL 与审计）。

export const CHECKLIST = [
  { id: 'c1', text: '区分了「对象类型」与「具体实例」（如 研报 vs 某一篇研报）', hint: '对应反模式 God Object：把一类东西和单个东西混在一起' },
  { id: 'c2', text: '每个对象/动作的名字，业务方不看文档也能猜对含义', hint: '对应反模式 Misnomer：坏名字让每个调用者重新猜' },
  { id: 'c3', text: '合规红线是对象的一等属性/强制过滤，不是写在规范文档里的一句话', hint: '对应「投顾合规边界」约束：必须落到架构层' },
  { id: 'c4', text: '生成类动作默认是草稿态，对外发布需要人工确认（HITL）', hint: '对应非目标「不自动生成对外投顾内容」' },
  { id: 'c5', text: '动作（Action）承载业务语义，而不是把字段更新接口直接暴露给 Agent', hint: '对应反模式 Action Sprawl' },
  { id: 'c6', text: '研究 / 交易 / 合规三道数据隔离在权限层有体现', hint: '对应约束「研究/交易/合规三道数据隔离」' },
  { id: 'c7', text: '引用有来源记录，失败代价（错误引用→决策失误）可被追溯', hint: '对应失败代价与 POC 验收的证据要求' },
  { id: 'c8', text: '没有把所有字段塞进一个大对象来「图省事」', hint: '对应反模式 Kitchen Sink / System Silos' },
];

// 14 个行业的本体范例（数组，每项结构相同：industryId/name/intro/constraints/scenarios）
export const ONTOLOGY_EXAMPLES = [
{
  industryId: 'securities',
  name: '证券投资',
  intro: '从真实业务问题出发，反推可运行的本体模型 —— 看清「问题 → 对象/属性/链接/动作」的因果链。',
  constraints: ['投顾合规边界', '研报版权与授权', '研究/交易/合规三道数据隔离', '生成内容不得构成投资建议'],
  scenarios: [
    {
      faqId: 'securities-387148072-S1-0',
      stage: 'S1',
      question: '现在做 研报/公告检索与摘要 靠的是老师傅经验和人工翻找，这个痛点到底有多痛、值不值得做？',
      title: '研报 / 公告检索与摘要',
      objects: [
        {
          name: '研报（ResearchReport）',
          brief: '研究条线产出的分析文档，是「研报」这一类型下的每一篇具体实例。',
          why: '把「研报」建成对象类型，而不是数据表里的一行文本。实例与类型分开，才能对「某篇研报」谈版本、引用和授权，而不影响「研报」这个概念本身。',
          source: '研究所研报库（脱敏教学示例）；每篇含标题、作者、发布日期、密级、授权范围 [需确认]。',
          permission: '研究条线可读；交易条线默认不可读原始研报；合规条线可按授权审计。',
          hitl: '摘要生成后标记为草稿，引用需回溯到原文；对外使用前由研究员复核。',
        },
        {
          name: '公告（Announcement）',
          brief: '上市公司公开披露文件，作为可引用的一手依据。',
          why: '公开信息与内部研报分开建类型，避免把「有版权约束的研报」和「公开公告」混成一个对象导致权限判定失控。',
          source: '公开披露渠道（教学示例）；含披露主体、披露时间、原文链接。',
          permission: '全员可读；不涉及内网隔离，但仍需记录引用来源。',
          hitl: '自动摘要需标注原文链接；引用错误须可纠正并留痕。',
        },
        {
          name: '风险事件（RiskEvent）',
          brief: '检索/摘要过程中发现的「引用错误、版本过期、越权访问」等待确认事项。',
          why: '把风险建成一等对象，而不是日志里的一行文字，才能在 POC 验收时统计「越权命中=0」等可复现指标。',
          source: '检索与生成链路的审计记录。',
          permission: '合规条线可见；默认对研究员只读提示。',
          hitl: '风险事件触发后转人工，不自动关闭。',
        },
      ],
      properties: [
        {
          name: '密级 / 授权范围',
          brief: '挂在研报对象上的强制过滤属性。',
          why: '把「研报版权与授权」从一句规范变成对象属性，检索时可直接据此过滤，而不是靠流程上说说。',
          source: '研报元数据（教学示例）。',
          permission: '研报入库时由研究条线维护；Agent 只能读取，不可修改。',
          hitl: '授权范围缺失的研报默认不进入检索结果。',
        },
        {
          name: '版本 / 生效时间',
          brief: '研报与公告都可版本化，回答需指明依据的时点。',
          why: '对应反模式 Time Machine：历史版本不是同一个对象的无限复制；应作为同一对象的版本维度处理。',
          source: '文档管理系统版本记录。',
          permission: '只读；版本变更由源系统同步。',
          hitl: '摘要必须标注所依据版本，过期版本引用需提示。',
        },
      ],
      links: [
        { name: '研报 —引用→ 公告', brief: '摘要中的每条结论可回溯到公告原文。', why: '把「引用」建成链接类型，才能做证据链追溯和错误引用纠正。', source: '摘要生成时的引用记录。', permission: '引用关系只读；不可由 Agent 凭空创建。', hitl: '无来源的引用不允许出现在对外草稿。' },
        { name: '研报 —触发→ 风险事件', brief: '当研报摘要命中越权/过期引用时自动关联风险事件。', why: '让失败代价（错误引用→决策失误）在模型中可观测、可验收。', source: '合规检测链路。', permission: '合规条线可见；Agent 仅能上报，不能自行判定风险等级。', hitl: '风险升级需合规人工确认。' },
      ],
      actions: [
        { name: '检索并摘要（DraftOnly）', brief: '按用户问题检索研报/公告并生成草稿摘要。', why: '动作承载业务语义「检索并摘要」，而不是暴露一个通用的「查询接口」给 Agent。', source: '检索服务 + 摘要模型。', permission: '仅返回授权范围内文档；写操作只落草稿区。', hitl: '草稿需研究员复核后才可对外。' },
        { name: '标记引用错误', brief: '人工发现错误引用后登记纠正。', why: '纠正动作是显式 Action，能进入审计与复核流程。', source: '人工复核记录。', permission: '研究员/合规方可执行。', hitl: '纠正后版本留痕，便于 POC 验收统计。' },
      ],
    },
    {
      faqId: 'securities-4066465005-S6-5',
      stage: 'S6',
      question: 'POC 测哪几个场景？研报/公告检索与摘要 和 尽调问答 都要覆盖吗？多久出结果？',
      title: '尽调问答与证据追溯',
      objects: [
        {
          name: '尽调项目（DueDiligence）',
          brief: '一次尽调任务，关联标的、资料集与待验证问题。',
          why: '把尽调建成对象，才能把「本次尽调的事实/假设」与通用行业知识隔离，避免把教学基线当成客户事实。',
          source: '学员项目工作区（脱敏示例）。',
          permission: '项目成员可读；跨项目默认隔离。',
          hitl: '项目中的「已确认事实」需客户书面确认后才可升级为事实。',
        },
        {
          name: '证据（Evidence）',
          brief: '支撑某条回答的原始材料片段，含来源与时点。',
          why: '证据是独立对象而不是回答里的字符串，才能在验收时统计 Faithfulness / Context Recall。',
          source: '检索命中的研报、公告、尽调材料。',
          permission: '继承来源文档权限。',
          hitl: '低置信证据不进入对外回答。',
        },
      ],
      properties: [
        { name: '确认状态', brief: '事实 / 待确认假设 / 已否定。', why: '对应 FDE 输出规范「已确认事实 vs 待确认假设」，防止编数。', source: '项目记录。', permission: '项目成员维护，Agent 只读。', hitl: '[需确认] 数字不得写入对客材料。' },
      ],
      links: [
        { name: '回答 —依据→ 证据', brief: '每条回答挂证据对象，可逐条回溯。', why: '让「引用错误→决策失误」的失败代价可被验证（证据链完整率）。', source: '生成记录。', permission: '只读链接。', hitl: '无证据的回答标 [需确认] 或拒答。' },
        { name: '尽调项目 —包含→ 待验证问题', brief: '项目与 FAQ 问题关联。', why: '把工作台的 970 条问题与具体项目串起来，形成可复用的行业知识。', source: 'industries.json（教学示例）。', permission: '项目内可见。', hitl: '问题清单变更需评审。' },
      ],
      actions: [
        { name: '生成带证据的回答', brief: '检索证据后生成含引用标注的回答草稿。', why: '业务语义明确，且默认草稿态。', source: '检索 + 模型。', permission: '仅项目内数据；不跨项目。', hitl: '证据不足时拒答，不编造。' },
      ],
    },
    {
      faqId: 'securities-387148072-S5-4',
      stage: 'S5',
      question: '强制过滤在存储和检索层怎么落地？投顾合规边界 会不会只是流程上说说？',
      title: '投顾话术合规审查',
      objects: [
        {
          name: '话术草稿（TalkTrack）',
          brief: '面向客户生成的投顾沟通话术，默认是草稿而非对外成品。',
          why: '对应非目标「不自动生成对外投顾内容」——把草稿作为独立对象，发布需要显式 Action + 人工审批。',
          source: 'Agent 生成 + 研究员编辑。',
          permission: '生成者本人与合规方可读。',
          hitl: '对外发布前必须合规签字。',
        },
        {
          name: '合规红线（ComplianceRule）',
          brief: '如「不得构成投资建议」「研究/交易/合规数据隔离」等一票否决规则。',
          why: '把红线建成对象而不是提示词里的一句话，才能被检索层强制过滤、被 Agent 显式检查。',
          source: '合规条线维护的规则表。',
          permission: '合规条线可写；其他角色只读。',
          hitl: '规则变更需版本留痕与评审。',
        },
      ],
      properties: [
        { name: '是否含投资建议', brief: '强制过滤属性，由规则引擎判定。', why: '把「生成内容不得构成投资建议」落到字段级过滤，而不是靠模型自觉。', source: '合规规则引擎。', permission: '判定结果只读。', hitl: '判定为「是」的话术禁止进入发布流程。' },
        { name: '审批状态', brief: 'draft / pending / approved / rejected。', why: '状态机让 HITL 流程可追踪、可审计。', source: '审批流程。', permission: '仅合规方可改状态。', hitl: 'approved 是发布的唯一入口。' },
      ],
      links: [
        { name: '话术草稿 —违反→ 合规红线', brief: '审查时命中的红线规则显式关联。', why: '让「为什么被拒」可解释，而不是给一句笼统的「不合规」。', source: '规则命中记录。', permission: '合规方可见。', hitl: '命中即转人工，不自动放行。' },
      ],
      actions: [
        { name: '合规审查', brief: '检查话术是否命中红线并给出结构化结论。', why: '审查是业务动作，应在模型层运行而非暴露通用接口。', source: '规则引擎 + 模型。', permission: '只读话术，不修改原文。', hitl: '结论需合规签字才生效。' },
        { name: '发布话术', brief: '将已批准的话术对外发布。', why: '把高风险动作显式化，仅 approved 状态可执行。', source: '审批通过的话术。', permission: '仅合规方 + 已批准。', hitl: '发布记录进入审计。' },
      ],
    },
  ],
},
{
  industryId: 'defense',
  name: '军工船舶科研院所',
  intro: '涉密不出域、版本可回滚是硬约束 —— 看标准/图纸/工艺场景如何把保密与追溯建进本体。',
  constraints: ['涉密数据不出域', '离线部署', '人员与介质管控', '模型与数据版本可追溯可回滚'],
  scenarios: [
    {
      faqId: 'defense-1163195757-S2-1', stage: 'S2', title: '标准 / 规范快速检索',
      question: '你说要量化目标，标准/规范快速检索 现在平均多久、想降到多久？这个数怎么测才可信？',
      objects: [
        { name: '标准规范（Standard）', brief: '现行有效的标准条款，按版本与密级管理。', why: '标准是对象而非搜索结果片段；版本与生效日期是实例属性，避免拿作废条款回答。', source: '所受控标准库（离线部署）。', permission: '按人员密级授权；涉密条款不出域。', hitl: '引用需标注标准号与版本，过期条款禁用。' },
        { name: '受控副本（ControlledCopy）', brief: '介质/人员借阅关系中的受控文档实例。', why: '把「人员与介质管控」建成对象，才能回答「谁在何时借了哪份」。', source: '介质登记与借阅记录。', permission: '保密员可写，其余只读。', hitl: '借阅超期触发人工催还，不自动外发。' },
      ],
      properties: [
        { name: '密级 / 生效版本', brief: '强制过滤属性，决定可见性与是否现行。', why: '把「涉密不出域」落到字段级过滤，而不是靠流程约束。', source: '受控库元数据。', permission: 'Agent 只读，不可改。', hitl: '无密级标注的条款默认不返回。' },
      ],
      links: [
        { name: '标准 —替代→ 旧版本', brief: '新版本明确替代关系。', why: '避免 Time Machine 反模式：历史版本是同一对象的版本维度，不是无限复制。', source: '标准变更记录。', permission: '只读。', hitl: '引用旧版需人工确认是否仍适用。' },
      ],
      actions: [
        { name: '受控检索', brief: '按密级过滤后检索标准条款并生成带出处的草稿。', why: '业务语义明确，且天然只读、离线。', source: '离线标准库。', permission: '仅返回授权范围内容。', hitl: '结果仅内网可见，不生成对外内容。' },
      ],
    },
    {
      faqId: 'defense-1163195757-S1-0', stage: 'S1', title: '历史图纸与设计案例复用',
      question: '我们 军工船舶科研院所 的 历史图纸与设计案例复用 场景，现在数据散在哪些系统？',
      objects: [
        { name: '图纸（Drawing）', brief: '具体一张受控图纸，含图号、版本、密级。', why: '图纸是实例，图号是类型标识；版本分开才能避免用错版本导致返工报废。', source: '图纸管理系统（离线）。', permission: '按项目与密级隔离。', hitl: '复用前须核对版本与生效状态。' },
        { name: '设计案例（DesignCase）', brief: '经评审的设计经验沉淀。', why: '把案例与图纸分开：图纸是受控产物，案例是可复用的经验，权限口径不同。', source: '项目复盘记录。', permission: '所内授权可见。', hitl: '案例发布需评审签字。' },
      ],
      properties: [
        { name: '版本 / 回滚点', brief: '记录可追溯、可回滚的版本节点。', why: '对应约束「模型与数据版本可追溯可回滚」，失败时可回到稳定态。', source: '版本库。', permission: '只读；变更由配置管理方执行。', hitl: '回滚需审批并留痕。' },
      ],
      links: [
        { name: '设计案例 —参考→ 图纸', brief: '案例引用具体图纸作为依据。', why: '引用关系让复用可追溯，避免凭记忆套用。', source: '案例编制记录。', permission: '只读链接。', hitl: '无出处的案例不进入检索。' },
      ],
      actions: [
        { name: '图纸检索与比对', brief: '检索授权范围内图纸并给出版本差异摘要。', why: '只读动作，直接服务「别用错版本」这一核心风险。', source: '图纸库。', permission: '严格按密级过滤。', hitl: '摘要为草稿，不作为施工依据。' },
      ],
    },
    {
      faqId: 'defense-1163195757-S3-2', stage: 'S3', title: '工艺文件问答',
      question: '工艺文件问答 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '工艺文件（ProcessDoc）', brief: '受控的工艺规程与作业指导。', why: '工艺文件是受控对象，回答必须指向具体版本，不能泛泛而谈。', source: '工艺管理系统。', permission: '按岗位授权。', hitl: '工序变更须工艺负责人签字。' },
        { name: '操作留痕（AuditTrail）', brief: '每次问答与引用的审计记录。', why: '对应失败代价「操作无留痕 → 无法追责」，把留痕建成一等对象。', source: '问答日志。', permission: '保密/审计角色可读。', hitl: '不可删除，保留期限按保密规定 [需确认]。' },
      ],
      properties: [
        { name: '发布状态', brief: 'draft / approved / obsolete。', why: '显式状态保证草稿不会被误当正式工艺。', source: '审批流程。', permission: '仅工艺负责人改。', hitl: 'approved 是对外引用的唯一状态。' },
      ],
      links: [
        { name: '问答 —记录→ 操作留痕', brief: '每次问答自动关联审计记录。', why: '让追责有据可查。', source: '系统日志。', permission: '只读。', hitl: '缺审计记录的问答视为无效。' },
      ],
      actions: [
        { name: '工艺问答（草稿）', brief: '基于受控工艺文件生成回答草稿。', why: '默认草稿态对应「不自动发布/下单」。', source: '工艺库。', permission: '只读。', hitl: '发布需人工审批。' },
      ],
    },
  ],
},
{
  industryId: 'newenergy',
  name: '新能源汽车制造',
  intro: '车规数据、产线不停机、写操作双人确认 —— 看质量场景如何把「只读+审批」建进本体。',
  constraints: ['车规数据', '产线不能停', '写操作双人确认', '零安全事故'],
  scenarios: [
    {
      faqId: 'newenergy-2678928466-S1-0', stage: 'S1', title: '缺陷根因检索与建议',
      question: '现在做 缺陷根因检索与建议 靠的是老师傅经验和人工翻找，这个痛点到底有多痛、值不值得做？',
      objects: [
        { name: '缺陷记录（Defect）', brief: '具体一次质量缺陷，含工位、批次与现象。', why: '把老师傅脑中的经验转成可检索的缺陷实例，才能量化「查多久」的基线。', source: 'MES / 质量系统。', permission: '质量条线可读。', hitl: '根因结论需工程师确认。' },
        { name: '失效模式（FailureMode）', brief: '可复用的根因知识类型。', why: '类型与实例分开：一类失效模式可对应多个缺陷实例。', source: 'FMEA 与历史案例。', permission: '全员可读（脱敏）。', hitl: '新模式入库需评审。' },
      ],
      properties: [
        { name: '车规标识', brief: '涉及车规数据的敏感标记。', why: '把车规数据约束落到属性，检索时可强制限定范围。', source: '物料/工艺主数据。', permission: '按授权访问。', hitl: '外发需合规审批。' },
      ],
      links: [
        { name: '缺陷 —归属→ 失效模式', brief: '缺陷实例关联到根因类型。', why: '让经验可沉淀、可统计，而不是每次重新判断。', source: '历史分析记录。', permission: '只读。', hitl: '关联错误需纠正留痕。' },
      ],
      actions: [
        { name: '根因检索建议', brief: '检索相似缺陷并给出可能根因草稿。', why: '只读建议，不触碰产线。', source: '质量库。', permission: '产线数据只读。', hitl: '不替代质量工程师判断。' },
      ],
    },
    {
      faqId: 'newenergy-789055939-S6-5', stage: 'S6', title: '工艺 / 标准作业指导问答',
      question: 'POC 测哪几个场景？缺陷根因检索与建议 和 工艺/标准作业指导问答 都要覆盖吗？',
      objects: [
        { name: '作业指导（SOP）', brief: '受控的标准作业指导书版本。', why: 'SOP 是受控对象，必须带版本；错误版本会直接导致质量事故。', source: '工艺文件库。', permission: '产线按岗位只读。', hitl: '变更须双人确认。' },
        { name: '工位（Station）', brief: '产线上的具体工位及其适用 SOP。', why: '把工位建成对象，才能回答「这个工位现在该用哪版 SOP」。', source: '产线主数据。', permission: '只读。', hitl: '工位变更需工艺审批。' },
      ],
      properties: [
        { name: '生效状态 / 版本', brief: '确保只返回当前有效版本。', why: '防止拿过期 SOP 指导生产。', source: '版本库。', permission: '只读。', hitl: '过期版本禁止引用。' },
      ],
      links: [
        { name: '工位 —适用→ SOP', brief: '工位与作业指导的关联。', why: '让问答能定位到具体工位，答案可执行。', source: '工艺配置。', permission: '只读。', hitl: '关联变更需复核。' },
      ],
      actions: [
        { name: 'SOP 问答', brief: '按工位返回当前有效的作业指导摘要。', why: '只读动作，产线不停机。', source: '工艺库。', permission: '严格只读。', hitl: '不自动改动任何工艺参数。' },
      ],
    },
    {
      faqId: 'newenergy-188019016-S1-0', stage: 'S1', title: '8D 报告辅助编写',
      question: '我们这个行业场景这么多，新能源汽车制造到底能不能用 AI 解决？先做哪个最能在核心业务周期见效？',
      objects: [
        { name: '8D 报告（Report8D）', brief: '质量问题的结构化分析报告草稿。', why: '报告是草稿对象，不是对外成品；对应「不替代质量体系审批」。', source: '历史 8D 与缺陷记录。', permission: '质量条线可写。', hitl: '对外提交需审批签字。' },
        { name: '纠正措施（Action）', brief: '报告中的 D5-D7 措施项。', why: '把措施建成动作对象，才能跟踪闭环状态。', source: '报告内容。', permission: '责任人更新状态。', hitl: '关闭需验证人确认。' },
      ],
      properties: [
        { name: '闭环状态', brief: 'open / verifying / closed。', why: '状态机让措施可追踪、可审计。', source: '质量流程。', permission: '按角色更新。', hitl: 'closed 需双人确认。' },
      ],
      links: [
        { name: '报告 —引用→ 缺陷记录', brief: '报告结论挂原始缺陷证据。', why: '让「根因判断」可回溯，避免拍脑袋。', source: '数据关联。', permission: '只读。', hitl: '无引用的结论标 [需确认]。' },
      ],
      actions: [
        { name: '生成 8D 草稿', brief: '基于缺陷记录生成 8D 报告草稿。', why: '业务语义明确且默认草稿。', source: '质量库 + 模型。', permission: '仅写草稿区。', hitl: '对外提交需质量审批。' },
      ],
    },
  ],
},
{
  industryId: 'biopharma',
  name: '生物医药与CRO',
  intro: 'GxP 数据完整性、受试者隐私、上报动作人工确认 —— 看医药场景如何把合规建进本体。',
  constraints: ['GxP 数据完整性', '受试者隐私', '审计追踪', '对外/上报动作人工确认'],
  scenarios: [
    {
      faqId: 'biopharma-1847002092-S6-5', stage: 'S6', title: '文献 / 方案 / 报告检索问答',
      question: 'POC 测哪几个场景？文献/方案/报告检索问答 和 医学写作草稿 都要覆盖吗？',
      objects: [
        { name: '文献（Literature）', brief: '可引用的医学文献实例，含来源与版本。', why: '文献与引用关系分开，才能满足 GxP 对来源可追溯的要求。', source: '文献库（脱敏）。', permission: '项目内授权可读。', hitl: '引用需精确到版本与页码。' },
        { name: '方案（Protocol）', brief: '受控的临床试验方案。', why: '方案是受控对象，版本变更需严格记录。', source: '试验管理系统。', permission: '按角色授权。', hitl: '版本变更须审批。' },
      ],
      properties: [
        { name: '审计追踪标识', brief: '所有访问与引用均留痕。', why: '对应「审计追踪」约束，让每次回答可回放。', source: '系统日志。', permission: '审计员可读。', hitl: '日志不可篡改。' },
      ],
      links: [
        { name: '回答 —引用→ 文献', brief: '每条结论挂文献出处。', why: '让医学结论可核查，避免幻觉。', source: '生成记录。', permission: '只读。', hitl: '无出处结论禁用。' },
      ],
      actions: [
        { name: '受控检索问答', brief: '按授权范围检索文献并生成带出处的回答草稿。', why: '只读且默认草稿。', source: '文献库。', permission: '严格授权。', hitl: '需医学人员复核。' },
      ],
    },
    {
      faqId: 'biopharma-1501793642-S3-2', stage: 'S3', title: 'PV 个例报告辅助编码（HITL）',
      question: 'PV 个例报告辅助编码（HITL） 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '个例报告（ICSR）', brief: '药物警戒个例报告，含脱敏后的事件描述。', why: '把受试者身份从对象中剥离，只保留脱敏字段，对应隐私约束。', source: 'PV 系统（脱敏）。', permission: 'PV 专员可见。', hitl: '不接触未脱敏身份信息。' },
        { name: '编码建议（Coding）', brief: 'MedDRA 等术语编码建议。', why: '编码是建议对象，不是最终上报内容。', source: '术语字典 + 模型。', permission: '只读建议。', hitl: '人工确认后才写入系统。' },
      ],
      properties: [
        { name: '确认状态', brief: 'suggested / confirmed / rejected。', why: '把 HITL 显式化为状态，防止自动上报。', source: 'PV 流程。', permission: '仅 PV 专员改。', hitl: 'confirmed 才可进入上报流程。' },
      ],
      links: [
        { name: '编码建议 —针对→ 个例报告', brief: '建议关联到具体脱敏报告。', why: '让复核有上下文。', source: '编码记录。', permission: '只读。', hitl: '错误编码需纠正留痕。' },
      ],
      actions: [
        { name: '辅助编码', brief: '给出术语编码建议草稿。', why: '对应「不自动提交监管报告」。', source: '术语字典。', permission: '只读。', hitl: '人工逐条确认。' },
      ],
    },
    {
      faqId: 'biopharma-1847002092-S6-5b', stage: 'S6', title: '医学写作草稿',
      question: 'POC 测哪几个场景？文献/方案/报告检索问答 和 医学写作草稿 都要覆盖吗？多久出结果？',
      objects: [
        { name: '写作草稿（Draft）', brief: 'CSR / 摘要等医学写作草稿。', why: '草稿对象明确「不替代医学判断」的边界。', source: '试验数据与文献。', permission: '医学写作组可见。', hitl: '对外/上报须人工签字。' },
        { name: '数据来源（SourceData）', brief: '草稿中每个数字的来源记录。', why: '对应 GxP 数据完整性，数字不能凭空出现。', source: '统计数据。', permission: '只读。', hitl: '无来源数字标 [需确认]。' },
      ],
      properties: [
        { name: '版本 / 审批状态', brief: '草稿版本与审批轨迹。', why: '让医学写作可追溯、可回滚。', source: '文档系统。', permission: '按角色。', hitl: 'approved 是提交前提。' },
      ],
      links: [
        { name: '草稿 —引用→ 数据来源', brief: '结论挂原始数据。', why: '防止数字与结论脱节。', source: '写作记录。', permission: '只读。', hitl: '引用需复核。' },
      ],
      actions: [
        { name: '生成写作草稿', brief: '基于数据与文献生成草稿。', why: '默认草稿态，不自动提交。', source: '受控数据。', permission: '仅草稿区。', hitl: '医学审校后签字。' },
      ],
    },
  ],
},
{
  industryId: 'discrete',
  name: '离散制造与工业装备',
  intro: 'OPC UA 只读、产线不停机、写操作双人确认 —— 看设备场景如何把「不碰 PLC」建进本体。',
  constraints: ['OPC UA 只读', '产线不停机', '写操作双人确认', '安全优先'],
  scenarios: [
    {
      faqId: 'discrete-513847270-S6-5', stage: 'S6', title: '维修知识 / 故障码检索',
      question: 'POC 测哪几个场景？维修知识/故障码检索 和 异常预警与根因建议 都要覆盖吗？',
      objects: [
        { name: '设备故障码（FaultCode）', brief: '设备上报的故障代码及其含义。', why: '把故障码建成对象类型，经验才能沉淀；实例可关联具体设备。', source: 'OPC UA 只读采集。', permission: '设备/维修只读。', hitl: '处置建议需工程师确认。' },
        { name: '维修案例（RepairCase）', brief: '历史维修经验实例。', why: '案例与故障码分开：一个是现象，一个是解法。', source: '维修工单。', permission: '维修条线可见。', hitl: '新案例入库需评审。' },
      ],
      properties: [
        { name: '读-only 标记', brief: '数据接入强制只读。', why: '对应「OPC UA 只读」，从属性层阻断写回设备的可能。', source: '采集配置。', permission: '不可由 Agent 修改。', hitl: '任何写请求直接拒绝。' },
      ],
      links: [
        { name: '故障码 —解法→ 维修案例', brief: '故障现象关联历史解法。', why: '让老师傅经验可复用、可统计。', source: '工单关联。', permission: '只读。', hitl: '不适用案例需标注。' },
      ],
      actions: [
        { name: '故障检索建议', brief: '检索故障码并给出维修建议草稿。', why: '只读动作，不触碰设备。', source: '维修库。', permission: '严格只读。', hitl: '不替代设备工程师判断。' },
      ],
    },
    {
      faqId: 'discrete-513847270-S6-5b', stage: 'S6', title: '异常预警与根因建议',
      question: 'POC 测哪几个场景？维修知识/故障码检索 和 异常预警与根因建议 都要覆盖吗？多久出结果？',
      objects: [
        { name: '异常事件（Anomaly）', brief: '产线运行中检测到的异常。', why: '异常是独立对象，才能跟踪「预警→处置→闭环」全过程。', source: 'OPC UA 只读采集。', permission: '产线只读。', hitl: '停机建议须人工执行。' },
        { name: '根因假设（Hypothesis）', brief: '待验证的原因判断。', why: '把假设建成对象，避免把猜测当结论。', source: '模型 + 规则。', permission: '只读建议。', hitl: '需工程师验证。' },
      ],
      properties: [
        { name: '置信度 / 验证状态', brief: '区分假设与已确认根因。', why: '防止低置信判断被当结论使用。', source: '分析记录。', permission: '只读。', hitl: '未验证不进入正式报告。' },
      ],
      links: [
        { name: '异常 —触发→ 根因假设', brief: '异常关联可能根因。', why: '让分析过程可追溯。', source: '推理记录。', permission: '只读。', hitl: '错误假设需纠正留痕。' },
      ],
      actions: [
        { name: '异常分析草稿', brief: '生成预警与根因分析草稿。', why: '对应「不自动下发停机/开机指令」。', source: '只读数据。', permission: '严格只读。', hitl: '动作执行由人完成。' },
      ],
    },
    {
      faqId: 'discrete-4168831326-S3-2', stage: 'S3', title: '备件需求预测',
      question: '备件需求预测 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '备件（SparePart）', brief: '设备备件主数据。', why: '备件是对象，需求预测是它的属性/派生结果，而非直接下单。', source: 'ERP 备件库。', permission: '采购/维修可读。', hitl: '下单须双人确认。' },
        { name: '需求预测（Forecast）', brief: '某备件的需求量预测草稿。', why: '预测是草稿对象，明确「不自动发布/下单」。', source: '历史消耗 + 模型。', permission: '只读建议。', hitl: '采购计划需人工审批。' },
      ],
      properties: [
        { name: '审批状态', brief: 'draft / approved。', why: '把 HITL 显式化。', source: '采购流程。', permission: '仅采购负责人改。', hitl: 'approved 才可生成采购单。' },
      ],
      links: [
        { name: '预测 —针对→ 备件', brief: '预测关联具体备件。', why: '让建议可执行、可核对。', source: '预测记录。', permission: '只读。', hitl: '异常预测需人工复核。' },
      ],
      actions: [
        { name: '生成需求预测草稿', brief: '输出备件需求预测。', why: '只读建议，不自动下单。', source: 'ERP + 模型。', permission: '严格只读。', hitl: '采购决策由人做。' },
      ],
    },
  ],
},
{
  industryId: 'retail',
  name: '零售与快消',
  intro: '会员 PII、广告法口径、内容发布审核 —— 看营销场景如何把「不自动发布」建进本体。',
  constraints: ['会员 PII', '广告法与价格口径', '促销规则时效', '内容发布审核'],
  scenarios: [
    {
      faqId: 'retail-4049870250-S6-5', stage: 'S6', title: '门店运营问答（活动 / 库存 / 价格）',
      question: 'POC 测哪几个场景？门店运营问答（活动/库存/价格） 和 营销文案草稿 都要覆盖吗？',
      objects: [
        { name: '门店（Store）', brief: '具体门店，含库存与活动状态。', why: '门店是对象，运营问答要定位到具体门店而非泛泛回答。', source: '门店主数据。', permission: '按区域授权。', hitl: '价格口径变更需审批。' },
        { name: '促销活动（Campaign）', brief: '有时效性的活动规则。', why: '把「促销规则时效」建成属性，避免引用过期活动。', source: '营销系统。', permission: '运营可读。', hitl: '过期活动自动失效。' },
      ],
      properties: [
        { name: '生效窗口', brief: 'effective_from / effective_to。', why: '时效是一等属性，不是文档里的一句话。', source: '活动配置。', permission: '只读。', hitl: '窗口外活动不返回。' },
      ],
      links: [
        { name: '活动 —适用→ 门店', brief: '活动与门店的适用范围。', why: '让运营问答精确到「这家店现在有什么活动」。', source: '营销配置。', permission: '只读。', hitl: '适用范围错误需纠正。' },
      ],
      actions: [
        { name: '门店运营问答', brief: '回答库存/价格/活动问题，带来源与时效。', why: '只读动作，不自动改价。', source: '运营系统。', permission: '严格只读。', hitl: '不自动发布对外内容。' },
      ],
    },
    {
      faqId: 'retail-4049870250-S6-5b', stage: 'S6', title: '营销文案草稿',
      question: 'POC 测哪几个场景？门店运营问答（活动/库存/价格） 和 营销文案草稿 都要覆盖吗？多久出结果？',
      objects: [
        { name: '营销文案（Copy）', brief: '对外内容草稿，含合规检查状态。', why: '草稿对象明确「不自动发布」，且带广告法检查属性。', source: '活动信息 + 模型。', permission: '市场部可见。', hitl: '法务/合规审核后发布。' },
        { name: '合规检查（ComplianceCheck）', brief: '文案与广告法/价格口径的核对记录。', why: '把审核建成对象，而不是口头把关。', source: '规则检查。', permission: '合规可读。', hitl: '未通过不得发布。' },
      ],
      properties: [
        { name: '广告法检查状态', brief: 'pass / fail / pending。', why: '把对外内容的硬约束显式化。', source: '规则引擎。', permission: '只读结果。', hitl: 'fail 禁止发布。' },
      ],
      links: [
        { name: '文案 —对应→ 活动', brief: '文案关联促销活动。', why: '保证内容与活动口径一致。', source: '生成记录。', permission: '只读。', hitl: '口径不一致需重写。' },
      ],
      actions: [
        { name: '生成文案草稿', brief: '生成带合规检查的营销文案草稿。', why: '默认草稿态。', source: '活动配置。', permission: '仅草稿区。', hitl: '对外发布须审核签字。' },
      ],
    },
    {
      faqId: 'retail-851869816-S3-2', stage: 'S3', title: '会员分层运营建议',
      question: '会员分层运营建议 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '会员分群（Segment）', brief: '基于脱敏特征的会员分群。', why: '分群对象只存脱敏特征，对应会员 PII 约束。', source: '会员系统（脱敏）。', permission: '数据/市场授权。', hitl: '不接触原始 PII。' },
        { name: '运营建议（Suggestion）', brief: '针对分群的运营动作建议草稿。', why: '建议是草稿，不自动触达会员。', source: '分群 + 规则。', permission: '只读。', hitl: '触达须审批。' },
      ],
      properties: [
        { name: 'PII 脱敏标记', brief: '确保分群不含可识别信息。', why: '把隐私约束落到数据属性。', source: '脱敏流程。', permission: '不可关闭。', hitl: '含 PII 的分群禁止使用。' },
      ],
      links: [
        { name: '建议 —面向→ 分群', brief: '建议关联目标分群。', why: '让运营建议有明确对象。', source: '分析记录。', permission: '只读。', hitl: '错误分群需人工纠正。' },
      ],
      actions: [
        { name: '分层建议草稿', brief: '生成会员分层运营建议。', why: '不自动发券/触达。', source: '脱敏数据。', permission: '严格只读。', hitl: '触达由人审批执行。' },
      ],
    },
  ],
},
{
  industryId: 'energy',
  name: '电力与能源',
  intro: '生产控制大区与管理信息大区隔离、安全一票否决 —— 看电力场景如何把「不控设备」建进本体。',
  constraints: ['生产控制大区与管理信息大区隔离', '等保合规', '数据不出域', '安全一票否决'],
  scenarios: [
    {
      faqId: 'energy-796812143-S6-5', stage: 'S6', title: '安规 / 规程问答',
      question: 'POC 测哪几个场景？巡检图像缺陷识别 和 安规/规程问答 都要覆盖吗？',
      objects: [
        { name: '安规规程（Regulation）', brief: '受控的安全规程与操作票规范。', why: '安规是受控对象，版本错误会直接导致安全事故。', source: '规程库（管理信息大区）。', permission: '按岗位授权。', hitl: '引用需标注版本。' },
        { name: '操作票（WorkOrder）', brief: '倒闸/检修等操作票，只读引用。', why: '把操作票建成对象但只读，对应「不自动执行操作票」。', source: '生产管理系统。', permission: '调度/运维只读。', hitl: '执行由人按票操作。' },
      ],
      properties: [
        { name: '大区隔离标记', brief: '数据来源大区标识。', why: '把两区隔离落到属性，防止跨区数据混用。', source: '系统元数据。', permission: '只读。', hitl: '跨区引用需审批。' },
      ],
      links: [
        { name: '操作票 —依据→ 安规', brief: '操作票引用对应规程。', why: '让操作依据可追溯。', source: '票证记录。', permission: '只读。', hitl: '依据缺失的票禁止执行。' },
      ],
      actions: [
        { name: '安规问答', brief: '回答安规问题并给出带出处的草稿。', why: '只读且不出域。', source: '规程库。', permission: '严格按大区隔离。', hitl: '不替代调度指令。' },
      ],
    },
    {
      faqId: 'energy-41044571-S3-2', stage: 'S3', title: '工单与缺陷记录辅助',
      question: '工单与缺陷记录辅助 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '缺陷记录（Defect）', brief: '设备缺陷实例，含发现时间与位置。', why: '缺陷是对象，才能跟踪闭环状态。', source: '生产管理系统。', permission: '运维可读。', hitl: '消缺需验收签字。' },
        { name: '工单草稿（OrderDraft）', brief: '待人工确认的工单草稿。', why: '草稿对象明确不自动下发。', source: '缺陷 + 模板。', permission: '运维可见。', hitl: '下发须审批。' },
      ],
      properties: [
        { name: '审批状态', brief: 'draft / approved / done。', why: '状态机保障 HITL。', source: '工单流程。', permission: '按角色。', hitl: 'approved 才可下发。' },
      ],
      links: [
        { name: '工单草稿 —针对→ 缺陷', brief: '草稿关联缺陷。', why: '让处置有据可依。', source: '关联记录。', permission: '只读。', hitl: '无缺陷依据的工单禁用。' },
      ],
      actions: [
        { name: '生成工单草稿', brief: '基于缺陷生成工单草稿。', why: '不自动下发操作票。', source: '缺陷库。', permission: '严格只读源数据。', hitl: '执行由运维确认。' },
      ],
    },
    {
      faqId: 'energy-796812143-S6-5b', stage: 'S6', title: '异常处置预案推荐',
      question: 'POC 测哪几个场景？巡检图像缺陷识别 和 安规/规程问答 都要覆盖吗？多久出结果？',
      objects: [
        { name: '异常事件（Incident）', brief: '电网/设备运行异常实例。', why: '异常是对象，预案是可选动作，两者分开才能评估适配性。', source: '监控系统（只读）。', permission: '调度可读。', hitl: '处置由调度决策。' },
        { name: '处置预案（Plan）', brief: '标准应急处置流程草稿。', why: '预案是草稿对象，对应安全一票否决。', source: '预案库。', permission: '按岗位授权。', hitl: '启动预案需审批。' },
      ],
      properties: [
        { name: '安全等级', brief: '涉及一次/二次设备的风险等级。', why: '把安全一票否决落到属性，超阈值必须人工。', source: '设备台账。', permission: '只读。', hitl: '高风险强制 HITL。' },
      ],
      links: [
        { name: '异常 —匹配→ 预案', brief: '异常关联候选处置预案。', why: '让推荐有依据。', source: '规则库。', permission: '只读。', hitl: '不自动执行。' },
      ],
      actions: [
        { name: '预案推荐草稿', brief: '推荐处置预案草稿。', why: '不直接控制设备。', source: '预案库 + 规则。', permission: '严格只读。', hitl: '调度确认后执行。' },
      ],
    },
  ],
},
{
  industryId: 'healthcare',
  name: '医疗健康服务',
  intro: '患者隐私、责任边界、不替代医生决策 —— 看医疗场景如何把「只读或草稿」建进本体。',
  constraints: ['患者隐私', '责任边界', '可解释性', '不得替代医生决策'],
  scenarios: [
    {
      faqId: 'healthcare-547930432-S1-0', stage: 'S1', title: '临床指南 / 药品说明书问答',
      question: '这个项目到底谁在用、谁买单、谁审批？医务处长在这条决策链里算什么角色？',
      objects: [
        { name: '临床指南（Guideline）', brief: '受控的诊疗指南版本。', why: '指南是受控对象，版本与发布机构要明确，避免拿过期指南回答。', source: '指南库（脱敏）。', permission: '医务授权可读。', hitl: '引用需标注来源与版本。' },
        { name: '说明书（Label）', brief: '药品说明书实例。', why: '说明书与指南分开：一个是药品属性，一个是诊疗规范。', source: '药品数据库。', permission: '只读。', hitl: '用法用量不得自行推断。' },
      ],
      properties: [
        { name: '可解释性标记', brief: '回答必须附依据来源。', why: '对应「可解释性」约束，黑盒结论不可用于临床。', source: '检索记录。', permission: '只读。', hitl: '无依据回答拒答。' },
      ],
      links: [
        { name: '回答 —依据→ 指南/说明书', brief: '每条回答挂权威出处。', why: '让医疗建议可核查。', source: '生成记录。', permission: '只读。', hitl: '出处需医生复核。' },
      ],
      actions: [
        { name: '指南问答草稿', brief: '生成带出处的问答草稿。', why: '对应「不自动下诊断」。', source: '指南库。', permission: '严格只读。', hitl: '不替代医生决策。' },
      ],
    },
    {
      faqId: 'healthcare-547930432-S1-0b', stage: 'S1', title: '病历质控',
      question: '这个项目到底谁在用、谁买单、谁审批？医务处长在这条决策链里算什么角色？',
      objects: [
        { name: '病历（Record）', brief: '脱敏后的病历实例。', why: '原始身份信息从对象中剥离，只保留诊疗相关字段，对应隐私约束。', source: 'HIS/EMR（脱敏）。', permission: '质控/医务授权。', hitl: '不进模型与日志明文 [需确认]。' },
        { name: '质控问题（Issue）', brief: '病历完整性/合规性问题实例。', why: '问题建成对象，才能统计与闭环。', source: '质控规则。', permission: '质控可读。', hitl: '结论需人工确认。' },
      ],
      properties: [
        { name: '脱敏状态', brief: '确保无原始 PII。', why: '把隐私约束落到数据属性。', source: '脱敏流程。', permission: '不可关闭。', hitl: '含 PII 记录禁止入模型。' },
      ],
      links: [
        { name: '质控问题 —位于→ 病历', brief: '问题关联具体病历。', why: '让整改可定位。', source: '质控记录。', permission: '只读。', hitl: '整改需复核签字。' },
      ],
      actions: [
        { name: '病历质控草稿', brief: '输出质控问题草稿。', why: '不自动改病历。', source: '脱敏病历。', permission: '严格只读。', hitl: '医生确认后整改。' },
      ],
    },
    {
      faqId: 'healthcare-547930432-S3-2', stage: 'S3', title: '低置信兜底与患者教育内容边界',
      question: '置信度低或超时的时候系统怎么办？会不会给出不可靠的结果误导业务？',
      objects: [
        { name: '患者教育内容（Education）', brief: '面向患者可见的健康宣教草稿。', why: '患者可见内容风险最高，建成草稿对象并强制 HITL，对应「不生成对患者直接可见的自动结论」。', source: '指南 + 院内资料。', permission: '医务/护理授权。', hitl: '医师审核后发布。' },
        { name: '兜底事件（Fallback）', brief: '低置信/超时触发的降级事件。', why: '把兜底建成对象，才能统计「应拒答率」并在 POC 中验证。', source: '生成链路监控。', permission: '质量/审计可读。', hitl: '低置信一律转人工或拒答。' },
      ],
      properties: [
        { name: '置信度 / 降级标记', brief: '低于阈值即禁止面向患者输出。', why: '把兜底规则落到属性，而不是靠模型自觉。', source: '推理监控。', permission: '只读。', hitl: '低置信强制拒答。' },
      ],
      links: [
        { name: '教育内容 —触发→ 兜底事件', brief: '低置信内容关联降级事件。', why: '让风险可观测、可复盘。', source: '生成记录。', permission: '只读。', hitl: '兜底后转人工。' },
      ],
      actions: [
        { name: '生成教育草稿', brief: '生成患者宣教内容草稿。', why: '默认草稿态，不自动对患者可见。', source: '受控资料。', permission: '不出院。', hitl: '医师签字后发布。' },
      ],
    },
  ],
},
{
  industryId: 'government',
  name: '政务与公共服务',
  intro: '数据不出境、信创适配、公文口径权威、答复须人工复核 —— 看政务场景如何把「权威口径」建进本体。',
  constraints: ['数据不出境', '信创适配', '公文口径权威', '答复须人工复核'],
  scenarios: [
    {
      faqId: 'government-2378635025-S1-0', stage: 'S1', title: '政策 / 办事指南问答',
      question: '现在做 政策/办事指南问答 靠的是老师傅经验和人工翻找，这个痛点到底有多痛、值不值得做？',
      objects: [
        { name: '政策文件（Policy）', brief: '权威发布的政策原文与办事指南。', why: '政策是受控对象，必须有发文机关与生效窗口，避免口径错误引发舆情。', source: '政务知识库（境内）。', permission: '按授权公开。', hitl: '答复须人工复核。' },
        { name: '办事事项（Service）', brief: '可办理事项及所需材料。', why: '事项与政策分开：政策是依据，事项是服务。', source: '政务服务目录。', permission: '只读。', hitl: '材料清单变更需审批。' },
      ],
      properties: [
        { name: '生效窗口 / 发文机关', brief: '权威口径的时效与来源。', why: '把「公文口径权威」变成可校验属性。', source: '发文登记。', permission: '只读。', hitl: '过期政策不引用。' },
      ],
      links: [
        { name: '办事事项 —依据→ 政策文件', brief: '事项关联政策依据。', why: '让答复可追溯到权威出处。', source: '事项配置。', permission: '只读。', hitl: '无依据事项不发布。' },
      ],
      actions: [
        { name: '政策问答草稿', brief: '生成带出处的政策问答草稿。', why: '答复须人工复核，不自动对外。', source: '政务知识库。', permission: '不出境。', hitl: '人工审核后答复。' },
      ],
    },
    {
      faqId: 'government-1737798150-S6-5', stage: 'S6', title: '热线工单自动分拨',
      question: 'POC 测哪几个场景？政策/办事指南问答 和 热线工单自动分拨 都要覆盖吗？',
      objects: [
        { name: '热线工单（Ticket）', brief: '群众来电/来件工单。', why: '工单是对象，分拨建议是派生结果，不替代行政审批。', source: '热线系统。', permission: '按部门授权。', hitl: '不接触超授权个人数据。' },
        { name: '承办部门（Department）', brief: '可承接工单的部门。', why: '部门建成对象，才能做分拨规则与权限隔离。', source: '组织机构。', permission: '只读。', hitl: '分拨错误可人工改派。' },
      ],
      properties: [
        { name: '数据分级', brief: '工单含个人信息的敏感级别。', why: '对应「不接触超出授权的个人数据」。', source: '分级规则。', permission: '按级别授权。', hitl: '越权访问阻断并审计。' },
      ],
      links: [
        { name: '工单 —建议分拨→ 部门', brief: '分拨建议关联部门。', why: '让分拨有依据、可复核。', source: '规则 + 模型。', permission: '只读建议。', hitl: '最终分拨由人确认。' },
      ],
      actions: [
        { name: '分拨建议草稿', brief: '给出工单分拨建议。', why: '不替代行政审批。', source: '工单 + 目录。', permission: '境内、不出境。', hitl: '改派留痕。' },
      ],
    },
    {
      faqId: 'government-1828652972-S3-2', stage: 'S3', title: '公文 / 材料辅助起草',
      question: '公文/材料辅助起草 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '公文草稿（Draft）', brief: '待核稿的公文材料草稿。', why: '草稿对象明确不自动对外发布政策解读。', source: '材料库 + 模型。', permission: '起草人可见。', hitl: '核稿签发后发布。' },
        { name: '核稿记录（Review）', brief: '公文审核与签发留痕。', why: '把复核建成对象，对应「答复须人工复核」。', source: 'OA 流程。', permission: '按角色。', hitl: '未核稿不得发布。' },
      ],
      properties: [
        { name: '口径版本', brief: '依据的政策版本。', why: '保证公文口径权威且可追溯。', source: '政策库。', permission: '只读。', hitl: '过期口径禁用。' },
      ],
      links: [
        { name: '公文草稿 —依据→ 政策文件', brief: '草稿挂政策依据。', why: '让内容可核查。', source: '生成记录。', permission: '只读。', hitl: '无依据表述删除。' },
      ],
      actions: [
        { name: '起草公文草稿', brief: '生成公文材料草稿。', why: '默认草稿态。', source: '政策库。', permission: '境内不出境。', hitl: '核稿签发后发布。' },
      ],
    },
  ],
},
{
  industryId: 'logistics',
  name: '物流与供应链',
  intro: '多承运商系统隔离、时效 SLA、写操作双人确认 —— 看物流场景如何把「不自动放行/结算」建进本体。',
  constraints: ['多承运商系统隔离', '时效 SLA', '写操作双人确认', '成本可算'],
  scenarios: [
    {
      faqId: 'logistics-2731242476-S6-5', stage: 'S6', title: '单证抽取与合规审核',
      question: 'POC 测哪几个场景？单证抽取与合规审核 和 异常件根因问答 都要覆盖吗？',
      objects: [
        { name: '运单（Waybill）', brief: '承运商运单实例。', why: '运单是对象，承运商系统隔离要求不同来源运单权限不同。', source: '多承运商系统（隔离）。', permission: '按承运商授权。', hitl: '不自动改运单。' },
        { name: '单证（Document）', brief: '报关/装箱等单证实例。', why: '单证与运单分开：一个是履约凭证，一个是合规凭证。', source: '关务系统。', permission: '关务授权。', hitl: '不自动放行。' },
      ],
      properties: [
        { name: '承运商标识 / 隔离域', brief: '数据来自哪个承运商域。', why: '把「系统隔离」落到属性，防串用。', source: '接入配置。', permission: '不可跨域。', hitl: '跨域访问阻断并审计。' },
      ],
      links: [
        { name: '单证 —依附→ 运单', brief: '单证关联运单。', why: '让审核有完整上下文。', source: '单证记录。', permission: '只读。', hitl: '不一致单证转人工。' },
      ],
      actions: [
        { name: '单证抽取审核草稿', brief: '抽取单证字段并给出合规检查草稿。', why: '不自动放行/结算。', source: '关务系统。', permission: '严格只读。', hitl: '放行须双人确认。' },
      ],
    },
    {
      faqId: 'logistics-2731242476-S6-5b', stage: 'S6', title: '异常件根因问答',
      question: 'POC 测哪几个场景？单证抽取与合规审核 和 异常件根因问答 都要覆盖吗？多久出结果？',
      objects: [
        { name: '异常件（Exception）', brief: '延误/破损/错分等异常实例。', why: '异常是对象，才能跟踪根因与 SLA 影响。', source: '运营系统。', permission: '按区域授权。', hitl: '根因结论需运营确认。' },
        { name: 'SLA 指标（SLA）', brief: '时效承诺与达成记录。', why: '把 SLA 建成对象，便于量化「成本可算」与时效。', source: '合同与运营数据。', permission: '只读。', hitl: 'SLA 变更需审批。' },
      ],
      properties: [
        { name: '时效状态', brief: '是否超时及责任方。', why: '把 SLA 约束落到字段。', source: '节点记录。', permission: '只读。', hitl: '超时归因需人工确认。' },
      ],
      links: [
        { name: '异常件 —影响→ SLA', brief: '异常关联受影响的时效指标。', why: '让损失可量化。', source: '运营记录。', permission: '只读。', hitl: '归因错误需纠正。' },
      ],
      actions: [
        { name: '异常根因草稿', brief: '分析异常并给出根因草稿。', why: '不替代关务与调度决策。', source: '运营系统。', permission: '严格只读。', hitl: '处置由人执行。' },
      ],
    },
    {
      faqId: 'logistics-361077896-S3-2', stage: 'S3', title: '运力调度建议',
      question: '运力调度建议 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '运力资源（Capacity）', brief: '车辆/班次等可调度资源。', why: '资源是对象，调度建议是派生草稿。', source: '运输管理系统。', permission: '调度授权。', hitl: '不自动修改运单。' },
        { name: '调度建议（Suggestion）', brief: '运力匹配建议草稿。', why: '草稿对象明确不自动下发。', source: '资源 + 需求。', permission: '只读。', hitl: '调度确认后执行。' },
      ],
      properties: [
        { name: '成本口径', brief: '建议关联的成本估算。', why: '对应「成本可算」，避免拍脑袋调度。', source: '计价规则。', permission: '只读。', hitl: '成本异常需人工复核。' },
      ],
      links: [
        { name: '建议 —资源→ 运力', brief: '建议关联具体运力。', why: '让建议可执行、可核对。', source: '匹配记录。', permission: '只读。', hitl: '冲突建议转人工。' },
      ],
      actions: [
        { name: '运力调度草稿', brief: '生成运力匹配建议。', why: '不自动放行/结算。', source: 'TMS。', permission: '严格只读。', hitl: '双人确认后下发。' },
      ],
    },
  ],
},
{
  industryId: 'higher-education',
  name: '高等教育',
  intro: '敏感数据不出校、高影响决策必须 HITL —— 看校园场景如何把「不自动录取/评奖/处分」建进本体。',
  constraints: ['敏感数据不得越权访问、不得出校、不得进入模型与日志明文', '招生/评奖/处分等高影响决策必须 HITL', '数据分级与授权口径', '校内私有化/等保/信创要求'],
  scenarios: [
    {
      faqId: 'higher-education-3366442533-S1-0', stage: 'S1', title: '校园知识与办事服务问答',
      question: '都说要合规/安全，敏感数据不得越权访问、不得出校、不得进入模型与日志明文 这条红线在我们决策里是不是一票否决？',
      objects: [
        { name: '校园知识（CampusKnowledge）', brief: '校内制度与办事指南。', why: '知识是受控对象，按角色授权，避免敏感数据越权。', source: '校内知识库（私有化）。', permission: '按角色授权、不出校。', hitl: '政策答复需复核。' },
        { name: '办事事项（Service）', brief: '师生可办理事项与材料清单。', why: '事项与制度分开，便于精准答复。', source: '办事大厅目录。', permission: '只读。', hitl: '口径变更需审批。' },
      ],
      properties: [
        { name: '数据分级 / 授权口径', brief: '决定可见性与是否入模型。', why: '把「不出校/不进日志明文」落到属性。', source: '数据分级规则。', permission: '不可关闭。', hitl: '越权访问阻断并审计。' },
      ],
      links: [
        { name: '办事事项 —依据→ 校园知识', brief: '事项关联制度依据。', why: '让答复可追溯。', source: '事项配置。', permission: '只读。', hitl: '无依据答复禁用。' },
      ],
      actions: [
        { name: '校园问答草稿', brief: '生成带依据的办事问答草稿。', why: '不自动对外发布。', source: '校内知识库。', permission: '私有化不出校。', hitl: '人工复核后答复。' },
      ],
    },
    {
      faqId: 'higher-education-3589160331-S6-5', stage: 'S6', title: '学情预警与学业帮扶草稿',
      question: 'POC 测哪几个场景？校园知识与办事服务问答 和 学情预警与学业帮扶草稿 都要覆盖吗？',
      objects: [
        { name: '学情记录（Record）', brief: '脱敏后的学业表现记录。', why: '原始身份信息剥离，只保留学业特征，避免 PII 入日志。', source: '教务系统（脱敏）。', permission: '辅导员/教务授权。', hitl: '不做心理诊断。' },
        { name: '帮扶建议（Suggestion）', brief: '针对预警的帮扶草稿。', why: '建议是草稿，不自动评奖/处分。', source: '学情 + 规则。', permission: '只读。', hitl: '高影响决策必须 HITL。' },
      ],
      properties: [
        { name: '高影响标记', brief: '涉及录取/评奖/处分则强制人工。', why: '把 HITL 约束落到属性。', source: '事项分类。', permission: '只读。', hitl: '命中即转人工。' },
      ],
      links: [
        { name: '帮扶建议 —针对→ 学情记录', brief: '建议关联脱敏学情。', why: '让帮扶有针对性且可追溯。', source: '分析记录。', permission: '只读。', hitl: '错误归因需纠正。' },
      ],
      actions: [
        { name: '学情预警草稿', brief: '生成预警与帮扶建议草稿。', why: '不替代教师评分。', source: '脱敏教务数据。', permission: '私有化。', hitl: '教师确认后干预。' },
      ],
    },
    {
      faqId: 'higher-education-3366442533-S1-0b', stage: 'S1', title: '图书馆 / 科研文献检索与合规引用',
      question: '都说要合规/安全，敏感数据不得越权访问、不得出校、不得进入模型与日志明文 这条红线在我们决策里是不是一票否决？',
      objects: [
        { name: '文献资源（Literature）', brief: '图书馆/科研文献实例。', why: '文献与引用关系分开，满足学术诚信与版权要求。', source: '图书馆系统。', permission: '校内授权。', hitl: '引用需注明出处。' },
        { name: '引用记录（Citation）', brief: '回答中引用的文献条目。', why: '把合规引用建成对象，防止学术诚信误用。', source: '生成记录。', permission: '只读。', hitl: '无引用结论禁用。' },
      ],
      properties: [
        { name: '版权 / 授权标记', brief: '文献使用权限。', why: '把授权口径落到属性。', source: '版权登记。', permission: '不可越权。', hitl: '超授权文献不返回。' },
      ],
      links: [
        { name: '回答 —引用→ 文献资源', brief: '回答挂文献出处。', why: '让引用可核查。', source: '检索记录。', permission: '只读。', hitl: '引用格式需规范。' },
      ],
      actions: [
        { name: '合规文献问答', brief: '生成带规范引用的问答草稿。', why: '不替代教师判断。', source: '图书馆系统。', permission: '校内授权。', hitl: '人工复核引用。' },
      ],
    },
  ],
},
{
  industryId: 'hospital',
  name: '医院',
  intro: '患者数据不出院、辅助决策不替代医师、强制 HITL —— 看医院场景如何把「只读或草稿」建进本体。',
  constraints: ['患者健康医疗数据不出院，原始 PII/PHI 不进模型与日志明文', '辅助决策不得替代医师诊断，所有输出强制 HITL', '等保2.0三级与电子病历分级评价，审计留痕、模型版本可回滚', '数据接入须经伦理审查与数据授权'],
  scenarios: [
    {
      faqId: 'hospital-2626341896-S2x', stage: 'S2', title: '病历质控与病案首页编码辅助',
      question: '你说要量化目标，病历质控与病案首页编码辅助 现在平均多久、想降到多久？这个数怎么测才可信？',
      objects: [
        { name: '病历（EMR）', brief: '脱敏后的电子病历实例。', why: '原始 PII/PHI 从对象剥离，只保留诊疗字段。', source: 'HIS/EMR（脱敏）。', permission: '按科室最小权限。', hitl: '不进模型与日志明文。' },
        { name: '编码建议（Coding）', brief: '病案首页编码建议草稿。', why: '建议是草稿，不自动写入病案。', source: '编码规则 + 模型。', permission: '只读建议。', hitl: '编码员确认后生效。' },
      ],
      properties: [
        { name: '伦理授权标记', brief: '数据接入是否经伦理审查。', why: '把「伦理审查与数据授权」落到属性。', source: '伦理批件。', permission: '不可绕过。', hitl: '无授权数据禁用。' },
      ],
      links: [
        { name: '编码建议 —针对→ 病历', brief: '建议关联脱敏病历。', why: '让复核有上下文。', source: '编码记录。', permission: '只读。', hitl: '错误编码需纠正留痕。' },
      ],
      actions: [
        { name: '病历质控草稿', brief: '输出质控与编码建议草稿。', why: '不替代医师签字。', source: '脱敏病历。', permission: '不出院。', hitl: '医师/编码员确认。' },
      ],
    },
    {
      faqId: 'hospital-3703763065-S6-5', stage: 'S6', title: '临床辅助决策支持',
      question: 'POC 测哪几个场景？病历质控与病案首页编码辅助 和 临床辅助决策支持（用药相互作用与诊疗指南检索） 都要覆盖吗？',
      objects: [
        { name: '用药记录（Medication）', brief: '脱敏后的用药实例。', why: '用药是对象，相互作用检查是派生建议。', source: 'HIS（脱敏）。', permission: '药房/医师授权。', hitl: '不自动下处方。' },
        { name: '诊疗指南（Guideline）', brief: '受控的临床指南版本。', why: '指南受控且带版本，避免过期建议。', source: '指南库。', permission: '只读。', hitl: '引用需标注版本。' },
      ],
      properties: [
        { name: '强制 HITL 标记', brief: '所有输出必须人工复核。', why: '对应「不替代医师决策」。', source: '流程规则。', permission: '不可关闭。', hitl: '未复核结论禁用。' },
      ],
      links: [
        { name: '用药记录 —检查→ 相互作用', brief: '用药关联相互作用提示。', why: '让用药安全检查可追溯。', source: '规则库。', permission: '只读。', hitl: '高风险提示转药师。' },
      ],
      actions: [
        { name: '辅助决策草稿', brief: '生成用药/指南检索草稿。', why: '不做全自动处方。', source: '脱敏数据 + 指南。', permission: '不出院。', hitl: '医师复核签字。' },
      ],
    },
    {
      faqId: 'hospital-1900007165-S3-2', stage: 'S3', title: '医学影像与报告结构化辅助',
      question: '医学影像与报告结构化辅助 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '影像报告（Report）', brief: '结构化后的影像报告草稿。', why: '草稿对象明确不自动生成对患者可见结论。', source: 'PACS/RIS（脱敏）。', permission: '影像科授权。', hitl: '医师审核后发布。' },
        { name: '结构化字段（Field）', brief: '报告中的结构化条目。', why: '字段可追溯来源影像，避免幻觉。', source: '影像 + 模型。', permission: '只读。', hitl: '无依据字段标 [需确认]。' },
      ],
      properties: [
        { name: '模型版本 / 回滚点', brief: '生成所用模型版本。', why: '对应「模型版本可回滚」。', source: '模型管理。', permission: '只读。', hitl: '版本变更需审批。' },
      ],
      links: [
        { name: '报告 —来源→ 影像', brief: '报告字段挂原始影像。', why: '让结论可核查。', source: '结构化记录。', permission: '只读。', hitl: '无来源字段禁用。' },
      ],
      actions: [
        { name: '报告结构化草稿', brief: '生成结构化报告草稿。', why: '不自动发布。', source: 'PACS（脱敏）。', permission: '不出院。', hitl: '医师签字后发布。' },
      ],
    },
  ],
},
{
  industryId: 'infrastructure-construction',
  name: '基建工程',
  intro: '安全一票否决、工程责任不可转移 —— 看基建场景如何把「不签发、不报送」建进本体。',
  constraints: ['安全生产一票否决，AI 不自动签发施工指令/验收结论/对外报送', '工程数据分散、口径不一', '现场网络与数据权限复杂，涉关键基础设施信息须授权脱敏审计', '工程责任不可转移，AI 只提供检索/引用/预警/草稿'],
  scenarios: [
    {
      faqId: 'infrastructure-construction-2720302255-S4-3', stage: 'S4', title: '进度偏差归因与赶工建议',
      question: '图纸/单证/扫描件里的表格文字怎么解析？进度偏差归因与赶工建议 场景解析错了怎么办？',
      objects: [
        { name: '进度节点（Milestone）', brief: '工程计划中的关键节点。', why: '节点是对象，偏差归因是派生判断，避免把猜测当事实。', source: '进度计划系统。', permission: '项目方授权。', hitl: '赶工建议需项目经理确认。' },
        { name: '偏差记录（Deviation）', brief: '实际与计划的偏差实例。', why: '偏差建成对象才能跟踪归因与整改。', source: '现场日报/进度系统。', permission: '按角色。', hitl: '归因需人工复核。' },
      ],
      properties: [
        { name: '数据口径', brief: '来源系统与统计口径。', why: '对应「数据分散、口径不一」，先统一口径再分析。', source: 'BIM/进度/质检系统。', permission: '只读。', hitl: '口径不明标 [需确认]。' },
      ],
      links: [
        { name: '偏差 —关联→ 进度节点', brief: '偏差挂具体节点。', why: '让赶工建议有落点。', source: '进度记录。', permission: '只读。', hitl: '错误关联需纠正。' },
      ],
      actions: [
        { name: '赶工建议草稿', brief: '生成偏差归因与赶工草稿。', why: '不签发施工指令。', source: '进度数据。', permission: '授权脱敏。', hitl: '项目经理确认。' },
      ],
    },
    {
      faqId: 'infrastructure-construction-2399898164-S1-0', stage: 'S1', title: '质量缺陷归集、整改闭环与复核留痕',
      question: '我们 基建工程 的 质量缺陷归集、整改闭环与复核留痕 场景，现在数据散在哪些系统？',
      objects: [
        { name: '质量缺陷（Defect）', brief: '具体质量问题实例。', why: '缺陷是对象，整改与复核围绕它形成闭环。', source: '质检/监理系统。', permission: '项目方授权。', hitl: '验收结论由监理签字。' },
        { name: '整改记录（Rectification）', brief: '缺陷整改过程与证据。', why: '把复核留痕建成对象，对应「责任不可转移」。', source: '整改台账。', permission: '按角色。', hitl: '复核留痕不可删。' },
      ],
      properties: [
        { name: '闭环状态', brief: 'open / fixing / verified。', why: '状态机让整改可追踪。', source: '质检流程。', permission: '按角色更新。', hitl: 'verified 需监理签字。' },
      ],
      links: [
        { name: '整改 —针对→ 缺陷', brief: '整改关联缺陷。', why: '让闭环有据可查。', source: '台账记录。', permission: '只读。', hitl: '无证据不闭环。' },
      ],
      actions: [
        { name: '缺陷归集草稿', brief: '归集缺陷并给出整改建议草稿。', why: '不自动验收。', source: '质检数据。', permission: '授权脱敏。', hitl: '监理签字验收。' },
      ],
    },
    {
      faqId: 'infrastructure-construction-2399898164-S3-2', stage: 'S3', title: '安全风险识别与班前交底辅助',
      question: '安全风险识别、班前交底与隐患排查辅助 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '安全隐患（Hazard）', brief: '现场识别的安全风险实例。', why: '隐患是对象，对应「安全一票否决」。', source: '巡查/视频/纸质记录。', permission: '安全条线授权。', hitl: '不自动放行风险作业。' },
        { name: '班前交底（Briefing）', brief: '班组安全交底草稿。', why: '草稿对象明确不替代签字。', source: '隐患 + 规程。', permission: '班组可见。', hitl: '交底需负责人签字。' },
      ],
      properties: [
        { name: '风险等级', brief: '高/中/低，高风险强制人工。', why: '把一票否决落到属性。', source: '风险评估。', permission: '只读。', hitl: '高风险作业须人工审批。' },
      ],
      links: [
        { name: '交底 —依据→ 隐患', brief: '交底关联现场隐患。', why: '让交底有针对性。', source: '巡查记录。', permission: '只读。', hitl: '无依据交底禁用。' },
      ],
      actions: [
        { name: '隐患识别草稿', brief: '识别隐患并生成交底草稿。', why: '不自动签发施工指令。', source: '现场数据。', permission: '授权脱敏。', hitl: '安全负责人审批。' },
      ],
    },
  ],
},
{
  industryId: 'real-estate',
  name: '房地产开发经营',
  intro: '政策口径带生效窗口、客户 PII 不出域、网签/资金动作必须 HITL —— 看地产场景如何把合规建进本体。',
  constraints: ['政策/价格口径必须带权威来源与生效窗口', '客户 PII 与合同资金流水不出域', '网签/签约/资金划转只读或草稿，禁止自动对外提交', '结论可解释、可追溯、可回滚'],
  scenarios: [
    {
      faqId: 'real-estate-1763152353-S1-0', stage: 'S1', title: '政策与项目知识问答（限购限贷 / 预售资金监管 / 网签备案）',
      question: '现在做 政策与项目知识问答（限购限贷、预售资金监管、网签备案流程） 靠的是老师傅经验和人工翻找，这个痛点到底有多痛、值不值得做？',
      objects: [
        { name: '政策口径（Policy）', brief: '带权威来源与生效窗口的政策条目。', why: '把「口径必须带生效窗口」建成属性，避免拿过期限购政策误导客户。', source: '政策库（权威发布）。', permission: '按授权公开。', hitl: '答复须核对生效窗口。' },
        { name: '项目（Project）', brief: '具体楼盘项目及其备案状态。', why: '项目是对象，政策是跨项目的依据，两者分开才能按项目套用政策。', source: '项目台账。', permission: '按区域授权。', hitl: '价格承诺需审批。' },
      ],
      properties: [
        { name: '生效窗口', brief: 'effective_from / effective_to。', why: '时效是一等属性，过期口径不得引用。', source: '发文登记。', permission: '只读。', hitl: '窗口外口径禁用。' },
      ],
      links: [
        { name: '项目 —适用→ 政策口径', brief: '项目关联当前适用的政策。', why: '让答复精确到「这个项目此刻适用什么政策」。', source: '政策匹配记录。', permission: '只读。', hitl: '错配口径需纠正。' },
      ],
      actions: [
        { name: '政策问答草稿', brief: '生成带来源与生效窗口的政策问答草稿。', why: '不自动对外发布投资建议。', source: '政策库。', permission: '不出域。', hitl: '人工复核后答复。' },
      ],
    },
    {
      faqId: 'real-estate-1874822290-S1-0', stage: 'S1', title: '投研与拿地决策辅助（地块 / 竞品 / 价格口径统一）',
      question: '我们 房地产开发经营 的 投研与拿地决策辅助（地块、竞品、价格口径统一） 场景，现在数据散在哪些系统？',
      objects: [
        { name: '地块（Parcel）', brief: '待研判地块实例。', why: '地块是对象，竞品与价格是关联数据，分开才能统一口径。', source: '土地/市场数据。', permission: '投研授权。', hitl: '不承诺收益。' },
        { name: '价格口径（PriceBasis）', brief: '价格数据的统计口径与时点。', why: '把「价格口径统一」建成对象，避免不同来源价格混用。', source: '市场/备案数据。', permission: '只读。', hitl: '口径不明标 [需确认]。' },
      ],
      properties: [
        { name: '口径时点', brief: '价格数据的采集时点。', why: '让投研结论可追溯、可回滚。', source: '数据记录。', permission: '只读。', hitl: '过期价格需提示。' },
      ],
      links: [
        { name: '投研结论 —依据→ 价格口径', brief: '结论挂价格口径。', why: '让判断可解释、可复核。', source: '分析记录。', permission: '只读。', hitl: '无依据结论标 [需确认]。' },
      ],
      actions: [
        { name: '投研分析草稿', brief: '生成拿地研判草稿。', why: '不替代投决会决策。', source: '市场数据。', permission: '授权访问。', hitl: '投决会终审。' },
      ],
    },
    {
      faqId: 'real-estate-1874822290-S3-2', stage: 'S3', title: '合同与合规文档审查（条款一致性 / 风险点 / 监管红线）',
      question: '合同与合规文档审查（条款一致性、风险点、监管红线） 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？',
      objects: [
        { name: '合同（Contract）', brief: '购房/工程合同实例。', why: '合同含客户 PII 与资金信息，必须脱敏且不出域。', source: '合同系统（脱敏）。', permission: '法务/合规授权。', hitl: '不自动签约。' },
        { name: '风险点（Risk）', brief: '审查发现的条款风险实例。', why: '风险建成对象，才能跟踪整改与人工复核。', source: '审查规则 + 模型。', permission: '只读建议。', hitl: '法务终审。' },
      ],
      properties: [
        { name: '脱敏 / 不出域标记', brief: '确保合同数据不进模型与日志明文。', why: '把 PII 约束落到属性。', source: '脱敏流程。', permission: '不可关闭。', hitl: '含 PII 合同禁止入模。' },
      ],
      links: [
        { name: '风险点 —位于→ 合同', brief: '风险关联具体合同条款。', why: '让法务复核有落点。', source: '审查记录。', permission: '只读。', hitl: '未复核风险不关闭。' },
      ],
      actions: [
        { name: '合同审查草稿', brief: '生成条款一致性与风险审查草稿。', why: '不自动对外提交。', source: '脱敏合同。', permission: '不出域。', hitl: '法务/合规终审。' },
      ],
    },
  ],
},
];

export const GROUP_META = [
  { key: 'objects', label: '对象类型', desc: '业务里有哪些“东西”', tone: 'brand' },
  { key: 'properties', label: '属性', desc: '这些东西有什么状态/约束', tone: 'cyan' },
  { key: 'links', label: '链接类型', desc: '它们彼此是什么关系', tone: 'amber' },
  { key: 'actions', label: '动作类型', desc: '人和系统能对它们做什么', tone: 'green' },
];

export const DETAIL_FIELDS = [
  { key: 'why', label: '为什么这样建' },
  { key: 'source', label: '数据源' },
  { key: 'permission', label: '权限边界' },
  { key: 'hitl', label: 'HITL 与审计' },
];
