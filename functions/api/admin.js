/**
 * /api/admin · 管理后台接口（管理员专用）
 * ---------------------------------------------------------------
 * 权限：必须已登录（gh_sess），且邮箱在环境变量 ADMIN_EMAILS（逗号分隔）里；
 *       未配置 ADMIN_EMAILS 时默认只有站主 rogxigao@gmail.com。
 *       未登录 → 401 { error:'请先登录', needLogin:true }
 *       非管理员 → 403 { error:'无权限访问管理后台' }
 *
 *   GET  /api/admin?action=whoami
 *   GET  /api/admin?action=overview
 *   GET  /api/admin?action=users&q=&filter=&page=&pageSize=
 *   GET  /api/admin?action=settings
 *   POST /api/admin?action=user-add    {email, password}
 *   POST /api/admin?action=user-update {email, newEmail?, newPassword?}
 *   POST /api/admin?action=user-delete {email}
 *   POST /api/admin?action=settings-save {settings:{siteName, allowRegister, aiEnabled, aiDailyLimit, aiExtraPrompt}}
 *
 * KV（PROGRESS）键空间：
 *   u:<sha256(email)>          用户
 *   p:<sha256(email)>:<site>   进度
 *   s:<sha256(token)>          会话
 *   cfg:site                   站点设置
 */

const EMAIL_RE = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
const PBKDF2_ITER = 100000;
const SITES = ['cs', 'discrete', 'math', 'mcm'];

const SETTINGS_DEFAULTS = {
  siteName: 'gahaga 学习站点',
  allowRegister: true,
  aiEnabled: true,
  aiDailyLimit: 0,
  aiExtraPrompt: '',
};

/* ---------- 工具 ---------- */

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function enc(s) {
  return new TextEncoder().encode(s);
}

