/* 临时探测：验证 Cloudflare Pages Functions 出网调用 Compiler Explorer 的延迟与可用性（验证后删除） */
export async function onRequest(context) {
  if (context.request.method !== 'GET') return new Response('GET only', { status: 405 });
  const body = {
    source: '#include <stdio.h>\nint main(){int a,b; if(scanf("%d %d",&a,&b)!=2) return 2; printf("%d\\n",a+b); return 0;}',
    options: {
      userArguments: '-O2 -std=c11',
      executeParameters: { args: '', stdin: '3 4' },
      filters: { execute: true, intel: false, demangle: false, labels: false, libraryCode: false, directives: false, commentOnly: false },
    },
  };
  const t0 = Date.now();
  try {
    const r = await fetch('https://godbolt.org/api/compiler/cg132/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    const exec = j && j.execResult;
    return new Response(JSON.stringify({
      ms: Date.now() - t0,
      upstreamStatus: r.status,
      code: exec && exec.code,
      stdout: exec && (exec.stdout || []).map((x) => x.text).join(''),
      stderr: j && (j.stderr || []).map((x) => x.text).join('').slice(0, 200),
      didExecute: exec && exec.didExecute,
    }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  } catch (e) {
    return new Response(JSON.stringify({ ms: Date.now() - t0, error: String((e && e.message) || e) }), {
      status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}
