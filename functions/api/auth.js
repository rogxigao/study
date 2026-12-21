/**
 * /api/auth · 邮箱账号（注册 / 登录 / 会话）
 * ---------------------------------------------------------------
 * 暂时不做验证码/邮件：注册只需邮箱 + 密码（注册成功即登录），登录只需邮箱 + 密码。
 * 忘记密码流程暂未开放。
 *
 *   POST /api/auth?action=register {email, password}   建账号并种 cookie
 *   POST /api/auth?action=login    {email, password}   密码登录，种 cookie
 *   POST /api/auth?action=logout                       清会话
 *   GET  /api/auth?action=me                           当前登录邮箱 / 401
 *   GET  /api/auth?action=access                       当前账号能否访问主站 gahaga.eu.cc（管理员/白名单）
 *
 * 绑定与密钥（两个 Pages 项目都要）：
 *   KV  变量名 PROGRESS   → 命名空间 gahaga-progress
 *
 * KV 键空间：
 *   u:<sha256(email)>           {email, salt, hash, iter, createdAt}
 *   s:<sha256(token)>           {email, exp}
 *   rl:<scope>                  限流计数
 *   p:<sha256(email)>:<site>    进度文档（progress.js 读写）
 */

const EMAIL_RE = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
const PBKDF2_ITER = 100000; // Cloudflare Workers WebCrypto 上限 100000
const SESS_TTL = 180 * 24 * 3600; // 秒：登录态 180 天，访问时自动续期
const RENEW_AFTER_MS = 30 * 24 * 3600 * 1000; // 距上次签发/续期超过 30 天就续一次
const COOKIE = 'gh_sess';

/* ---------- 小工具 ---------- */

function json(obj, status = 200, extraHeaders) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (extraHeaders) Object.assign(headers, extraHeaders);
  return new Response(JSON.stringify(obj), { status, headers });
}

function enc(s) {
  return new TextEncoder().encode(s);
}

