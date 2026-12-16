// FDE Agent 应答引擎
// 优先：命中预置的逐题手写话术（如证券投资 110 条，按 FAQ id 映射，非模板套槽）。
// 回退：严格按 fde-workflow 规范，把 FAQ 要点重排为可落地话术（本地、离线、开箱即用）。
// 预留：配置 VITE_AGENT_API_URL 后可切换为真实大模型 API（见 callRemote）。
//
// 输出合同（fde-workflow 增强型 FDE）：
//   输出级别标注 → 结论与代价 → 已确认事实/待确认假设 → 应答要点 →
//   落地话术（可直接说）→ 红线/HITL/兜底 → 下一步动作·Owner·证据 → 提醒

// 逐题手写话术表：key = FAQ id，value = 完整规范话术（Markdown）
// 自动加载 data/ 下全部 *-talktracks.json（证券 + 其余 9 个行业），合并为一张 id→话术 表。
// 未命中的问题走下方 buildLocalAnswer 规范回退。
const TALK_MODULES = import.meta.glob('./data/*-talktracks.json', { eager: true, import: 'default' });
const TALKTRACKS = Object.assign({}, ...Object.values(TALK_MODULES));

const STAGE_LABEL = {
  S1: '客户画像', S2: '需求拆解', S3: '方案生成', S4: '技术选型',
  S5: '落地实施', S6: 'POC与验收', S7: '交付上线', S8: 'ROI度量', S9: '推广扩量',
};

// 九阶段「结论与代价」判断骨架：先给判断与代价，再给理由（结论先行）
const VERDICT = {
  S1: {
    verdict: '先做判断——这个场景能不能用 AI 解决，取决于「高频、数据现成、风险可控、可量化」四条是否同时成立；缺一条就先不做。',
    cost: '代价：跳过客户画像直接上模型，等于在脏数据和模糊决策链上堆幻觉，后期返工成本远高于前期调研。',
    owner: '客户侧业务负责人 + 保密/合规接口人',
    evidence: '决策链五类角色清单、场景优先级排序表、红线一票否决书面确认',
  },
  S2: {
    verdict: '目标没写成可量化的 X→Y、成功标准不可测，不许进方案设计。先把现状基线量出来，把数字口径双方书面确认。',
    cost: '代价：目标模糊会导致验收时各说各话，POC 做完仍无法判定成败，项目直接卡死在「效果不错」这种不可复现的结论上。',
    owner: '客户侧业务 Owner + 数据/IT 接口人',
    evidence: '7 节结构化需求文档、X→Y 目标与测量口径、数据源密级清单',
  },
  S3: {
    verdict: '方案的第一原则是「本体先行、数据后接」——数据乱且敏感时先建本体（对象/属性/链接/动作），AI 才有抓手；关键动作只读或生成草稿，不自动发布。',
    cost: '代价：跳过本体直接接数据 = 在脏数据上堆幻觉；把写操作放开 = 一次越权就可能触发合规/安全事故。',
    owner: '方案负责人（FDE）+ 客户架构与合规接口人',
    evidence: '本体四件套定义、动作只读/草稿边界说明、越权防护架构图',
  },
  S4: {
    verdict: '选型凭数据不凭直觉：用 ≥100 条客户真实业务数据、同一脚本同一数据集做 A/B，再定模型尺寸与部署形态。复杂度是成本，能小模型+规则解决就不上大模型。',
    cost: '代价：拿公开 benchmark 当现场结论、按峰值外推算力，会导致显存不够、吞吐不达标或成本失控。',
    owner: '技术选型负责人（FDE）+ 客户 IT/算力接口人',
    evidence: 'A/B 对比表（精度/性能/成本）、显存与吞吐推导、硬件价格 [需确认]',
  },
  S5: {
    verdict: '落地实施以「可运行、可交接、可回滚」为完成标准：离线清单逐项校验、强制过滤在架构层落地、审计字段齐全、回滚 5 分钟可执行。',
    cost: '代价：把「安装成功」当落地，会在出故障时无法定位、无法追责、无法退回稳定状态。',
    owner: '部署负责人（FDE）+ 客户运维/IT 接口人',
    evidence: '部署命令与验证记录、介质登记与校验和、回滚演练记录、审计字段清单',
  },
  S6: {
    verdict: 'POC 的目标是「验证能不能落地」，不是演示效果。用 3–4 周离线 POC 覆盖常态检索、版本辨析、应拒答、越权拦截，红线一票否决，双方签字锁标准。',
    cost: '代价：只测准确率、不测红线与兜底，会放过一个越权或错误引用就上生产的高危系统。',
    owner: 'POC 负责人（FDE）+ 客户业务与合规签字人',
    evidence: 'POC 方案、验收三张表（含数字与口径）、双方签字标准冻结记录',
  },
  S7: {
    verdict: '灰度放量按 5%→25%→50%→100% 分阶段，每步观察 10–30min 并明确放量权限；运行基线必须现场实测，不拿理论峰值外推。',
    cost: '代价：一次性全量上线、无监控无回滚，一旦越权或性能崩塌将直接影响生产业务且无法快速止损。',
    owner: '上线负责人（FDE）+ 客户运维与值班 Owner',
    evidence: '灰度放量记录、四条监控告警配置、实测 QPS/TTFT/显存/错误率基线',
  },
  S8: {
    verdict: 'ROI 用「成本/收入/质量」三维度算清：ROI=(月度人力节省+额外收入−AI 总成本)/AI 总成本，隐性成本（介质/审查/培训/运维）必须计入，单价一律标 [需确认]，不拿 POC 小样本外推全量。',
    cost: '代价：只算模型不算隐性成本、把无关改善归因到 AI，会得出虚高 ROI，推广后被财务打回。',
    owner: 'ROI 负责人（FDE）+ 客户财务/业务 Owner',
    evidence: 'ROI 计算表（参数可审计、来源清楚）、隐性成本清单、保守外推假设',
  },
  S9: {
    verdict: '推广扩量的主指标是采纳率，不是查询条数——验收标准是「业务方在真实流程里天天用、不用反而别扭」。可复用的是本体/离线包/审计组件，必须重做的是权限规则/介质流程/数据口径。',
    cost: '代价：上线后没人用等于没做；只扩规模不建采纳运营与知识沉淀，每个新部门都要从零重来。',
    owner: '推广负责人（FDE）+ 客户业务线 Owner 与培训接口人',
    evidence: '采纳率统计、"不用反而别扭"判据、培训/反馈/激励机制、可复用能力清单',
  },
};

