// 生成行业 × 岗位 × 10 条 FAQ 的数据集
// 方法：九阶段问题模板库 + 行业/岗位要素注入 + 稳定哈希分散选题
// 数据源：内置 INDUSTRIES（industries-config.mjs） + data/workbench-packs/*.workbench.json（AI 向导生成）
// 说明：workbench 配置按 id 去重、仅追加新行业（不覆盖内置行业）；源 .mjs 永不被改写，重复运行输出一致。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { INDUSTRIES, STAGES } from './industries-config.mjs';

// 合并 AI 向导生成的行业工作台配置（零侵入：不修改 industries-config.mjs 源码）
const WORKBENCH_DIR = fileURLToPath(new URL('../data/workbench-packs/', import.meta.url));
function loadWorkbenchIndustries() {
  const seen = new Set(INDUSTRIES.map(i => i.id));
  const extra = [];
  if (!fs.existsSync(WORKBENCH_DIR)) return extra;
  for (const file of fs.readdirSync(WORKBENCH_DIR).filter(f => f.endsWith('.workbench.json')).sort()) {
    try {
      const item = JSON.parse(fs.readFileSync(path.join(WORKBENCH_DIR, file), 'utf8'));
      if (seen.has(item.id)) continue; // 幂等：同 id 已存在则跳过
      const required = ['id', 'name', 'modeShort'];
      if (required.some(k => !item[k]) || !Array.isArray(item.constraints) || !Array.isArray(item.scenarios) || !Array.isArray(item.depts)) {
        console.warn(`[workbench] 跳过配置不完整的文件：${file}`);
        continue;
      }
      if (item.depts.some(d => !Array.isArray(d.roles) || d.roles.some(r => !Array.isArray(r) || r.length < 2))) {
        console.warn(`[workbench] 跳过 roles 格式错误的文件（需 [name, focus] 二元组）：${file}`);
        continue;
      }
      seen.add(item.id);
      extra.push(item);
    } catch (err) {
      console.warn(`[workbench] 解析失败，跳过 ${file}：${err.message}`);
    }
  }
  return extra;
}
const ALL_INDUSTRIES = [...INDUSTRIES, ...loadWorkbenchIndustries()];

// 稳定哈希：保证同一岗位每次生成结果一致
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function pick(arr, seed, n) {
  const res = [];
  const used = new Set();
  let s = seed;
  while (res.length < n && used.size < arr.length) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const idx = s % arr.length;
    if (!used.has(idx)) { used.add(idx); res.push(arr[idx]); }
  }
  return res;
}

