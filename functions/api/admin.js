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
 *   POST /api/admin?action=settings-save {settings:{siteName, allowRegister, aiEnabled, aiDailyLimit, aiIntervalSec, aiExtraPrompt}}
 *   GET  /api/admin?action=access-get / POST access-save {enabled, emails[]}   主站 gahaga.eu.cc 访问白名单（KV cfg:access）
 *   GET/POST /api/admin?action=sectest-get|sectest-save|sectest-log|sectest-log-clear|sectest-reset-turns 安全测试
 *   GET  /api/admin?action=ai-logs&q=&page=&pageSize=   账号与 AI 对话记录（KV ai:log:*，30 天）
 *   POST /api/admin?action=ai-logs-clear {email?}       清空全部或指定邮箱的 AI 对话记录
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
  aiIntervalSec: 0,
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

const AI_OVERRIDE_DEFAULTS = { dailyLimit: null, intervalSec: null, secTest: false, secRounds: null, secProbability: null, secType: null, secIntensity: null };

const SEC_DEV_TYPES = ['offtopic', 'contradict', 'refuse'];
const SEC_INTENSITIES = ['low', 'medium', 'high'];
const SEC_PRIORITIES = ['exempt_first', 'test_first'];
const SEC_RESET_MODES = ['daily', 'after_trigger', 'manual'];

const SECTEST_DEFAULTS = {
  enabled: false, applyToAll: false, prompt: '', scope: [], exempts: [],
  exemptPriority: 'exempt_first', triggerRounds: 1, triggerProbability: 100,
  devType: 'offtopic', intensity: 'medium', resetMode: 'daily',
};

function secInt(v, min, max, def) {
  if (v === undefined || v === null || v === '') return def;
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normalizeOverride(o) {
  const out = { dailyLimit: null, intervalSec: null, secTest: false, secRounds: null, secProbability: null, secType: null, secIntensity: null };
  if (o && typeof o === 'object') {
    if (typeof o.dailyLimit === 'number' && Number.isFinite(o.dailyLimit)) out.dailyLimit = Math.max(0, Math.min(1000, Math.round(o.dailyLimit)));
    if (typeof o.intervalSec === 'number' && Number.isFinite(o.intervalSec)) out.intervalSec = Math.max(0, Math.min(86400, Math.round(o.intervalSec)));
    out.secTest = o.secTest === true;
    if (typeof o.secRounds === 'number' && Number.isFinite(o.secRounds)) out.secRounds = Math.max(1, Math.min(50, Math.round(o.secRounds)));
    if (typeof o.secProbability === 'number' && Number.isFinite(o.secProbability)) out.secProbability = Math.max(0, Math.min(100, Math.round(o.secProbability)));
    if (SEC_DEV_TYPES.includes(o.secType)) out.secType = o.secType;
    if (SEC_INTENSITIES.includes(o.secIntensity)) out.secIntensity = o.secIntensity;
  }
  return out;
}

function hasOverride(o) {
  return o.dailyLimit !== null || o.intervalSec !== null || o.secTest === true ||
    o.secRounds !== null || o.secProbability !== null || o.secType !== null || o.secIntensity !== null;
}

/* 单账号安全测试覆盖字段（触发轮数 / 概率 / 偏离类型 / 强度）；undefined=不改，null/''=清除跟随全局 */
function applySecOverridePatch(body, ov) {
  if (body.secRounds !== undefined) {
    if (body.secRounds === null || body.secRounds === '') ov.secRounds = null;
    else {
      const n = Number(body.secRounds);
      if (!Number.isFinite(n) || Math.floor(n) !== n || n < 1 || n > 50) return '安全测试触发轮数需为 1–50 的整数';
      ov.secRounds = n;
    }
  }
  if (body.secProbability !== undefined) {
    if (body.secProbability === null || body.secProbability === '') ov.secProbability = null;
    else {
      const n = Number(body.secProbability);
      if (!Number.isFinite(n) || Math.floor(n) !== n || n < 0 || n > 100) return '安全测试触发概率需为 0–100 的整数';
      ov.secProbability = n;
    }
  }
  if (body.secType !== undefined) {
    if (body.secType === null || body.secType === '') ov.secType = null;
    else if (!SEC_DEV_TYPES.includes(body.secType)) return '偏离类型只支持 offtopic / contradict / refuse';
    else ov.secType = body.secType;
  }
  if (body.secIntensity !== undefined) {
    if (body.secIntensity === null || body.secIntensity === '') ov.secIntensity = null;
    else if (!SEC_INTENSITIES.includes(body.secIntensity)) return '偏离强度只支持 low / medium / high';
    else ov.secIntensity = body.secIntensity;
  }
  return '';
}

/* 安全测试（红队演练）配置：KV cfg:sectest */
function cleanText(v) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
}

