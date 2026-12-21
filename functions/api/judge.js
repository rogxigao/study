/**
 * /api/judge · C 语言模拟考 OJ 判题代理
 * ---------------------------------------------------------------
 * 前端 POST { qid: "mock1:1", code: "<C 源码>" }
 *   → 由 Cloudflare Pages Function 调 Compiler Explorer（x86-64 gcc 13.2）编译并逐组测试点运行，
 *     在这里比对输出（忽略行尾空格与末尾空行），返回 AC / WA / CE / RE / TLE 与未通过的测试点详情。
 * 前端 GET /api/judge?qid=mock1:1
 *   → 返回该题测试点数量、静态题解思路与参考代码（不跑代码、不消耗 AI token）。
 *
 * 判题数据在同目录 _oj-data.js（27 道编程题，每题 4~8 组测试点）。
 * 说明：
 *   - 每组测试点调用一次上游「编译+执行」接口（gcc -O2 -std=gnu11 -lm）；
 *     先跑第 1 组以及早发现编译错误，其余组并发 2~3 路，单组最多等 8 秒（超时记为 TLE）。
 *   - 使用 KV（PROGRESS）做简单的按 IP 每小时限流；没绑定 KV 时自动跳过。
 */

import { OJ_DATA } from './_oj-data.js';

const COMPILER = 'cg132'; // x86-64 gcc 13.2（Compiler Explorer 编译器 id）
const COMPILE_ARGS = '-O2 -std=gnu11 -lm';
const MIN_CODE_CHARS = 15;
const MAX_CODE_CHARS = 24000;
const TEST_TIMEOUT_MS = 8000;
const MAX_PARALLEL = 3;
const MAX_OUT_CHARS = 1200;
const RATE_LIMIT_PER_HOUR = 120;
let nonceSeq = 0;

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { Allow: 'GET, POST, OPTIONS' } });
  }
  try {
    if (request.method === 'GET') return handleMeta(request);
    if (request.method === 'POST') return await handleJudge(request, env);
    return json({ error: '方法不支持' }, 405);
  } catch (e) {
    return json({ error: '判题服务内部错误：' + ((e && e.message) || String(e)) }, 503);
  }
}

function handleMeta(request) {
  const url = new URL(request.url);
  const qid = url.searchParams.get('qid') || '';
  const q = OJ_DATA[qid];
  if (!q) return json({ error: '没有这道题的判题数据' }, 404);
  return json({ qid, title: q.title, count: q.tests.length, note: q.note, solution: q.solution });
}

async function handleJudge(request, env) {
  let payload;
  try { payload = await request.json(); } catch { return json({ error: '不是合法 JSON' }, 400); }

  const qid = String((payload && payload.qid) || '');
  const q = OJ_DATA[qid];
  if (!q) return json({ error: '没有这道题的判题数据' }, 404);

  const code = typeof payload.code === 'string' ? payload.code : '';
  const trimmed = code.trim();
  if (!trimmed) return json({ error: '代码为空：先粘贴代码或上传 .c 文件' }, 400);
  if (trimmed.length < MIN_CODE_CHARS) return json({ error: '代码太短，不像一个完整的 C 程序' }, 400);
  if (code.length > MAX_CODE_CHARS) return json({ error: '代码太长（超过 ' + MAX_CODE_CHARS + ' 字符），请精简后再提交' }, 400);

  const rl = await checkRateLimit(env, request);
  if (!rl.ok) return json({ error: '判题请求太频繁，请 ' + Math.ceil(rl.retryAfter / 60) + ' 分钟后再试' }, 429);

  const started = Date.now();
  const tests = q.tests;

  // 先跑第 1 组：既能出结果，又能尽早发现编译错误 / 超时
  const firstRaw = await runOne(code, tests[0].input);
  if (firstRaw.kind === 'error') return json({ error: firstRaw.error || '判题服务暂时不可用，请稍后重试' }, 503);
  if (firstRaw.kind === 'ce') {
    return json({
      qid, verdict: 'CE', passed: 0, total: tests.length, ms: Date.now() - started,
      compile_error: clip(firstRaw.compileError, 4000), tests: []
    });
  }
  const results = [judgeOne(firstRaw, tests[0], 0)];
  if (firstRaw.kind === 'tle') {
    return json({ qid, verdict: 'TLE', passed: 0, total: tests.length, ms: Date.now() - started, tests: results });
  }

  // 其余测试点并发跑（最多 3 路）
  const restTests = tests.slice(1);
  const restResults = await runPool(restTests, MAX_PARALLEL, async (t, idx) => {
    const raw = await runOne(code, t.input);
    if (raw.kind === 'error') return { error: raw.error || '判题服务暂时不可用，请稍后重试' };
    return judgeOne(raw, t, idx + 1);
  });
  for (const r of restResults) {
    if (r && r.error) return json({ error: r.error }, 503);
    results.push(r);
  }

  let passed = 0, anyTle = false, anyRe = false, lateCe = '';
  for (const r of results) {
    if (r.status === 'ok') passed++;
    else if (r.status === 'tle') anyTle = true;
    else if (r.status === 're') anyRe = true;
    else if (r.status === 'ce') lateCe = lateCe || r.compile_error || '编译失败';
  }

  let verdict = 'WA';
  if (passed === tests.length) verdict = 'AC';
  else if (lateCe) verdict = 'CE';
  else if (anyTle) verdict = 'TLE';
  else if (anyRe) verdict = 'RE';

  const out = { qid, verdict, passed, total: tests.length, ms: Date.now() - started, tests: results };
  if (verdict === 'CE') out.compile_error = clip(lateCe || '编译失败', 4000);
  return json(out);
}

