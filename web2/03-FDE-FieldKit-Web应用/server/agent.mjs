// FieldKit Agent 接口（SDK + SSE 任务协议 + 工具分级开放）
// 职责：faqId 上下文映射、SSE 任务协议、SDK 调用、工具分级/人工审批、审计、任务落盘。
// 浏览器只提交 faqId / question / projectId / industryId；行业约束与 answerPoints 一律由后端注入。
//
// 工具策略（对应方案 3.3 节）：
//   - 只读查资料（WebSearch/WebFetch/Read/Glob/Grep）：参数级校验后放行，限制域名/请求数。
//   - 文档生成（Write/Edit）：仅允许写入任务目录，产物通过 /artifacts 下载。
//   - 运行分析（Bash 等）：默认拒绝；确需开放时走人工审批，超时按拒绝处理。
//   - 绝不加载用户本机 MCP/Skills/配置；所有能力由后端显式配置。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { query } from '@tencent-ai/agent-sdk';
import { createArtifactStore } from './artifact-store.mjs';
import { validateScenarioPack } from '../src/scenario-validation.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const jobsDir = path.join(root, '.data', 'agent-jobs');
// 案例包自动加载目录：与 index.mjs 的 PACKS_DIR 保持一致（宿主 data/scenario-packs 绑定挂载到此）
const PACKS_DIR = process.env.SCENARIO_PACKS_DIR || path.join(root, '.data', 'scenario-packs');
const WORKBENCH_DIR = process.env.WORKBENCH_PACKS_DIR || path.join(root, '.data', 'workbench-packs');
const MAX_PACK_WRITES = 20; // scenario-pack 任务单任务直通写入次数上限（防滥用）
const artifactStore = createArtifactStore(jobsDir);
const STORE_KIND = (process.env.AGENT_ARTIFACT_STORE || 'local').toLowerCase();

const SDK_VERSION = JSON.parse(
  fs.readFileSync(new URL('../node_modules/@tencent-ai/agent-sdk/package.json', import.meta.url), 'utf8')
).version;
const ENVIRONMENT = process.env.AGENT_ENVIRONMENT || 'internal'; // 中国版
const CLI_PATH = process.env.CODEBUDDY_CODE_PATH || '';
const API_KEY_SET = Boolean(process.env.CODEBUDDY_API_KEY);
const MAX_TURNS = Number(process.env.AGENT_MAX_TURNS || 6);
const MAX_BUDGET_USD = Number(process.env.AGENT_MAX_BUDGET_USD || 0.5);
const HEARTBEAT_MS = 15_000;
const APPROVAL_TIMEOUT_MS = Number(process.env.AGENT_APPROVAL_TIMEOUT_MS || 120_000); // 人工审批超时
const MAX_WEB_REQUESTS = Number(process.env.AGENT_MAX_WEB_REQUESTS || 8); // 每任务联网请求上限
const WEB_ALLOWED_DOMAINS = (process.env.AGENT_WEB_ALLOWED_DOMAINS || '')
  .split(',').map(s => s.trim().toLowerCase()).filter(Boolean); // 空=不限域名（教学演示）
// —— 第 4 步：队列 / 配额 / 超时 / 重试 / 幂等 ——
const MAX_CONCURRENT = Number(process.env.AGENT_MAX_CONCURRENT || 2);      // 全局并发任务数
const USER_CONCURRENCY = Number(process.env.AGENT_USER_CONCURRENCY || 1);  // 单用户并发上限
const DAILY_QUOTA = Number(process.env.AGENT_DAILY_QUOTA || 20);           // 单用户每日任务数
const JOB_TIMEOUT_MS = Number(process.env.AGENT_JOB_TIMEOUT_MS || 180_000); // 单任务超时
const MAX_RETRIES = Number(process.env.AGENT_MAX_RETRIES || 1);            // 可恢复错误重试次数
const IDEMPOTENT_WINDOW_MS = Number(process.env.AGENT_IDEMPOTENT_WINDOW_MS || 60_000); // 幂等窗口

const queuePath = path.join(jobsDir, 'queue.json');
const quotasPath = path.join(jobsDir, 'quotas.json');

// —— 项目副产品 skill（后端容器内加载）——
// 容器内 CLI/SDK 不保证按 settingSources 发现 skill；这里把两份 skill 规范注入 systemPrompt，
// 作为功能主路径，确保「生成行业案例包」与「FDE 九步方法论」能力 100% 可用。
// skill 副本由 Dockerfile COPY 到 /app/.codebuddy/skills/，与仓库根 skills/ 同源。
const SKILLS_ROOT = process.env.PACK_SKILL_DIR
  ? path.dirname(process.env.PACK_SKILL_DIR)
  : path.join(root, '.codebuddy', 'skills');
// 各 skill 注入哪些文件：SKILL.md 全文；industry-pack 另注入案例生成所需的参考手册。
// fde-workflow 的 15 份专题手册体积大（合计约 295KB），不入 systemPrompt；其 SKILL.md 已含
// 九步工作流、路由表与速查阈值，足以支撑应答；完整手册仍随镜像放在容器内供工具/发现机制使用。
const SKILL_PROMPT_FILES = {
  'fde-industry-pack': ['SKILL.md', 'references/field-to-schema.md', 'references/pack-template.md', 'references/faq-authoring.md', 'references/ontology-rules.md'],
  'fde-workflow': ['SKILL.md'],
};
const SKILL_PROMPTS = Object.entries(SKILL_PROMPT_FILES).map(([name, files]) => {
  const dir = path.join(SKILLS_ROOT, name);
  const text = files.map(file => {
    try { return fs.readFileSync(path.join(dir, file), 'utf8'); }
    catch { return ''; }
  }).filter(Boolean).join('\n\n');
  if (!text) console.warn('[' + name + '] 未找到容器内 skill 文件（目录=' + dir + '），规范未注入。');
  return { name, text };
}).filter(s => s.text);

