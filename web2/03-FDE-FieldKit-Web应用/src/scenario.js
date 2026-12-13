export const SCENARIO_SCHEMA = 'fieldkit-scenario/v1';

export function createBlankScenario() {
  return {
    schemaVersion: SCENARIO_SCHEMA,
    industry: {
      id: `custom-${Date.now().toString(36)}`,
      code: 'CUSTOM',
      name: '',
      title: '',
      modeShort: '',
      constraints: [],
      scenarios: [],
      baseline: '[需确认]',
      failure: '',
      nonGoals: [],
      stakeholders: '',
      faqs: [{ id: `faq-${Date.now().toString(36)}`, stage: 'S1', role: '', question: '', answerPoints: [''] }],
    },
  };
}

export function validateScenarioPack(pack) {
  const errors = [];
  const industry = pack?.industry;
  if (pack?.schemaVersion !== SCENARIO_SCHEMA) errors.push('案例包 schemaVersion 不受支持');
  if (!industry?.name?.trim()) errors.push('行业名称不能为空');
  if (!industry?.modeShort?.trim()) errors.push('落地模式不能为空');
  if (!industry?.constraints?.length) errors.push('至少定义一条硬约束');
  if (!industry?.scenarios?.length) errors.push('至少定义一个价值场景');
  if (!industry?.stakeholders?.trim()) errors.push('请定义使用、买单、审批等决策链角色');
  if (!industry?.faqs?.length) errors.push('至少定义一个演练问题');
  industry?.faqs?.forEach((faq, index) => {
    if (!faq.role?.trim()) errors.push(`问题 ${index + 1} 缺少干系人角色`);
    if (!faq.question?.trim()) errors.push(`问题 ${index + 1} 缺少问题内容`);
    if (!faq.answerPoints?.some(point => point.trim())) errors.push(`问题 ${index + 1} 缺少答案要点`);
  });
  return errors;
}

export function nextFollowUp(evaluation) {
  if (!evaluation.hasEvidence) return '你提到了方向，但现状基线、目标值和测量口径分别是什么？哪些数字仍需确认？';
  if (!evaluation.dimensions.risk) return '如果模型答错或越权，谁负责复核？哪条红线会让项目直接停止？';
  if (!evaluation.dimensions.action) return '下一步具体由谁，在什么时间，用什么产出推进？';
  if (evaluation.covered.some(item => !item)) return '你的回答还有要点未覆盖，请补充最关键的缺失判断及其依据。';
  return '如果业务方不接受这个方案，你会如何用证据回应异议，而不是重复话术？';
}
