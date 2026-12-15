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

export const ONTOLOGY_EXAMPLES = {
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
};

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