// 九阶段问题模板：每个模板 = { q: 问题, a: 回答要点[] }
// 占位符：{ind}=行业名 {role}=岗位 {focus}=岗位关注 {s1..s4}=价值场景 {c1..c4}=硬约束 {base}=基线 {fail}=失败代价
const T = {
  S1: [
    { q: '我们这个行业场景这么多，{ind}到底能不能用 AI 解决？先做哪个最能在核心业务周期内见效？', a: ['结论先行：先给"能做/先做哪个"的判断与代价，按价值场景 {s1} 优先', '判断依据四维：高频、数据现成、风险可控、可量化，结合基线 {base}', '明确硬约束 {c1} 为一票否决，书面确认后才推进'] },
    { q: '这个项目到底谁在用、谁买单、谁审批？{role}在这条决策链里算什么角色？', a: ['按使用/买单/审批/保密/IT 五类角色画决策链', '明确 {role} 的关注点：{focus}', '指出可能的阻挠者（习惯/合规/运维负担）并给参与方式'] },
    { q: '现在做 {s1} 靠的是老师傅经验和人工翻找，这个痛点到底有多痛、值不值得做？', a: ['用数字 quantify 现状：{base}', '区分"高频刚需"与"偶发痛点"，优先前者', '把"知识随人流失"风险纳入价值论证'] },
    { q: '都说要合规/安全，{c1} 这条红线在我们决策里是不是一票否决？谁来拍板？', a: ['确认红线归属与一票否决权，决策链单列该角色', '把 {c1} 写进需求 Must-have', '给出"不满足即停止"的书面确认机制'] },
    { q: '一线人员 AI 接受度怎么样？会不会系统上了大家还是靠老办法？', a: ['评估 {role} 等一线用户的采纳意愿', '识别"不用反而别扭"的落地判据', '把培训与激励前置到推广阶段设计'] },
    { q: '我们 {ind} 的 {s2} 场景，现在数据散在哪些系统？有没有可能短期接不上？', a: ['盘点数据源现状与完整度', '识别接不上的数据与替代方案', '给出分期接入的优先级建议'] },
  ],
  S2: [
    { q: '你说要量化目标，{s1} 现在平均多久、想降到多久？这个数怎么测才可信？', a: ['把目标写成 X→Y，参照基线 {base}', '测量口径双方确认，样本量达标', '所有未定数字标 [需确认]，不现场编造'] },
    { q: '如果 AI 给出错误结果，在 {ind} 会有什么后果？{role}能接受的兜底是什么？', a: ['量化失败代价：{fail}', '定义兜底要求与 HITL 复核环节', '把严重后果映射为一票否决红线'] },
    { q: '我们要不要接公网大模型"更聪明"一点？会不会违反 {c1}？', a: ['书面否决联网/外发，离线私有化为硬约束', '给出"小模型+规则"的替代路径', '说明合规收益 > 模型能力边际提升'] },
    { q: '数据源里哪些含敏感信息、哪些有版权或授权问题？{role}这边怎么定性？', a: ['逐类梳理数据源密级与授权状况', '敏感/受控数据单独隔离，不进通用检索库', '把 {c2} 类约束写入数据治理要求'] },
    { q: '上线后谁运营？{role}和合规/IT 的接口人分别是谁？', a: ['明确运营主体与各方接口人', '把接口人写入决策链与交接文档', '定义错误上报与纠正流程'] },
    { q: '需求文档里哪些是 Must-have？{c3} 这类写操作限制要不要写进去？', a: ['Must-have 含强制过滤、全量审计、离线/只读', '把 {c3} 等非目标与写操作限制书面化', '7 节需求文档逐条对齐确认'] },
  ],
  S3: [
    { q: '方案里说的"本体建模"到底是什么意思？为什么 {ind} 要先建本体再接数据？', a: ['解释本体四件套：对象/属性/链接/动作', '结合 {ind} 核心对象（型号/单证/病历等）举例', '强调"数据乱且敏感时先建本体"的原则'] },
    { q: '{s3} 这类场景，AI 只能生成草稿、不能自动发布/下单，这个边界方案里怎么体现？', a: ['动作定义为只读/生成草稿，不自动发布', '关键动作走 HITL 人工确认', '把权威口径源与人工复核写进架构'] },
    { q: '不同密级/权限的数据混在一个库里怎么隔离？{role}会不会看到不该看的？', a: ['把密级/权限作为一等属性 + 强制过滤', '越权访问检测入架构与验收，不只靠流程', '参考多租户 tenant 隔离思路'] },
    { q: '置信度低或超时的时候系统怎么办？会不会给出不可靠的结果误导业务？', a: ['给出架构默认：≥0.90 自动、0.70–0.90 人工复核、<0.70 人工', '超时降级到人工/检索兜底', '不确定性环节强制 HITL'] },
    { q: '路线图 M1–M4 怎么排？{role}什么时候能看到第一版可用成果？', a: ['M1 数据梳理 / M2 离线 POC / M3 小范围灰度 / M4 扩量', '每阶段退出条件清楚、可验收', '先做 {s1} 让价值快速可见'] },
    { q: '这个方案会不会太重？{ind} 真的需要上复杂 Agent，还是规则就够？', a: ['复杂度是成本，能否小模型+规则先满足', '用真实问答 A/B 验证必要性', '给出可回退的轻量化路径'] },
  ],
  S4: [
    { q: '模型选多大？在 {ind} 的离线/隔离环境下显存和吞吐怎么算得清？', a: ['用公式推导权重显存/KV Cache/吞吐', '硬件价格与吞吐标 [需确认]', '禁止跨机 TP，单卡放不下先量化'] },
    { q: '图纸/单证/扫描件里的表格文字怎么解析？{s1} 场景解析错了怎么办？', a: ['说明 OCR/版面解析方案与切块策略', '解析质量纳入 A/B 评测', '低置信解析结果人工复核'] },
    { q: '选型凭什么定？有没有 {ind} 真实数据的对比依据，而不是拍脑袋？', a: ['用 ≥100 条真实技术问答做离线 A/B', '同脚本同数据集、可复现', '精度/性能/成本三维对比表'] },
    { q: '{c4} 这类约束下，离线部署需要哪些组件？介质怎么登记校验？', a: ['列清权重/镜像/依赖离线导入清单', '校验和 + 介质登记 + 全程留痕', '具体流程按客户保密规定标 [需确认]'] },
    { q: '审计要记哪些字段？{role}这边后续追溯查证够不够用？', a: ['审计字段：request_id/timestamp/model_version/prompt_hash/置信度/是否人工介入', '字段齐全率纳入验收', '满足 {c4} 的追溯要求'] },
  ],
  S5: [
    { q: '离线部署具体怎么落地？每一步的验证命令和预期输出能给到 {role}吗？', a: ['给出可复制的部署命令清单与每步验证', '镜像/权重/依赖离线导入 + 校验和', '全程记录供交接与保密审查'] },
    { q: '出故障怎么办？OOM、解析乱码、服务起不来，{role}怎么快速判断？', a: ['给出排障手册：OOM/NCCL//dev/shm/乱码', '每类故障的定位与恢复步骤', '写操作需权限校验 + 审计留痕'] },
    { q: '强制过滤在存储和检索层怎么落地？{c1} 会不会只是流程上说说？', a: ['架构层强制过滤，不只流程约束', '越权检测有验证命令', '所有访问按保密规定留痕、字段齐全'] },
    { q: '出问题多久能回滚？{ind} 的业务能不能接受这个中断窗口？', a: ['回滚 5 分钟可执行并演练', '上一版本镜像与权重保留', '回滚过程同样全程留痕'] },
    { q: '部署期间会不会影响现有系统？{role}这边要不要停业务配合？', a: ['只读拉取、受限回写，不干扰生产', '灰度切换避免业务高峰', '给出对 {role} 的最小配合要求'] },
  ],
  S6: [
    { q: 'POC 测哪几个场景？{s1} 和 {s2} 都要覆盖吗？多久出结果？', a: ['设计 3–4 周离线 POC', '2–4 个场景：常态检索/版本辨析/应拒答/越权拦截', '覆盖 {s1} 主场景与红线用例'] },
    { q: '成功标准怎么定？只测准确率够不够，{c1} 相关红线怎么验？', a: ['Context Recall≥0.80、Faithfulness≥0.85、任务完成率≥80%', '越权命中=0、审计完整率=100% 为一票否决', '无 P0 安全事件、任何外发直接失败'] },
    { q: '验收标准谁来签字？{role}和合规方怎么一起锁标准？', a: ['双方（含合规/保密）签字锁定标准', '标准冻结后变更需重新确认', '验收报告三张表有数字与口径'] },
    { q: '{fail} 这类事故在 POC 里怎么模拟验证兜底是否有效？', a: ['构造失败用例验证 HITL 与兜底', '越权/错误引用/无留痕均设红线', '一票否决项不达标即判失败'] },
  ],
  S7: [
    { q: '上线灰度怎么放？5%→100% 每一步 {role}看什么指标、谁有权放量？', a: ['5%→25%→50%→100% 分阶段灰度', '每步观察 10–30min，明确放量权限', 'maxUnavailable:0 + maxSurge:1'] },
    { q: '监控告警配哪几条？{ind} 出问题能不能第一时间发现？', a: ['四条告警：TTFT P99/显存/Xid/队列', '+ 越权尝试 + 审计完整率实时监控', '运行基线用实测数字（QPS/TTFT/显存/错误率）'] },
    { q: '上线后版本怎么追溯？模型和数据的版本乱了怎么查？', a: ['模型与数据版本可追溯', '保留上一版本支持 5 分钟回滚', 'readiness 延迟 ≥ 模型加载时间'] },
    { q: '离线环境怎么做压测？别拿理论峰值忽悠 {role}。', a: ['vLLM benchmark + k6/Locust 实测', '不用理论峰值外推', '给出真实 QPS/延迟/显存基线'] },
  ],
  S8: [
    { q: 'ROI 怎么算？{s1} 省下来的时间真能折算成钱吗？单价谁定？', a: ['ROI=(月度人力节省+额外收入−AI 总成本)/AI 总成本', '三维度：成本/收入/质量，单价标 [需确认]', '不拿 POC 小样本外推全量'] },
    { q: '隐性成本算进去了吗？介质管理、合规审查、培训运维这些都是钱。', a: ['把介质/审查/培训/运维计入成本', '过度乐观打折，保守外推', '所有参数可审计、来源清楚'] },
    { q: '{fail} 这类事故如果减少，质量收益怎么谨慎折算？', a: ['用事故率下降估算质量收益', '避免把无关改善归因到 AI', '给出置信区间与假设'] },
    { q: '{role}这边投入了多少人力？这部分成本谁承担、怎么计入？', a: ['核算 {role} 等一线参与人力', '明确成本归口部门', '计入培训与采纳运营成本'] },
  ],
  S9: [
    { q: '上线后工程师还是靠老办法怎么办？{role}怎么发现并干预？', a: ['采纳率为主指标，不写查询条数', '定义"不用反而别扭"的落地判据', '培训/反馈/激励三管齐下'] },
    { q: '培训要包含哪些 {c1} 要求？错误引用怎么上报纠正？', a: ['培训含合规红线与错误上报路径', '如何报告错误引用纳入日常', '把保密/合规要求写进培训材料'] },
    { q: '从一个部门扩到全公司，哪些能复用、哪些必须重做？', a: ['可复用：本体/离线部署包/审计组件', '必须重做：权限规则/介质流程/数据口径', '沉淀现场经验为可复用能力'] },
    { q: '怎么证明这个项目值得继续投入、值得推广到别的单位？', a: ['用采纳率与 ROI 双证据', '三条自查通过（价值/合规/可复用）', '形成可向管理层汇报的成果包'] },
  ],
};