function buildLocalAnswer(faq, industry) {
  const pts = faq.answerPoints || [];
  const st = STAGE_LABEL[faq.stage] || '';
  const sk = VERDICT[faq.stage] || VERDICT.S2;
  const name = industry?.name || '本行业';
  const scenarios = industry?.scenarios || [];
  const constraints = industry?.constraints || [];
  const s1 = scenarios[0] || '核心场景';
  const s2 = scenarios[1] || '重点场景';
  const c1 = constraints[0] || '合规红线';
  const c2 = constraints[1] || '数据约束';
  const c4 = constraints[3] || '追溯要求';
  const baseline = industry?.baseline || '现状基线 [需确认]';
  const failure = industry?.failure || '错误结果外发或越权造成损失';
  const nonGoal = industry?.nonGoals?.[0] || '不替代人工最终决策';

  const lines = [];

  // 1) 输出级别标注（判断/数字/对外建议 → 至少 B）
  lines.push(`**B · 需复核** ｜ ${st}阶段 ｜ ${name}`);
  lines.push('');

  // 2) 结论与代价（结论先行）
  lines.push(`## 结论与代价`);
  lines.push(sk.verdict);
  lines.push(`> ${sk.cost}`);
  lines.push('');

  // 3) 已确认事实 / 待确认假设
  lines.push(`## 已确认与待确认`);
  lines.push(`- 已确认（教学示例）：场景聚焦 ${s1} / ${s2}；失败代价为「${failure}」；非目标含「${nonGoal}」。`);
  lines.push(`- 待确认 \`[需确认]\`：${baseline}；${c1}、${c2} 的具体口径与现场网络/密级/介质条件按客户现场压测与保密规定复核，不现场编数。`);
  lines.push('');

  // 4) 应答要点（逐题内置要点，非空才输出）
  if (pts.length) {
    lines.push(`## 应答要点`);
    pts.forEach((p, i) => lines.push(`${i + 1}. ${p}`));
    lines.push('');
  }

  // 5) 落地话术（可直接说，按阶段定制并注入行业上下文）
  lines.push(`## 落地话术（可直接说）`);
  const talk = {
    S1: `“关于这个问题，我先把判断和代价说清楚：${s1} 这条场景可以先做，但要按'高频、数据现成、风险可控、可量化'四条逐项过；${c1} 是硬约束，必须书面确认归属与一票否决权后才推进。我们先把复用 ${s2} 的收益写成 X→Y，基线 ${baseline} 的数字都标 [需确认]，等现场测完再锁。”`,
    S2: `“这个目标我们先量化：现状基线是 ${baseline}，把它写成 X→Y，测量口径双方书面确认，所有没定的数字标 [需确认]，绝不现场编。${c1} 这类红线写进 Must-have；${c2} 类敏感数据单独隔离，不进通用检索库。”`,
    S3: `“方案上我们坚持本体先行——先把 ${name} 的核心对象、属性、链接、动作定清楚，再接数据。${s1} 的动作只做只读或生成草稿，不自动发布；关键动作走人工确认。${c1} 作为一等属性和强制过滤写进架构，越权检测要能被验证，不只靠流程约束。”`,
    S4: `“选型不凭感觉：我们拿 ≥100 条 ${name} 真实业务数据，同一脚本同一数据集做 A/B，再定模型尺寸。显存和吞吐用公式推导，硬件价格和吞吐标 [需确认]。复杂度是成本，能小模型+规则就不上大模型；单卡放不下先量化，跨机 TP 禁止。”`,
    S5: `“落地这一步按可运行、可交接、可回滚来验：离线清单逐项做校验和、介质登记；强制过滤在架构层落地并有越权验证命令；审计字段含 request_id/时间戳/模型版本/置信度/是否人工介入。回滚要能在 5 分钟内执行并演练过，全程留痕。”`,
    S6: `“POC 我们测 3–4 周，覆盖 ${s1} 常态检索、${s2} 版本辨析、应拒答和越权拦截。成功标准用可复现数字：Context Recall≥0.80、Faithfulness≥0.85、任务完成率≥80%；越权命中=0、审计完整率=100%、无 P0 安全事件为一票否决。标准由业务和合规双方签字冻结。”`,
    S7: `“上线按 5%→25%→50%→100% 灰度，每步观察 10–30 分钟、放量权限写清楚。四条告警（TTFT P99/显存/Xid/队列）加越权尝试和审计完整率实时盯；运行基线用 vLLM benchmark + k6/Locust 实测，不拿理论峰值忽悠，保留上一版本支持 5 分钟回滚。”`,
    S8: `“ROI 按成本/收入/质量三个维度算：ROI=(月度人力节省+额外收入−AI 总成本)/AI 总成本。介质管理、合规审查、培训运维这些隐性成本全算进去，单价标 [需确认]，保守打折外推，不把无关改善归因到 AI，每个参数可审计、来源清楚。”`,
    S9: `“推广看采纳率不看查询条数，验收标准是业务方'不用反而别扭'。${s1} 的做法里，本体、离线部署包、审计组件可以复用；权限规则、介质流程、数据口径每个部门必须重做。培训讲清 ${c1} 和错误上报路径，把现场经验沉淀成可复用能力，形成能向管理层汇报的成果包。”`,
  };
  lines.push(`> ${talk[faq.stage] || talk.S2}`);
  lines.push('');

  // 6) 红线 / HITL / 兜底
  lines.push(`## 红线 · HITL · 兜底`);
  lines.push(`- 一票否决红线：${c1}、${c2} 不满足即停止；${c4} 的追溯要求必须满足。`);
  lines.push(`- HITL：对外结论一律人工复核，关键动作不自动发布，失败降级路径为「备用模型 → 规则引擎 → 转人工」。`);
  lines.push(`- 兜底：低置信或超时降级到人工/检索兜底，不给不可靠结果误导业务。`);
  lines.push('');

  // 7) 下一步动作、Owner 与证据
  lines.push(`## 下一步 · Owner · 证据`);
  lines.push(`- 下一步：把本阶段结论落到书面（目标口径 / 红线 / 架构边界 / 验收标准），${faq.stage === 'S2' ? '未量化不许进方案设计' : '带数字进下一阶段门禁'}。`);
  lines.push(`- Owner：${sk.owner}。`);
  lines.push(`- 证据：${sk.evidence}。`);
  lines.push('');

  // 8) 提醒（引用规范 + 三条自查）
  lines.push(`## 提醒`);
  lines.push(`- 本回答为内部草稿（B），对外结论须经 HITL 复核；数字标 \`[需确认]\` 的须实测后再用。`);
  lines.push(`- 交付前三条自查：可验收（指标可复现）、可交接（Owner 明确）、可回滚（有稳定态可退），缺一不算做完。`);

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
      context: { scenarios: industry?.scenarios, constraints: industry?.constraints, baseline: industry?.baseline, failure: industry?.failure, nonGoals: industry?.nonGoals },
      keyPoints: faq.answerPoints,
      history,
    }),
  });
  if (!res.ok) throw new Error('Agent API 请求失败');
  const data = await res.json();
  return data.answer || data.content || JSON.stringify(data);
}

