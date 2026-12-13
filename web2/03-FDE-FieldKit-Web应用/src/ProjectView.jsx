import React from 'react';
import {
  ArrowLeft, BriefcaseBusiness, CheckCircle2, Circle, Download, FileJson,
  RotateCcw, ShieldCheck, Target, Users,
} from 'lucide-react';
import { createProject, projectCompleteness, projectToMarkdown } from './project.js';

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function Field({ label, hint, children, wide = false }) {
  return <label className={'project-field' + (wide ? ' wide' : '')}>
    <span>{label}</span>{hint && <small>{hint}</small>}{children}
  </label>;
}

export default function ProjectView({ industries, stages, project, setProject, onBack }) {
  const industry = industries.find(item => item.id === project?.industryId);

  function initialize(industryId) {
    const selected = industries.find(item => item.id === industryId);
    setProject(createProject(selected, stages));
  }

  function update(field, value) {
    setProject(current => ({ ...current, [field]: value, updatedAt: Date.now() }));
  }

  function reset(nextIndustry = industry) {
    if (window.confirm('以行业模板重新初始化？当前项目编辑内容会被替换，建议先导出备份。')) {
      setProject(createProject(nextIndustry, stages));
    }
  }

  if (!project || !industry) return <div className="page project-page">
    <button className="backlink" onClick={onBack}><ArrowLeft size={15}/> 返回行业工作台</button>
    <section className="prac-head"><div><div className="hero-badge"><BriefcaseBusiness size={13}/> 实战项目</div>
      <h1>把一次练习，推进成一次交付。</h1><p>选择行业模板，建立你的第一份项目简报。</p></div></section>
    <div className="project-starter">{industries.map(item => <button key={item.id} className="btn-ghost" onClick={() => initialize(item.id)}>{item.name}</button>)}</div>
  </div>;

  const completeness = projectCompleteness(project);
  const exportMarkdown = () => download(
    `${project.name || 'FDE项目简报'}.md`,
    projectToMarkdown(project, industry, stages),
    'text/markdown;charset=utf-8',
  );
  const exportJson = () => download(
    `${project.name || 'FDE项目备份'}.json`,
    JSON.stringify(project, null, 2),
    'application/json;charset=utf-8',
  );

  return <div className="page project-page">
    <button className="backlink" onClick={onBack}><ArrowLeft size={15}/> 返回行业工作台</button>
    <section className="prac-head">
      <div><div className="hero-badge"><BriefcaseBusiness size={13}/> Delivery Workspace · V0.2</div>
        <h1>实战项目作战室。</h1><p>把事实、假设、目标和交付检查放在同一个可导出的项目简报中。所有修改自动保存在本机。</p></div>
      <div className="project-progress"><b>{completeness}%</b><span>简报完整度</span><div className="bar"><i style={{ width: `${completeness}%` }}/></div></div>
    </section>

    <div className="project-toolbar">
      <label>行业模板<select value={project.industryId} onChange={event => {
        const next = industries.find(item => item.id === event.target.value);
        reset(next);
      }}>{industries.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <span className="project-saved"><CheckCircle2 size={14}/> 已本地保存</span>
      <button className="btn-ghost" onClick={exportMarkdown}><Download size={14}/> 导出 Markdown</button>
      <button className="btn-ghost" onClick={exportJson}><FileJson size={14}/> 备份 JSON</button>
      <button className="iconbtn" title="重新初始化" onClick={() => reset()}><RotateCcw size={15}/></button>
    </div>

    <div className="project-layout">
      <div className="project-form">
        <Field label="项目名称" wide><input value={project.name} onChange={event => update('name', event.target.value)}/></Field>
        <Field label="客户 / 组织" hint="未知时保留为空，不使用真实敏感信息"><input value={project.client} placeholder="[需确认]" onChange={event => update('client', event.target.value)}/></Field>
        <Field label="业务目标" wide hint="先写业务结果，再写 AI 方案"><textarea rows={3} value={project.objective} onChange={event => update('objective', event.target.value)}/></Field>
        <Field label="现状基线" hint="区分教学示例与客户实测"><textarea rows={4} value={project.baseline} onChange={event => update('baseline', event.target.value)}/></Field>
        <Field label="目标结果" hint="建议 X→Y + 测量口径 + 验收人"><textarea rows={4} value={project.target} placeholder="例如：标准查询 20min → 3min [需确认]；样本、统计周期与验收人待双方确认。" onChange={event => update('target', event.target.value)}/></Field>
        <Field label="干系人与关注点" wide><textarea rows={5} value={project.stakeholders} onChange={event => update('stakeholders', event.target.value)}/></Field>
        <Field label="已记录事实" hint="只写有来源、可复核的信息"><textarea rows={5} value={project.facts} onChange={event => update('facts', event.target.value)}/></Field>
        <Field label="待确认假设" hint="不得把假设包装成客户结论"><textarea rows={5} value={project.assumptions} onChange={event => update('assumptions', event.target.value)}/></Field>
        <Field label="下一步行动" wide><textarea rows={3} value={project.nextStep} onChange={event => update('nextStep', event.target.value)}/></Field>
      </div>

      <aside className="project-side">
        <section className="project-panel"><h3><Target size={16}/> 九阶段交付检查</h3>
          <p>勾选表示该阶段已有明确产出，不代表客户已验收。</p>
          {stages.map(([id, label]) => <button key={id} className={'project-check' + (project.checklist?.[id] ? ' done' : '')} onClick={() => update('checklist', { ...project.checklist, [id]: !project.checklist?.[id] })}>
            {project.checklist?.[id] ? <CheckCircle2 size={17}/> : <Circle size={17}/>}<span><b>{id}</b>{label}</span>
          </button>)}
        </section>
        <section className="project-panel"><h3><ShieldCheck size={16}/> 一票否决与非目标</h3>
          {industry.nonGoals.map(item => <div className="project-redline" key={item}>{item}</div>)}
        </section>
        <section className="project-panel"><h3><Users size={16}/> 人工复核</h3>
          <p>导出的简报是内部草稿。客户事实、量化指标、合规判断和对外承诺必须由对应负责人确认。</p>
        </section>
      </aside>
    </div>
  </div>;
}