async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', enc(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function randHex(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function pbkdf2(password, saltHex, iter) {
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', enc(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, key, 256);
  return [...new Uint8Array(bits)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function getCookie(req, name) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

function normEmail(v) {
  return String(v || '').trim().toLowerCase();
}

function checkPassword(pw) {
  pw = String(pw || '');
  if (pw.length < 8) return '密码至少 8 位';
  if (pw.length > 128) return '密码太长了';
  return '';
}

async function getSession(env, req) {
  const token = getCookie(req, 'gh_sess');
  if (!token || token.length < 20) return null;
  const th = await sha256hex(token);
  const s = await env.PROGRESS.get(`s:${th}`, 'json');
  if (!s || !s.email || s.exp < Date.now()) return null;
  return { email: s.email, th };
}

function adminEmails(env) {
  const raw = (env && env.ADMIN_EMAILS) || 'rogxigao@gmail.com';
  return raw.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
}

function isAdmin(env, email) {
  return adminEmails(env).includes(normEmail(email));
}

/* KV 列表分页枚举 */
async function listAll(env, prefix, withValues) {
  const out = [];
  let cursor;
  do {
    const r = await env.PROGRESS.list({ prefix, cursor, limit: 1000 });
    for (const k of r.keys || []) {
      if (withValues) {
        const v = await env.PROGRESS.get(k.name, 'json');
        out.push({ key: k.name, value: v });
      } else {
        out.push({ key: k.name, value: null });
      }
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return out;
}

async function readSettings(env) {
  let saved = {};
  try { saved = (await env.PROGRESS.get('cfg:site', 'json')) || {}; } catch { saved = {}; }
  return { ...SETTINGS_DEFAULTS, ...saved };
}

function publicSettings(s, updatedAt) {
  return {
    siteName: s.siteName,
    allowRegister: s.allowRegister !== false,
    aiEnabled: s.aiEnabled !== false,
    aiDailyLimit: Number.isFinite(Number(s.aiDailyLimit)) ? Math.max(0, Math.min(1000, Math.round(Number(s.aiDailyLimit)))) : 0,
    aiExtraPrompt: String(s.aiExtraPrompt || ''),
    updatedAt: updatedAt || null,
  };
}

/* 汇总：用户 / 会话 / 进度 */
async function loadAll(env) {
  const [userRows, sessRows, progRows] = await Promise.all([
    listAll(env, 'u:', true),
    listAll(env, 's:', true),
    listAll(env, 'p:', false),
  ]);
  const now = Date.now();
  const users = [];
  for (const r of userRows) {
    if (!r.value || !r.value.email) continue;
    const eh = r.key.slice(2);
    users.push({
      eh,
      email: r.value.email,
      createdAt: r.value.createdAt || 0,
      updatedAt: r.value.updatedAt || 0,
    });
  }
  const sessions = [];
  for (const r of sessRows) {
    if (!r.value || !r.value.email || r.value.exp < now) continue;
    sessions.push({ key: r.key, email: r.value.email, exp: r.value.exp });
  }
  const progByEh = {};
  const bySite = {};
  for (const s of SITES) bySite[s] = 0;
  for (const r of progRows) {
    const m = /^p:([0-9a-f]{64}):([a-z]+)$/.exec(r.key);
    if (!m) continue;
    if (!progByEh[m[1]]) progByEh[m[1]] = [];
    progByEh[m[1]].push(m[2]);
    bySite[m[2]] = (bySite[m[2]] || 0) + 1;
  }
  const sessByEmail = {};
  for (const s of sessions) sessByEmail[s.email] = (sessByEmail[s.email] || 0) + 1;
  for (const u of users) {
    u.sites = progByEh[u.eh] || [];
    u.sessions = sessByEmail[u.email] || 0;
  }
  return { users, sessions, progRows, bySite };
}

/* ---------- 动作 ---------- */

async function actionWhoami(env, req) {
  const s = await getSession(env, req);
  if (!s) return json({ error: '请先登录', needLogin: true }, 401);
  const admin = isAdmin(env, s.email);
  if (!admin) return json({ error: '无权限访问管理后台', email: s.email }, 403);
  return json({ ok: true, email: s.email, isAdmin: true });
}

async function actionOverview(env) {
  const all = await loadAll(env);
  const now = Date.now();
  const day = 24 * 3600 * 1000;
  const cfg = await readSettings(env);
  const recent = all.users.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6)
    .map((u) => ({ email: u.email, createdAt: u.createdAt, sites: u.sites, sessions: u.sessions }));
  const recentLogins7 = all.users.filter((u) => u.sessions > 0).length;
  return json({
    ok: true,
    stats: {
      totalUsers: all.users.length,
      new7d: all.users.filter((u) => u.createdAt && now - u.createdAt <= 7 * day).length,
      new30d: all.users.filter((u) => u.createdAt && now - u.createdAt <= 30 * day).length,
      activeSessions: all.sessions.length,
      onlineUsers: recentLogins7,
      progressDocs: all.progRows.length,
      bySite: all.bySite,
    },
    settings: {
      siteName: cfg.siteName,
      allowRegister: cfg.allowRegister !== false,
      aiEnabled: cfg.aiEnabled !== false,
      aiDailyLimit: Number(cfg.aiDailyLimit) || 0,
    },
    recent,
  });
}

async function actionUsers(env, url) {
  const q = normEmail(url.searchParams.get('q') || '');
  const filter = url.searchParams.get('filter') || 'all';
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const pageSize = Math.max(1, Math.min(100, parseInt(url.searchParams.get('pageSize') || '10', 10) || 10));
  const all = await loadAll(env);
  const now = Date.now();
  const day = 24 * 3600 * 1000;
  let list = all.users.slice();
  if (q) list = list.filter((u) => u.email.toLowerCase().includes(q));
  if (filter === 'progress') list = list.filter((u) => u.sites.length > 0);
  else if (filter === 'none') list = list.filter((u) => u.sites.length === 0);
  else if (filter === 'new7') list = list.filter((u) => u.createdAt && now - u.createdAt <= 7 * day);
  else if (filter === 'active') list = list.filter((u) => u.sessions > 0);
  list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || a.email.localeCompare(b.email));
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pages);
  const slice = list.slice((safePage - 1) * pageSize, safePage * pageSize).map((u) => ({
    email: u.email,
    createdAt: u.createdAt,
    sites: u.sites,
    sessions: u.sessions,
    isAdmin: isAdmin(env, u.email),
  }));
  return json({ ok: true, total, page: safePage, pages, pageSize, filter, q, users: slice });
}

