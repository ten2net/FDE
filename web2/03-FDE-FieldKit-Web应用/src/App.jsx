import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard, Building2, Shield, Target, Search, BookOpen, Bookmark, BookmarkCheck,
  Bot, Send, Sparkles, ChevronRight, ChevronDown, X, Menu, Compass, GraduationCap,
  Play, RotateCcw, CheckCircle2, Circle, Download, Command, Filter, Layers3,
  MessageSquareText, ArrowLeft, ExternalLink, Copy, Check, Trophy, Flame,
  BrainCircuit, ListTree, Lightbulb, PanelRightClose, PanelRightOpen, Home, Star,
  TrendingUp, BatteryCharging, Dna, Cog, ShoppingCart, Zap, HeartPulse,
  Landmark, Truck, Moon, Sun, BriefcaseBusiness, FilePlus2, Users, Network,
} from 'lucide-react';
import data from './data/industries.json';
import { askAgent, askAgentJob, submitApproval, cancelJob, artifactUrl, getAgentMode, setAgentMode, isRemoteConfigured, fetchScenarioPacks, STAGE_LABEL } from './agent.js';
import ProjectView from './ProjectView.jsx';
import { evaluatePractice, createProject } from './project.js';
import { createLearningBackup, downloadLearningBackup, migratePracticeHistory } from './learning.js';
import ScenarioStudio from './ScenarioStudio.jsx';
import { createBlankScenario } from './scenario.js';
import TeamView from './TeamView.jsx';
import OntologyView from './OntologyView.jsx';

const STAGES = data.stages;
const INDS = data.industries;
// 统计数字全部从数据动态计算，避免新增行业后硬编码过时（原先 10 行业 / 970 问题）。
const TOTAL_INDS = INDS.length;
const TOTAL_FAQS = INDS.reduce((s,i)=>s+(i.faqCount||0),0);
const STAGE_COLOR = {
  S1:'#2563eb', S2:'#7c3aed', S3:'#0891b2', S4:'#059669', S5:'#d97706',
  S6:'#dc2626', S7:'#db2777', S8:'#65a30d', S9:'#4f46e5',
};
const IND_ICON = { securities:TrendingUp, defense:Shield, newenergy:BatteryCharging, biopharma:Dna, discrete:Cog,
  retail:ShoppingCart, energy:Zap, healthcare:HeartPulse, government:Landmark, logistics:Truck,
  'higher-education':GraduationCap, 'real-estate':Building2 };
const IndIcon = ({ id, size=22 }) => { const C = IND_ICON[id] || Layers3; return <C size={size}/>; };
const IND_COLOR = { securities:'#0ea5e9', defense:'#475569', newenergy:'#16a34a', biopharma:'#7c3aed',
  discrete:'#d97706', retail:'#ec4899', energy:'#eab308', healthcare:'#14b8a6',
  government:'#2563eb', logistics:'#f97316',
  'higher-education':'#8b5cf6', 'real-estate':'#0891b2' };
// 兜底色：任何未映射行业（含 AI 向导新生成行业）都用一个在浅/深主题下都可辨的主色，
// 避免 --accent 缺失时 .org-root 背景透明 + 白字导致「白底白字」看不清。
const DEFAULT_ACCENT = '#2563eb';
const accentOf = (id) => IND_COLOR[id] || DEFAULT_ACCENT;

// ---------- 响应式 / 主题 ----------
function useMediaQuery(query) {
  const [match, setMatch] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    const m = window.matchMedia(query);
    const h = e => setMatch(e.matches);
    setMatch(m.matches);
    m.addEventListener('change', h);
    return () => m.removeEventListener('change', h);
  }, [query]);
  return match;
}

// 主题：缺省浅色；localStorage 持久化；?theme= 覆盖
function useTheme() {
  const [theme, setTheme] = useState(() => {
    let saved = 'light';
    try { saved = localStorage.getItem('fdekit_theme') || 'light'; } catch {}
    const fromUrl = new URLSearchParams(window.location.search).get('theme');
    return fromUrl === 'dark' || fromUrl === 'light' ? fromUrl : (saved === 'dark' ? 'dark' : 'light');
  });
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('fdekit_theme', theme); } catch {}
  }, [theme]);
  const toggle = () => setTheme(t => t === 'dark' ? 'light' : 'dark');
  return [theme, toggle];
}

// ---------- 持久化 hook ----------
function usePersist(key, init) {
  const [v, setV] = useState(() => {
    try {
      const s = localStorage.getItem('fdekit_' + key);
      if (!s) return init;
      const parsed = JSON.parse(s);
      if (key === 'practice') {
        const migrated = migratePracticeHistory(parsed);
        localStorage.setItem('fdekit_' + key, JSON.stringify(migrated));
        return migrated;
      }
      // Set 类型：以 {__set:[...]} 形式持久化，读回时还原为 Set
      if (init instanceof Set && parsed && Array.isArray(parsed.__set)) return new Set(parsed.__set);
      return parsed;
    } catch { return init; }
  });
  useEffect(() => {
    try {
      const val = v instanceof Set ? { __set: [...v] } : v;
      localStorage.setItem('fdekit_' + key, JSON.stringify(val));
    } catch {}
  }, [key, v]);
  return [v, setV];
}