function b64url(bytes) {
  let s = '';
  const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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

function safeEq(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function normEmail(v) {
  return String(v || '').trim().toLowerCase();
}

function cookieDomain(host) {
  // gahaga.eu.cc 与 gahagahaga.eu.cc 是平级域名，不互为子域，cookie 无法跨站共享
  // → 各站各自登录（同一账号/密码，进度按邮箱统一）。
  return '';
}

function sessCookie(token, host, clear) {
  if (clear) return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax${cookieDomain(host)}`;
  return `${COOKIE}=${token}; Path=/; Max-Age=${SESS_TTL}; HttpOnly; Secure; SameSite=Lax${cookieDomain(host)}`;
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

async function incr(env, key, ttl) {
  const cur = Number((await env.PROGRESS.get(key)) || 0);
  await env.PROGRESS.put(key, String(cur + 1), { expirationTtl: Math.max(60, ttl) });
  return cur + 1;
}

async function getSession(env, req) {
  const token = getCookie(req, COOKIE);
  if (!token || token.length < 20) return null;
  const th = await sha256hex(token);
  const s = await env.PROGRESS.get(`s:${th}`, 'json');
  if (!s || !s.email || s.exp < Date.now()) return null;
  return { email: s.email, eh: await sha256hex(s.email), th, token, raw: s };
}

/* 自动登录续期：每 30 天第一次访问时，把会话和 cookie 再续 180 天。 */
async function touchSession(env, req, s) {
  const now = Date.now();
  if (now - (s.raw.iat || 0) < RENEW_AFTER_MS) return null;
  s.raw.iat = now;
  s.raw.exp = now + SESS_TTL * 1000;
  await env.PROGRESS.put(`s:${s.th}`, JSON.stringify(s.raw), { expirationTtl: SESS_TTL + 60 });
  return sessCookie(s.token, new URL(req.url).hostname);
}

/* ---------- 主站访问白名单（cfg:access） ---------- */

async function readMainAccess(env) {
  let raw = null;
  try { raw = await env.PROGRESS.get('cfg:access', 'json'); } catch {}
  const enabled = !(raw && raw.enabled === false);
  const emails = Array.isArray(raw && raw.emails) ? raw.emails.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean) : [];
  return { enabled, emails };
}

function adminEmailList(env) {
  const raw = (env && env.ADMIN_EMAILS) || 'rogxigao@gmail.com';
  return raw.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
}

/* ---------- 动作 ---------- */

async function newSession(env, email, host) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const th = await sha256hex(token);
  const now = Date.now();
  await env.PROGRESS.put(`s:${th}`, JSON.stringify({ email, exp: now + SESS_TTL * 1000, iat: now }), { expirationTtl: SESS_TTL + 60 });
  return { 'Set-Cookie': sessCookie(token, host) };
}

function checkPassword(pw) {
  pw = String(pw || '');
  if (pw.length < 8) return '密码至少 8 位';
  if (pw.length > 128) return '密码太长了';
  return '';
}

async function actionRegister(env, req, body) {
  const email = normEmail(body.email);
  if (!EMAIL_RE.test(email) || email.length > 254) return json({ error: '邮箱格式不对' }, 400);
  const pwErr = checkPassword(body.password);
  if (pwErr) return json({ error: pwErr }, 400);

  // 站点设置（管理后台可关闭注册）：cfg:site
  try {
    const cfg = (await env.PROGRESS.get('cfg:site', 'json')) || {};
    if (cfg.allowRegister === false) return json({ error: '站点暂未开放注册' }, 403);
  } catch {}

  const ip = req.headers.get('cf-connecting-ip') || 'local';
  const hour = Math.floor(Date.now() / 3600000);
  const ipCount = await incr(env, `rl:reg:ip:${ip}:${hour}`, 3600);
  if (ipCount > 20) return json({ error: '注册太频繁，稍后再试' }, 429);

  const eh = await sha256hex(email);
  if (await env.PROGRESS.get(`u:${eh}`, 'json')) return json({ error: '该邮箱已经注册过了，直接登录即可' }, 409);

  const salt = randHex(16);
  const hash = await pbkdf2(String(body.password), salt, PBKDF2_ITER);
  const user = { email, salt, hash, iter: PBKDF2_ITER, createdAt: Date.now() };
  await env.PROGRESS.put(`u:${eh}`, JSON.stringify(user));

  const hdr = await newSession(env, email, new URL(req.url).hostname);
  return json({ ok: true, email }, 200, hdr);
}

async function actionLogin(env, req, body) {
  const email = normEmail(body.email);
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  if (!EMAIL_RE.test(email)) return json({ error: '邮箱或密码不对' }, 401);

  const failKey = `rl:login:${ip}:${Math.floor(Date.now() / 900000)}`;
  const fails = Number((await env.PROGRESS.get(failKey)) || 0);
  if (fails > 20) return json({ error: '尝试次数太多，15 分钟后再试' }, 429);

  const eh = await sha256hex(email);
  const user = await env.PROGRESS.get(`u:${eh}`, 'json');
  const pw = String(body.password || '');
  if (!user || !pw) {
    await incr(env, failKey, 900);
    return json({ error: '邮箱或密码不对' }, 401);
  }
  const hash = await pbkdf2(pw, user.salt, user.iter || PBKDF2_ITER);
  if (!safeEq(hash, user.hash)) {
    await incr(env, failKey, 900);
    return json({ error: '邮箱或密码不对' }, 401);
  }
  const hdr = await newSession(env, email, new URL(req.url).hostname);
  return json({ ok: true, email }, 200, hdr);
}

async function actionLogout(env, req) {
  const s = await getSession(env, req);
  if (s) await env.PROGRESS.delete(`s:${s.th}`);
  return json({ ok: true }, 200, { 'Set-Cookie': sessCookie('', new URL(req.url).hostname, true) });
}

/* ---------- 入口 ---------- */

async function handle(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get('action') || '';

  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (!env || !env.PROGRESS) return json({ error: '存储未配置（KV 绑定 PROGRESS）' }, 503);

  if (request.method === 'GET') {
    if (action === 'access') {
      const s = await getSession(env, request);
      if (!s) return json({ error: '未登录', needLogin: true }, 401);
      const acc = await readMainAccess(env);
      const email = normEmail(s.email);
      const admin = adminEmailList(env).includes(email);
      const allowed = !acc.enabled || admin || acc.emails.includes(email);
      return json({ ok: true, email, isAdmin: admin, allowed, accessEnabled: acc.enabled });
    }
    if (action !== 'me') return json({ error: 'action 不支持' }, 400);
    const s = await getSession(env, request);
    if (!s) return json({ error: '未登录' }, 401);
    const refreshed = await touchSession(env, request, s);
    return json({ ok: true, email: s.email }, 200, refreshed ? { 'Set-Cookie': refreshed } : undefined);
  }

  if (request.method !== 'POST') return json({ error: '方法不支持' }, 405);

  let body = {};
  try {
    const txt = await request.text();
    if (txt.length > 4096) return json({ error: '请求体太大' }, 413);
    body = JSON.parse(txt || '{}');
  } catch {
    return json({ error: '不是合法 JSON' }, 400);
  }

  switch (action) {
    case 'register': return actionRegister(env, request, body);
    case 'login': return actionLogin(env, request, body);
    case 'logout': return actionLogout(env, request);
    default: return json({ error: 'action 不支持' }, 400);
  }
}

// Pages Functions 入口：任何未预期异常都转成可读 JSON（否则边缘只给 "error code: 502"）
export async function onRequest(context) {
  try {
    return await handle(context);
  } catch (e) {
    return json({ error: '内部错误', detail: String((e && e.stack) || e).slice(0, 400) }, 500);
  }
}
