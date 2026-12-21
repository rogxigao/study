/**
 * /api/chat · AI 小助手代理
 * ---------------------------------------------------------------
 * 前端只发对话与当前页面文本，API Key 留在 Cloudflare 环境变量里，不进仓库、不下发浏览器。
 *
 * 需要在 Pages 项目 → 设置 → 环境变量 里配置：
 *   AI_API_KEY    （必需）上游 API 的密钥
 *   AI_BASE_URL   （必需）OpenAI 兼容接口根地址，如 https://api.deepseek.com/v1
 *   AI_MODEL      （必需）模型名，如 deepseek-chat
 *   AI_VISION_MODEL（可选）带图片（拍照批改）时使用的视觉模型名；不配则仍用 AI_MODEL
 *   AI_ACCESS_CODE（可选）配了就必须在请求头 x-access-code 里带上同一个值
 *
 * POST /api/chat
 *   体 { messages: [{role, content}], page: { title, url, text } }
 *   → 透传上游的 SSE 流（text/event-stream）；出错时返回 JSON { error }
 *
 * 登录门槛：必须已登录邮箱账号（cookie gh_sess，/api/auth 种下）。
 *   未登录 → 401 { error: '请先登录后再使用 AI 功能', needLogin: true }
 *   会话校验读 KV 绑定 PROGRESS（键 s:<sha256(token)>）。
 */