function fill(tpl, ctx) {
  return tpl.replace(/\{(\w+|\d+)\}/g, (_, k) => ctx[k] ?? '');
}

function buildFaqs(ind, roleName, focus) {
  const seed = hash(ind.id + '|' + roleName);
  const ctx = {
    ind: ind.name, role: roleName, focus,
    s1: ind.scenarios[0] || '核心场景',
    s2: ind.scenarios[1] || '重点场景',
    s3: ind.scenarios[2] || '扩展场景',
    s4: ind.scenarios[3] || '延伸场景',
    c1: ind.constraints[0] || '合规红线',
    c2: ind.constraints[1] || '数据约束',
    c3: ind.constraints[2] || '操作约束',
    c4: ind.constraints[3] || '追溯要求',
    base: ind.baseline, fail: ind.failure,
  };
  // 每个阶段 1 条（9 条），再从高频阶段 S1/S2/S3 补 1 条 → 共 10 条
  const out = [];
  const order = ['S1','S2','S3','S4','S5','S6','S7','S8','S9'];
  order.forEach((st, i) => {
    const bank = T[st];
    const chosen = bank[(seed + i * 7) % bank.length];
    out.push({ id: `${ind.id}-${hash(roleName)}-${st}-${i}`, stage: st,
      question: fill(chosen.q, ctx), answerPoints: chosen.a.map(x => fill(x, ctx)) });
  });
  // 补第 10 条：S2（需求拆解最常见追问）
  const extra = T.S2[(seed >>> 3) % T.S2.length];
  out.push({ id: `${ind.id}-${hash(roleName)}-S2x`, stage: 'S2',
    question: fill(extra.q, ctx), answerPoints: extra.a.map(x => fill(x, ctx)) });
  return out;
}