const SAFE_TOOLS = new Set(['Read', 'Glob', 'Grep']);                 // 只读本地，自动放行
const WEB_TOOLS = new Set(['WebSearch', 'WebFetch']);                 // 联网，参数校验后放行
const DOC_TOOLS = new Set(['Write', 'Edit', 'NotebookEdit']);         // 文档生成，限目录 + 审批
const APPROVAL_TOOLS = new Set(['Bash', 'PowerShell']);               // 高风险，默认审批（超时拒绝）

function id(prefix) { return `${prefix}_${randomBytes(9).toString('hex')}`; }
const now = () => new Date().toISOString();

function buildSystemPrompt({ faq, industry, project }) {
  return [
    '你是 FDE 应答助手。严格按以下输出规范作答：',
    '输出级别标注 → 结论与代价 → 已确认事实/待确认假设 → 应答要点 → 落地话术（可直接说）→ 红线/HITL/兜底 → 下一步·Owner·证据 → 提醒。',
    '结论先行；所有数字标 [需确认]，不得现场编数；对外结论必须人工复核（HITL）。',
    '',
    '【行业约束】',
    ...(industry?.constraints || []).map(c => `- ${c}`),
    '',
    '【价值场景】',
    ...(industry?.scenarios || []).map(s => `- ${s}`),
    '',
    `【失败代价】${industry?.failure || '[需确认]'}`,
    `【非目标】${(industry?.nonGoals || []).join('；') || '[需确认]'}`,
    `【现状基线】${industry?.baseline || '[需确认]'}`,
    '',
    '【本 FAQ 应答要点 answerPoints（后端注入，非浏览器提交）】',
    ...(faq?.answerPoints || []).map((p, i) => `${i + 1}. ${p}`),
    ...(faq ? [] : ['（自由追问：无预设 answerPoints，请结合行业上下文作答）']),
    '',
    '【学员项目已确认事实 / 待确认假设】',
    ...(project?.facts || []).map(f => `- 已确认：${f}`),
    ...(project?.assumptions || []).map(a => `- 待确认：${a}`),
    '',
    '【工具使用边界】',
    '- 查资料可用 WebSearch/WebFetch；引用外部资料必须标注来源 URL，数字标 [需确认]。',
    '- 生成文档只能写入当前工作目录，且必须使用相对路径（如 note.md）；绝对路径或任务目录外的路径会被拒绝。文件产物会被系统登记为可下载产物。',
    '- 禁止运行任意 shell 命令；如需运行分析，须明确说明并等待人工批准。',
    '- 当前工作目录是隔离的任务目录，不要访问或引用其他目录（如项目源码目录）的文件。',
    ...SKILL_PROMPTS.flatMap(s => ['', `【${s.name} skill 规范（按需适用）】`, s.text]),
    ...(SKILL_PROMPTS.length ? ['（以上 skill 规范仅在相关任务时适用：fde-industry-pack 用于生成行业案例包/.fieldkit.json，fde-workflow 用于 FDE 九步交付方法论；普通 FAQ 应答忽略。）'] : []),
  ].join('\n');
}

// 生成行业案例包任务的 systemPrompt：在通用 skill 规范上追加明确的文件写入指令
function buildSystemPromptForPack(industryPath) {
  const full = [industryPath?.l1?.name, industryPath?.l2?.name, industryPath?.l3?.name].filter(Boolean).join(' / ');
  return buildSystemPrompt({}) + '\n\n' + [
    '【当前任务：使用 fde-industry-pack skill 生成行业案例包】',
    `行业全称（国民经济三级分类）：${full}`,
    `行业短名：${industryPath?.l3?.shortName || industryPath?.l3?.name || '自定义行业'}`,
    `产物前缀 slug：${industryPath?.l3?.slug || 'custom-industry'}`,
    '请直接用 Write 工具在当前目录写入三个文件，写完即止，无需等待人工批准：',
    '1) preview.md：对齐现有案例结构的 Markdown 案例包（九步固定名称、本体四件套、参考表）。',
    '2) <slug>.fieldkit.json：schemaVersion=fieldkit-scenario/v1 的合法 JSON，九步 FAQ（S1–S9，answerPoints 非空），industry.id=slug。',
    '3) <slug>.workbench.json：行业工作台配置（字段同 industries-config.mjs 的 INDUSTRIES 元素）——id=slug、code 从 13 起、name/title/mode/modeShort/constraints/scenarios/baseline/failure/nonGoals 与前两份逐字一致；constraints 与 scenarios 各给满 4 条；depts 为 [{name, roles:[[岗位名, 关注点focus],...]}]，roles 必须是二元组数组、不要写 faqs；不写 roleCount/faqCount。',
    '三份产物中的 name/modeShort/constraints/scenarios/baseline/failure/数字/[需确认] 与 id 必须逐字一致；所有未给数字标 [需确认]，声明为教学合成值。',
  ].join('\n');
}

// 生成任务的执行 prompt（替代普通 FAQ 应答 prompt）
function buildPackJobPrompt(industryPath) {
  const full = [industryPath?.l1?.name, industryPath?.l2?.name, industryPath?.l3?.name].filter(Boolean).join(' / ');
  const slug = industryPath?.l3?.slug || 'custom-industry';
  return `请使用 fde-industry-pack skill，为「${full}」生成一个 FDE 行业案例包。` +
    `在当前工作目录写入 preview.md、${slug}.fieldkit.json 与 ${slug}.workbench.json 三个文件。` +
    '严格遵循 system prompt 中的 fde-industry-pack 规范与三产物结构，写完三个文件后简要说明即可。';
}

