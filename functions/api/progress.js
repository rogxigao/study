/**
 * /api/progress · 学习进度云同步（账号制）
 * ---------------------------------------------------------------
 * 凭据：HttpOnly 会话 cookie（gh_sess，host-only）。gahaga.eu.cc 与 gahagahaga.eu.cc
 * 是平级域名，cookie 无法跨站共享 → 各站各登一次（同一邮箱密码，进度同一份）。
 * 进度挂在账号邮箱下：KV 键 p:<sha256(email)>:<site>。
 *
 * 绑定要求：Pages 项目 → 设置 → 函数 → KV 命名空间绑定，变量名 PROGRESS。
 *
 * GET  /api/progress?site=cs    → { updatedAt, data } | 401 未登录
 * POST /api/progress?site=cs    { data }  → { updatedAt } ｜ 409 { conflict:true, updatedAt, data }
 *
 * 未登录一律 401，前端会退到「仅本机」状态；本机数据不丢。
 */

const SITES = new Set(['cs', 'math', 'discrete', 'mcm']);
const MAX_BODY = 300 * 1024;
const COOKIE = 'gh_sess';

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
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

async function getEmail(env, req) {
  const token = getCookie(req, COOKIE);
  if (!token || token.length < 20) return null;
  const th = await sha256hex(token);
  const s = await env.PROGRESS.get(`s:${th}`, 'json');
  if (!s || !s.email || s.exp < Date.now()) return null;
  return s.email;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { Allow: 'GET, POST, OPTIONS' } });
  }
  if (!env || !env.PROGRESS) {
    return json({ error: '存储未配置：请先在 Pages 项目里绑定 KV 命名空间 PROGRESS' }, 503);
  }

  const site = url.searchParams.get('site') || '';
  if (!SITES.has(site)) return json({ error: 'site 参数不支持' }, 400);

  const email = await getEmail(env, request);
  if (!email) return json({ error: '未登录', needLogin: true }, 401);

  const eh = await sha256hex(email);
  const storeKey = `p:${eh}:${site}`;

  if (request.method === 'GET') {
    const cur = await env.PROGRESS.get(storeKey, 'json');
    if (!cur) return json({ updatedAt: 0, data: null });
    return json({ updatedAt: cur.updatedAt, data: cur.data });
  }

  if (request.method !== 'POST') return json({ error: '方法不支持' }, 405);

  let payload;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: '数据过大' }, 413);
    payload = JSON.parse(raw || '{}');
  } catch {
    return json({ error: '不是合法 JSON' }, 400);
  }

  const data = payload && payload.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return json({ error: 'data 必须是对象' }, 400);

  const now = Date.now();
  const cur = await env.PROGRESS.get(storeKey, 'json');
  if (cur && typeof cur.updatedAt === 'number' && cur.updatedAt > now + 5000) {
    return json({ conflict: true, updatedAt: cur.updatedAt, data: cur.data }, 409);
  }

  await env.PROGRESS.put(storeKey, JSON.stringify({ updatedAt: now, data }), { expirationTtl: 60 * 60 * 24 * 365 * 3 });
  return json({ updatedAt: now });
}