const dataset = ALL_INDUSTRIES.map(ind => {
  let roleCount = 0, faqCount = 0;
  const depts = ind.depts.map(d => ({
    name: d.name,
    roles: d.roles.map(([name, focus]) => {
      roleCount++;
      const faqs = buildFaqs(ind, name, focus);
      faqCount += faqs.length;
      return { name, focus, faqs };
    }),
  }));
  return {
    id: ind.id, code: ind.code, name: ind.name, title: ind.title,
    mode: ind.mode, modeShort: ind.modeShort,
    constraints: ind.constraints, scenarios: ind.scenarios,
    baseline: ind.baseline, failure: ind.failure, nonGoals: ind.nonGoals,
    roleCount, faqCount, depts,
  };
});

const outputPath = fileURLToPath(new URL('../src/data/industries.json', import.meta.url));
fs.writeFileSync(outputPath, JSON.stringify({ stages: STAGES, industries: dataset }, null, 2));
const totalRoles = dataset.reduce((s, d) => s + d.roleCount, 0);
const totalFaqs = dataset.reduce((s, d) => s + d.faqCount, 0);
console.log(`生成完成：行业 ${dataset.length}（内置 ${INDUSTRIES.length} + 工作台 ${dataset.length - INDUSTRIES.length}），岗位 ${totalRoles}，FAQ ${totalFaqs}`);
console.log('每行业岗位/FAQ:', dataset.map(d => `${d.code} ${d.name} ${d.roleCount}/${d.faqCount}`).join(' | '));
