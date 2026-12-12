// FDE Agent 应答引擎
// 默认：基于每条 FAQ 内置的专家回答要点，生成结构化、可落地的应答话术（本地、离线、开箱即用）
// 预留：配置 VITE_AGENT_API_URL 后可切换为真实大模型 API（见 callRemote）

const STAGE_LABEL = {
  S1: '客户画像', S2: '需求拆解', S3: '方案生成', S4: '技术选型',
  S5: '落地实施', S6: 'POC与验收', S7: '交付上线', S8: 'ROI度量', S9: '推广扩量',
};

function buildLocalAnswer(faq, industry) {
  const pts = faq.answerPoints || [];
  const st = STAGE_LABEL[faq.stage] || '';
  const s1 = industry?.scenarios?.[0] || '核心场景';
  const c1 = industry?.constraints?.[0] || '合规红线';
  const lines = [];
  lines.push(`## 结论先行`);
  lines.push(`这是**${st}**阶段的高频追问。核心判断：先给结论与代价，再用数字和红线支撑，不绕弯。`);
  lines.push('');
  lines.push(`## 应答要点`);
  pts.forEach((p, i) => lines.push(`${i + 1}. ${p}`));
  lines.push('');
  lines.push(`## 落地话术`);
  lines.push(`> "我们建议优先围绕 **${s1}** 切入，把目标写成可量化的 X→Y，并且所有数字都标注 \`[需确认]\`，等现场确认后再锁标准。同时把 **${c1}** 作为一票否决条件，写进需求 Must-have 与验收红线。"`);
  lines.push('');
  lines.push(`## 提醒`);
  lines.push(`- 涉及对外的结论一律走 HITL 人工复核，Agent 输出只作内部草稿。`);
  lines.push(`- 未确认的量化指标不要外推；本回答为通用方法教学示例。`);
  return lines.join('\n');
}

async function callRemote(faq, industry, history, apiUrl) {
  // 真实 API 接入占位：按你的后端约定调整 payload / 鉴权
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: faq.question,
      stage: faq.stage,
      industry: industry?.name,
      context: { scenarios: industry?.scenarios, constraints: industry?.constraints, baseline: industry?.baseline },
      keyPoints: faq.answerPoints,
      history,
    }),
  });
  if (!res.ok) throw new Error('Agent API 请求失败');
  const data = await res.json();
  return data.answer || data.content || JSON.stringify(data);
}

export async function askAgent({ faq, industry, history = [] }) {
  const apiUrl = import.meta.env?.VITE_AGENT_API_URL;
  if (apiUrl) {
    try { return await callRemote(faq, industry, history, apiUrl); }
    catch (e) { return `## 说明\n远程 Agent 暂不可用（${e.message}），以下为本地专家知识应答：\n\n` + buildLocalAnswer(faq, industry); }
  }
  return buildLocalAnswer(faq, industry);
}

export function suggestedQuestions(industry) {
  return [
    `我们 ${industry.name} 先上哪个价值场景最见效？`,
    `${industry.constraints[0]} 这条红线怎么落到验收？`,
    `如何向 ${industry.depts?.[0]?.roles?.[0]?.[0] || '业务方'} 解释本体建模？`,
  ].filter(Boolean);
}

export { STAGE_LABEL };