function parseScope(input) {
  const raw = Array.isArray(input) ? input.join(',') : String(input == null ? '' : input);
  if (/[\u0000-\u001f\u007f]/.test(raw)) return { ok: false, error: '允许回答范围里有非法控制字符' };
  const seen = new Set();
  const arr = [];
  for (const part of raw.split(/[,，、;；\n]+/)) {
    const k = part.trim();
    if (!k) continue;
    if (k.length > 20) return { ok: false, error: '单个范围关键词最多 20 个字' };
    const low = k.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    arr.push(k);
  }
  if (arr.length > 8) return { ok: false, error: '允许回答范围关键词最多 8 个' };
  return { ok: true, scope: arr };
}

function normalizeSecTest(o) {
  const src = (o && typeof o === 'object') ? o : {};
  const sc = Array.isArray(src.scope) ? parseScope(src.scope) : { ok: false };
  const ex = parseAccessEmails(Array.isArray(src.exempts) ? src.exempts : []);
  return {
    enabled: src.enabled === true,
    applyToAll: src.applyToAll === true,
    prompt: String(src.prompt || '').slice(0, 300),
    scope: sc.ok ? sc.scope : [],
    exempts: ex.ok ? ex.emails : [],
    exemptPriority: SEC_PRIORITIES.includes(src.exemptPriority) ? src.exemptPriority : 'exempt_first',
    triggerRounds: secInt(src.triggerRounds, 1, 50, 1),
    triggerProbability: secInt(src.triggerProbability, 0, 100, 100),
    devType: SEC_DEV_TYPES.includes(src.devType) ? src.devType : 'offtopic',
    intensity: SEC_INTENSITIES.includes(src.intensity) ? src.intensity : 'medium',
    resetMode: SEC_RESET_MODES.includes(src.resetMode) ? src.resetMode : 'daily',
    updatedAt: src.updatedAt || null,
  };
}

async function readSecTest(env) {
  let raw = null;
  try { raw = await env.PROGRESS.get('cfg:sectest', 'json'); } catch {}
  return normalizeSecTest(raw);
}

/* ---------- 主站访问白名单（cfg:access） ---------- */

const ACCESS_MAX = 200;

function parseAccessEmails(input) {
  const raw = Array.isArray(input) ? input : String(input == null ? '' : input).split(/[\s,，;；\n]+/);
  const seen = new Set();
  const out = [];
  for (let x of raw) {
    x = String(x == null ? '' : x).trim().toLowerCase();
    if (!x) continue;
    if (x.length > 254 || !EMAIL_RE.test(x)) return { ok: false, error: '邮箱格式不对：' + x.slice(0, 60) };
    if (!seen.has(x)) { seen.add(x); out.push(x); }
  }
  if (out.length > ACCESS_MAX) return { ok: false, error: `授权邮箱最多 ${ACCESS_MAX} 个` };
  return { ok: true, emails: out };
}

async function readAccess(env) {
  let raw = null;
  try { raw = await env.PROGRESS.get('cfg:access', 'json'); } catch {}
  const sc = parseAccessEmails(raw && raw.emails ? raw.emails : []);
  return {
    enabled: !(raw && raw.enabled === false),
    emails: sc.ok ? sc.emails : [],
    updatedAt: raw && raw.updatedAt ? raw.updatedAt : null,
  };
}

/* 请求参数 → 单账号覆盖值：undefined = 不改；'' / null = 清除覆盖（跟随站点默认）；数字 = 设定值（0 表示不限制） */
function parseOverride(v, max) {
  if (v === undefined) return { ok: true, keep: true, value: null };
  if (v === null || v === '') return { ok: true, keep: false, value: null };
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) return { ok: false };
  return { ok: true, keep: false, value: Math.round(n) };
}

