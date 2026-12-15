// 案例包 schema、结构校验与追问策略。
// schema/校验逻辑定义在 scenario-validation.mjs（前后端共用），此处重导出以保持前端 import 不变。
export { SCENARIO_SCHEMA, createBlankScenario, validateScenarioPack } from './scenario-validation.mjs';

export function nextFollowUp(evaluation) {
  if (!evaluation.hasEvidence) return '你提到了方向，但现状基线、目标值和测量口径分别是什么？哪些数字仍需确认？';
  if (!evaluation.dimensions.risk) return '如果模型答错或越权，谁负责复核？哪条红线会让项目直接停止？';
  if (!evaluation.dimensions.action) return '下一步具体由谁，在什么时间，用什么产出推进？';
  if (evaluation.covered.some(item => !item)) return '你的回答还有要点未覆盖，请补充最关键的缺失判断及其依据。';
  return '如果业务方不接受这个方案，你会如何用证据回应异议，而不是重复话术？';
}