async function actionUserAdd(env, body) {
  const email = normEmail(body.email);
  if (!EMAIL_RE.test(email) || email.length > 254) return json({ error: '邮箱格式不对' }, 400);
  const pwErr = checkPassword(body.password);
  if (pwErr) return json({ error: pwErr }, 400);
  const eh = await sha256hex(email);
  if (await env.PROGRESS.get(`u:${eh}`, 'json')) return json({ error: '该邮箱已经存在' }, 409);
  const salt = randHex(16);
  const hash = await pbkdf2(String(body.password), salt, PBKDF2_ITER);
  const user = { email, salt, hash, iter: PBKDF2_ITER, createdAt: Date.now(), createdBy: 'admin' };
  await env.PROGRESS.put(`u:${eh}`, JSON.stringify(user));
  return json({ ok: true, email });
}

async function actionUserUpdate(env, body, sess) {
  const email = normEmail(body.email);
  if (!EMAIL_RE.test(email)) return json({ error: '原邮箱格式不对' }, 400);
  const oldEh = await sha256hex(email);
  const oldUser = await env.PROGRESS.get(`u:${oldEh}`, 'json');
  if (!oldUser) return json({ error: '用户不存在' }, 404);

  let newEmail = email;
  if (body.newEmail !== undefined && normEmail(body.newEmail) !== email) {
    newEmail = normEmail(body.newEmail);
    if (!EMAIL_RE.test(newEmail) || newEmail.length > 254) return json({ error: '新邮箱格式不对' }, 400);
  }
  const newPassword = body.newPassword === undefined ? '' : String(body.newPassword || '');
  const pwErr = newPassword ? checkPassword(newPassword) : '';
  if (pwErr) return json({ error: pwErr }, 400);
  if (newEmail === email && !newPassword) return json({ error: '没有需要修改的内容' }, 400);

  const newEh = await sha256hex(newEmail);
  if (newEmail !== email && (await env.PROGRESS.get(`u:${newEh}`, 'json'))) {
    return json({ error: '新邮箱已经被占用' }, 409);
  }

  const user = { ...oldUser, email: newEmail, updatedAt: Date.now() };
  if (newPassword) {
    user.salt = randHex(16);
    user.hash = await pbkdf2(newPassword, user.salt, PBKDF2_ITER);
    user.iter = PBKDF2_ITER;
    user.passwordResetAt = Date.now();
  }

  // 收集该账号现有会话
  const sessRows = await listAll(env, 's:', true);
  const mine = sessRows.filter((r) => r.value && r.value.email === email);

  if (newEmail !== email) {
    // 进度迁移 p:oldEh:* -> p:newEh:*
    const progs = await listAll(env, `p:${oldEh}:`, true);
    for (const p of progs) {
      const site = p.key.slice(`p:${oldEh}:`.length);
      if (p.value) {
        await env.PROGRESS.put(`p:${newEh}:${site}`, JSON.stringify(p.value), { expirationTtl: 60 * 60 * 24 * 365 * 3 });
      }
      await env.PROGRESS.delete(p.key);
    }
    await env.PROGRESS.delete(`u:${oldEh}`);
    if (newPassword) {
      // 改邮箱又改密码：强制所有旧会话下线
      for (const r of mine) await env.PROGRESS.delete(r.key);
    } else {
      // 只改邮箱：会话跟着改邮箱（保留登录态）
      const now = Date.now();
      for (const r of mine) {
        const nv = { ...r.value, email: newEmail };
        const ttl = Math.max(60, Math.floor((nv.exp - now) / 1000) + 60);
        await env.PROGRESS.put(r.key, JSON.stringify(nv), { expirationTtl: ttl });
      }
    }
  } else {
    // 仅重置密码：踢掉该账号全部会话
    for (const r of mine) await env.PROGRESS.delete(r.key);
  }

  await env.PROGRESS.put(`u:${newEh}`, JSON.stringify(user));
  return json({
    ok: true,
    email: newEmail,
    passwordReset: !!newPassword,
    sessionsRevoked: newPassword ? mine.length : 0,
    selfAffected: newPassword && sess && normEmail(sess.email) === email,
  });
}

