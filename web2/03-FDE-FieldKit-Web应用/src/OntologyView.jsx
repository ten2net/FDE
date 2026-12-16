import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, Network, Layers3, GitBranch, Zap, Shield, Lightbulb, Check, Circle,
} from 'lucide-react';
import {
  ONTOLOGY_EXAMPLES, CHECKLIST, GROUP_META, DETAIL_FIELDS,
} from './data/ontology-examples.js';
import { STAGE_LABEL } from './agent.js';

const CHECK_KEY = 'fdekit_ontology_checklist';
const GROUP_ICON = { objects: Layers3, properties: Shield, links: GitBranch, actions: Zap };

// 本体关系示意：从当前场景的 links 生成纯文本箭头链
function RelationGraph({ links }) {
  if (!links?.length) return null;
  return (
    <div className="onto-graph">
      <div className="onto-graph-title">本体关系示意</div>
      <div className="onto-graph-lines">
        {links.map((l, i) => <div className="onto-graph-line" key={i}>{l.name}</div>)}
      </div>
    </div>
  );
}

function DetailItem({ item, groupKey, openId, onToggle }) {
  const key = `${groupKey}:${item.name}`;
  const open = openId === key;
  const Icon = GROUP_ICON[groupKey];
  return (
    <div className={`onto-item tone-${GROUP_META.find(g => g.key === groupKey)?.tone || 'brand'}${open ? ' open' : ''}`}>
      <button className="onto-item-head" onClick={() => onToggle(open ? null : key)} aria-expanded={open}>
        <span className="onto-item-icon"><Icon size={14}/></span>
        <span className="onto-item-name">{item.name}</span>
        <span className="onto-item-brief">{item.brief}</span>
        <span className="onto-item-chevron">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div className="onto-item-detail">
          {DETAIL_FIELDS.map(f => (
            <div className="onto-detail-row" key={f.key}>
              <span className="onto-detail-label">{f.label}</span>
              <span className="onto-detail-text">{item[f.key]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Checklist({ checked, setChecked }) {
  const count = CHECKLIST.filter(c => checked.includes(c.id)).length;
  const toggle = id => setChecked(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  return (
    <section className="onto-checklist">
      <div className="onto-checklist-head">
        <h3><Check size={16}/> 建模自检清单</h3>
        <span className="onto-progress-text">已完成 {count}/{CHECKLIST.length} 项</span>
      </div>
      <div className="onto-progress"><div style={{ width: `${count / CHECKLIST.length * 100}%` }}/></div>
      <div className="onto-checklist-items">
        {CHECKLIST.map(c => {
          const on = checked.includes(c.id);
          return (
            <label className={`onto-check${on ? ' on' : ''}`} key={c.id}>
              <input type="checkbox" checked={on} onChange={() => toggle(c.id)}/>
              <span className="onto-check-box">{on ? <Check size={12}/> : null}</span>
              <span className="onto-check-body">
                <span className="onto-check-text">{c.text}</span>
                <span className="onto-check-hint">{c.hint}</span>
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}

export default function OntologyView({ onBack, initialIndustryId }) {
  const [industryId, setIndustryId] = useState(
    () => (initialIndustryId && ONTOLOGY_EXAMPLES.some(x => x.industryId === initialIndustryId))
      ? initialIndustryId : 'securities',
  );
  const ex = ONTOLOGY_EXAMPLES.find(x => x.industryId === industryId) || ONTOLOGY_EXAMPLES[0];
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [openId, setOpenId] = useState(null);
  const [checked, setChecked] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CHECK_KEY) || '[]'); } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem(CHECK_KEY, JSON.stringify(checked)); } catch {}
  }, [checked]);
  useEffect(() => { setOpenId(null); }, [scenarioIdx, industryId]);
  // 从行业工作台切换行业后再次进入本页时，prop 变化需同步到 state（组件可能被复用）
  useEffect(() => {
    if (initialIndustryId && ONTOLOGY_EXAMPLES.some(x => x.industryId === initialIndustryId)
        && initialIndustryId !== industryId) {
      setIndustryId(initialIndustryId);
      setScenarioIdx(0);
    }
  }, [initialIndustryId]);

  const switchIndustry = id => { setIndustryId(id); setScenarioIdx(0); };
  const scene = ex.scenarios[scenarioIdx] || ex.scenarios[0];
  const totalItems = useMemo(() => GROUP_META.reduce((n, g) => n + (scene[g.key]?.length || 0), 0), [scene]);

  return (
    <div className="page ontology">
      <button className="backlink" onClick={onBack}><ArrowLeft size={15}/> 返回工作台</button>
      <header className="onto-head">
        <div className="hero-badge"><Network size={13}/> 行业本体建模范例 · 共 {ONTOLOGY_EXAMPLES.length} 个行业</div>
        <div className="onto-industry-tabs" role="tablist" aria-label="选择行业">
          {ONTOLOGY_EXAMPLES.map(x => (
            <button key={x.industryId} role="tab" aria-selected={x.industryId === industryId}
              className={x.industryId === industryId ? 'active' : ''}
              onClick={() => switchIndustry(x.industryId)}>{x.name}</button>
          ))}
        </div>
        <h1>{ex.name} · 从业务问题反推本体</h1>
        <p>{ex.intro}</p>
        <div className="onto-constraint-chips">
          {ex.constraints.map((c, i) => <span key={i}>{c}</span>)}
        </div>
      </header>

      <div className="onto-layout">
        <aside className="onto-scenes">
          <div className="onto-scenes-title">选择业务场景 <small>（{ex.name} · {ex.scenarios.length} 个）</small></div>
          {ex.scenarios.map((s, i) => (
            <button className={`onto-scene${i === scenarioIdx ? ' active' : ''}`} key={`${s.faqId}-${i}`} onClick={() => setScenarioIdx(i)}>
              <span className="onto-scene-stage">{s.stage} {STAGE_LABEL[s.stage]}</span>
              <span className="onto-scene-title">{s.title}</span>
              <span className="onto-scene-q">{s.question}</span>
            </button>
          ))}
          <div className="onto-scenes-note"><Lightbulb size={13}/> 范本为教学示例，数字与约束均标 [需确认]，对外需现场复核。</div>
        </aside>

        <section className="onto-detail">
          <div className="onto-detail-head">
            <h2>{scene.title}</h2>
            <span>{totalItems} 个本体元素 · 点击展开查看依据</span>
          </div>
          <RelationGraph links={scene.links}/>
          <div className="onto-groups">
            {GROUP_META.map(g => {
              const items = scene[g.key] || [];
              if (!items.length) return null;
              return (
                <div className={`onto-group tone-${g.tone}`} key={g.key}>
                  <div className="onto-group-head">
                    <span className="onto-group-icon">{React.createElement(GROUP_ICON[g.key], { size: 15 })}</span>
                    <div><b>{g.label}</b><small>{g.desc}</small></div>
                    <span className="onto-group-count">{items.length}</span>
                  </div>
                  <div className="onto-group-items">
                    {items.map(item => (
                      <DetailItem key={item.name} item={item} groupKey={g.key} openId={openId} onToggle={setOpenId}/>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <Checklist checked={checked} setChecked={setChecked}/>
      <div className="onto-source-note">
        内容依据：docs/13-读懂Ontology系列（本体定义、8 种翻车方式）、docs/10-Ontology语义层、docs/14-Palantir Ontology 官方文档；场景取自本应用 {ex.name} 行业数据。
      </div>
    </div>
  );
}