// workbench.json 轻量校验：必填键 + roles 为 [name, focus] 二元组 + id 与 fieldkit 一致
function validateWorkbench(o, packId) {
  const errors = [];
  const req = ['id', 'code', 'name', 'title', 'mode', 'modeShort'];
  for (const k of req) if (!o?.[k] || typeof o[k] !== 'string' || !o[k].trim()) errors.push(`workbench 缺字段 ${k}`);
  if (!Array.isArray(o?.constraints) || !o.constraints.length) errors.push('workbench constraints 为空');
  if (!Array.isArray(o?.scenarios) || !o.scenarios.length) errors.push('workbench scenarios 为空');
  if (!Array.isArray(o?.depts) || !o.depts.length) errors.push('workbench depts 为空');
  else o.depts.forEach((d, di) => {
    if (!Array.isArray(d?.roles)) { errors.push(`workbench depts[${di}].roles 非数组`); return; }
    d.roles.forEach((r, ri) => {
      if (!Array.isArray(r) || r.length < 2 || typeof r[0] !== 'string' || typeof r[1] !== 'string') {
        errors.push(`workbench depts[${di}].roles[${ri}] 非 [name, focus] 二元组`);
      }
    });
  });
  if (packId && o?.id && o.id !== packId) errors.push(`workbench id 与 fieldkit 不一致：${o.id} != ${packId}`);
  return errors;
}

// 将任务目录内合法产物落盘到挂载目录（宿主绑定挂载，前端实时热加载 / 宿主合并工作台）
function persistScenarioPack(job, pushEvent) {
  try {
    fs.mkdirSync(PACKS_DIR, { recursive: true });
    const files = fs.readdirSync(job.workDir).filter(f => f.endsWith('.fieldkit.json'));
    if (!files.length) {
      pushEvent(job, 'pack.invalid', { errors: ['未生成 .fieldkit.json 产物'] });
      return;
    }
    const file = files[0];
    const pack = JSON.parse(fs.readFileSync(path.join(job.workDir, file), 'utf8'));
    const errors = validateScenarioPack(pack);
    if (errors.length) {
      pushEvent(job, 'pack.invalid', { errors });
      return;
    }
    fs.copyFileSync(path.join(job.workDir, file), path.join(PACKS_DIR, file));

    // 第三产物：workbench.json（校验失败只警告，不阻断场景包主链路）
    let workbenchFile = null;
    const wbFiles = fs.readdirSync(job.workDir).filter(f => f.endsWith('.workbench.json'));
    if (wbFiles.length) {
      try {
        const wb = JSON.parse(fs.readFileSync(path.join(job.workDir, wbFiles[0]), 'utf8'));
        const wbErrors = validateWorkbench(wb, pack.industry?.id);
        if (wbErrors.length) {
          pushEvent(job, 'pack.workbench.invalid', { errors: wbErrors });
        } else {
          fs.mkdirSync(WORKBENCH_DIR, { recursive: true });
          fs.copyFileSync(path.join(job.workDir, wbFiles[0]), path.join(WORKBENCH_DIR, wbFiles[0]));
          workbenchFile = wbFiles[0];
        }
      } catch (err) {
        pushEvent(job, 'pack.workbench.invalid', { errors: [err?.message || String(err)] });
      }
    } else {
      pushEvent(job, 'pack.workbench.invalid', { errors: ['未生成 .workbench.json 产物（工作台行业将不可用）'] });
    }

    pushEvent(job, 'pack.persisted', {
      file, dir: PACKS_DIR, workbenchFile, workbenchDir: workbenchFile ? WORKBENCH_DIR : null,
      artifacts: [file, workbenchFile, 'preview.md'].filter(Boolean),
    });
  } catch (err) {
    pushEvent(job, 'pack.invalid', { errors: [err?.message || String(err)] });
  }
}

function findContext(industries, { faqId, industryId, projectId }, projects) {
  let faq, industry;
  if (faqId) {
    outer: for (const ind of industries) {
      for (const dept of ind.depts || []) {
        for (const role of dept.roles || []) {
          for (const f of role.faqs || []) {
            if (f.id === faqId) { faq = f; industry = ind; break outer; }
          }
        }
      }
    }
  }
  if (!industry && industryId) industry = industries.find(i => i.id === industryId);
  const project = projectId ? projects.find(p => p.id === projectId) : null;
  return { faq, industry, project };
}

// 校验写入路径是否落在任务目录内（防路径穿越）
function isPathInsideTask(rootDir, target) {
  if (typeof target !== 'string' || !target) return false;
  const abs = path.resolve(rootDir, target);
  return abs === rootDir || abs.startsWith(rootDir + path.sep);
}

// 从工具输入里尽力提取 url / query（不同工具字段名不一）
function extractWebTarget(toolName, input) {
  if (toolName === 'WebFetch') return input?.url || input?.uri || '';
  if (toolName === 'WebSearch') return input?.query || input?.search_query || '';
  return '';
}

function domainAllowed(target) {
  if (!WEB_ALLOWED_DOMAINS.length) return true;
  try {
    const host = new URL(target).hostname.toLowerCase();
    return WEB_ALLOWED_DOMAINS.some(d => host === d || host.endsWith('.' + d));
  } catch { return false; } // 无法解析的 url 一律拒绝
}

function loadJsonFile(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}
function saveJsonFile(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}
function loadQueue() { return loadJsonFile(queuePath, { pending: [], active: [] }); }
function saveQueue(q) { saveJsonFile(queuePath, q); }
function loadQuotas() { return loadJsonFile(quotasPath, {}); }
function saveQuotas(q) { saveJsonFile(quotasPath, q); }
function requestHash(userId, faqId, question) {
  return createHash('sha256').update(`${userId}|${faqId || ''}|${question}`).digest('hex');
}
const todayKey = () => new Date().toISOString().slice(0, 10);
// 启动恢复：进程重启后，running/queued 的旧任务标记为 interrupted（不自动重跑，避免半状态副作用）
function recoverOnBoot() {
  if (!fs.existsSync(jobsDir)) return;
  let recovered = 0;
  for (const name of fs.readdirSync(jobsDir)) {
    const file = path.join(jobsDir, name, 'job.json');
    if (!fs.existsSync(file)) continue;
    try {
      const job = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (job.status === 'running' || job.status === 'queued') {
        job.status = 'interrupted';
        job.finishedAt = job.finishedAt || now();
        job.events = [...(job.events || []), { seq: (job.events?.length || 0) + 1, type: 'job.interrupted', at: now() }];
        saveJsonFile(file, job);
        recovered++;
      }
    } catch {}
  }
  saveQueue({ pending: [], active: [] }); // 服务重启后清空队列，活跃任务已标记 interrupted
  return recovered;
}
const BOOT_RECOVERED = recoverOnBoot();