// 命中逐题手写话术则原样返回；未命中返回 null 走规范回退。
function premiumTalkTrack(faq) {
  if (!faq?.id) return null;
  return TALKTRACKS[faq.id] || null;
}

// 本地应答：手写话术优先，否则按 fde-workflow 规范生成。
function localAnswer(faq, industry) {
  return premiumTalkTrack(faq) || buildLocalAnswer(faq, industry);
}

// ---- 任务协议（SSE）----
// 后端 base：默认走本站 /api（vite 已 proxy 到 node 服务）；可用 VITE_AGENT_API_BASE 覆盖。
const AGENT_API_BASE = import.meta.env?.VITE_AGENT_API_BASE || '/api';

// 拉取后端自动加载的案例包列表（.data/scenario-packs/*.fieldkit.json）。
// 无后端/失败时回退空数组，保证纯静态预览仍可用。
export async function fetchScenarioPacks() {
  try {
    const response = await fetch(`${AGENT_API_BASE}/scenario-packs`);
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data?.packs) ? data.packs : [];
  } catch { return []; }
}

// usePersist 以 JSON.stringify 存储到 localStorage['fdekit_team_token']
function getTeamToken() {
  try {
    const raw = localStorage.getItem('fdekit_team_token');
    if (!raw) return null;
    const value = JSON.parse(raw);
    return typeof value === 'string' ? value : null;
  } catch { return null; }
}

