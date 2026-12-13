import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Building2, CheckCircle2, LogOut, MessageSquareText, Send, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { teamRequest } from './teamApi.js';

export default function TeamView({ token, setToken, localProject, onBack }) {
  const [team, setTeam] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [auth, setAuth] = useState({ name: '', email: '', password: '' });
  const [orgId, setOrgId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [orgName, setOrgName] = useState('');
  const [member, setMember] = useState({ email: '', role: 'mentor' });
  const [comment, setComment] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action) {
    setBusy(true); setError('');
    try { await action(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  const refresh = () => run(async () => setTeam(await teamRequest('/state', { token })));
  useEffect(() => { if (token) refresh(); }, [token]);
  useEffect(() => {
    if (!orgId && team?.organizations[0]) setOrgId(team.organizations[0].id);
  }, [team, orgId]);
  const org = team?.organizations.find(item => item.id === orgId);
  const projects = useMemo(() => team?.projects.filter(item => item.organizationId === orgId) || [], [team, orgId]);
  useEffect(() => { if (!projects.some(item => item.id === projectId)) setProjectId(projects[0]?.id || ''); }, [projects, projectId]);
  const project = projects.find(item => item.id === projectId);
  const role = org?.members.find(item => item.userId === team.user.id)?.role;

  async function authenticate(event) {
    event.preventDefault();
    await run(async () => {
      const result = await teamRequest(`/auth/${authMode}`, { method: 'POST', body: auth });
      setToken(result.token);
    });
  }
  function mutate(path, body) {
    return run(async () => setTeam(await teamRequest(path, { token, method: 'POST', body })));
  }

  return <div className="page team-page">
    <button className="backlink" onClick={onBack}><ArrowLeft size={15}/> 返回行业工作台</button>
    <section className="prac-head"><div><div className="hero-badge"><Users size={13}/> Team Fieldwork · V0.5</div>
      <h1>让实战项目，进入团队评审。</h1><p>本地团队服务提供账号、组织、角色权限、评论、导师签署和审计。未启动服务时，其他离线功能不受影响。</p></div>
      {token && <button className="btn-ghost" onClick={() => { setToken(null); setTeam(null); }}><LogOut size={14}/> 退出团队</button>}
    </section>
    {error && <div className="studio-error">{error}。请确认已运行 <code>npm run team</code>。</div>}

    {!token ? <form className="team-auth" onSubmit={authenticate}>
      <h2>{authMode === 'login' ? '登录团队工作区' : '注册本地团队账号'}</h2>
      <p>账号仅保存在你启动的 FieldKit 团队服务中，不上传主站。</p>
      {authMode === 'register' && <label>姓名<input required value={auth.name} onChange={e => setAuth({ ...auth, name: e.target.value })}/></label>}
      <label>邮箱<input required type="email" value={auth.email} onChange={e => setAuth({ ...auth, email: e.target.value })}/></label>
      <label>密码 <small>至少 8 位</small><input required minLength={8} type="password" value={auth.password} onChange={e => setAuth({ ...auth, password: e.target.value })}/></label>
      <button className="btn-primary" disabled={busy}>{authMode === 'login' ? '登录' : '注册并登录'}</button>
      <button type="button" className="backlink" onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}>{authMode === 'login' ? '没有账号？注册' : '已有账号？登录'}</button>
    </form> : !team ? <div className="empty">正在连接团队服务…</div> : <>
      <div className="team-toolbar"><Building2 size={17}/><select value={orgId} onChange={e => setOrgId(e.target.value)}>{team.organizations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <span>{team.user.name} · {role || '未加入组织'}</span><button className="btn-ghost" onClick={refresh}>刷新</button></div>
      {!org ? <form className="team-create" onSubmit={e => { e.preventDefault(); mutate('/organizations', { name: orgName }); }}>
        <h3>创建第一个团队组织</h3><input required placeholder="组织名称" value={orgName} onChange={e => setOrgName(e.target.value)}/><button className="btn-primary">创建组织</button>
      </form> : <div className="team-layout">
        <div>
          <section className="project-panel team-project-create"><h3>发布本地项目到团队</h3><p>将当前“实战项目”简报快照发布到 {org.name}，后续修改不会自动同步。</p>
            <button className="btn-primary" disabled={!localProject || busy} onClick={() => mutate('/projects', { organizationId: orgId, name: localProject.name, content: localProject })}>发布当前项目</button>
          </section>
          <section className="project-panel"><h3>团队项目</h3><div className="team-projects">{projects.map(item => <button className={item.id === projectId ? 'on' : ''} key={item.id} onClick={() => setProjectId(item.id)}><b>{item.name}</b><span>{item.ownerName} · {item.status}</span></button>)}</div></section>
          {project && <section className="project-panel"><h3><MessageSquareText size={16}/> 项目评论</h3>
            <div className="team-comments">{team.comments.filter(item => item.projectId === project.id).map(item => <div key={item.id}><b>{item.authorName}</b><p>{item.body}</p><small>{new Date(item.at).toLocaleString('zh-CN')}</small></div>)}</div>
            <form className="team-comment-form" onSubmit={e => { e.preventDefault(); mutate(`/projects/${project.id}/comments`, { body: comment }).then(() => setComment('')); }}><textarea required rows={3} value={comment} placeholder="记录反馈、证据或待确认项…" onChange={e => setComment(e.target.value)}/><button className="btn-primary" disabled={busy}><Send size={14}/> 发表评论</button></form>
          </section>}
        </div>
        <aside>
          {role === 'owner' && <section className="project-panel"><h3><UserPlus size={16}/> 添加已注册成员</h3><input type="email" placeholder="member@example.com" value={member.email} onChange={e => setMember({ ...member, email: e.target.value })}/><select value={member.role} onChange={e => setMember({ ...member, role: e.target.value })}><option value="mentor">导师</option><option value="learner">学员</option></select><button className="btn-ghost" disabled={!member.email || busy} onClick={() => mutate(`/organizations/${orgId}/members`, member)}>添加成员</button></section>}
          {project && ['owner', 'mentor'].includes(role) && <section className="project-panel"><h3><ShieldCheck size={16}/> 导师评审签署</h3><textarea rows={3} value={reviewComment} placeholder="评审意见（建议填写）" onChange={e => setReviewComment(e.target.value)}/><button className="btn-primary" disabled={busy} onClick={() => mutate(`/projects/${project.id}/reviews`, { decision: 'approved', comment: reviewComment })}><CheckCircle2 size={14}/> 通过</button><button className="btn-ghost" disabled={busy} onClick={() => mutate(`/projects/${project.id}/reviews`, { decision: 'changes_requested', comment: reviewComment })}>要求修改</button></section>}
          {project && <section className="project-panel"><h3>评审记录</h3>{team.reviews.filter(item => item.projectId === project.id).map(item => <div className="team-review" key={item.id}><b>{item.reviewerName} · {item.decision === 'approved' ? '通过' : '要求修改'}</b><p>{item.comment || '未填写意见'}</p><small>{new Date(item.at).toLocaleString('zh-CN')}</small></div>)}</section>}
          <section className="project-panel"><h3>审计日志</h3><div className="team-audit">{team.audit.filter(item => item.organizationId === orgId).slice(0, 15).map(item => <div key={item.id}><b>{item.action}</b><span>{item.actorName}</span><small>{new Date(item.at).toLocaleString('zh-CN')}</small></div>)}</div></section>
        </aside>
      </div>}
    </>}
  </div>;
}