export function createAgentRoutes({ industries, projects, json, allowedOrigins }) {
  const jobs = new Map();
  const streams = new Map();
  const queue = loadQueue();
  const quotas = loadQuotas();
  const idempotency = new Map(); // hash -> { jobId, at }

  // —— 队列 / 配额 / 超时 / 取消 / 重试 ——
  const activeJobs = new Set(); // 内存中的活跃 jobId（与 queue.active 同步）
  function activeCount() { return activeJobs.size; }
  function drainQueue() {
    let changed = false;
    while (queue.pending.length && activeJobs.size < MAX_CONCURRENT) {
      const jobId = queue.pending.shift();
      changed = true;
      const job = jobs.get(jobId);
      if (!job || ['completed', 'failed', 'cancelled', 'interrupted'].includes(job.status)) continue;
      activeJobs.add(jobId);
      if (!queue.active.includes(jobId)) queue.active.push(jobId);
      setJobStatus(job, 'running');
      runJob(job).finally(() => {
        activeJobs.delete(jobId);
        queue.active = queue.active.filter(x => x !== jobId);
        saveQueue(queue);
        drainQueue();
      });
    }
    if (changed) saveQueue(queue);
  }
  function enqueue(job) {
    setJobStatus(job, 'queued');
    queue.pending.push(job.jobId);
    saveQueue(queue);
    drainQueue();
  }
  function setJobStatus(job, status) {
    job.status = status;
    job.updatedAt = now();
    saveJob(job);
    pushEvent(job, `job.${status}`, { status });
  }
  function checkQuota(user, hash) {
    // 幂等：窗口内相同请求直接返回既有任务
    const idem = idempotency.get(hash);
    if (idem && Date.now() - idem.at < IDEMPOTENT_WINDOW_MS) {
      const existing = jobs.get(idem.jobId);
      if (existing && !['failed', 'cancelled'].includes(existing.status)) return { existing };
    }
    const day = todayKey();
    const q = quotas[user.id] || { day, count: 0 };
    if (q.day !== day) { q.day = day; q.count = 0; } // 跨日重置
    const userActive = [...activeJobs].filter(jid => jobs.get(jid)?.ownerId === user.id).length
      + queue.pending.filter(jid => jobs.get(jid)?.ownerId === user.id).length;
    if (userActive >= USER_CONCURRENCY) return { error: `并发任务已达上限（${USER_CONCURRENCY}/用户）` };
    if (q.count >= DAILY_QUOTA) return { error: `今日任务配额已用尽（${DAILY_QUOTA}/天）` };
    q.count += 1;
    quotas[user.id] = q;
    saveQuotas(quotas);
    return { ok: true, quota: q };
  }

  function runJob(job) {
    return (async () => {
      for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
        if (job.status === 'cancelled') return;
        job.attempt = attempt;
        let timer = null;
        const controller = new AbortController();
        job._abort = controller;
        try {
          pushEvent(job, 'job.started', { attempt });
          const { faq, industry, project } = findContext(industries, {
            faqId: job.faqId, industryId: job.industryId, projectId: job.projectId,
          }, projects);
          const isPack = job.taskType === 'scenario-pack';
          const systemPrompt = isPack
            ? buildSystemPromptForPack(job.industryPath)
            : buildSystemPrompt({ faq, industry, project });
          const opts = sdkOptions(
            systemPrompt,
            job.workDir,
            makeCanUseTool(job, job.workDir),
            makeHooks(job),
          );
          opts.abortController = controller;
          const q = query({
            prompt: isPack
              ? buildPackJobPrompt(job.industryPath)
              : `请回答学员问题：${job.question}\n\n（请严格遵循 system prompt 的输出规范；本 FAQ 的 answerPoints 已由后端注入。）`,
            options: opts,
          });
          job._query = q;
          timer = setTimeout(async () => {
            if (['completed', 'failed', 'cancelled'].includes(job.status)) return;
            controller.abort();
            try { await q.interrupt(); } catch {}
            pushEvent(job, 'job.timeout', { timeoutMs: JOB_TIMEOUT_MS });
          }, JOB_TIMEOUT_MS);

          let answer = '';
          for await (const msg of q) {
            if (job.status === 'cancelled') break;
            if (msg.type === 'stream_event') {
              const ev = msg.event;
              if (ev?.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
                const t = ev.delta.text || '';
                if (t) { answer += t; pushEvent(job, 'assistant.delta', { text: t }); }
              }
            } else if (msg.type === 'result') {
              if (!answer && msg.result) { answer = msg.result; pushEvent(job, 'assistant.delta', { text: answer }); }
              audit(job, 'result', { subtype: msg.subtype, turns: msg.num_turns, durationMs: msg.duration_ms });
              pushEvent(job, 'job.result', { subtype: msg.subtype, turns: msg.num_turns, durationMs: msg.duration_ms, toolCalls: job.toolCalls || 0 });
            }
          }
          clearTimeout(timer);
          if (job.status === 'cancelled') return;
          // scenario-pack 任务：先把合法产物落盘到自动加载目录，再推 completed
          if (job.taskType === 'scenario-pack') persistScenarioPack(job, pushEvent);
          Object.assign(job, { status: 'completed', answer, finishedAt: now() });
          pushEvent(job, 'job.completed', { durationMs: Date.parse(job.finishedAt) - Date.parse(job.createdAt) });
          saveJob(job);
          return;
        } catch (err) {
          clearTimeout(timer);
          const msg = err?.message || String(err);
          const recoverable = /timeout|abort|network|econn|temporar/i.test(msg);
          pushEvent(job, 'job.error', { attempt, message: msg, recoverable });
          if (recoverable && attempt <= MAX_RETRIES) {
            job.answer = ''; // 重试时清空增量，避免前端重复累加
            pushEvent(job, 'job.retry', { attempt, nextAttempt: attempt + 1 });
            continue;
          }
          Object.assign(job, { status: 'failed', error: msg, finishedAt: now() });
          pushEvent(job, 'job.failed', { error: msg, attempt });
          saveJob(job);
          return;
        }
      }
    })();
  }

  function addStream(jobId, res) {
    if (!streams.has(jobId)) streams.set(jobId, new Set());
    streams.get(jobId).add(res);
  }
  function removeStream(jobId, res) {
    streams.get(jobId)?.delete(res);
    if (!streams.get(jobId)?.size) streams.delete(jobId);
  }

  // —— 工具策略：在 canUseTool 中执行白名单/参数校验/人工审批 ——
  function makeCanUseTool(job, workDir) {
    return async (toolName, input, options) => {
      const deny = (message) => ({ behavior: 'deny', message, toolUseID: options?.toolUseID });
      const allow = (updatedInput) => ({ behavior: 'allow', ...(updatedInput ? { updatedInput } : {}), toolUseID: options?.toolUseID });

      job.toolCalls = (job.toolCalls || 0) + 1;
      const summary = JSON.stringify(input || {}).slice(0, 300);
      audit(job, 'tool.permission_check', { toolName, summary });

      // 1) 只读本地工具：校验路径仍在任务目录内后放行
      if (SAFE_TOOLS.has(toolName)) {
        const target = input?.file_path || input?.path;
        // 相对路径基于 cwd（任务目录），天然隔离；绝对路径必须落在任务目录内
        if (target && path.isAbsolute(target) && !isPathInsideTask(workDir, target)) {
          return deny(`只读路径超出任务目录：${target}`);
        }
        return allow();
      }

      // 2) 联网工具：校验请求数与域名/关键词
      if (WEB_TOOLS.has(toolName)) {
        if ((job.webRequests || 0) >= MAX_WEB_REQUESTS) {
          return deny(`联网请求已达上限（${MAX_WEB_REQUESTS} 次/任务）`);
        }
        const target = extractWebTarget(toolName, input);
        if (toolName === 'WebFetch' && !domainAllowed(target)) {
          return deny(`域名不在白名单：${target || '(空)'}`);
        }
        if (target && String(target).length > 2000) return deny('查询/URL 过长');
        job.webRequests = (job.webRequests || 0) + 1;
        return allow();
      }

      // 3) 文档生成：仅允许写入任务目录，且需人工批准
      if (DOC_TOOLS.has(toolName)) {
        const target = input?.file_path || input?.path || input?.notebook_path || input?.filePath;
        if (!isPathInsideTask(workDir, target)) {
          return deny(`只允许写入当前任务目录：${target || '(空)'}`);
        }
        // scenario-pack 任务：仅对任务目录内的 .fieldkit.json/.md 直通放行（有次数上限），避免审批卡死
        if (job.taskType === 'scenario-pack' && /\.(fieldkit\.json|workbench\.json|md)$/i.test(String(target))) {
          job.packWrites = (job.packWrites || 0) + 1;
          if (job.packWrites > MAX_PACK_WRITES) return deny(`案例包写入次数超限（${MAX_PACK_WRITES}）`);
          return allow();
        }
        return await requestApproval(job, toolName, input, `写入文件：${path.basename(String(target))}`);
      }

      // 4) 运行分析（Bash/PowerShell）及其他未知工具：默认拒绝，需人工批准
      if (APPROVAL_TOOLS.has(toolName) || !SAFE_TOOLS.has(toolName)) {
        return await requestApproval(job, toolName, input, `高风险工具：${toolName}`);
      }

      return deny(`未授权工具：${toolName}`);
    };
  }

  // 人工审批：推 approval.required 事件，等待前端 POST 决定，超时按拒绝
  function requestApproval(job, toolName, input, reason) {
    return new Promise((resolve) => {
      const approvalId = id('apr');
      const record = { approvalId, toolName, reason, status: 'pending', resolve: null, timer: null };
      record.timer = setTimeout(() => {
        if (record.status !== 'pending') return;
        record.status = 'timeout';
        job.approvals.delete(approvalId);
        pushEvent(job, 'approval.timeout', { approvalId, toolName, message: '审批超时，默认拒绝' });
        resolve({ behavior: 'deny', message: '审批超时，默认拒绝' });
      }, APPROVAL_TIMEOUT_MS);
      record.resolve = (decision) => {
        clearTimeout(record.timer);
        job.approvals.delete(approvalId);
        resolve(decision === 'allow'
          ? { behavior: 'allow', toolUseID: record.toolUseID }
          : { behavior: 'deny', message: '人工拒绝' });
      };
      job.approvals = job.approvals || new Map();
      job.approvals.set(approvalId, record);
      pushEvent(job, 'approval.required', {
        approvalId, toolName, reason,
        input: JSON.stringify(input || {}).slice(0, 500),
        timeoutMs: APPROVAL_TIMEOUT_MS,
      });
    });
  }

  // Hook：PreToolUse → tool.started；PostToolUse → tool.completed + artifact.created
  function makeHooks(job) {
    const startedAt = new Map();
    const pre = async (hookInput) => {
      const toolName = hookInput?.tool_name || 'unknown';
      startedAt.set(hookInput.tool_use_id, Date.now());
      pushEvent(job, 'tool.started', {
        toolName, toolUseId: hookInput.tool_use_id, input: summarize(hookInput?.tool_input, 300),
      });
      return { continue: true };
    };
    const post = async (hookInput) => {
      const toolName = hookInput?.tool_name || 'unknown';
      const started = startedAt.get(hookInput.tool_use_id);
      pushEvent(job, 'tool.completed', {
        toolName, toolUseId: hookInput.tool_use_id,
        durationMs: started ? Date.now() - started : null,
        response: summarize(hookInput?.tool_response, 400),
      });
      // 产物：Write/Edit/NotebookEdit 成功 → 经存储抽象层登记（本地落盘 / 上传 S3）
      if (['Write', 'Edit', 'NotebookEdit'].includes(toolName)) {
        const file = hookInput?.tool_input?.file_path || hookInput?.tool_input?.path || hookInput?.tool_input?.notebook_path;
        if (file && !hookInput?.tool_response?.error) {
          const name = path.basename(String(file));
          try {
            const localPath = path.isAbsolute(String(file)) ? String(file) : path.join(job.workDir, String(file));
            const meta = await artifactStore.put(job.jobId, name, fs.readFileSync(localPath));
            pushEvent(job, 'artifact.created', { name, path: meta.path, size: meta.size, store: STORE_KIND, at: now() });
          } catch (e) {
            pushEvent(job, 'tool.completed', { toolName, error: `产物登记失败：${e.message}` });
          }
        }
      }
      return { continue: true };
    };
    const onFailure = async (hookInput) => {
      pushEvent(job, 'tool.completed', {
        toolName: hookInput?.tool_name, toolUseId: hookInput?.tool_use_id,
        error: hookInput?.error, durationMs: null,
      });
      return { continue: true };
    };
    return {
      PreToolUse: [{ hooks: [pre] }],
      PostToolUse: [{ hooks: [post] }],
      PostToolUseFailure: [{ hooks: [onFailure] }],
    };
  }

  function sdkOptions(systemPrompt, workDir, canUseTool, hooks) {
    const env = {};
    if (process.env.CODEBUDDY_API_KEY) env.CODEBUDDY_API_KEY = process.env.CODEBUDDY_API_KEY;
    if (process.env.CODEBUDDY_INTERNET_ENVIRONMENT) env.CODEBUDDY_INTERNET_ENVIRONMENT = process.env.CODEBUDDY_INTERNET_ENVIRONMENT;

    return {
      environment: ENVIRONMENT,
      permissionMode: 'default',
      // 不自动放行任何工具：全部交给 canUseTool 做路径/参数/审批裁决（统一安全边界）
      allowedTools: [],
      canUseTool,
      hooks,                                        // 审计与产物事件
      maxTurns: MAX_TURNS,
      maxBudgetUsd: MAX_BUDGET_USD,
      includePartialMessages: true,
      systemPrompt,
      cwd: workDir,                                 // 每任务独立目录
      settingSources: ['project'],                  // 仅加载项目级 skill（容器内 /app/.codebuddy/skills/）；主功能仍由 systemPrompt 注入兜底
      ...((process.env.AGENT_MODEL || process.env.CODEBUDDY_MODEL) ? { model: process.env.AGENT_MODEL || process.env.CODEBUDDY_MODEL } : {}),
      ...(CLI_PATH ? { pathToCodebuddyCode: CLI_PATH } : {}),
      ...(Object.keys(env).length ? { env } : {}),
    };
  }

  function route(req, res, url, user) {
    const reqOrigin = req.headers.origin;
    const origin = reqOrigin && allowedOrigins.includes(reqOrigin) ? reqOrigin : (allowedOrigins[0] || '');
    const send = (status, body) => json(res, status, body, origin);

    // 健康检查
    if (req.method === 'GET' && url.pathname === '/api/agent/health') {
      return send(200, {
        status: 'ok', node: process.version, sdkVersion: SDK_VERSION,
        cli: CLI_PATH || 'auto(resolve from PATH)', auth: API_KEY_SET ? 'api-key' : 'cli-login',
        environment: ENVIRONMENT, maxTurns: MAX_TURNS, maxBudgetUsd: MAX_BUDGET_USD,
        artifactStore: STORE_KIND,
        skills: SKILL_PROMPTS.map(s => s.name),
        scenarioPackWriteAllowlist: true,
        tools: { safe: [...SAFE_TOOLS], web: [...WEB_TOOLS], doc: [...DOC_TOOLS], approval: [...APPROVAL_TOOLS] },
        webRequestLimit: MAX_WEB_REQUESTS, webAllowedDomains: WEB_ALLOWED_DOMAINS,
        approvalTimeoutMs: APPROVAL_TIMEOUT_MS,
        queue: { maxConcurrent: MAX_CONCURRENT, pending: queue.pending.length, active: activeCount(), recoveredOnBoot: BOOT_RECOVERED },
        quotas: { userConcurrency: USER_CONCURRENCY, dailyQuota: DAILY_QUOTA },
        reliability: { jobTimeoutMs: JOB_TIMEOUT_MS, maxRetries: MAX_RETRIES, idempotentWindowMs: IDEMPOTENT_WINDOW_MS },
        note: 'CLI 可执行性与认证以 /api/agent/probe 的真实 query 为准。',
      });
    }

    // 真实探测
    if (req.method === 'POST' && url.pathname === '/api/agent/probe') {
      return (async () => {
        const jobId = id('probe');
        const job = { jobId, status: 'running', createdAt: now(), ownerId: user.id, events: [] };
        jobs.set(jobId, job);
        pushEvent(job, 'job.started');
        (async () => {
          try {
            const q = query({
              prompt: '只回复两个字：收到。不要解释。',
              options: {
                maxTurns: 1, permissionMode: 'default', tools: [], environment: ENVIRONMENT,
                ...((process.env.AGENT_MODEL || process.env.CODEBUDDY_MODEL) ? { model: process.env.AGENT_MODEL || process.env.CODEBUDDY_MODEL } : {}),
              },
            });
            let answer = '';
            for await (const msg of q) {
              if (msg.type === 'assistant') for (const b of msg.message?.content || []) if (b.type === 'text') answer += b.text;
            }
            pushEvent(job, 'assistant.delta', { text: answer.trim() });
            Object.assign(job, { status: 'completed', answer: answer.trim(), finishedAt: now() });
            pushEvent(job, 'job.completed', { durationMs: null });
          } catch (err) {
            Object.assign(job, { status: 'failed', error: err.message, finishedAt: now() });
            pushEvent(job, 'job.failed', { error: err.message });
          }
          saveJob(job);
        })();
        return send(202, { jobId, status: 'running' });
      })();
    }

    // 创建任务
    if (req.method === 'POST' && url.pathname === '/api/agent/jobs') {
      return (async () => {
        const input = await readJson(req);
        const { faqId, question, projectId, industryId, mode, idempotencyKey, taskType, industryPath } = input;
        if (!question) return send(400, { error: 'question 为必填项' });
        if (taskType === 'scenario-pack' && !industryPath?.l3?.name) {
          return send(400, { error: '生成案例包需要选择三级行业' });
        }

        const { faq, industry, project } = findContext(industries, { faqId, industryId, projectId }, projects);
        if (faqId && !faq) return send(404, { error: `未找到 FAQ: ${faqId}` });

        const hash = idempotencyKey
          ? createHash('sha256').update(`${user.id}|${idempotencyKey}`).digest('hex')
          : requestHash(user.id, faqId, question);
        const quota = checkQuota(user, hash);
        if (quota.error) return send(429, { error: quota.error });
        if (quota.existing) {
          return send(200, { jobId: quota.existing.jobId, status: quota.existing.status, idempotent: true });
        }

        const jobId = id('job');
        const workDir = path.join(jobsDir, jobId);
        const job = {
          jobId, status: 'queued', faqId: faqId || null, question,
          industryId: industry?.id || industryId || null, projectId: projectId || null,
          taskType: taskType === 'scenario-pack' ? 'scenario-pack' : null,
          industryPath: taskType === 'scenario-pack' ? industryPath : null,
          mode: mode || 'full', ownerId: user.id, createdAt: now(),
          events: [], approvals: new Map(), workDir, attempt: 0, packWrites: 0,
        };
        jobs.set(jobId, job);
        fs.mkdirSync(workDir, { recursive: true });
        idempotency.set(hash, { jobId, at: Date.now() });
        saveJob(job);
        enqueue(job);

        return send(202, { jobId, status: 'queued' });
      })();
    }

    // 取消任务：POST /api/agent/jobs/:id/cancel
    const cancelMatch = url.pathname.match(/^\/api\/agent\/jobs\/([^/]+)\/cancel$/);
    if (req.method === 'POST' && cancelMatch) {
      return (async () => {
        const job = jobs.get(cancelMatch[1]) || loadJob(cancelMatch[1]);
        if (!job) return send(404, { error: '任务不存在' });
        if (job.ownerId !== user.id) return send(403, { error: '无权取消他人任务' });
        if (['completed', 'failed', 'cancelled'].includes(job.status)) return send(200, { ok: true, status: job.status });
        job.status = 'cancelled';
        job.finishedAt = now();
        try { job._abort?.abort(); await job._query?.interrupt(); } catch {}
        activeJobs.delete(job.jobId); // 立即释放并发名额，不等待 SDK 流退出
        queue.pending = queue.pending.filter(x => x !== job.jobId);
        queue.active = queue.active.filter(x => x !== job.jobId);
        saveQueue(queue);
        for (const rec of job.approvals?.values() || []) { clearTimeout(rec.timer); rec.resolve?.('deny'); }
        pushEvent(job, 'job.cancelled', { at: now() });
        saveJob(job);
        return send(200, { ok: true, status: 'cancelled' });
      })();
    }

    // 恢复中断/失败任务：POST /api/agent/jobs/:id/resume
    const resumeMatch = url.pathname.match(/^\/api\/agent\/jobs\/([^/]+)\/resume$/);
    if (req.method === 'POST' && resumeMatch) {
      const job = jobs.get(resumeMatch[1]) || loadJob(resumeMatch[1]);
      if (!job) return send(404, { error: '任务不存在' });
      if (job.ownerId !== user.id) return send(403, { error: '无权恢复他人任务' });
      if (!['interrupted', 'failed'].includes(job.status)) return send(409, { error: `当前状态不可恢复：${job.status}` });
      jobs.set(job.jobId, job); // 从磁盘恢复进内存
      job.approvals = new Map();
      job.events = [...(job.events || []), { seq: (job.events?.length || 0) + 1, type: 'job.resumed', at: now() }];
      job.answer = ''; // 清空增量，重新流式
      job.finishedAt = null;
      enqueue(job);
      return send(202, { jobId: job.jobId, status: 'queued' });
    }

    // 人工审批：POST /api/agent/jobs/:id/approvals { approvalId, decision }
    const approvalMatch = url.pathname.match(/^\/api\/agent\/jobs\/([^/]+)\/approvals$/);
    if (req.method === 'POST' && approvalMatch) {
      return (async () => {
        const job = jobs.get(approvalMatch[1]);
        if (!job) return send(404, { error: '任务不存在' });
        const { approvalId, decision } = await readJson(req);
        if (!['allow', 'deny'].includes(decision)) return send(400, { error: 'decision 须为 allow 或 deny' });
        const record = job.approvals?.get(approvalId);
        if (!record) return send(404, { error: '审批不存在或已超时' });
        audit(job, 'approval.decision', { approvalId, toolName: record.toolName, decision });
        pushEvent(job, 'approval.decided', { approvalId, decision });
        record.resolve(decision);
        return send(200, { ok: true, approvalId, decision });
      })();
    }

    // 产物下载：GET /api/agent/jobs/:id/artifacts/:name（经存储抽象层）
    const artifactMatch = url.pathname.match(/^\/api\/agent\/jobs\/([^/]+)\/artifacts\/([^/]+)$/);
    if (req.method === 'GET' && artifactMatch) {
      return (async () => {
        const jobId = artifactMatch[1];
        let name;
        try { name = decodeURIComponent(artifactMatch[2]); }
        catch { return send(400, { error: '非法文件名' }); }
        if (name.includes('/') || name.includes('\\') || name === '..') return send(400, { error: '非法文件名' });
        const job = jobs.get(jobId) || loadJob(jobId);
        if (!job) return send(404, { error: '任务不存在' });
        let data;
        try { data = await artifactStore.get(jobId, name); }
        catch (e) { return send(500, { error: `读取产物失败：${e.message}` }); }
        if (!data) return send(404, { error: '产物不存在' });
        res._agentHandled = true;
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
          'Content-Length': data.length,
          'Access-Control-Allow-Origin': origin,
        });
        res.end(data);
        return undefined;
      })();
    }

    // SSE 事件流
    const eventMatch = url.pathname.match(/^\/api\/agent\/jobs\/([^/]+)\/events$/);
    if (req.method === 'GET' && eventMatch) {
      const jobId = eventMatch[1];
      const job = jobs.get(jobId) || loadJob(jobId);
      if (!job) return send(404, { error: '任务不存在' });

      res._agentHandled = true;
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
        'Access-Control-Allow-Origin': origin,
        'Vary': 'Origin',
      });
      res.write(': connected\n\n');

      let lastSeq = Number(req.headers['last-event-id'] || 0);
      const sendBuffered = () => {
        for (const ev of job.events || []) {
          if (ev.seq <= lastSeq) continue;
          lastSeq = ev.seq;
          res.write(`id: ${ev.seq}\nevent: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`);
        }
      };
      sendBuffered();

      addStream(jobId, res);
      const heartbeat = setInterval(() => { res.write(': ping\n\n'); }, HEARTBEAT_MS);
      const onEvent = () => sendBuffered();
      job._listeners = job._listeners || new Set();
      job._listeners.add(onEvent);
      const close = () => {
        clearInterval(heartbeat);
        job._listeners?.delete(onEvent);
        removeStream(jobId, res);
      };
      req.on('close', close);
      res.on('close', close);

      if (job.status === 'completed' || job.status === 'failed') {
        res.write(`event: done\ndata: ${JSON.stringify({ status: job.status })}\n\n`);
        res.end();
        close();
      }
      return undefined;
    }

    // 列出当前用户的活跃场景包任务（进度单一真源，供场景工作室侦听/禁用按钮/显示进度）
    if (req.method === 'GET' && url.pathname === '/api/agent/jobs'
        && url.searchParams.get('active') === 'scenario-pack') {
      const active = [...jobs.values()]
        .filter(j => j.taskType === 'scenario-pack' && j.ownerId === user.id
          && ['queued', 'running'].includes(j.status))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      return send(200, {
        jobs: active.map(j => {
          const { progress, stage } = computePackProgress(j);
          return {
            jobId: j.jobId, status: j.status, progress, stage,
            eventsCount: j.events?.length || 0, createdAt: j.createdAt,
          };
        }),
      });
    }

    // 查询任务状态（轮询回退）
    const jobMatch = url.pathname.match(/^\/api\/agent\/jobs\/([^/]+)$/);
    if (req.method === 'GET' && jobMatch) {
      const job = jobs.get(jobMatch[1]) || loadJob(jobMatch[1]);
      return job ? send(200, sanitizeJob(job)) : send(404, { error: '任务不存在' });
    }

    return null;
  }

  // 追加带序号事件并通知 SSE 监听者
  function pushEvent(job, type, payload = {}) {
    const event = { seq: (job.events?.length || 0) + 1, type, at: now(), ...payload };
    job.events.push(event);
    for (const listener of job._listeners || []) { try { listener(); } catch {} }
    return event;
  }
  function audit(job, action, detail) {
    job.audit = job.audit || [];
    job.audit.push({ action, detail, at: now() });
  }

  return route;
}