// 查询当前用户的活跃场景包任务（用于场景工作室禁用按钮与显示进度）。
// 后端是进度单一真源；后端抖动时回退空数组，避免按钮被永久锁死。
export function listActiveJobs() {
  const token = getTeamToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return fetch(`${AGENT_API_BASE}/agent/jobs?active=scenario-pack`, { headers })
    .then(res => {
      if (!res.ok) throw new Error(`查询活跃任务失败 (${res.status})`);
      return res.json();
    })
    .then(data => Array.isArray(data?.jobs) ? data.jobs : [])
    .catch(() => []);
}

// 通过任务协议调用 Agent：POST 建任务 → SSE 接收事件 → onEvent 逐事件回调。
// 返回 Promise<{ jobId, answer, status }>。SSE 失败时回退轮询任务状态。
export function askAgentJob({ faq, industry, question, projectId, onEvent, onStatus, onJob, taskType, industryPath } = {}) {
  const token = getTeamToken();
  const qText = question || faq?.question;
  if (!qText) return Promise.reject(new Error('缺少问题文本'));

  const payload = {
    faqId: faq?.id || undefined,
    industryId: industry?.id || undefined,
    question: qText,
    projectId: projectId || undefined,
    ...(taskType ? { taskType } : {}),
    ...(industryPath ? { industryPath } : {}),
  };

  return fetch(`${AGENT_API_BASE}/agent/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(payload),
  })
    .then(res => {
      if (!res.ok) throw new Error(`创建任务失败 (${res.status})`);
      return res.json();
    })
    .then(({ jobId, status }) => {
      onJob?.(jobId);
      onStatus?.(status);
      return consumeEvents(jobId, token, onEvent, onStatus);
    });
}

// 人工审批决定：allow / deny
export function submitApproval(jobId, approvalId, decision) {
  const token = getTeamToken();
  return fetch(`${AGENT_API_BASE}/agent/jobs/${jobId}/approvals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ approvalId, decision }),
  }).then(async res => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '审批提交失败');
    return data;
  });
}

