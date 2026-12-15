import http from 'node:http';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAgentRoutes } from './agent.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataDir = path.join(root, '.data');
const dbPath = path.join(dataDir, 'team.json');
const port = Number(process.env.PORT || 4175);
const host = process.env.HOST || '127.0.0.1';
// 支持多个前端域名（逗号分隔），例如 Vercel 域名 + 自定义域名
const allowedOrigins = (process.env.FIELDKIT_ORIGIN || 'http://localhost:5173')
  .split(',').map(s => s.trim()).filter(Boolean);

function initialDb() {
  return { users: [], sessions: [], organizations: [], projects: [], comments: [], reviews: [], audit: [] };
}
function loadDb() {
  try { return { ...initialDb(), ...JSON.parse(fs.readFileSync(dbPath, 'utf8')) }; }
  catch { return initialDb(); }
}
let db = loadDb();
function saveDb() {
  fs.mkdirSync(dataDir, { recursive: true });
  const temp = `${dbPath}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(temp, dbPath);
}
function id(prefix) { return `${prefix}_${randomBytes(9).toString('hex')}`; }
function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(password, salt, 64).toString('hex') };
}
function publicUser(user) { return { id: user.id, name: user.name, email: user.email }; }
function audit(actor, action, organizationId, projectId, detail = '') {
  db.audit.unshift({ id: id('audit'), actorId: actor.id, actorName: actor.name, action, organizationId, projectId, detail, at: new Date().toISOString() });
}
function membership(user, organizationId) {
  return db.organizations.find(org => org.id === organizationId)?.members.find(member => member.userId === user.id);
}
function hasRole(user, organizationId, roles) {
  return roles.includes(membership(user, organizationId)?.role);
}
function state(user) {
  const organizations = db.organizations.filter(org => org.members.some(member => member.userId === user.id));
  const orgIds = new Set(organizations.map(org => org.id));
  return {
    user: publicUser(user),
    organizations,
    projects: db.projects.filter(project => orgIds.has(project.organizationId)),
    comments: db.comments.filter(comment => orgIds.has(comment.organizationId)),
    reviews: db.reviews.filter(review => orgIds.has(review.organizationId)),
    audit: db.audit.filter(item => orgIds.has(item.organizationId)).slice(0, 100),
  };
}
function json(res, status, body, origin) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' });
  res.end(JSON.stringify(body));
}

// Agent 路由单例：industries 只读一次，任务状态在 agent.mjs 内以 Map 维护。
const agentIndustries = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'industries.json'), 'utf8')).industries || [];
const agentRoute = createAgentRoutes({ industries: agentIndustries, projects: db.projects, json, allowedOrigins });

// 案例包自动加载：扫描持久化目录中的 *.fieldkit.json，复用前后端同一校验函数。
// 目录默认 .data/scenario-packs（已被 compose 挂载），可用 SCENARIO_PACKS_DIR 覆盖。
const PACKS_DIR = process.env.SCENARIO_PACKS_DIR || path.join(root, '.data', 'scenario-packs');
let validateScenarioPack = () => [];
try {
  ({ validateScenarioPack } = await import('../src/scenario-validation.mjs'));
} catch (error) {
  console.warn('[scenario-packs] 无法加载校验模块，案例包将不做结构校验：', error.message);
}
function loadScenarioPacks() {
  try {
    if (!fs.existsSync(PACKS_DIR)) return [];
    return fs.readdirSync(PACKS_DIR)
      .filter(file => file.endsWith('.fieldkit.json'))
      .map(file => {
        try {
          const pack = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, file), 'utf8'));
          const errors = validateScenarioPack(pack);
          return {
            file,
            id: pack?.industry?.id || file.replace(/\.fieldkit\.json$/, ''),
            name: pack?.industry?.name || '',
            title: pack?.industry?.title || '',
            valid: errors.length === 0,
            errors,
            pack,
          };
        } catch (error) {
          return { file, id: file, name: '', title: '', valid: false, errors: [error.message], pack: null };
        }
      });
  } catch (error) {
    console.warn('[scenario-packs] 扫描目录失败：', error.message);
    return [];
  }
}
async function body(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 2_000_000) throw Object.assign(new Error('请求体过大'), { status: 413 });
  }
  return text ? JSON.parse(text) : {};
}
function authenticated(req, url) {
  // 普通接口走 Authorization header；EventSource 无法自定义 header，SSE 用 ?token= 回退。
  const token = req.headers.authorization?.replace(/^Bearer /, '') || url?.searchParams?.get('token');
  const session = db.sessions.find(item => item.token === token);
  return db.users.find(user => user.id === session?.userId);
}

const server = http.createServer(async (req, res) => {
  // 回显被允许的 Origin；不匹配的请求仍回第一个值（浏览器会自行拦截跨域响应）
  const reqOrigin = req.headers.origin;
  const origin = reqOrigin && allowedOrigins.includes(reqOrigin) ? reqOrigin : allowedOrigins[0];
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' });
    return res.end();
  }
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (!url.pathname.startsWith('/api/')) return json(res, 404, { error: 'Not found' }, origin);
  // 容器/负载均衡健康检查：公开、无认证、不暴露敏感信息（方案 A 部署用）
  if (req.method === 'GET' && url.pathname === '/api/healthz') {
    return json(res, 200, { ok: true, service: 'fieldkit-agent-api', at: new Date().toISOString() }, origin);
  }
  try {
    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
      const input = await body(req);
      const email = String(input.email || '').trim().toLowerCase();
      if (!input.name?.trim() || !/^\S+@\S+$/.test(email) || String(input.password || '').length < 8) return json(res, 400, { error: '姓名、有效邮箱和至少 8 位密码为必填项' }, origin);
      if (db.users.some(user => user.email === email)) return json(res, 409, { error: '邮箱已注册' }, origin);
      const user = { id: id('user'), name: input.name.trim(), email, ...hashPassword(input.password), createdAt: new Date().toISOString() };
      db.users.push(user);
      const token = randomBytes(32).toString('hex');
      db.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
      audit(user, 'account.register', '', '', '注册本地团队账号');
      saveDb();
      return json(res, 201, { token, user: publicUser(user) }, origin);
    }
    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      const input = await body(req);
      const email = String(input.email || '').trim().toLowerCase();
      const user = db.users.find(item => item.email === email);
      const candidate = user ? scryptSync(String(input.password || ''), user.salt, 64) : Buffer.alloc(64);
      const expected = user ? Buffer.from(user.hash, 'hex') : Buffer.alloc(64);
      if (!user || !timingSafeEqual(candidate, expected)) return json(res, 401, { error: '邮箱或密码错误' }, origin);
      const token = randomBytes(32).toString('hex');
      db.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
      saveDb();
      return json(res, 200, { token, user: publicUser(user) }, origin);
    }
    // Agent 路由：允许匿名访问（用 IP 作为身份做配额/限流），未登录也能直接问 Agent。
    // 已登录用户沿用其 session；团队/项目 API 仍需登录（见下方 authenticated）。
    if (url.pathname.startsWith('/api/agent/')) {
      const agentUser = authenticated(req, url) || {
        id: 'anon:' + (req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown'),
        name: '匿名访客',
      };
      await agentRoute(req, res, url, agentUser);
      if (res._agentHandled || res.writableEnded) return; // agent 路由已自行响应（含 SSE 长连接）
    }

    // 案例包自动加载：公开、无需登录；前端首屏即可拉取并一键载入（每次实时扫描，支持热加载）。
    if (req.method === 'GET' && url.pathname === '/api/scenario-packs') {
      return json(res, 200, { packs: loadScenarioPacks() }, origin);
    }

    const user = authenticated(req, url);
    if (!user) return json(res, 401, { error: '请先登录' }, origin);

    if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, state(user), origin);
    if (req.method === 'POST' && url.pathname === '/api/organizations') {
      const input = await body(req);
      if (!input.name?.trim()) return json(res, 400, { error: '组织名称不能为空' }, origin);
      const org = { id: id('org'), name: input.name.trim(), members: [{ userId: user.id, name: user.name, email: user.email, role: 'owner' }], createdAt: new Date().toISOString() };
      db.organizations.push(org); audit(user, 'organization.create', org.id, '', org.name); saveDb();
      return json(res, 201, state(user), origin);
    }
    const memberMatch = url.pathname.match(/^\/api\/organizations\/([^/]+)\/members$/);
    if (req.method === 'POST' && memberMatch) {
      const orgId = memberMatch[1];
      if (!hasRole(user, orgId, ['owner'])) return json(res, 403, { error: '仅组织负责人可添加成员' }, origin);
      const input = await body(req);
      const member = db.users.find(item => item.email === String(input.email || '').toLowerCase());
      if (!member || !['mentor', 'learner'].includes(input.role)) return json(res, 400, { error: '成员必须已注册，角色须为 mentor 或 learner' }, origin);
      const org = db.organizations.find(item => item.id === orgId);
      if (!org.members.some(item => item.userId === member.id)) org.members.push({ userId: member.id, name: member.name, email: member.email, role: input.role });
      audit(user, 'member.add', orgId, '', `${member.email} → ${input.role}`); saveDb();
      return json(res, 200, state(user), origin);
    }
    if (req.method === 'POST' && url.pathname === '/api/projects') {
      const input = await body(req);
      if (!hasRole(user, input.organizationId, ['owner', 'mentor', 'learner']) || !input.name?.trim()) return json(res, 400, { error: '组织或项目名称无效' }, origin);
      const project = { id: id('project'), organizationId: input.organizationId, name: input.name.trim(), content: input.content || {}, status: 'draft', ownerId: user.id, ownerName: user.name, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      db.projects.push(project); audit(user, 'project.create', project.organizationId, project.id, project.name); saveDb();
      return json(res, 201, state(user), origin);
    }
    const commentMatch = url.pathname.match(/^\/api\/projects\/([^/]+)\/comments$/);
    if (req.method === 'POST' && commentMatch) {
      const project = db.projects.find(item => item.id === commentMatch[1]);
      const input = await body(req);
      if (!project || !hasRole(user, project.organizationId, ['owner', 'mentor', 'learner']) || !input.body?.trim()) return json(res, 400, { error: '项目或评论无效' }, origin);
      db.comments.push({ id: id('comment'), organizationId: project.organizationId, projectId: project.id, authorId: user.id, authorName: user.name, body: input.body.trim(), at: new Date().toISOString() });
      audit(user, 'comment.add', project.organizationId, project.id); saveDb();
      return json(res, 201, state(user), origin);
    }
    const reviewMatch = url.pathname.match(/^\/api\/projects\/([^/]+)\/reviews$/);
    if (req.method === 'POST' && reviewMatch) {
      const project = db.projects.find(item => item.id === reviewMatch[1]);
      const input = await body(req);
      if (!project || !hasRole(user, project.organizationId, ['owner', 'mentor'])) return json(res, 403, { error: '仅导师或组织负责人可签署评审' }, origin);
      if (!['approved', 'changes_requested'].includes(input.decision)) return json(res, 400, { error: '评审结论无效' }, origin);
      const review = { id: id('review'), organizationId: project.organizationId, projectId: project.id, reviewerId: user.id, reviewerName: user.name, decision: input.decision, comment: String(input.comment || '').trim(), at: new Date().toISOString() };
      db.reviews.push(review); project.status = input.decision; project.updatedAt = review.at;
      audit(user, 'review.sign', project.organizationId, project.id, input.decision); saveDb();
      return json(res, 201, state(user), origin);
    }
    return json(res, 404, { error: 'API not found' }, origin);
  } catch (error) {
    return json(res, error.status || 500, { error: error.message || '服务器错误' }, origin);
  }
});
server.listen(port, host, () => console.log(`FieldKit Team API: http://${host}:${port} (CORS: ${allowedOrigins.join(',')})`));