function mdToHtml(md) {
  const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return esc(md)
    .replace(/^## (.*)$/gm, '<h4>$1</h4>')
    .replace(/^> (.*)$/gm, '<blockquote>$1</blockquote>')
    .replace(/^- (.*)$/gm, '<li>$1</li>')
    .replace(/^(\d+)\. (.*)$/gm, '<div class="numli"><b>$1.</b> $2</div>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.*?)`/g, '<code>$1</code>')
    .replace(/\n\n/g, '<div class="gap"></div>');
}

// ---------- 顶部导航 ----------
function TopBar({ view, setView, onHome, globalOpen, setGlobalOpen, theme, onToggleTheme }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand" onClick={onHome}>
          <span className="brand-mark"><BrainCircuit size={20}/></span>
          <span className="brand-text">FDE <b>FieldKit</b></span>
        </button>
        <nav className="topnav">
          <button className={view==='home'?'on':''} onClick={onHome}><Home size={15}/> 行业工作台</button>
          <button className={view==='project'?'on':''} onClick={()=>setView('project')}><BriefcaseBusiness size={15}/> 实战项目</button>
          <button className={view==='studio'?'on':''} onClick={()=>setView('studio')}><FilePlus2 size={15}/> 场景工作室</button>
          <button className={view==='ontology'?'on':''} onClick={()=>setView('ontology')}><Network size={15}/> 本体建模</button>
          <button className={view==='team'?'on':''} onClick={()=>setView('team')}><Users size={15}/> 团队协作</button>
          <button className={view==='practice'?'on':''} onClick={()=>setView('practice')}><GraduationCap size={15}/> 模拟演练</button>
          <button className={view==='progress'?'on':''} onClick={()=>setView('progress')}><Trophy size={15}/> 学习进度</button>
        </nav>
        <div className="topactions">
          <button className="searchbtn" onClick={()=>setGlobalOpen(true)}>
            <Search size={15}/><span>全局检索 {TOTAL_FAQS}+ 问题</span><kbd>⌘K</kbd>
          </button>
          <a className="theme-btn topbar-ext" href="https://fde.luckybrother.cc" target="_blank" rel="noreferrer"
             aria-label="打开 FDE 知识库" title="FDE 知识库 · 学习资料与面试题库">
            <BookOpen size={16}/>
          </a>
          <button className="theme-btn" onClick={onToggleTheme} aria-label="切换主题">
            {theme === 'dark' ? <Sun size={16}/> : <Moon size={16}/>}
          </button>
        </div>
      </div>
    </header>
  );
}

// 手机端顶部栏：品牌 + 当前标题 + 搜索 + 主题切换
function MobileHeader({ view, onHome, onSearch, theme, onToggleTheme }) {
  const titles = { home:'行业工作台', wb:'行业工作台', project:'实战项目', studio:'场景工作室', ontology:'本体建模', team:'团队协作', practice:'模拟演练', progress:'学习进度' };
  return (
    <header className="mobile-header">
      <button className="brand" onClick={onHome} aria-label="返回首页">
        <span className="brand-mark"><BrainCircuit size={18}/></span>
      </button>
      <div className="mh-title"><b>FDE FieldKit</b><small>{titles[view] || '前台作战工具箱'}</small></div>
      <a className="mh-btn" href="https://fde.luckybrother.cc" target="_blank" rel="noreferrer"
         aria-label="打开 FDE 知识库" title="FDE 知识库"><BookOpen size={17}/></a>
      <button className="mh-btn" onClick={onSearch} aria-label="搜索"><Search size={17}/></button>
      <button className={'mh-btn ' + (theme==='dark'?'on':'')} onClick={onToggleTheme} aria-label="切换主题">
        {theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}
      </button>
    </header>
  );
}

// 手机端底部导航：工作台 / 演练 / 进度 / Agent
function BottomNav({ view, onHome, onProject, onStudio, onOntology, onTeam, onPractice, onProgress, onAgent }) {
  return (
    <nav className="bottom-nav">
      <button className={view==='home'||view==='wb'?'on':''} onClick={onHome}>
        <Home size={20}/><span>工作台</span>
      </button>
      <button className={view==='project'?'on':''} onClick={onProject}>
        <BriefcaseBusiness size={20}/><span>项目</span>
      </button>
      <button className={view==='studio'?'on':''} onClick={onStudio}>
        <FilePlus2 size={20}/><span>创作</span>
      </button>
      <button className={view==='ontology'?'on':''} onClick={onOntology}>
        <Network size={20}/><span>本体</span>
      </button>
      <button className={view==='team'?'on':''} onClick={onTeam}>
        <Users size={20}/><span>团队</span>
      </button>
      <button className={view==='practice'?'on':''} onClick={onPractice}>
        <GraduationCap size={20}/><span>演练</span>
      </button>
      <button className={view==='progress'?'on':''} onClick={onProgress}>
        <Trophy size={20}/><span>进度</span>
      </button>
      <button onClick={onAgent}><Bot size={20}/><span>Agent</span></button>
    </nav>
  );
}

// ---------- 首页：行业选择 ----------
function HomeView({ onPick, stats }) {
  return (
    <div className="page home">
      <section className="hero">
        <div className="hero-badge"><Sparkles size={13}/> 国际化 FDE 实战平台 · V0.5</div>
        <h1>从一个问题开始，<br/><span>掌握一门行业的 AI 落地。</span></h1>
        <p>覆盖 <b>{TOTAL_INDS} 个行业</b>、<b>{stats.roles} 个驻场岗位</b>、<b>{stats.faqs} 条</b>干系人高频追问。
           选行业 → 看问题 → 问 Agent → 进演练，把 FDE 的沟通与判断力练成肌肉记忆。</p>
        <div className="hero-stats">
          <div><b>{TOTAL_INDS}</b><span>行业场景</span></div>
          <div><b>{stats.roles}</b><span>干系人岗位</span></div>
          <div><b>{stats.faqs}</b><span>实战问题</span></div>
          <div><b>9</b><span>落地阶段</span></div>
        </div>
      </section>

      <div className="section-head">
        <div><h2>选择行业，进入作战室</h2><p>每个行业包含完整场景画像、九阶段问题清单与 Agent 应答</p></div>
      </div>

      <div className="ind-grid">
        {INDS.map(ind => (
          <button key={ind.id} className="ind-card" onClick={()=>onPick(ind.id)}
                  style={{'--accent': accentOf(ind.id)}}>
            <div className="ind-top">
              <span className="ind-icon" style={{color:accentOf(ind.id)}}><IndIcon id={ind.id} size={28}/></span>
              <span className="ind-code">案例 {ind.code}</span>
            </div>
            <h3>{ind.name}</h3>
            <p className="ind-mode">{ind.modeShort}</p>
            <div className="ind-tags">
              {ind.constraints.slice(0,2).map((c,i)=><span key={i} className="tag tag-red">{c}</span>)}
            </div>
            <div className="ind-scenarios">
              {ind.scenarios.slice(0,3).map((s,i)=><span key={i}>{i+1}. {s}</span>)}
            </div>
            <div className="ind-foot">
              <span><Layers3 size={13}/> {ind.roleCount} 岗位</span>
              <span><MessageSquareText size={13}/> {ind.faqCount} 问题</span>
              <span className="ind-enter">进入 <ChevronRight size={13}/></span>
            </div>
          </button>
        ))}
      </div>

      <section className="how">
        <div className="section-head"><div><h2>五步，把知识变成交付</h2><p>从"看懂"到"可复核项目简报"的进阶路径</p></div></div>
        <div className="how-grid">
          {[
            [Compass,'① 选行业','锁定行业场景与硬约束，明确作战边界'],
            [ListTree,'② 看问题','按岗位 × 阶段浏览干系人真实追问'],
            [Bot,'③ 问 Agent','一键获得专家级应答话术与要点'],
            [GraduationCap,'④ 进演练','角色扮演实战，逐项检查答案要点'],
            [BriefcaseBusiness,'⑤ 做项目','沉淀事实与假设，导出项目简报'],
          ].map(([Icon,t,d],i)=>(
            <div className="how-card" key={i}><span className="how-ico"><Icon size={20}/></span><h4>{t}</h4><p>{d}</p></div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ---------- 组织结构图导航（一级=部门，二级=岗位，点击岗位定位问题） ----------
function OrgChart({ ind, dept, focusRole, onDept, onRole }) {
  const accent = accentOf(ind.id);
  return (
    <section className="org-chart" style={{'--accent':accent}}>
      <div className="org-head">
        <div className="org-title"><Network size={16}/> 组织结构与干系人</div>
        <span className="org-hint">点击部门筛选 · 点击岗位定位该企业的问题</span>
      </div>
      <div className="org-body">
        <div className="org-root" title={ind.name}>
          <span className="org-root-ico"><IndIcon id={ind.id} size={18}/></span>
          <span>{ind.name}</span>
        </div>
        <div className="org-depts">
          {ind.depts.map(d=>{
            const deptOn = dept==='all' || dept===d.name;
            return (
              <div className={'org-dept '+(dept===d.name?'sel':'')} key={d.name}>
                <button className="org-dept-head" onClick={()=>onDept(dept===d.name?'all':d.name)}
                        title={'筛选 '+d.name}>
                  <span className="org-dept-dot"/>
                  <b>{d.name}</b>
                  <span className="org-dept-count">{d.roles.length} 岗</span>
                </button>
                <div className={'org-roles '+(deptOn?'':'dim')}>
                  {d.roles.map(r=>(
                    <button key={r.name}
                            className={'org-role '+(focusRole===r.name?'on':'')}
                            title={'关注：'+r.focus}
                            onClick={()=>onRole(r.name, d.name)}>
                      <span className="org-role-name">{r.name}</span>
                      <span className="org-role-faqs">{r.faqs.length}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ---------- 行业工作台 ----------
function Workbench({ ind, onBack, onAsk, saved, toggleSave, visited, markVisited, onPractice, onProject }) {
  const [dept, setDept] = useState('all');
  const [stage, setStage] = useState('all');
  const [q, setQ] = useState('');
  const [openRoles, setOpenRoles] = useState({});
  const [focusRole, setFocusRole] = useState('');

  useEffect(()=>{ markVisited(ind.id); },[ind.id]);
  useEffect(()=>{ setDept('all'); setStage('all'); setQ(''); setFocusRole(''); setOpenRoles({}); },[ind.id]);

  // 点击组织结构图二级节点：清除冲突筛选以确保该岗位可见，展开并滚动定位到其问题列表
  const focusOnRole = (roleName, deptName)=>{
    setDept(deptName); setStage('all'); setQ('');
    setOpenRoles(o=>({...o,[roleName]:true}));
    setFocusRole(roleName);
    setTimeout(()=>{
      const el = document.getElementById('role-'+roleName);
      if(el) el.scrollIntoView({behavior:'smooth',block:'center'});
    }, 80);
  };

  const roles = useMemo(()=>{
    const list = [];
    ind.depts.forEach(d=>{
      if(dept!=='all' && d.name!==dept) return;
      d.roles.forEach(r=>list.push({ ...r, dept:d.name }));
    });
    return list;
  },[ind, dept]);

  const filtered = useMemo(()=>{
    return roles.map(r=>{
      const faqs = r.faqs.filter(f=>
        (stage==='all'||f.stage===stage) &&
        (!q || (f.question+' '+f.answerPoints.join(' ')+' '+r.name).toLowerCase().includes(q.toLowerCase()))
      );
      return { ...r, faqs };
    }).filter(r=>r.faqs.length>0);
  },[roles, stage, q]);

  const totalShown = filtered.reduce((s,r)=>s+r.faqs.length,0);

  return (
    <div className="page workbench">
      <button className="backlink" onClick={onBack}><ArrowLeft size={15}/> 返回行业选择</button>

      <section className="wb-hero" style={{'--accent': accentOf(ind.id)}}>
        <div className="wb-hero-top">
          <span className="wb-ico" style={{color:accentOf(ind.id)}}><IndIcon id={ind.id} size={36}/></span>
          <div>
            <div className="wb-kicker">案例 {ind.code} · {ind.modeShort}</div>
            <h1>{ind.name}</h1>
          </div>
          <button className="btn-ghost wb-practice" onClick={()=>onProject(ind.id)}><BriefcaseBusiness size={14}/> 建立实战项目</button>
          <button className="btn-ghost" onClick={()=>onPractice(ind.id)}><Play size={14}/> 进入演练</button>
        </div>
        <p className="wb-mode">{ind.mode}</p>
        <div className="wb-grid">
          <div className="wb-block"><h4><Shield size={14}/> 硬约束</h4>{ind.constraints.map((c,i)=><span key={i} className="tag tag-red">{c}</span>)}</div>
          <div className="wb-block"><h4><Target size={14}/> 价值场景</h4>{ind.scenarios.map((s,i)=><span key={i} className="tag tag-blue">{i+1}. {s}</span>)}</div>
          <div className="wb-block wide"><h4><Flame size={14}/> 失败代价 / 非目标</h4><p>{ind.failure}</p><p className="muted">{ind.nonGoals.join(' · ')}</p></div>
        </div>
      </section>

      <div className="wb-layout">
        <div className="wb-main">
          <OrgChart ind={ind} dept={dept} focusRole={focusRole}
                    onDept={d=>setDept(d)} onRole={focusOnRole}/>
          <div className="filterbar">
            <select value={dept} onChange={e=>setDept(e.target.value)}>
              <option value="all">全部部门（{ind.depts.length}）</option>
              {ind.depts.map(d=><option key={d.name} value={d.name}>{d.name}</option>)}
            </select>
            <select value={stage} onChange={e=>setStage(e.target.value)}>
              <option value="all">全部阶段（9）</option>
              {STAGES.map(([c,n])=><option key={c} value={c}>{c} {n}</option>)}
            </select>
            <input value={q} onChange={e=>setQ(e.target.value)} placeholder="搜索问题、岗位、要点…"/>
            <span className="counter">显示 {filtered.length} 岗位 / {totalShown} 条</span>
          </div>

          <div className="stage-strip">
            {STAGES.map(([c,n])=>(
              <button key={c} className={'stage-chip '+(stage===c?'on':'')} style={{'--c':STAGE_COLOR[c]}}
                      onClick={()=>setStage(stage===c?'all':c)}>
                <span>{c}</span>{n}
              </button>
            ))}
          </div>

          <div className="role-list">
            {filtered.map(r=>{
              const isOpen = openRoles[r.name]!==false;
              return (
                <div className={'role-card '+(focusRole===r.name?'focus':'')} id={'role-'+r.name} key={r.name+ r.dept}>
                  <div className="role-head" onClick={()=>setOpenRoles(o=>({...o,[r.name]:!isOpen}))}>
                    <div className="role-title">
                      <span className="role-dept">{r.dept}</span>
                      <h3>{r.name}</h3>
                      <p>关注：{r.focus}</p>
                    </div>
                    <div className="role-meta">
                      <span>{r.faqs.length} 条</span>
                      {isOpen?<ChevronDown size={16}/>:<ChevronRight size={16}/>}
                    </div>
                  </div>
                  {isOpen && <div className="faq-list">
                    {r.faqs.map(f=>{
                      const isSaved = saved.has(f.id);
                      return (
                        <div className="faq-item" key={f.id}>
                          <div className="faq-q">
                            <span className="stage-badge" style={{background:STAGE_COLOR[f.stage]}}>{f.stage} {STAGE_LABEL[f.stage]}</span>
                            <p>{f.question}</p>
                            <div className="faq-actions">
                              <button className="askbtn" onClick={()=>onAsk(f, ind, r)}>
                                <Bot size={13}/> 让 FDE Agent 回答
                              </button>
                              <button className={'iconbtn '+(isSaved?'saved':'')} title={isSaved?'取消收藏':'收藏'}
                                      onClick={()=>toggleSave(f.id)}>
                                {isSaved?<BookmarkCheck size={15}/>:<Bookmark size={15}/>}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>}
                </div>
              );
            })}
            {filtered.length===0 && <div className="empty">没有匹配的岗位或问题，试试调整筛选条件。</div>}
          </div>
        </div>

      </div>
    </div>
  );
}

// ---------- Agent 对话面板（全局受控） ----------
function AgentPanel({ open, setOpen, askRef, defaultIndustry }) {
  const [msgs, setMsgs] = useState([]);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState('');
  const bodyRef = useRef(null);
  const curIndRef = useRef(defaultIndustry);
  const msgIdRef = useRef(0);
  const [mode, setMode] = useState(getAgentMode); // 'local' 静态话术（默认）| 'remote' 实时 Agent
  const remoteConfigured = isRemoteConfigured();
  const remoteOn = mode === 'remote' && remoteConfigured;

  function switchMode(next) {
    setAgentMode(next);
    setMode(next);
  }

  useEffect(()=>{ curIndRef.current = defaultIndustry; },[defaultIndustry]);
  useEffect(()=>{
    if(askRef) askRef.current = (faq, ind, role)=>{ curIndRef.current = ind; submit(faq, ind, role); };
  },[askRef]);
  useEffect(()=>{ bodyRef.current?.scrollTo({top:bodyRef.current.scrollHeight, behavior:'smooth'}); },[msgs, typing]);

  async function submit(faq, ind, role, customText) {
    if(!ind) return;
    const qText = customText || faq.question;
    const faqObj = faq || {question:qText, answerPoints:[], stage:'S2'};

    // 远程 Agent：流式渲染 + 工具活动 + 人工审批 + 产物
    if (remoteOn) {
      const userKey = `u${++msgIdRef.current}`;
      const agentKey = `a${msgIdRef.current}`;
      setMsgs(m=>[
        ...m,
        {id:userKey, role:'user', text:qText, stage:faqObj.stage, roleName:role?.name},
        {id:agentKey, role:'agent', html:'', streaming:true, tools:[], approvals:[], artifacts:[], jobId:null},
      ]);
      setTyping(true);
      let acc = '';
      const patch = (fn) => setMsgs(m=>m.map(x => x.id === agentKey ? fn(x) : x));
      try {
        await askAgentJob({
          faq: faqObj, industry: ind, question: qText,
          onJob:(jobId)=> patch(x => ({...x, jobId})),
          onEvent:(ev)=>{
            if (ev.type.startsWith('job.')) {
              const st = ev.type.slice(4);
              if (['queued','running','retry','cancelled','timeout','interrupted','failed'].includes(st)) {
                patch(x => ({...x, jobStatus: st}));
              }
            } else if (ev.type === 'assistant.delta' && ev.text) {
              acc += ev.text;
              const text = acc;
              patch(x => ({...x, html: mdToHtml(text)}));
            } else if (ev.type === 'tool.started') {
              patch(x => ({...x, tools:[...(x.tools||[]), {id:ev.toolUseId||`t${Date.now()}`, name:ev.toolName, input:ev.input, status:'running'}]}));
            } else if (ev.type === 'tool.completed') {
              patch(x => ({...x, tools:(x.tools||[]).map(t => (ev.toolUseId ? t.id===ev.toolUseId : t.name===ev.toolName && t.status==='running') ? {...t, status: ev.error ? 'error' : 'done', durationMs: ev.durationMs, error: ev.error} : t)}));
            } else if (ev.type === 'approval.required') {
              patch(x => ({...x, approvals:[...(x.approvals||[]), {id:ev.approvalId, toolName:ev.toolName, reason:ev.reason, input:ev.input, timeoutMs:ev.timeoutMs, status:'pending'}]}));
            } else if (ev.type === 'approval.decided' || ev.type === 'approval.timeout') {
              patch(x => ({...x, approvals:(x.approvals||[]).map(a => a.id===ev.approvalId ? {...a, status: ev.decision || 'timeout'} : a)}));
            } else if (ev.type === 'artifact.created') {
              patch(x => ({...x, artifacts:[...(x.artifacts||[]), {name:ev.name, path:ev.path}]}));
            }
          },
          onStatus:(s)=>{ if (['completed','failed','cancelled','interrupted'].includes(s)) setTyping(false); },
        });
        setTyping(false);
        patch(x => ({...x, html: acc ? mdToHtml(acc) : '<p>（无应答内容）</p>', streaming:false}));
      } catch(e) {
        setTyping(false);
        patch(x => ({...x, html:`<p>应答出错：${e.message}</p>`, streaming:false}));
      }
      return;
    }

    // 本地回退：一次性整段渲染
    setMsgs(m=>[...m, {role:'user', text:qText, stage:faq?.stage, roleName:role?.name}]);
    setTyping(true);
    try {
      const ans = await askAgent({ faq: faqObj, industry:ind, mode });
      setTyping(false);
      setMsgs(m=>[...m, {role:'agent', html:mdToHtml(ans)}]);
    } catch(e) {
      setTyping(false);
      setMsgs(m=>[...m, {role:'agent', html:`<p>应答出错：${e.message}</p>`}]);
    }
  }

  if(!open) return (
    <button className="agent-fab" onClick={()=>setOpen(true)}><Bot size={20}/><span>问 Agent</span></button>
  );

  return (
    <aside className="agent-panel">
      <div className="agent-head">
        <div className="agent-id"><span className="agent-avatar"><Bot size={18}/></span>
          <div><b>FDE Agent</b><small>专家知识应答 · 离线可用</small></div></div>
        <button className="iconbtn" onClick={()=>setOpen(false)}><PanelRightClose size={18}/></button>
      </div>
      <div className="agent-mode-switch" role="group" aria-label="应答模式">
        <button className={mode==='local'?'active':''} onClick={()=>switchMode('local')}
                title="预置逐题话术，完全离线、瞬时返回">静态话术</button>
        <button className={mode==='remote'?'active':''} onClick={()=>switchMode('remote')}
                disabled={!remoteConfigured}
                title={remoteConfigured?'实时调用 CodeBuddy Agent（流式/查资料/审批/产物）':'未配置后端，请在部署时设置 VITE_AGENT_API_BASE'}>实时 Agent{!remoteConfigured?'（未配置）':''}</button>
      </div>
      <div className="agent-tip"><Lightbulb size={13}/> {mode==='local'
        ? '当前为静态话术：按预置的逐题规范话术作答，离线可用。'
        : '当前为实时 Agent：流式生成，可查资料、生成文档并经人工批准后执行。'}</div>
      <div className="agent-body" ref={bodyRef}>
        {msgs.length===0 && <div className="agent-empty">
          <span><Sparkles size={26}/></span>
          <h4>我是你的 FDE 搭档</h4>
          <p>在工作台选择一个问题让我回答，或直接提问行业落地、干系人沟通、合规红线等问题。</p>
          <div className="agent-suggest">
            {['先上哪个价值场景最见效？','红线如何落到验收标准？','如何解释本体建模？'].map((s,i)=>(
              <button key={i} onClick={()=>submit({question:s,stage:'S1',answerPoints:[]}, curIndRef.current,{})}>{s}</button>
            ))}
          </div>
        </div>}
        {msgs.map((m,i)=> m.role==='user' ? (
          <div className="msg user" key={m.id || i}>
            {m.stage && <span className="msg-tag">{m.stage} {STAGE_LABEL[m.stage]}</span>}
            <div className="bubble">{m.text}</div>
          </div>
        ) : (
          <div className="msg agent" key={m.id || i}>
            <span className="mini-avatar"><Bot size={13}/></span>
            <div className="agent-msg-wrap">
              {(m.jobStatus && m.jobStatus !== 'completed') && <div className="agent-job-status">
                <span className={`job-status s-${m.jobStatus}`}>{{queued:'排队中',running:'执行中',retry:'重试中',cancelled:'已取消',timeout:'已超时',interrupted:'已中断',failed:'失败'}[m.jobStatus] || m.jobStatus}</span>
                {['queued','running','retry'].includes(m.jobStatus) && m.jobId && <button className="job-cancel" onClick={()=>cancelJob(m.jobId).catch(()=>{})}>取消</button>}
              </div>}
              <div className={`bubble md${m.streaming ? ' streaming' : ''}`} dangerouslySetInnerHTML={{__html:m.html}}/>
              {!!(m.tools||[]).length && <div className="agent-tools">
                {m.tools.map(t => <div className={`agent-tool ${t.status}`} key={t.id} title={t.input}>
                  <span className="agent-tool-dot"/>{t.name}
                  <small>{t.status==='running' ? '运行中' : t.status==='error' ? '失败' : `${t.durationMs||0}ms`}</small>
                </div>)}
              </div>}
              {!!(m.artifacts||[]).length && <div className="agent-artifacts">
                {m.artifacts.map((a,ai)=><a key={ai} href={artifactUrl(m.jobId, a.name)} download title={a.path}>下载产物：{a.name}</a>)}
              </div>}
              {(m.approvals||[]).filter(a=>a.status==='pending').map(a => <div className="agent-approval" key={a.id}>
                <div className="approval-head"><b>需要人工批准</b><small>{a.toolName}</small></div>
                <div className="approval-reason">{a.reason}</div>
                <div className="approval-input">{a.input}</div>
                <div className="approval-actions">
                  <button className="approve" onClick={()=>submitApproval(m.jobId, a.id, 'allow').catch(()=>{})}>允许</button>
                  <button className="deny" onClick={()=>submitApproval(m.jobId, a.id, 'deny').catch(()=>{})}>拒绝</button>
                </div>
              </div>)}
            </div>
          </div>
        ))}
        {typing && <div className="msg agent"><span className="mini-avatar"><Bot size={13}/></span>
          <div className="bubble typing"><i/><i/><i/></div></div>}
      </div>
      <div className="agent-input">
        <input value={input} onChange={e=>setInput(e.target.value)} placeholder="追问 FDE Agent…"
               onKeyDown={e=>{ if(e.key==='Enter'&&input.trim()){ submit(null,curIndRef.current,null,input); setInput(''); }}}/>
        <button onClick={()=>{ if(input.trim()){ submit(null,curIndRef.current,null,input); setInput(''); }}}><Send size={16}/></button>
      </div>
    </aside>
  );
}

// ---------- 模拟演练场 ----------
function PracticeView({ onBack, initialIndustry, history, setHistory, review, setReview }) {
  const [indId, setIndId] = useState(initialIndustry || INDS[0].id);
  const [stage, setStage] = useState('all');
  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState('');
  const [phase, setPhase] = useState('ask'); // ask | result
  const [score, setScore] = useState(0);
  const [evaluation, setEvaluation] = useState(null);
  const ind = INDS.find(i=>i.id===indId);

  const pool = useMemo(()=>{
    const all=[];
    ind.depts.forEach(d=>d.roles.forEach(r=>r.faqs.forEach(f=>{
      if(stage==='all'||f.stage===stage) all.push({...f, dept:d.name, role:r.name});
    })));
    return all.sort((a,b)=>Number(review.includes(b.id))-Number(review.includes(a.id)));
  },[ind, stage, review]);
  const cur = pool.length ? pool[idx % pool.length] : null;

  function next(){ setIdx(i=>i+1); setAnswer(''); setPhase('ask'); setEvaluation(null); }
  function changeInd(id){ setIndId(id); setIdx(0); setAnswer(''); setPhase('ask'); setEvaluation(null); }
  function evaluate(){
    const result = evaluatePractice(answer, cur.answerPoints);
    const s = result.score;
    setEvaluation(result);
    setScore(s); setPhase('result');
    setHistory(h=>[{ind:ind.name, role:cur.role, q:cur.question, stage:cur.stage, dimensions:result.dimensions, score:s, at:Date.now()},...h].slice(0,50));
    if(s>=75) setReview(items=>items.filter(id=>id!==cur.id));
  }

  return (
    <div className="page practice">
      <button className="backlink" onClick={onBack}><ArrowLeft size={15}/> 返回行业工作台</button>
      <section className="prac-head">
        <div><div className="hero-badge"><GraduationCap size={13}/> 模拟演练场</div>
          <h1>换你来当 FDE。</h1>
          <p>系统扮演驻场干系人发问，你写出应答，Agent 按要点给反馈。反复练，形成肌肉记忆。</p></div>
        <div className="prac-score"><Trophy size={18}/><div><b>{history.length?Math.round(history.reduce((s,h)=>s+h.score,0)/history.length):'—'}</b><span>平均分</span></div></div>
      </section>

      <div className="prac-config">
        <label>行业<select value={indId} onChange={e=>changeInd(e.target.value)}>{INDS.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label>阶段<select value={stage} onChange={e=>{setStage(e.target.value);setIdx(0);setPhase('ask');}}>
          <option value="all">全部阶段</option>{STAGES.map(([c,n])=><option key={c} value={c}>{c} {n}</option>)}
        </select></label>
        <span className="prac-count">题池 {pool.length} 题 · 第 {(idx % Math.max(pool.length,1))+1} 题 · 待复练 {review.length}</span>
      </div>

      {cur && <div className="prac-stage">
        <div className="who">
          <span className="who-avatar" style={{color:accentOf(ind.id)}}><IndIcon id={ind.id} size={22}/></span>
          <div><b>{cur.role}</b><small>{cur.dept} · {ind.name}</small></div>
          <span className="stage-badge" style={{background:STAGE_COLOR[cur.stage]}}>{cur.stage} {STAGE_LABEL[cur.stage]}</span>
        </div>
        <div className="question-box"><span>干系人提问</span><h3>{cur.question}</h3></div>

        {phase==='ask' ? <>
          <textarea value={answer} onChange={e=>setAnswer(e.target.value)}
            placeholder="写下你的应答话术（提示：结论先行 → 量化 X→Y → 红线/HITL → 兜底）…" rows={7}/>
          <div className="prac-actions">
            <button className="btn-primary" onClick={evaluate} disabled={answer.trim().length<10}><BrainCircuit size={15}/> 提交，让 Agent 点评</button>
            <button className="btn-ghost" onClick={()=>setAnswer('')}><RotateCcw size={14}/> 清空</button>
            <button className="btn-ghost" onClick={next}>换一题 <ChevronRight size={14}/></button>
          </div>
        </> : <>
          <div className="feedback">
            <div className={'score '+(score>=75?'good':score>=55?'mid':'low')}>
              <b>{score}</b><span>分</span>
              <p>{score>=75?'要点覆盖较完整：继续核对事实与表达':score>=55?'已有部分要点：按未覆盖项补充':'需要进阶：围绕本题答案要点重新组织应答'}</p>
            </div>
            <div className="fb-ref"><div className="rubric-grid">{[
              ['business','业务判断',50],['evidence','证据量化',20],['risk','风险边界',15],['action','行动建议',15],
            ].map(([key,label,weight])=><div key={key}><span>{label} · {weight}%</span><b>{evaluation?.dimensions[key] || 0}</b><div className="bar"><i style={{width:`${evaluation?.dimensions[key] || 0}%`}}/></div></div>)}</div>
              <h4><Lightbulb size={14}/> 参考答案要点</h4>
              <ol>{cur.answerPoints.map((p,i)=><li key={i} className={evaluation?.covered[i]?'point-covered':'point-missing'}>{evaluation?.covered[i]?<CheckCircle2 size={14}/>:<Circle size={14}/>}<span>{p}<small>{evaluation?.covered[i]?'文本已覆盖':'建议补充或换一种清晰表达'}</small></span></li>)}</ol>
              <p className="muted">得分由业务判断 50%、证据量化 20%、风险边界 15%、行动建议 15% 构成。当前为确定性文本匹配，不是语义评分或导师评审；同义表达可能被低估。</p>
            </div>
          </div>
          <div className="prac-actions"><button className="btn-primary" onClick={next}>下一题 <ChevronRight size={15}/></button>
            <button className="btn-ghost" onClick={()=>setReview(items=>items.includes(cur.id)?items:[...items,cur.id])} disabled={review.includes(cur.id)}><Bookmark size={14}/> {review.includes(cur.id)?'已加入复练':'加入复练'}</button>
            <button className="btn-ghost" onClick={()=>setPhase('ask')}><RotateCcw size={14}/> 重答此题</button></div>
        </>}
      </div>}

      {history.length>0 && <div className="prac-history">
        <h3>最近练习</h3>
        {history.slice(0,6).map((h,i)=><div className="ph-row" key={i}>
          <span className={'ph-score '+(h.score>=75?'good':h.score>=55?'mid':'low')}>{h.score}</span>
          <span className="ph-q">{h.q}</span><span className="ph-role">{h.role}</span>
        </div>)}
      </div>}
    </div>
  );
}

// ---------- 学习进度 ----------
function ProgressView({ onBack, saved, visited, setSaved, history, review, project }) {
  const strongSaved = [...saved];
  const stageStats = STAGES.map(([id,label])=>{
    const items=history.filter(h=>h.stage===id);
    return {id,label,count:items.length,score:items.length?Math.round(items.reduce((s,h)=>s+h.score,0)/items.length):null};
  });
  const exportLearning = () => downloadLearningBackup(createLearningBackup({saved,visited,history,review,project}));
  return (
    <div className="page progress">
      <button className="backlink" onClick={onBack}><ArrowLeft size={15}/> 返回行业工作台</button>
      <section className="prac-head"><div><div className="hero-badge"><Trophy size={13}/> 学习进度</div>
        <h1>你的作战档案。</h1><p>收藏的问题、浏览过的行业与演练成绩，构成你的 FDE 能力画像。</p></div>
        <button className="btn-ghost" onClick={exportLearning}><Download size={15}/> 导出全部学习数据</button></section>
      <div className="prog-sec mastery-sec"><h3>九阶段掌握度</h3><p className="muted">仅统计带阶段标记的 V0.3+ 练习；分数是文本反馈，不等于现场能力认证。</p>
        <div className="mastery-grid">{stageStats.map(s=><div key={s.id} className="mastery-item"><span><b>{s.id}</b> {s.label}</span><strong>{s.score===null?'—':s.score}</strong><div className="bar"><i style={{width:`${s.score || 0}%`}}/></div><small>{s.count} 次练习</small></div>)}</div></div>
      <div className="prog-cards">
        <div className="prog-card"><b>{visited.length}</b><span>已探索行业 / 10</span><div className="bar"><i style={{width:visited.length/10*100+'%'}}/></div></div>
        <div className="prog-card"><b>{strongSaved.length}</b><span>收藏问题</span><div className="bar"><i style={{width:Math.min(100,strongSaved.length/2)+'%'}}/></div></div>
        <div className="prog-card"><b>{history.length}</b><span>演练次数</span><div className="bar"><i style={{width:Math.min(100,history.length*4)+'%'}}/></div></div>
      </div>
      {history.length>0 && <div className="prog-sec"><h3>演练成绩趋势</h3>
        <div className="trend">{history.slice(0,20).reverse().map((h,i)=>(
          <div key={i} className={'trend-bar '+(h.score>=75?'good':h.score>=55?'mid':'low')} style={{height:(h.score/100*90+10)+'px'}} title={h.score+'分'}/>
        ))}</div></div>}
      <div className="prog-sec"><h3>已探索行业</h3>
        <div className="visited-grid">{visited.length?visited.map(id=>{
          const ind=INDS.find(i=>i.id===id); if(!ind) return null;
          return <div key={id} className="visited-item"><span style={{color:accentOf(id)}}><IndIcon id={id} size={18}/></span><b>{ind.name}</b></div>;
        }):<p className="muted">还没有浏览记录，去行业工作台开始探索吧。</p>}</div></div>
      <div className="prog-sec"><h3>收藏的问题（{strongSaved.length}）</h3>
        {strongSaved.length===0?<p className="muted">在工作台点击书签图标即可收藏高频问题。</p>:
          <div className="saved-list">{strongSaved.map(fid=>{
            for(const ind of INDS) for(const d of ind.depts) for(const r of d.roles){
              const f=r.faqs.find(x=>x.id===fid); if(f) return (
                <div className="saved-row" key={fid}>
                  <span className="stage-badge" style={{background:STAGE_COLOR[f.stage]}}>{f.stage}</span>
                  <span className="saved-q">{f.question}</span>
                  <span className="saved-src">{ind.name} · {r.name}</span>
                  <button className="iconbtn" onClick={()=>setSaved(s=>{const n=new Set(s);n.delete(fid);return n;})}><X size={14}/></button>
                </div>);
            }
            return null;
          })}</div>}
      </div>
    </div>
  );
}

// ---------- 全局检索 ----------
function GlobalSearch({ onClose, onJump }) {
  const [q, setQ] = useState('');
  const inputRef = useRef(null);
  useEffect(()=>{ inputRef.current?.focus(); },[]);
  const results = useMemo(()=>{
    if(!q.trim()) return [];
    const out=[]; const kw=q.toLowerCase();
    INDS.forEach(ind=>ind.depts.forEach(d=>d.roles.forEach(r=>r.faqs.forEach(f=>{
      if((f.question+' '+r.name+' '+f.answerPoints.join(' ')).toLowerCase().includes(kw))
        out.push({ind, dept:d.name, role:r.name, faq:f});
    }))));
    return out.slice(0,40);
  },[q]);
  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={e=>e.stopPropagation()}>
        <div className="modal-input"><Search size={18}/>
          <input ref={inputRef} value={q} onChange={e=>setQ(e.target.value)} placeholder={`全局检索 ${TOTAL_FAQS}+ 个干系人问题…`}/>
          <kbd onClick={onClose}>ESC</kbd></div>
        <div className="modal-results">
          {!q.trim() && <div className="modal-hint">输入关键词，如"红线""本体建模""越权""ROI"…</div>}
          {q.trim() && results.length===0 && <div className="modal-hint">未找到匹配问题</div>}
          {results.map((x,i)=><button className="gres" key={i} onClick={()=>{onJump(x.ind.id);onClose();}}>
            <span className="stage-badge" style={{background:STAGE_COLOR[x.faq.stage]}}>{x.faq.stage}</span>
            <div><p>{x.faq.question}</p><small>{x.ind.name} · {x.dept} · {x.role.name}</small></div>
            <ChevronRight size={15}/>
          </button>)}
        </div>
        {results.length>0 && <div className="modal-foot">显示 {results.length} 条结果（最多 40）</div>}
      </div>
    </div>
  );
}

// ---------- 主应用 ----------
export default function App() {
  const isMobile = useMediaQuery('(max-width: 900px)');
  const [theme, toggleTheme] = useTheme();
  const parseHash = () => {
    const h = window.location.hash.replace(/^#\/?/, '');
    if (h.startsWith('ind/')) return { view:'wb', id:h.slice(4) };
    if (h === 'practice') return { view:'practice', id:null };
    if (h === 'project') return { view:'project', id:null };
    if (h === 'studio') return { view:'studio', id:null };
    if (h === 'ontology') return { view:'ontology', id:null };
    if (h === 'team') return { view:'team', id:null };
    if (h === 'progress') return { view:'progress', id:null };
    return { view:'home', id:null };
  };
  const initHash = parseHash();
  const [view, setView] = useState(initHash.view);
  const [indId, setIndId] = useState(initHash.id);
  const [saved, setSaved] = usePersist('saved', new Set());
  const [visited, setVisited] = usePersist('visited', []);
  const [history, setHistory] = usePersist('practice', []);
  const [review, setReview] = usePersist('review', []);
  const [project, setProject] = usePersist('project', null);
  const [scenarioPack, setScenarioPack] = usePersist('scenario', createBlankScenario());
  // 后端自动加载的案例包（.data/scenario-packs/*.fieldkit.json）
  // 后端每次请求都实时扫描挂载目录；这里定时轮询兜底，让 AI 向导生成的新包 ≤20s 自动出现，
  // 无需手动刷新。生成向导在 pack.persisted 后还会调用 onRefresh 即时刷新一次。
  const [availablePacks, setAvailablePacks] = useState([]);
  const refreshPacks = useCallback(() => fetchScenarioPacks().then(setAvailablePacks), []);
  useEffect(() => {
    refreshPacks();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refreshPacks();
    }, 20000);
    return () => clearInterval(timer);
  }, [refreshPacks]);
  const [teamToken, setTeamToken] = usePersist('team_token', null);
  const [globalOpen, setGlobalOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const agentAskRef = useRef(null);
  const [pendingInd, setPendingInd] = useState(INDS[0]);

  const stats = useMemo(()=>({
    roles: INDS.reduce((s,i)=>s+i.roleCount,0),
    faqs: INDS.reduce((s,i)=>s+i.faqCount,0),
  }),[]);

  useEffect(()=>{
    const h=e=>{ if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();setGlobalOpen(true);} if(e.key==='Escape')setGlobalOpen(false); };
    window.addEventListener('keydown',h);
    const onHash=()=>{ const p=parseHash(); setView(p.view); setIndId(p.id); };
    window.addEventListener('hashchange',onHash);
    return ()=>{ window.removeEventListener('keydown',h); window.removeEventListener('hashchange',onHash); };
  },[]);

  // 同步 URL hash，便于分享与前进后退
  const syncHash = (v, id) => {
    const target = v==='wb' ? `#/ind/${id}` : v==='home' ? '#/' : `#/${v}`;
    if (window.location.hash !== target) window.location.hash = target;
  };
  useEffect(()=>{ syncHash(view, indId); },[view, indId]);

  const ind = INDS.find(i=>i.id===indId);
  const toggleSave = id => setSaved(s=>{ const n=new Set(s); n.has(id)?n.delete(id):n.add(id); return n; });
  const markVisited = id => setVisited(v=>v.includes(id)?v:[...v,id]);
  const goHome = ()=>{ setView('home'); setIndId(null); syncHash('home'); };
  const pickInd = id=>{ setIndId(id); setPendingInd(INDS.find(i=>i.id===id)); setView('wb'); syncHash('wb', id); };
  const onAsk = (faq, indd, role)=>{ setPendingInd(indd); setAgentOpen(true); setTimeout(()=>agentAskRef.current?.(faq, indd, role),0); };

  const content = (
    <>
      {view==='home' && <HomeView onPick={pickInd} stats={stats}/>}
      {view==='wb' && ind && <Workbench ind={ind} onBack={goHome} onAsk={onAsk}
        saved={saved} toggleSave={toggleSave} visited={visited} markVisited={markVisited}
        onPractice={id=>{setIndId(id);setView('practice');}}
        onProject={id=>{setIndId(id);if(!project)setProject(createProject(INDS.find(i=>i.id===id),STAGES));setView('project');}}/>}
      {view==='project' && <ProjectView industries={INDS} stages={STAGES} project={project} setProject={setProject} onBack={goHome}/>}
      {view==='studio' && <ScenarioStudio stages={STAGES} pack={scenarioPack} setPack={setScenarioPack} availablePacks={availablePacks} onLoadPack={setScenarioPack} onRefreshPacks={refreshPacks} onBack={goHome}/>}
      {view==='ontology' && <OntologyView onBack={goHome} initialIndustryId={indId}/>}
      {view==='team' && <TeamView token={teamToken} setToken={setTeamToken} localProject={project} onBack={goHome}/>}
      {view==='practice' && <PracticeView onBack={goHome} initialIndustry={indId} history={history} setHistory={setHistory} review={review} setReview={setReview}/>}
      {view==='progress' && <ProgressView onBack={goHome} saved={saved} visited={visited} setSaved={setSaved} history={history} review={review} project={project}/>}
      {view==='wb' && !ind && <HomeView onPick={pickInd} stats={stats}/>}
    </>
  );

  return (
    <div className="app">
      {isMobile ? (
        <>
          <MobileHeader view={view} onHome={goHome} onSearch={()=>setGlobalOpen(true)}
                        theme={theme} onToggleTheme={toggleTheme}/>
          <main className="mobile-main">{content}</main>
          <BottomNav view={view}
            onHome={goHome}
            onProject={()=>setView('project')}
            onStudio={()=>setView('studio')}
            onOntology={()=>setView('ontology')}
            onTeam={()=>setView('team')}
            onPractice={()=>setView('practice')}
            onProgress={()=>setView('progress')}
            onAgent={()=>setAgentOpen(true)}/>
        </>
      ) : (
        <>
          <TopBar view={view} setView={setView} onHome={goHome}
                  globalOpen={globalOpen} setGlobalOpen={setGlobalOpen}
                  theme={theme} onToggleTheme={toggleTheme}/>
          <main>{content}</main>
        </>
      )}
      <AgentPanel open={agentOpen} setOpen={setAgentOpen} askRef={agentAskRef} defaultIndustry={pendingInd}/>
      {globalOpen && <GlobalSearch onClose={()=>setGlobalOpen(false)} onJump={pickInd}/>}
    </div>
  );
}