async function actionUserDelete(env, body, sess) {
  const email = normEmail(body.email);
  if (!EMAIL_RE.test(email)) return json({ error: '邮箱格式不对' }, 400);
  if (sess && normEmail(sess.email) === email) {
    return json({ error: '不能删除当前登录的管理员账号' }, 400);
  }
  const eh = await sha256hex(email);
  const user = await env.PROGRESS.get(`u:${eh}`, 'json');
  if (!user) return json({ error: '用户不存在' }, 404);

  const progs = await listAll(env, `p:${eh}:`, false);
  for (const p of progs) await env.PROGRESS.delete(p.key);
  const sessRows = await listAll(env, 's:', true);
  let revoked = 0;
  for (const r of sessRows) {
    if (r.value && r.value.email === email) { await env.PROGRESS.delete(r.key); revoked++; }
  }
  await env.PROGRESS.delete(`u:${eh}`);
  return json({ ok: true, email, deletedProgress: progs.length, revokedSessions: revoked });
}

async function actionSettingsGet(env) {
  const raw = await env.PROGRESS.get('cfg:site', 'json');
  const s = await readSettings(env);
  return json({
    ok: true,
    settings: publicSettings(s, raw && raw.updatedAt),
    defaults: SETTINGS_DEFAULTS,
  });
}

async function actionSettingsSave(env, body) {
  const input = (body && body.settings) || {};
  const cur = await readSettings(env);
  const next = {
    siteName: String(input.siteName !== undefined ? input.siteName : cur.siteName).trim().slice(0, 50) || SETTINGS_DEFAULTS.siteName,
    allowRegister: input.allowRegister !== undefined ? !!input.allowRegister : cur.allowRegister !== false,
    aiEnabled: input.aiEnabled !== undefined ? !!input.aiEnabled : cur.aiEnabled !== false,
    aiDailyLimit: (() => {
      const n = Number(input.aiDailyLimit !== undefined ? input.aiDailyLimit : cur.aiDailyLimit);
      if (!Number.isFinite(n)) return 0;
      return Math.max(0, Math.min(1000, Math.round(n)));
    })(),
    aiExtraPrompt: String(input.aiExtraPrompt !== undefined ? input.aiExtraPrompt : cur.aiExtraPrompt).trim().slice(0, 500),
    updatedAt: Date.now(),
  };
  await env.PROGRESS.put('cfg:site', JSON.stringify(next));
  return json({ ok: true, settings: publicSettings(next, next.updatedAt) });
}

/* ---------- 入口 ---------- */

async function handle(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get('action') || '';

  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (!env || !env.PROGRESS) return json({ error: '存储未配置（KV 绑定 PROGRESS）' }, 503);

  const sess = await getSession(env, request);
  if (!sess) return json({ error: '请先登录', needLogin: true }, 401);
  if (!isAdmin(env, sess.email)) return json({ error: '无权限访问管理后台', email: sess.email }, 403);

  if (request.method === 'GET') {
    switch (action) {
      case 'whoami': return json({ ok: true, email: sess.email, isAdmin: true });
      case 'overview': return actionOverview(env);
      case 'users': return actionUsers(env, url);
      case 'settings': return actionSettingsGet(env);
      default: return json({ error: 'action 不支持' }, 400);
    }
  }

  if (request.method !== 'POST') return json({ error: '方法不支持' }, 405);

  let body = {};
  try {
    const txt = await request.text();
    if (txt.length > 8192) return json({ error: '请求体太大' }, 413);
    body = JSON.parse(txt || '{}');
  } catch {
    return json({ error: '不是合法 JSON' }, 400);
  }

  switch (action) {
    case 'user-add': return actionUserAdd(env, body);
    case 'user-update': return actionUserUpdate(env, body, sess);
    case 'user-delete': return actionUserDelete(env, body, sess);
    case 'settings-save': return actionSettingsSave(env, body);
    default: return json({ error: 'action 不支持' }, 400);
  }
}

export async function onRequest(context) {
  try {
    return await handle(context);
  } catch (e) {
    return json({ error: '内部错误', detail: String((e && e.stack) || e).slice(0, 400) }, 500);
  }
}