/* ---------- 调 Compiler Explorer 编译并执行一组输入 ---------- */
async function runOne(code, stdin) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TEST_TIMEOUT_MS);
  // 给源码加一个唯一注释：Compiler Explorer 会按源码缓存/合并编译执行结果，
  // 同一份代码用不同 stdin 并发请求会互相串结果，加 nonce 后每次都是全新编译，可以安全并发。
  const nonce = Date.now().toString(36) + '-' + (++nonceSeq) + '-' + Math.random().toString(36).slice(2, 8);
  const body = {
    source: '/* oj ' + nonce + ' */\n' + code,
    options: {
      userArguments: COMPILE_ARGS,
      executeParameters: { args: '', stdin: stdin || '' },
      filters: { execute: true, intel: false, demangle: false, labels: false, libraryCode: false, directives: false, commentOnly: false }
    }
  };
  try {
    const res = await fetch('https://godbolt.org/api/compiler/' + COMPILER + '/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    if (!res.ok) return { kind: 'error', error: '判题上游返回 ' + res.status + '，请稍后重试' };
    const j = await res.json();
    const exec = j && j.execResult;

    if (!exec) {
      const buildErr = cleanAnsi(textOf(j && j.stderr));
      if (j && j.code !== 0) return { kind: 'ce', compileError: buildErr || '编译失败（gcc 没有返回具体信息）' };
      return { kind: 'error', error: '判题上游没有返回运行结果' };
    }
    const br = exec.buildResult || {};
    if ((typeof br.code === 'number' && br.code !== 0) || exec.didExecute === false) {
      const be = cleanAnsi(textOf(br.stderr));
      const top = cleanAnsi(textOf(j && j.stderr));
      return { kind: 'ce', compileError: be || top || '编译失败' };
    }

    const stdout = textOf(exec.stdout);
    const stderr = cleanAnsi(textOf(exec.stderr));

    if (/timed out/i.test(stderr) || (/SIGKILL/i.test(stderr) && /execution/i.test(stderr))) return { kind: 'tle' };
    if (exec.code !== 0) return { kind: 're', stdout, stderr, exit: exec.code };
    return { kind: 'done', stdout, stderr, exit: 0 };
  } catch (e) {
    if (e && (e.name === 'AbortError' || /aborted/i.test(String(e.message)))) return { kind: 'tle' };
    return { kind: 'error', error: '连不上判题上游：' + ((e && e.message) || String(e)) };
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- 单组结果比对 ---------- */
function judgeOne(raw, test, index) {
  const base = { index: index + 1 };
  if (raw.kind === 'ce') return Object.assign(base, { status: 'ce', compile_error: clip(raw.compileError, 1500) });
  if (raw.kind === 'tle') return Object.assign(base, { status: 'tle', input: clip(test.input, 800) });
  if (raw.kind === 're') {
    return Object.assign(base, {
      status: 're',
      input: clip(test.input, 800),
      expected: clip(normOut(test.expected), 800),
      actual: clip(raw.stdout || '', 800),
      stderr: clip(raw.stderr || ('程序退出码 ' + raw.exit), 800),
      exit: raw.exit
    });
  }
  const got = normOut(raw.stdout);
  const exp = normOut(test.expected);
  if (got === exp) return Object.assign(base, { status: 'ok' });
  return Object.assign(base, {
    status: 'wa',
    input: clip(test.input, 800),
    expected: clip(exp, 800),
    actual: clip(got, 800),
    exit: raw.exit
  });
}

/* ---------- 工具 ---------- */
/* Compiler Explorer 的 stdout/stderr 是按行返回的数组（元素里不带换行符），用 \n 拼回 */
function textOf(arr) {
  if (!Array.isArray(arr)) return '';
  const lines = [];
  for (const x of arr) lines.push((x && typeof x.text === 'string') ? x.text : '');
  return lines.join('\n');
}

function cleanAnsi(s) {
  return String(s == null ? '' : s)
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();
}

function normOut(s) {
  return String(s == null ? '' : s)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
}

function clip(s, n) {
  s = String(s == null ? '' : s);
  if (s.length <= n) return s;
  return s.slice(0, n) + '\n…（已截断）';
}

async function runPool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  const runners = [];
  const n = Math.min(limit, items.length);
  for (let i = 0; i < n; i++) runners.push(worker());
  await Promise.all(runners);
  return results;
}

async function checkRateLimit(env, request) {
  const kv = env && env.PROGRESS;
  if (!kv || typeof kv.get !== 'function' || typeof kv.put !== 'function') return { ok: true };
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const hour = Math.floor(Date.now() / 3600000);
  const key = 'ojrl:' + ip + ':' + hour;
  try {
    const cur = parseInt((await kv.get(key)) || '0', 10) || 0;
    if (cur >= RATE_LIMIT_PER_HOUR) {
      return { ok: false, retryAfter: 3600 - (Date.now() % 3600000) / 1000 };
    }
    await kv.put(key, String(cur + 1), { expirationTtl: 3700 });
    return { ok: true };
  } catch (e) {
    return { ok: true };
  }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