function summarize(value, max) {
  try {
    const s = typeof value === 'string' ? value : JSON.stringify(value ?? null);
    return s && s.length > max ? s.slice(0, max) + '…' : (s || '');
  } catch { return ''; }
}
// 轮询/落盘时不暴露内部 Map 与函数
function sanitizeJob(job) {
  const { approvals, _listeners, workDir, ...rest } = job;
  return rest;
}

// 基于事件序列估算场景包任务进度（启发式，非精确百分比；单调不回退）。
// 不写回 job、不改持久化结构——前端据此展示进度条与禁用按钮。
function computePackProgress(job) {
  const types = (job.events || []).map(e => e.type);
  const has = t => types.includes(t);
  const count = t => types.filter(x => x === t).length;

  if (job.status === 'completed') return { progress: 100, stage: 'done' };
  if (['failed', 'cancelled', 'interrupted'].includes(job.status)) return { progress: 100, stage: 'error' };

  // 从后往前判定：后段事件存在即覆盖前段，天然避免 delta 重置导致回退
  if (has('pack.persisted')) return { progress: 90, stage: 'persisted' };
  if (has('artifact.created')) return { progress: 75, stage: 'artifact' };
  const writes = count('tool.completed');
  if (writes > 0) return { progress: 60 + Math.min(writes, 3) * 3, stage: 'artifact' };
  const deltas = count('assistant.delta');
  if (deltas > 0) return { progress: 20 + Math.min(deltas, 8) * 5, stage: 'generating' };
  if (has('job.started')) return { progress: 15, stage: 'starting' };
  if (has('job.running')) return { progress: 10, stage: 'running' };
  return { progress: 5, stage: 'queued' };
}

async function readJson(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 2_000_000) throw Object.assign(new Error('请求体过大'), { status: 413 });
  }
  return text ? JSON.parse(text) : {};
}

function saveJob(job) {
  fs.mkdirSync(path.join(jobsDir, job.jobId), { recursive: true });
  const dir = path.join(jobsDir, job.jobId);
  fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify(sanitizeJob(job), null, 2));
  if (job.answer) fs.writeFileSync(path.join(dir, 'answer.md'), job.answer);
}

function loadJob(jobId) {
  try { return JSON.parse(fs.readFileSync(path.join(jobsDir, jobId, 'job.json'), 'utf8')); }
  catch { return null; }
}
