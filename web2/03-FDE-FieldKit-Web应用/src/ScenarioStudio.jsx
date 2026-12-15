import React, { useRef, useState } from 'react';
import { ArrowLeft, Download, FilePlus2, Layers3, MessageSquareText, Play, Plus, Send, Trash2, Upload, Users } from 'lucide-react';
import { evaluatePractice } from './project.js';
import { nextFollowUp, SCENARIO_SCHEMA, validateScenarioPack } from './scenario.js';
import ScenarioPackWizard from './ScenarioPackWizard.jsx';

function downloadPack(pack) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${pack.industry.name || 'fde-scenario'}.fieldkit.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ScenarioStudio({ stages, pack, setPack, onBack, availablePacks = [], onLoadPack, onRefreshPacks }) {
  const [activeFaq, setActiveFaq] = useState(0);
  const [answer, setAnswer] = useState('');
  const [turns, setTurns] = useState([]);
  const [importError, setImportError] = useState('');
  const fileRef = useRef(null);
  const industry = pack.industry;
  const errors = validateScenarioPack(pack);
  const faq = industry.faqs[activeFaq] || industry.faqs[0];

  function update(field, value) {
    setPack(current => ({ ...current, industry: { ...current.industry, [field]: value } }));
  }
  function updateFaq(index, field, value) {
    setPack(current => ({ ...current, industry: { ...current.industry, faqs: current.industry.faqs.map((item, i) => i === index ? { ...item, [field]: value } : item) } }));
  }
  function addFaq() {
    update('faqs', [...industry.faqs, { id: `faq-${Date.now().toString(36)}`, stage: 'S2', role: '', question: '', answerPoints: [''] }]);
    setActiveFaq(industry.faqs.length);
  }
  function removeFaq(index) {
    if (industry.faqs.length === 1) return;
    update('faqs', industry.faqs.filter((_, i) => i !== index));
    setActiveFaq(0);
    setTurns([]);
  }
  function startInterview(index) {
    setActiveFaq(index);
    setTurns([{ role: 'stakeholder', text: industry.faqs[index].question }]);
    setAnswer('');
  }
  function submitAnswer() {
    const evaluation = evaluatePractice(answer, faq.answerPoints.filter(Boolean));
    const followUp = nextFollowUp(evaluation);
    setTurns(items => [...items, { role: 'learner', text: answer }, { role: 'stakeholder', text: followUp }]);
    setAnswer('');
  }
  function applyPack(parsed) {
    const importErrors = validateScenarioPack(parsed);
    if (importErrors.length) throw new Error(importErrors.join('；'));
    setPack(parsed);
    setActiveFaq(0);
    setTurns([]);
    setImportError('');
  }
  function loadRemotePack(item) {
    if (!item.valid || !item.pack) {
      setImportError(`案例包 ${item.name || item.file} 无效：${(item.errors || []).join('；')}`);
      return;
    }
    try { applyPack(item.pack); } catch (error) { setImportError(error.message || '案例包载入失败'); }
  }
  async function importPack(file) {
    try {
      applyPack(JSON.parse(await file.text()));
    } catch (error) {
      setImportError(error.message || '案例包读取失败');
    } finally {
      fileRef.current.value = '';
    }
  }

  return <div className="page studio-page">
    <button className="backlink" onClick={onBack}><ArrowLeft size={15}/> 返回行业工作台</button>
    <section className="prac-head"><div><div className="hero-badge"><FilePlus2 size={13}/> Scenario Studio · V0.4</div>
      <h1>把你的现场，做成一套实战案例。</h1><p>无需改代码，定义行业、决策链和演练问题，验证后导出可迁移案例包。所有内容仅保存在本机。</p></div>
      <div className="studio-actions"><button className="btn-ghost" onClick={() => fileRef.current.click()}><Upload size={14}/> 导入案例包</button>
        <button className="btn-primary" disabled={errors.length>0} onClick={() => downloadPack(pack)}><Download size={14}/> 导出案例包</button>
        <input ref={fileRef} hidden type="file" accept="application/json,.json" onChange={event => event.target.files[0] && importPack(event.target.files[0])}/></div>
    </section>
    {importError && <div className="studio-error">{importError}</div>}

    <ScenarioPackWizard onGenerated={applyPack} onRefresh={onRefreshPacks} />

    {availablePacks.length > 0 && <section className="studio-section">
      <h3>可加载案例包 <small>自动发现自后端 scenario-packs 目录，点击一键载入</small></h3>
      <div className="pack-list">
        {availablePacks.map(item => (
          <button key={item.file} className={`pack-chip${item.valid ? '' : ' pack-chip-invalid'}`} disabled={!item.valid} title={item.valid ? (item.title || item.name) : (item.errors || []).join('；')} onClick={() => loadRemotePack(item)}>
            <Layers3 size={13}/> {item.name || item.file}{!item.valid ? '（无效）' : ''}
          </button>
        ))}
      </div>
    </section>}

    <div className="studio-layout">
      <div className="studio-editor">
        <section className="studio-section"><h3>01 · 场景画布</h3>
          <label>行业名称<input value={industry.name} placeholder="例如：欧洲医疗器械" onChange={e => update('name', e.target.value)}/></label>
          <label>落地模式<input value={industry.modeShort} placeholder="例如：受控文档 RAG + 人工审核" onChange={e => update('modeShort', e.target.value)}/></label>
          <label>价值场景 <small>每行一个</small><textarea rows={3} value={industry.scenarios.join('\n')} onChange={e => update('scenarios', e.target.value.split('\n').filter(Boolean))}/></label>
          <label>硬约束 <small>每行一个</small><textarea rows={3} value={industry.constraints.join('\n')} onChange={e => update('constraints', e.target.value.split('\n').filter(Boolean))}/></label>
          <label>失败代价<textarea rows={2} value={industry.failure} onChange={e => update('failure', e.target.value)}/></label>
          <label>决策链与干系人 <small>写清谁使用、谁买单、谁审批、谁有一票否决权</small><textarea rows={4} value={industry.stakeholders} placeholder="使用：质量工程师\n买单：工厂厂长\n审批：IT 与合规负责人" onChange={e => update('stakeholders', e.target.value)}/></label>
        </section>

        <section className="studio-section"><h3>02 · 问题与评分要点</h3>
          {industry.faqs.map((item, index) => <div className="studio-faq" key={item.id}>
            <div className="studio-faq-head"><b>问题 {index + 1}</b><button className="iconbtn" title="删除问题" disabled={industry.faqs.length===1} onClick={() => removeFaq(index)}><Trash2 size={14}/></button></div>
            <div className="studio-row"><label>阶段<select value={item.stage} onChange={e => updateFaq(index, 'stage', e.target.value)}>{stages.map(([id,label]) => <option value={id} key={id}>{id} {label}</option>)}</select></label>
              <label>提问角色<input value={item.role} placeholder="例如：合规总监" onChange={e => updateFaq(index, 'role', e.target.value)}/></label></div>
            <label>干系人问题<textarea rows={2} value={item.question} onChange={e => updateFaq(index, 'question', e.target.value)}/></label>
            <label>参考答案要点 <small>每行一个，用于确定性文本反馈</small><textarea rows={3} value={item.answerPoints.join('\n')} onChange={e => updateFaq(index, 'answerPoints', e.target.value.split('\n'))}/></label>
            <button className="btn-ghost" disabled={!item.question || !item.role} onClick={() => startInterview(index)}><Play size={13}/> 在右侧试演</button>
          </div>)}
          <button className="btn-ghost" onClick={addFaq}><Plus size={14}/> 添加问题</button>
        </section>
      </div>

      <aside className="studio-preview">
        <section className="project-panel"><h3><Users size={16}/> 案例校验</h3>
          {errors.length ? <ul className="studio-errors">{errors.map(error => <li key={error}>{error}</li>)}</ul> : <p className="studio-valid">案例包结构完整，可以导出。内容事实仍需业务与合规负责人复核。</p>}
          <small>Schema：{SCENARIO_SCHEMA}</small>
        </section>
        <section className="project-panel interview-panel"><h3><MessageSquareText size={16}/> 多轮高压试演</h3>
          {!turns.length ? <p>填写问题后点击“在右侧试演”。系统会根据证据、风险、行动和要点覆盖情况追问。</p> : <>
            <div className="interview-role">{faq.role} · {faq.stage}</div>
            <div className="interview-turns">{turns.map((turn,index) => <div className={'interview-turn ' + turn.role} key={index}>{turn.text}</div>)}</div>
            <textarea rows={4} value={answer} placeholder="输入你的回应，继续接受追问…" onChange={e => setAnswer(e.target.value)}/>
            <button className="btn-primary" disabled={answer.trim().length<5} onClick={submitAnswer}><Send size={14}/> 回应并追问</button>
          </>}
        </section>
      </aside>
    </div>
  </div>;
}