const MAX_MESSAGES = 24;
const MAX_MSG_CHARS = 16000;
const MAX_PAGE_CHARS = 24000;
const MAX_IMAGES = 4;
const MAX_IMG_CHARS = 3200000; // 单张压缩后的 data URL 上限（约 2.4MB 原图）
const IMG_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
  }
  if (request.method !== 'POST') return json({ error: '方法不支持' }, 405);

  // 登录门槛：AI 功能只对已登录账号开放
  const sess = await getSession(env, request);
  if (!sess) return json({ error: '请先登录后再使用 AI 功能', needLogin: true }, 401);

  // 站点设置（管理后台）：AI 开关 / 每日每用户限额 / 站点名 / 附加提示词
  let cfg = {};
  try { cfg = (await env.PROGRESS.get('cfg:site', 'json')) || {}; } catch {}
  if (cfg.aiEnabled === false) return json({ error: 'AI 小助手暂时关闭，请稍后再试' }, 503);
  if (Number(cfg.aiDailyLimit) > 0) {
    const limit = Math.min(1000, Math.round(Number(cfg.aiDailyLimit)));
    const day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const key = `rl:ai:${sess.eh}:${day}`;
    const used = Number((await env.PROGRESS.get(key)) || 0);
    if (used >= limit) return json({ error: `今天 AI 提问次数已达上限（${limit} 次），明天再来吧` }, 429);
    await env.PROGRESS.put(key, String(used + 1), { expirationTtl: 90000 });
  }

  if (!env || !env.AI_API_KEY || !env.AI_BASE_URL || !env.AI_MODEL) {
    return json({
      error: 'AI 小助手还没有配置：需要在 Cloudflare Pages 的环境变量里设置 AI_API_KEY、AI_BASE_URL、AI_MODEL',
    }, 503);
  }

  if (env.AI_ACCESS_CODE) {
    const provided = request.headers.get('x-access-code') || '';
    if (provided !== env.AI_ACCESS_CODE) return json({ error: '需要访问口令' }, 401);
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: '不是合法 JSON' }, 400);
  }

  const rawMessages = Array.isArray(payload && payload.messages) ? payload.messages : [];
  const messages = [];
  let images = 0;
  for (const m of rawMessages.slice(-MAX_MESSAGES)) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) continue;
    let content = null;
    if (typeof m.content === 'string') {
      const s = m.content.slice(0, MAX_MSG_CHARS);
      if (s.trim()) content = s;
    } else if (Array.isArray(m.content) && m.role === 'user') {
      const parts = [];
      for (const part of m.content) {
        if (!part || typeof part !== 'object') continue;
        if (part.type === 'text' || part.type === 'input_text') {
          const s = String(part.text || '').slice(0, MAX_MSG_CHARS);
          if (s.trim()) parts.push({ type: 'text', text: s });
        } else if (part.type === 'image_url' || part.type === 'input_image') {
          const url = typeof part.image_url === 'string' ? part.image_url : (part.image_url && part.image_url.url);
          if (typeof url === 'string' && url.length <= MAX_IMG_CHARS && IMG_URL_RE.test(url) && images < MAX_IMAGES) {
            parts.push({ type: 'image_url', image_url: { url } });
            images++;
          }
        }
      }
      const hasText = parts.some((p) => p.type === 'text' && p.text.trim());
      const hasImage = parts.some((p) => p.type === 'image_url');
      if (parts.length && (hasText || hasImage)) content = parts;
    }
    if (content) messages.push({ role: m.role, content });
  }
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return json({ error: '缺少提问内容' }, 400);
  }
  // 带图片时优先用支持视觉的模型（可选环境变量 AI_VISION_MODEL），未单独配置则沿用 AI_MODEL
  const model = images > 0 ? (env.AI_VISION_MODEL || env.AI_MODEL) : env.AI_MODEL;

  const page = (payload && payload.page) || {};
  const pageTitle = String(page.title || '').slice(0, 200);
  const pageUrl = String(page.url || '').slice(0, 300);
  const pageText = String(page.text || '').slice(0, MAX_PAGE_CHARS);

  const siteName = String(cfg.siteName || 'gahaga 学习站点').slice(0, 50);
  const extraPrompt = String(cfg.aiExtraPrompt || '').trim().slice(0, 500);
  const system = [
    `你是「${siteName}」的 AI 小助手，负责解答用户对当前页面内容的疑问。`,
    '要求：回答准确、简洁、讲人话；先直接给结论，再解释原因。可使用 Markdown；数学公式用纯文本或 $...$ 写；代码放进代码块并标明语言。',
    '只根据页面内容和可靠知识回答，页面里没有的信息不要编造；如果用户问的和页面无关，也可以正常回答。',
    extraPrompt ? `站点管理员补充要求：${extraPrompt}` : '',
    pageTitle ? `当前页面标题：${pageTitle}` : '',
    pageUrl ? `当前页面地址：${pageUrl}` : '',
    pageText ? `当前页面正文（可能因长度被截断）：\n"""\n${pageText}\n"""` : '当前页面没有可提取的正文。',
  ].filter(Boolean).join('\n');

  let upstream;
  try {
    upstream = await fetch(chatUrl(env.AI_BASE_URL), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + env.AI_API_KEY,
      },
      body: JSON.stringify({
        model,
        stream: true,
        temperature: 0.3,
        messages: [{ role: 'system', content: system }, ...messages],
      }),
    });
  } catch (e) {
    return json({ error: '连不上上游 API：' + (e && e.message ? e.message : String(e)) }, 502);
  }

  if (!upstream.ok) {
    const raw = await upstream.text().catch(() => '');
    let detail = raw.slice(0, 500);
    try {
      const j = JSON.parse(raw);
      detail = (j.error && (j.error.message || j.error)) || detail;
      if (typeof detail !== 'string') detail = JSON.stringify(detail);
    } catch {}
    return json({ error: `上游 API 报错（${upstream.status}）：${detail}` }, 502);
  }

  const ctype = upstream.headers.get('content-type') || '';
  if (!ctype.includes('text/event-stream')) {
    // 上游没按 SSE 返回（某些兼容服务忽略 stream 参数）：原样转给前端
    return new Response(upstream.body, {
      status: 200,
      headers: { 'Content-Type': ctype || 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' },
    });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}

function chatUrl(base) {
  const b = String(base || '').trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/.test(b)) return b;
  return b + '/chat/completions';
}

/* ---------- 登录会话校验（与 auth.js 同一套 gh_sess） ---------- */

function getCookie(req, name) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function getSession(env, req) {
  if (!env || !env.PROGRESS) return null;
  const token = getCookie(req, 'gh_sess');
  if (!token || token.length < 20) return null;
  const th = await sha256hex(token);
  const s = await env.PROGRESS.get(`s:${th}`, 'json');
  if (!s || !s.email || s.exp < Date.now()) return null;
  return { email: s.email, eh: await sha256hex(s.email) };
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
