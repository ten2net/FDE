export function createProject(industry, stages) {
  return {
    schemaVersion: 1,
    industryId: industry.id,
    name: `${industry.name} AI 落地实战`,
    client: '',
    objective: `围绕「${industry.scenarios[0]}」验证业务价值，具体目标待客户确认。`,
    baseline: industry.baseline,
    target: '',
    stakeholders: industry.depts.slice(0, 3).flatMap(dept =>
      dept.roles.slice(0, 1).map(role => `${role.name}：${role.focus}`)
    ).join('\n'),
    facts: `行业教学约束：${industry.constraints.join('；')}\n以上仅为访谈起点，不代表客户已确认事实。`,
    assumptions: '客户优先级、数据可用性、现状基线、目标值、验收人与上线窗口均待确认。',
    nextStep: '安排发现访谈，确认业务 Owner、合规 Owner、现状基线与 POC 验收口径。',
    checklist: Object.fromEntries(stages.map(([id]) => [id, false])),
    updatedAt: Date.now(),
  };
}

export function projectCompleteness(project) {
  const fields = ['client', 'objective', 'baseline', 'target', 'stakeholders', 'facts', 'assumptions', 'nextStep'];
  const filled = fields.filter(field => project[field]?.trim()).length;
  const stages = Object.values(project.checklist || {});
  const done = stages.filter(Boolean).length;
  return Math.round(((filled / fields.length) * 0.6 + (stages.length ? done / stages.length : 0) * 0.4) * 100);
}

export function projectToMarkdown(project, industry, stages) {
  const lines = [
    `# ${project.name}`,
    '',
    `> 导出时间：${new Date().toLocaleString('zh-CN')}。本文为 FDE 项目草稿，对外结论与现场指标须人工复核。`,
    '',
    `- 行业：${industry?.name || project.industryId}`,
    `- 客户/组织：${project.client || '[需确认]'}`,
    `- 简报完整度：${projectCompleteness(project)}%`,
    '',
    '## 业务目标',
    project.objective || '[需确认]',
    '',
    '## 现状基线',
    project.baseline || '[需确认]',
    '',
    '## 目标结果',
    project.target || '[需确认：使用 X→Y，注明测量口径、样本与验收人]',
    '',
    '## 干系人与关注点',
    project.stakeholders || '[需确认]',
    '',
    '## 已记录事实',
    project.facts || '[需确认]',
    '',
    '## 待确认假设',
    project.assumptions || '[需确认]',
    '',
    '## 九阶段交付检查',
    ...stages.map(([id, label]) => `- [${project.checklist?.[id] ? 'x' : ' '}] ${id} ${label}`),
    '',
    '## 下一步',
    project.nextStep || '[需确认]',
    '',
    '## 风险与非目标',
    ...(industry?.nonGoals || []).map(item => `- ${item}`),
    `- 失败代价：${industry?.failure || '[需确认]'}`,
  ];
  return lines.join('\n');
}

function normalized(text) {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

function pointCoverage(answer, point) {
  const a = normalized(answer);
  const p = normalized(point);
  if (!p) return false;
  if (a.includes(p)) return true;
  const clauses = point.split(/[：；，。、“”‘’（）()\/]+/)
    .map(normalized)
    .filter(clause => clause.length >= 4 && !/^(结论先行|判断依据|明确|给出|说明|强调|所有|双方|参考)$/.test(clause));
  if (clauses.some(clause => a.includes(clause))) return true;
  const grams = new Set();
  for (let i = 0; i < p.length - 1; i++) {
    const gram = p.slice(i, i + 2);
    if (!/^(的了和与或及在把按对为是有无不)$/.test(gram)) grams.add(gram);
  }
  if (!grams.size) return false;
  const hits = [...grams].filter(gram => a.includes(gram)).length;
  return hits / grams.size >= 0.55;
}

export function evaluatePractice(answer, answerPoints) {
  const covered = answerPoints.map(point => pointCoverage(answer, point));
  const coverage = covered.length ? covered.filter(Boolean).length / covered.length : 0;
  const hasStructure = /(首先|第一|其次|第二|最后|结论|建议)/.test(answer);
  const hasEvidence = /(\d|需确认|基线|口径|样本|验收)/i.test(answer);
  const hasRiskBoundary = /(红线|hitl|人工|合规|权限|复核|拒答|一票否决|审计|隐私|安全)/i.test(answer);
  const hasAction = /(建议|下一步|首先|行动|确认|验收|上线|灰度|回滚|先)/.test(answer);
  const dimensions = {
    business: Math.round(coverage * 100),
    evidence: hasEvidence ? 100 : 0,
    risk: hasRiskBoundary ? 100 : 0,
    action: hasAction ? 100 : 0,
  };
  return {
    score: Math.round(dimensions.business * 0.5 + dimensions.evidence * 0.2 + dimensions.risk * 0.15 + dimensions.action * 0.15),
    covered,
    dimensions,
    hasStructure,
    hasEvidence,
  };
}
