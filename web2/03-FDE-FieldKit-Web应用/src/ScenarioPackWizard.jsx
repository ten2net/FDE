import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Loader2, Download, CheckCircle2, AlertTriangle } from 'lucide-react';
import { askAgentJob, artifactUrl, fetchScenarioPacks, isRemoteConfigured, listActiveJobs } from './agent.js';
import tree from './data/gbt4754-tree.json';

// 任务进度阶段中文标签（后端 stage → 文案）。注意：与 agent.js 的九步 FAQ STAGE_LABEL 不是一回事。
const PROGRESS_STAGE_LABEL = {
  queued: '排队中', running: '启动中', starting: '启动中',
  generating: '生成内容', artifact: '写入产物', persisted: '落盘中',
  done: '完成', error: '出错',
};

// AI 创作向导：国民经济三级行业选择 → 驱动 agent 用 fde-industry-pack skill 生成案例包
export default function ScenarioPackWizard({ onGenerated, onRefresh }) {
  const [l1Code, setL1Code] = useState('');
  const [l2Code, setL2Code] = useState('');
  const [l3Code, setL3Code] = useState('');
  const [status, setStatus] = useState('idle'); // idle | running | completed | failed
  const [jobId, setJobId] = useState(null);
  const [events, setEvents] = useState([]);
  const [answer, setAnswer] = useState('');
  const [artifacts, setArtifacts] = useState([]);
  const [persisted, setPersisted] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [activeJob, setActiveJob] = useState(null); // 后端活跃场景包任务（按钮禁用与进度的单一真源）
  const logRef = useRef(null);

  // 每 2s 侦听当前用户的活跃场景包任务：控制按钮可用性 + 展示进度。
  // SSE 仅负责日志与产物展示；按钮/进度以 activeJob 为准，避免两套状态互相打架。
  useEffect(() => {
    let alive = true;
    let timer = null;
    const tick = async () => {
      const jobs = await listActiveJobs();
      if (!alive) return;
      // 优先展示自己刚提交的任务（jobId 命中），否则取第一条
      const mine = jobId && jobs.find(j => j.jobId === jobId);
      setActiveJob(mine || jobs[0] || null);
      timer = setTimeout(tick, 2000);
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [jobId]);

  const l1List = tree.industries;
  const l2List = useMemo(() => l1List.find(x => x.code === l1Code)?.children || [], [l1Code]);
  const l3List = useMemo(() => l2List.find(x => x.code === l2Code)?.children || [], [l2List, l2Code]);
  const path = useMemo(() => {
    const l1 = l1List.find(x => x.code === l1Code);
    const l2 = l2List.find(x => x.code === l2Code);
    const l3 = l3List.find(x => x.code === l3Code);
    return l1 && l2 && l3 ? { l1, l2, l3, code: l3.code, slug: l3.slug } : null;
  }, [l1List, l2List, l3List, l1Code, l2Code, l3Code]);

  function chooseL1(code) { setL1Code(code); setL2Code(''); setL3Code(''); }
  function chooseL2(code) { setL2Code(code); setL3Code(''); }

  function pushEvent(ev) {
    setEvents(prev => [...prev.slice(-60), ev]);
    if (ev.type === 'assistant.delta' && ev.text) setAnswer(prev => prev + ev.text);
    if (ev.type === 'artifact.created') {
      setArtifacts(prev => [...prev, { name: ev.name, at: ev.at }]);
    }
    if (ev.type === 'pack.persisted') setPersisted(ev);
    if (ev.type === 'pack.invalid') setError('产物校验失败：' + (ev.errors || []).join('；'));
    if (ev.type === 'pack.workbench.invalid') setError('工作台配置未落盘：' + (ev.errors || []).join('；') + '（场景包不受影响）');
  }

  async function generate() {
    if (!path) { setError('请先完整选择一级、二级、三级行业'); return; }
    if (!isRemoteConfigured()) { setError('未配置后端 Agent，无法生成案例包（请部署时设置 VITE_AGENT_API_BASE）'); return; }
    setError(''); setAnswer(''); setEvents([]); setArtifacts([]); setPersisted(null); setLoaded(false);
    setStatus('running');
    const industryPath = {
      l1: { name: path.l1.name, code: path.l1.code },
      l2: { name: path.l2.name, code: path.l2.code },
      l3: { name: path.l3.name, code: path.l3.code, slug: path.l3.slug, shortName: path.l3.shortName },
    };
    try {
      await askAgentJob({
        taskType: 'scenario-pack',
        industryPath,
        question: `用 fde-industry-pack skill 生成「${path.l1.name}/${path.l2.name}/${path.l3.name}」行业案例包`,
        onJob: setJobId,
        onStatus: s => setStatus(s === 'completed' ? 'completed' : s),
        onEvent: pushEvent,
      });
      setStatus('completed');
      onRefresh?.(); // 刷新可加载案例包列表（后端已先落盘）
    } catch (e) {
      setStatus('failed');
      setError(e?.message || '生成失败');
    }
  }

  async function loadGenerated() {
    try {
      const packs = await fetchScenarioPacks();
      const match = packs.find(p => p.valid && p.pack?.industry?.name?.includes(path?.l3?.shortName || path?.l3?.name));
      const pack = (persisted && packs.find(p => p.file === persisted.file)?.pack) || match?.pack || packs.find(p => p.valid)?.pack;
      if (!pack) { setError('未找到刚生成的案例包，请稍后刷新重试'); return; }
      onGenerated?.(pack);
      setLoaded(true);
    } catch (e) { setError(e?.message || '载入失败'); }
  }

  // 后端活跃任务是按钮禁用的单一真源；status==='running' 仅作 SSE 已开始但轮询未返回的过渡兜底
  const busy = !!activeJob || status === 'running';

  return <section className="studio-section wizard-panel">
    <h3>AI 创作向导 <small>选择国民经济三级行业，由 agent 用 fde-industry-pack skill 生成案例包</small></h3>
    <div className="wizard-row">
      <label>一级门类<select className="wizard-select" value={l1Code} onChange={e => chooseL1(e.target.value)} disabled={busy}>
        <option value="">请选择</option>
        {l1List.map(l1 => <option key={l1.code} value={l1.code}>{l1.code} {l1.name}</option>)}
      </select></label>
      <label>二级大类<select className="wizard-select" value={l2Code} onChange={e => chooseL2(e.target.value)} disabled={busy || !l1Code}>
        <option value="">请选择</option>
        {l2List.map(l2 => <option key={l2.code} value={l2.code}>{l2.code} {l2.name}</option>)}
      </select></label>
      <label>三级中类<select className="wizard-select" value={l3Code} onChange={e => setL3Code(e.target.value)} disabled={busy || !l2Code}>
        <option value="">请选择</option>
        {l3List.map(l3 => <option key={l3.code} value={l3.code}>{l3.code} {l3.name}</option>)}
      </select></label>
    </div>
    <div className="wizard-actions">
      <button className="btn-primary wizard-generate" disabled={busy || !path} onClick={generate}>
        {busy ? <><Loader2 size={14} className="spin"/> 生成中…</> : <><Sparkles size={14}/> 生成案例包</>}
      </button>
      {status === 'completed' && <span className="wizard-badge"><CheckCircle2 size={13}/> 生成完成</span>}
      {status === 'failed' && <span className="wizard-badge bad"><AlertTriangle size={13}/> 生成失败</span>}
      {persisted && <button className="btn-ghost" onClick={loadGenerated}>
        {loaded ? <><CheckCircle2 size={13}/> 已载入</> : <><Download size={13}/> 一键载入到编辑器</>}
      </button>}
    </div>
    {activeJob && <div className="wizard-progress">
      <span className="onto-progress-text">
        {PROGRESS_STAGE_LABEL[activeJob.stage] || '处理中'} · 约 {activeJob.progress}%
      </span>
      <div className="onto-progress"><div style={{ width: `${activeJob.progress}%` }}/></div>
    </div>}
    {persisted && <div className="wizard-note">
      <b>三产物已生成：</b>{(persisted.artifacts || []).join('、') || 'preview.md'}。
      场景包已自动加载到场景工作室；<b>行业工作台</b>需宿主运行 <code>node scripts/gen-data.mjs</code> 合并 <code>{persisted.workbenchFile || '<slug>.workbench.json'}</code> 后才会生效。
    </div>}
    {answer && <div className="wizard-log" ref={logRef}>{answer}</div>}
    {artifacts.length > 0 && <div className="wizard-artifacts">
      {artifacts.map((a, i) => <a key={i} className="wizard-artifact" href={artifactUrl(jobId, a.name)} download>
        <Download size={12}/> 下载产物：{a.name}
      </a>)}
    </div>}
    {error && <div className="studio-error">{error}</div>}
  </section>;
}
