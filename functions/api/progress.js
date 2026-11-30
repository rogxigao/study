/**
 * /api/progress · 学习进度云同步
 * ---------------------------------------------------------------
 * 单人使用的极简后端：同步码即凭据，按 sha256(同步码) 分片存进 KV。
 * 四个页面共用（study 项目覆盖 cs/math/discrete，home 项目覆盖 mcm）。
 *
 * 绑定要求：Pages 项目 → 设置 → 函数 → KV 命名空间绑定，变量名 PROGRESS。
 *
 * GET  /api/progress?site=cs   头 x-sync-key: <同步码>
 *      → { updatedAt, data } | { updatedAt: 0, data: null }
 * POST /api/progress?site=cs   体 { data }（sendBeacon 时也可带 key 字段）
 *      → { updatedAt } ｜ 409 { conflict:true, updatedAt, data }
 */

const SITES = new Set(['cs', 'math', 'discrete', 'mcm']);
const MAX_BODY = 300 * 1024;
const MIN_KEY = 16;
const MAX_KEY = 128;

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

  let payload = null;
  if (request.method === 'POST') {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: '数据过大' }, 413);
    try {
      payload = JSON.parse(raw || '{}');
    } catch {
      return json({ error: '不是合法 JSON' }, 400);
    }
  }

  const key = String(request.headers.get('x-sync-key') || (payload && payload.key) || '').trim();
  if (key.length < MIN_KEY || key.length > MAX_KEY) return json({ error: '同步码无效' }, 401);

  const id = await sha256hex(key);
  const storeKey = `p:${id}:${site}`;

  if (request.method === 'GET') {
    const cur = await env.PROGRESS.get(storeKey, 'json');
    if (!cur) return json({ updatedAt: 0, data: null });
    return json({ updatedAt: cur.updatedAt, data: cur.data });
  }

  if (request.method !== 'POST') return json({ error: '方法不支持' }, 405);

  const data = payload && payload.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return json({ error: 'data 必须是对象' }, 400);

  const now = Date.now();
  const cur = await env.PROGRESS.get(storeKey, 'json');
  if (cur && typeof cur.updatedAt === 'number' && cur.updatedAt > now + 5000) {
    // 云端时间比本机还新（说明别处刚写过），交给客户端合并
    return json({ conflict: true, updatedAt: cur.updatedAt, data: cur.data }, 409);
  }

  await env.PROGRESS.put(storeKey, JSON.stringify({ updatedAt: now, data }), { expirationTtl: 60 * 60 * 24 * 365 * 3 });
  return json({ updatedAt: now });
}

async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
