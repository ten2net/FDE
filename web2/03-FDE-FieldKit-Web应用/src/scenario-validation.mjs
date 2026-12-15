// 案例包 schema、空包构造与结构校验（前后端单一真源）。
// 无 JSX、纯 ESM：前端经 scenario.js 重导出使用，后端 server/index.mjs 直接 import。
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
