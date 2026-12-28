/* AI 批改 / 拍照上传共用客户端（调用站内 /api/chat 代理）
 * 用法：
 *   ReviewAI.grade({ prompt, images:[dataUrl], onDelta: fn }).then(full => ...)
 *   ReviewAI.readImage(file).then(dataUrl => ...)
 *   ReviewAI.md(text) → 安全 HTML（只处理加粗/行内代码/换行）
 *
 * 登录门槛：AI 功能只对已登录账号开放；未登录时会打开账号弹层并提示先登录。
 */
(function () {
  'use strict';
  if (window.ReviewAI) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- 数学公式（KaTeX；脚本加载时预加载 /assets/katex/） ----------
  function ensureKatex() {
    if (window.__reviewKatex) return;
    window.__reviewKatex = 1;
    if (!window.katex) {
      var css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = '/assets/katex/katex.min.css';
      document.head.appendChild(css);
      var sc = document.createElement('script');
      sc.src = '/assets/katex/katex.min.js';
      document.head.appendChild(sc);
    }
  }
  function mathHtml(tex, display, raw) {
    if (window.katex && typeof window.katex.renderToString === 'function') {
      try {
        return window.katex.renderToString(tex, { displayMode: !!display, throwOnError: false, strict: 'ignore' });
      } catch (e) {}
    }
    ensureKatex();
    return '<span class="ai-math-raw">' + esc(raw || tex) + '</span>';
  }
  function extractMath(text, maths) {
    function stash(tex, display, raw) {
      maths.push({ tex: String(tex || '').trim(), display: !!display, raw: raw });
      return display ? '\n\u0001' + (maths.length - 1) + '\u0001\n' : '\u0001' + (maths.length - 1) + '\u0001';
    }
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, function (m, tex) { return stash(tex, true, m); });
    text = text.replace(/\\\[([\s\S]*?)\\\]/g, function (m, tex) { return stash(tex, true, m); });
    text = text.replace(/\\\(([\s\S]*?)\\\)/g, function (m, tex) { return stash(tex, false, m); });
    text = text.replace(/(^|[^$\\])\$(?!\$)([^\s$\n](?:[^$\n]*?[^\s$\n])?)\$(?!\$)/g, function (m, pre, tex) {
      return pre + stash(tex, false, m.slice(pre.length));
    });
    return text;
  }

  function inlineMd(raw) {
    var s = esc(raw);
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    s = s.replace(/^#{2,4}\s+(.+)$/gm, '<strong>$1</strong>');
    return s;
  }

  /* 处理代码块（```lang ... ```）、公式、加粗、行内代码、小标题；换行交给容器的 pre-wrap */
  function md(text) {
    var codes = [];
    var maths = [];
    var rest = String(text == null ? '' : text).replace(/```[ \t]*([\w+#.-]*)[ \t]*\r?\n?([\s\S]*?)(?:```|$)/g, function (_, lang, code) {
      codes.push(code.replace(/\r?\n$/, ''));
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    rest = extractMath(rest, maths);
    var out = '';
    var last = 0;
    var re = /\u0000(\d+)\u0000/g;
    var m;
    while ((m = re.exec(rest))) {
      out += inlineMd(rest.slice(last, m.index));
      out += '<pre class="ai-code"><code>' + esc(codes[+m[1]] || '') + '</code></pre>';
      last = re.lastIndex;
    }
    out += inlineMd(rest.slice(last));
    out = out.replace(/\u0001(\d+)\u0001/g, function (_, i) {
      var mm = maths[+i];
      return mm ? mathHtml(mm.tex, mm.display, mm.raw) : '';
    });
    return out;
  }

  try { ensureKatex(); } catch (e) {}

  /* ---------- 登录门槛 ---------- */
  function checkLogin() {
    return fetch('/api/auth?action=me', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok; })
      .catch(function () { return false; });
  }

  function openLogin() {
    var trigger = document.querySelector('[data-account-slot] .gh-acc-btn') || document.getElementById('gsync-btn');
    if (trigger) { try { trigger.click(); } catch (e) {} }
  }

  function needLoginError(msg) {
    var e = new Error(msg || '请先登录后再使用 AI 功能');
    e.needLogin = true;
    return e;
  }

  /* 把用户选择的图片压缩成 JPEG data URL（长边 ≤ 1600px），避免请求过大 */
  function readImage(file, maxSide) {
    maxSide = maxSide || 1600;
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('没有选择图片'));
      if (!/^image\//i.test(file.type || '')) return reject(new Error('请选择图片文件（JPG / PNG / WebP）'));
      if (file.size > 20 * 1024 * 1024) return reject(new Error('图片太大了（超过 20MB），请压缩后再传'));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var scale = Math.min(1, maxSide / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          var cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          var data = cv.toDataURL('image/jpeg', 0.82);
          URL.revokeObjectURL(url);
          resolve({ dataUrl: data, width: cw, height: ch, name: file.name || 'photo.jpg' });
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(new Error('图片处理失败，请换一张图试试'));
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('这张图片无法读取（可能是 HEIC 等特殊格式），请改从相册导出 JPG 或重拍'));
      };
      img.src = url;
    });
  }

  function request(body, opts) {
    var ctrl = null;
    try { ctrl = new AbortController(); } catch (e) {}
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; if (ctrl) { try { ctrl.abort(); } catch (e) {} } }, opts.timeout || 120000);

    var acc = '';
    return fetch('/api/chat', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (j) {
          if (res.status === 401 || (j && j.needLogin)) {
            openLogin();
            throw needLoginError(j && j.needLogin ? j.error : '');
          }
          throw new Error((j && j.error) || ('AI 批改请求失败（' + res.status + '）'));
        });
      }
      var ctype = res.headers.get('content-type') || '';
      if (ctype.indexOf('text/event-stream') >= 0 && res.body && res.body.getReader) {
        var reader = res.body.getReader();
        var dec = new TextDecoder('utf-8');
        var buf = '';
        function pump() {
          return reader.read().then(function (chunk) {
            if (chunk.done) return;
            buf += dec.decode(chunk.value, { stream: true });
            var idx;
            while ((idx = buf.indexOf('\n')) >= 0) {
              var line = buf.slice(0, idx).trim();
              buf = buf.slice(idx + 1);
              if (line.indexOf('data:') !== 0) continue;
              var data = line.slice(5).trim();
              if (!data || data === '[DONE]') continue;
              try {
                var obj = JSON.parse(data);
                var c = obj.choices && obj.choices[0];
                var delta = c && ((c.delta && c.delta.content) || (c.message && c.message.content));
                if (delta) {
                  acc += delta;
                  if (opts.onDelta) { try { opts.onDelta(acc); } catch (e) {} }
                }
              } catch (e) {}
            }
            return pump();
          });
        }
        return pump();
      }
      return res.text().then(function (raw) {
        var got = '';
        try {
          var j = JSON.parse(raw);
          var c0 = j.choices && j.choices[0];
          got = (c0 && ((c0.message && c0.message.content) || (c0.delta && c0.delta.content))) || '';
        } catch (e) { got = raw; }
        acc = got || '';
        if (opts.onDelta) { try { opts.onDelta(acc); } catch (e) {} }
      });
    }).then(function () {
      clearTimeout(timer);
      if (!acc.trim()) throw new Error('AI 没有返回内容，请稍后重试');
      return acc;
    }).catch(function (err) {
      clearTimeout(timer);
      if (timedOut) throw new Error('AI 批改超时了，可能是图片太大或网络较慢，请压缩重试');
      throw err;
    });
  }

  function grade(opts) {
    opts = opts || {};
    var prompt = String(opts.prompt || '').trim();
    var images = Array.isArray(opts.images) ? opts.images.filter(function (x) { return typeof x === 'string' && /^data:image\//.test(x); }) : [];
    if (!prompt) return Promise.reject(new Error('缺少批改内容'));
    var content;
    if (images.length) {
      content = [{ type: 'text', text: prompt }];
      images.slice(0, 4).forEach(function (url) { content.push({ type: 'image_url', image_url: { url: url } }); });
    } else {
      content = prompt;
    }
    var body = {
      messages: [{ role: 'user', content: content }],
      page: { title: String(opts.title || document.title || '').slice(0, 160), url: location.href, text: String(opts.pageText || '').slice(0, 4000) }
    };
    return checkLogin().then(function (ok) {
      if (!ok) {
        openLogin();
        throw needLoginError();
      }
      return request(body, opts);
    });
  }

  window.ReviewAI = { grade: grade, readImage: readImage, md: md, esc: esc };
})();