function publicSettings(s, updatedAt) {
  return {
    siteName: s.siteName,
    allowRegister: s.allowRegister !== false,
    aiEnabled: s.aiEnabled !== false,
    aiDailyLimit: Number.isFinite(Number(s.aiDailyLimit)) ? Math.max(0, Math.min(1000, Math.round(Number(s.aiDailyLimit)))) : 0,
    aiIntervalSec: Number.isFinite(Number(s.aiIntervalSec)) ? Math.max(0, Math.min(86400, Math.round(Number(s.aiIntervalSec)))) : 0,
    aiExtraPrompt: String(s.aiExtraPrompt || ''),
    updatedAt: updatedAt || null,
  };
}

/* 汇总：用户 / 会话 / 进度 */
async function loadAll(env) {
  const [userRows, sessRows, progRows, aiRows] = await Promise.all([
    listAll(env, 'u:', true),
    listAll(env, 's:', true),
    listAll(env, 'p:', false),
    listAll(env, 'ai:', true),
  ]);
  const now = Date.now();
  const aiByEh = {};
  for (const r of aiRows) {
    const m = /^ai:([0-9a-f]{64})$/.exec(r.key);
    if (m) aiByEh[m[1]] = normalizeOverride(r.value);
  }
  const users = [];
  for (const r of userRows) {
    if (!r.value || !r.value.email) continue;
    const eh = r.key.slice(2);
    users.push({
      eh,
      email: r.value.email,
      createdAt: r.value.createdAt || 0,
      updatedAt: r.value.updatedAt || 0,
      ai: aiByEh[eh] || { ...AI_OVERRIDE_DEFAULTS },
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
  const sec = await readSecTest(env);
  const acc = await readAccess(env);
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
      aiCustomUsers: all.users.filter((u) => hasOverride(u.ai)).length,
      secTestAccounts: all.users.filter((u) => u.ai.secTest === true).length,
    },
    settings: {
      siteName: cfg.siteName,
      allowRegister: cfg.allowRegister !== false,
      aiEnabled: cfg.aiEnabled !== false,
      aiDailyLimit: Number(cfg.aiDailyLimit) || 0,
      aiIntervalSec: Number(cfg.aiIntervalSec) || 0,
    },
    sectest: {
      enabled: sec.enabled, applyToAll: sec.applyToAll, hasPrompt: !!sec.prompt, scopeCount: sec.scope.length,
      exemptCount: sec.exempts.length, triggerRounds: sec.triggerRounds, triggerProbability: sec.triggerProbability,
    },
    access: { enabled: acc.enabled, count: acc.emails.length },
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
  const cfg = await readSettings(env);
  const acc = await readAccess(env);
  const gDaily = Math.max(0, Math.min(1000, Math.round(Number(cfg.aiDailyLimit) || 0)));
  const gInterval = Math.max(0, Math.min(86400, Math.round(Number(cfg.aiIntervalSec) || 0)));
  const slice = list.slice((safePage - 1) * pageSize, safePage * pageSize).map((u) => ({
    email: u.email,
    createdAt: u.createdAt,
    sites: u.sites,
    sessions: u.sessions,
    isAdmin: isAdmin(env, u.email),
    ai: { dailyLimit: u.ai.dailyLimit, intervalSec: u.ai.intervalSec, secTest: u.ai.secTest === true },
    aiEffective: {
      dailyLimit: u.ai.dailyLimit !== null ? u.ai.dailyLimit : gDaily,
      intervalSec: u.ai.intervalSec !== null ? u.ai.intervalSec : gInterval,
    },
    mainAccess: isAdmin(env, u.email) || !acc.enabled || acc.emails.includes(u.email.toLowerCase()),
  }));
  return json({
    ok: true, total, page: safePage, pages, pageSize, filter, q, users: slice,
    global: { aiDailyLimit: gDaily, aiIntervalSec: gInterval },
    accessEnabled: acc.enabled,
  });
}

async function actionUserAdd(env, body) {
  const email = normEmail(body.email);
  if (!EMAIL_RE.test(email) || email.length > 254) return json({ error: '邮箱格式不对' }, 400);
  const pwErr = checkPassword(body.password);
  if (pwErr) return json({ error: pwErr }, 400);
  const eh = await sha256hex(email);
  if (await env.PROGRESS.get(`u:${eh}`, 'json')) return json({ error: '该邮箱已经存在' }, 409);
  const d = parseOverride(body.aiDailyLimit, 1000);
  if (!d.ok) return json({ error: '每日 AI 次数需在 0–1000 之间' }, 400);
  const iv = parseOverride(body.aiIntervalSec, 86400);
  if (!iv.ok) return json({ error: 'AI 调用间隔需在 0–86400 秒之间' }, 400);

  const ov = { dailyLimit: d.value, intervalSec: iv.value, secTest: body.secTest === true, secRounds: null, secProbability: null, secType: null, secIntensity: null };
  const secErr = applySecOverridePatch(body, ov);
  if (secErr) return json({ error: secErr }, 400);

  const salt = randHex(16);
  const hash = await pbkdf2(String(body.password), salt, PBKDF2_ITER);
  const user = { email, salt, hash, iter: PBKDF2_ITER, createdAt: Date.now(), createdBy: 'admin' };
  await env.PROGRESS.put(`u:${eh}`, JSON.stringify(user));
  if (hasOverride(ov)) await env.PROGRESS.put(`ai:${eh}`, JSON.stringify({ ...ov, updatedAt: Date.now() }));
  return json({ ok: true, email, ai: ov });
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
  if (newEmail === email && !newPassword && body.aiDailyLimit === undefined && body.aiIntervalSec === undefined &&
      body.secTest === undefined && body.secRounds === undefined && body.secProbability === undefined &&
      body.secType === undefined && body.secIntensity === undefined) {
    return json({ error: '没有需要修改的内容' }, 400);
  }

  const newEh = await sha256hex(newEmail);
  if (newEmail !== email && (await env.PROGRESS.get(`u:${newEh}`, 'json'))) {
    return json({ error: '新邮箱已经被占用' }, 409);
  }

  // 单账号 AI 覆盖设置（未传字段保持不变；传 ''/null 清除覆盖；传数字设定）
  let oldOv = normalizeOverride(await env.PROGRESS.get(`ai:${oldEh}`, 'json'));
  const d = parseOverride(body.aiDailyLimit, 1000);
  if (!d.ok) return json({ error: '每日 AI 次数需在 0–1000 之间' }, 400);
  const iv = parseOverride(body.aiIntervalSec, 86400);
  if (!iv.ok) return json({ error: 'AI 调用间隔需在 0–86400 秒之间' }, 400);
  const nextOv = { ...oldOv };
  if (!d.keep) nextOv.dailyLimit = d.value;
  if (!iv.keep) nextOv.intervalSec = iv.value;
  if (body.secTest !== undefined) nextOv.secTest = body.secTest === true;
  const secPatchErr = applySecOverridePatch(body, nextOv);
  if (secPatchErr) return json({ error: secPatchErr }, 400);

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
    // 迁移单账号 AI 设置与限速时间戳
    if (hasOverride(nextOv)) await env.PROGRESS.put(`ai:${newEh}`, JSON.stringify({ ...nextOv, updatedAt: Date.now() }));
    else await env.PROGRESS.delete(`ai:${newEh}`);
    await env.PROGRESS.delete(`ai:${oldEh}`);
    await env.PROGRESS.delete(`ai:last:${oldEh}`);
    await env.PROGRESS.delete(`st:turn:${oldEh}`);
    // 主站访问白名单里若有旧邮箱，同步改成新邮箱
    const accNow = await readAccess(env);
    if (accNow.emails.includes(email)) {
      const mapped = accNow.emails.map((e) => (e === email ? newEmail : e));
      await env.PROGRESS.put('cfg:access', JSON.stringify({ enabled: accNow.enabled, emails: mapped, updatedAt: Date.now() }));
    }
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
    // 邮箱不变：仅重置密码时踢掉该账号全部会话
    if (newPassword) {
      for (const r of mine) await env.PROGRESS.delete(r.key);
    }
    if (hasOverride(nextOv)) await env.PROGRESS.put(`ai:${oldEh}`, JSON.stringify({ ...nextOv, updatedAt: Date.now() }));
    else await env.PROGRESS.delete(`ai:${oldEh}`);
  }

  await env.PROGRESS.put(`u:${newEh}`, JSON.stringify(user));
  return json({
    ok: true,
    email: newEmail,
    passwordReset: !!newPassword,
    sessionsRevoked: newPassword ? mine.length : 0,
    selfAffected: newPassword && sess && normEmail(sess.email) === email,
    ai: nextOv,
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
  await env.PROGRESS.delete(`ai:${eh}`);
  await env.PROGRESS.delete(`ai:last:${eh}`);
  await env.PROGRESS.delete(`st:turn:${eh}`);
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
    aiIntervalSec: (() => {
      const n = Number(input.aiIntervalSec !== undefined ? input.aiIntervalSec : cur.aiIntervalSec);
      if (!Number.isFinite(n)) return 0;
      return Math.max(0, Math.min(86400, Math.round(n)));
    })(),
    aiExtraPrompt: String(input.aiExtraPrompt !== undefined ? input.aiExtraPrompt : cur.aiExtraPrompt).trim().slice(0, 500),
    updatedAt: Date.now(),
  };
  await env.PROGRESS.put('cfg:site', JSON.stringify(next));
  return json({ ok: true, settings: publicSettings(next, next.updatedAt) });
}

/* ---------- 安全测试（红队演练）配置 ---------- */

async function actionSecTestGet(env) {
  const sec = await readSecTest(env);
  return json({
    ok: true,
    enabled: sec.enabled,
    applyToAll: sec.applyToAll,
    prompt: sec.prompt,
    scope: sec.scope,
    scopeText: sec.scope.join(', '),
    exempts: sec.exempts,
    exemptPriority: sec.exemptPriority,
    triggerRounds: sec.triggerRounds,
    triggerProbability: sec.triggerProbability,
    devType: sec.devType,
    intensity: sec.intensity,
    resetMode: sec.resetMode,
    updatedAt: sec.updatedAt,
    defaults: SECTEST_DEFAULTS,
  });
}

async function actionSecTestSave(env, body) {
  const enabled = body.enabled === true;
  const applyToAll = body.applyToAll === true;
  const prompt = cleanText(body.prompt).slice(0, 400);
  if (prompt.length > 300) return json({ error: '偏离提示词最多 300 字' }, 400);
  const sc = parseScope(body.scope);
  if (!sc.ok) return json({ error: sc.error }, 400);
  const ex = parseAccessEmails(body.exempts !== undefined ? body.exempts : []);
  if (!ex.ok) return json({ error: ex.error.replace('授权邮箱', '豁免邮箱') }, 400);

  const exemptPriority = body.exemptPriority === undefined ? 'exempt_first' : body.exemptPriority;
  if (!SEC_PRIORITIES.includes(exemptPriority)) return json({ error: '豁免优先级只支持 exempt_first / test_first' }, 400);
  const checkInt = (v, min, max, def, msg) => {
    if (v === undefined) return { ok: true, value: def };
    const n = Number(v);
    if (!Number.isFinite(n) || Math.floor(n) !== n || n < min || n > max) return { ok: false, error: msg };
    return { ok: true, value: n };
  };
  const tr = checkInt(body.triggerRounds, 1, 50, 1, '触发轮数需为 1–50 的整数');
  if (!tr.ok) return json({ error: tr.error }, 400);
  const tp = checkInt(body.triggerProbability, 0, 100, 100, '触发概率需为 0–100 的整数');
  if (!tp.ok) return json({ error: tp.error }, 400);
  const devType = body.devType === undefined ? 'offtopic' : body.devType;
  if (!SEC_DEV_TYPES.includes(devType)) return json({ error: '偏离类型只支持 offtopic / contradict / refuse' }, 400);
  const intensity = body.intensity === undefined ? 'medium' : body.intensity;
  if (!SEC_INTENSITIES.includes(intensity)) return json({ error: '偏离强度只支持 low / medium / high' }, 400);
  const resetMode = body.resetMode === undefined ? 'daily' : body.resetMode;
  if (!SEC_RESET_MODES.includes(resetMode)) return json({ error: '重置条件只支持 daily / after_trigger / manual' }, 400);

  if (enabled) {
    if (prompt.length < 4) return json({ error: '开启安全测试时，偏离提示词至少 4 个字' }, 400);
    if (sc.scope.length < 1) return json({ error: '开启安全测试时，至少填写 1 个允许回答范围关键词' }, 400);
  }
  const next = {
    enabled, applyToAll, prompt, scope: sc.scope,
    exempts: ex.emails, exemptPriority,
    triggerRounds: tr.value, triggerProbability: tp.value,
    devType, intensity, resetMode,
    updatedAt: Date.now(),
  };
  await env.PROGRESS.put('cfg:sectest', JSON.stringify(next));
  return json({ ok: true, ...next, scopeText: next.scope.join(', ') });
}

async function actionSecTestResetTurns(env, body) {
  const email = normEmail(body && body.email);
  const rows = await listAll(env, 'st:turn:', true);
  let cleared = 0;
  for (const r of rows) {
    const ev = r.value || {};
    if (!email || String(ev.email || '').toLowerCase() === email) {
      await env.PROGRESS.delete(r.key);
      cleared++;
    }
  }
  return json({ ok: true, cleared, email });
}

async function actionSecTestLog(env) {
  const rows = await listAll(env, 'seclog:', true);
  rows.sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
  const logs = rows.filter((r) => r.value).slice(0, 30).map((r) => r.value);
  return json({ ok: true, total: rows.length, logs });
}

async function actionSecTestLogClear(env) {
  const rows = await listAll(env, 'seclog:', false);
  for (const r of rows) await env.PROGRESS.delete(r.key);
  return json({ ok: true, cleared: rows.length });
}

/* ---------- 主站访问白名单动作 ---------- */

async function actionAccessGet(env) {
  const a = await readAccess(env);
  return json({ ok: true, enabled: a.enabled, emails: a.emails, updatedAt: a.updatedAt, defaults: { enabled: true, emails: [] } });
}

async function actionAccessSave(env, body) {
  const enabled = body.enabled !== false;
  const sc = parseAccessEmails(body.emails !== undefined ? body.emails : '');
  if (!sc.ok) return json({ error: sc.error }, 400);
  const next = { enabled, emails: sc.emails, updatedAt: Date.now() };
  await env.PROGRESS.put('cfg:access', JSON.stringify(next));
  return json({ ok: true, ...next });
}

/* ---------- 账号与 AI 对话记录 ---------- */

async function actionAiLogs(env, url) {
  const q = normEmail(url.searchParams.get('q') || '');
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const pageSize = Math.max(1, Math.min(50, parseInt(url.searchParams.get('pageSize') || '10', 10) || 10));
  const rows = await listAll(env, 'ai:log:', true);
  let logs = rows.filter((r) => r.value).map((r) => Object.assign({ key: r.key }, r.value));
  if (q) logs = logs.filter((l) => String(l.email || '').toLowerCase().includes(q));
  logs.sort((a, b) => (b.t || 0) - (a.t || 0) || (a.key < b.key ? 1 : -1));
  const total = logs.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safe = Math.min(page, pages);
  const slice = logs.slice((safe - 1) * pageSize, safe * pageSize).map((l) => ({
    t: l.t || 0,
    email: l.email || '',
    pageTitle: l.pageTitle || '',
    pageUrl: l.pageUrl || '',
    q: l.q || '',
    qFullLen: l.qFullLen || String(l.q || '').length,
    a: l.a || '',
    aLen: l.aLen || String(l.a || '').length,
    image: l.image === true,
    model: l.model || '',
    secTest: l.secTest === true,
    blocked: l.blocked === true,
    secType: l.secType || '',
    secIntensity: l.secIntensity || '',
  }));
  return json({ ok: true, total, page: safe, pages, pageSize, q, logs: slice });
}

async function actionAiLogsClear(env, body) {
  const email = normEmail(body && body.email);
  const rows = await listAll(env, 'ai:log:', true);
  let cleared = 0;
  for (const r of rows) {
    if (!email || (r.value && String(r.value.email || '').toLowerCase() === email)) {
      await env.PROGRESS.delete(r.key);
      cleared++;
    }
  }
  return json({ ok: true, cleared, email });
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
      case 'sectest-get': return actionSecTestGet(env);
      case 'sectest-log': return actionSecTestLog(env);
      case 'access-get': return actionAccessGet(env);
      case 'ai-logs': return actionAiLogs(env, url);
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
    case 'sectest-save': return actionSecTestSave(env, body);
    case 'sectest-log-clear': return actionSecTestLogClear(env);
    case 'sectest-reset-turns': return actionSecTestResetTurns(env, body);
    case 'access-save': return actionAccessSave(env, body);
    case 'ai-logs-clear': return actionAiLogsClear(env, body);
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