// 取消任务
export function cancelJob(jobId) {
  const token = getTeamToken();
  return fetch(`${AGENT_API_BASE}/agent/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  }).then(async res => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '取消失败');
    return data;
  });
}

// 产物下载地址（带 token，供 <a download> 使用）
export function artifactUrl(jobId, name) {
  const token = getTeamToken();
  return `${AGENT_API_BASE}/agent/jobs/${encodeURIComponent(jobId)}/artifacts/${encodeURIComponent(name)}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
}

function consumeEvents(jobId, token, onEvent, onStatus) {
  return new Promise((resolve, reject) => {
    let answer = '';
    let finished = false;
    const tokenQuery = token ? `?token=${encodeURIComponent(token)}` : '';
    let es;
    try {
      es = new EventSource(`${AGENT_API_BASE}/agent/jobs/${jobId}/events${tokenQuery}`);
    } catch (e) {
      return pollFallback(jobId, token, onEvent, onStatus, resolve, reject);
    }

    const finish = (status, error) => {
      if (finished) return;
      finished = true;
      es.close();
      onStatus?.(status);
      if (error) reject(new Error(error));
      else resolve({ jobId, answer, status });
    };

    es.onmessage = (e) => {
      // 兜底：未具名事件（如 : ping 不会触发）也尝试解析
      try { handleEvent(JSON.parse(e.data)); } catch {}
    };
    const namedTypes = [
      'job.started', 'job.queued', 'job.running', 'job.result', 'job.completed', 'job.failed',
      'job.cancelled', 'job.timeout', 'job.retry', 'job.error', 'job.interrupted', 'done',
      'assistant.delta', // 流式文本增量：必须具名监听，否则答案始终为空
      'tool.started', 'tool.completed', 'approval.required', 'approval.decided', 'approval.timeout', 'artifact.created',
      'pack.persisted', 'pack.invalid',
    ];
    namedTypes.forEach(type => es.addEventListener(type, (e) => {
      try { handleEvent(JSON.parse(e.data)); } catch {}
    }));
    function handleEvent(ev) {
      onEvent?.(ev);
      if (ev.type === 'assistant.delta') answer += ev.text || '';
      if (ev.type === 'assistant.delta' && ev.text) onStatus?.('streaming');
      if (ev.type === 'job.completed' || ev.type === 'done') finish('completed');
      if (ev.type === 'job.failed') finish('failed', ev.error || '任务失败');
      if (ev.type === 'job.cancelled') finish('cancelled', '任务已取消');
      if (ev.type === 'job.interrupted') finish('interrupted', '服务重启中断，可在控制台恢复');
    }
    es.onerror = () => {
      // SSE 中断（网络/代理）：关闭后回退轮询，避免结果丢失
      es.close();
      pollFallback(jobId, token, onEvent, onStatus, resolve, reject);
    };
  });
}

// SSE 不可用时的轮询回退：按 seq 去重回放历史事件
function pollFallback(jobId, token, onEvent, onStatus, resolve, reject) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  let lastSeq = 0;
  let answer = '';
  const tick = async () => {
    try {
      const res = await fetch(`${AGENT_API_BASE}/agent/jobs/${jobId}`, { headers });
      if (!res.ok) throw new Error(`查询任务失败 (${res.status})`);
      const job = await res.json();
      onStatus?.(job.status);
      for (const ev of job.events || []) {
        if (ev.seq <= lastSeq) continue;
        lastSeq = ev.seq;
        onEvent?.(ev);
        if (ev.type === 'assistant.delta') answer += ev.text || '';
      }
      if (job.status === 'completed') return resolve({ jobId, answer, status: 'completed' });
      if (job.status === 'failed') return reject(new Error(job.error || '任务失败'));
      setTimeout(tick, 1200);
    } catch (e) { reject(e); }
  };
  tick();
}

// —— 应答模式：默认静态（本地手写话术表，完全离线）；用户可切到实时 Agent ——
const MODE_KEY = 'fdekit_agent_mode'; // 'local' | 'remote'

export function getAgentMode() {
  try { return localStorage.getItem(MODE_KEY) === 'remote' ? 'remote' : 'local'; }
  catch { return 'local'; }
}
export function setAgentMode(mode) {
  try { localStorage.setItem(MODE_KEY, mode === 'remote' ? 'remote' : 'local'); } catch {}
}
// 是否配置了可用的远程后端（决定"实时 Agent"选项能否启用）
export function isRemoteConfigured() {
  return !!(import.meta.env?.VITE_AGENT_API_URL || import.meta.env?.VITE_AGENT_API_BASE);
}

export async function askAgent({ faq, industry, history = [], mode } = {}) {
  const useRemote = (mode || getAgentMode()) === 'remote' && isRemoteConfigured();
  if (useRemote) {
    try {
      const { answer } = await askAgentJob({ faq, industry });
      return answer;
    } catch (e) { return `## 说明\n远程 Agent 暂不可用（${e.message}），以下为本地 FDE 规范应答：\n\n` + localAnswer(faq, industry); }
  }
  return localAnswer(faq, industry);
}

export function suggestedQuestions(industry) {
  return [
    `我们 ${industry.name} 先上哪个价值场景最见效？`,
    `${industry.constraints[0]} 这条红线怎么落到验收？`,
    `如何向 ${industry.depts?.[0]?.roles?.[0]?.[0] || '业务方'} 解释本体建模？`,
  ].filter(Boolean);
}

export { STAGE_LABEL };
