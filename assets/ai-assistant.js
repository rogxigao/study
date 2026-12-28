/* AI 小助手 · 侧边问答抽屉（study 站全站共用）
 * 后端：/api/chat（Cloudflare Pages Function，API key 留服务端）
 * 依赖：./ai-assistant.css
 */
(function () {
  'use strict';
  if (window.__aiaLoaded) return;
  window.__aiaLoaded = true;

  // ---------- 状态 ----------
  var STORE_KEY = 'aia:chat:' + location.pathname;
  var messages = [];
  try {
    var saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]');
    if (Array.isArray(saved)) messages = saved;
  } catch (e) { messages = []; }
  messages = messages.filter(function (m) {
    return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string';
  });

  var busy = false;
  var quote = '';       // 当前引用（选中文本）
  var pendingSel = '';  // 刚选中的文本
  var abortCtrl = null;
  var streamEl = null, streamAcc = '';
  var katexState = 0;   // 0=未加载 1=加载中 2=已加载/失败

  // ---------- DOM ----------
  var root = document.createElement('div');
  root.id = 'aia-root';
  root.innerHTML = [
    '<button id="aia-fab" type="button" aria-label="打开 AI 小助手">',
    '  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H5l-2 2v-3.5A8 8 0 0 1 3 12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/></svg>',
    '  <span>问 AI</span>',
    '</button>',
    '<button id="aia-sel-btn" type="button">问 AI</button>',
    '<aside id="aia-panel" role="dialog" aria-label="AI 小助手">',
    '  <header id="aia-head">',
    '    <div class="aia-head-l">',
    '      <div class="aia-title">AI 小助手</div>',
    '      <div class="aia-sub" id="aia-sub"></div>',
    '    </div>',
    '    <div class="aia-head-r">',
    '      <button id="aia-clear" type="button" title="清空对话">清空</button>',
    '      <button id="aia-close" type="button" title="关闭" aria-label="关闭">✕</button>',
    '    </div>',
    '  </header>',
    '  <div id="aia-gate" hidden>',
    '    <div class="aia-gate-ico" aria-hidden="true">🔒</div>',
    '    <div class="aia-gate-title">AI 小助手需要登录后使用</div>',
    '    <p class="aia-gate-sub">用邮箱注册 / 登录账号即可解锁，注册需邮箱验证码。</p>',
    '    <button id="aia-gate-btn" type="button">去登录 / 注册</button>',
    '  </div>',
    '  <div id="aia-msgs"></div>',
    '  <div id="aia-quote">',
    '    <div class="aia-quote-top"><span>已引用选中内容</span><button id="aia-quote-x" type="button" aria-label="取消引用">✕</button></div>',
    '    <div id="aia-quote-text"></div>',
    '  </div>',
    '  <footer id="aia-inputbar">',
    '    <textarea id="aia-input" rows="1" placeholder="就当前页面内容提问…"></textarea>',
    '    <button id="aia-send" type="button">发送</button>',
    '  </footer>',
    '</aside>'
  ].join('\n');
  document.body.appendChild(root);

  function el(id) { return document.getElementById(id); }
  var fab = el('aia-fab'), panel = el('aia-panel'), msgsEl = el('aia-msgs'),
      subEl = el('aia-sub'), input = el('aia-input'), sendBtn = el('aia-send'),
      selBtn = el('aia-sel-btn'), quoteBox = el('aia-quote'), quoteText = el('aia-quote-text');

  // ---------- 登录门槛 ----------
  var userEmail = '';

  function checkLogin() {
    return fetch('/api/auth?action=me', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { userEmail = (j && j.ok && j.email) || ''; return userEmail; })
      .catch(function () { return userEmail; });
  }

  function applyGate() {
    var gate = el('aia-gate');
    var logged = !!userEmail;
    if (gate) gate.hidden = logged;
    msgsEl.hidden = !logged;
    el('aia-inputbar').hidden = !logged;
  }

  // 账号入口已移到页头右上角，右下角只保留 AI 按钮，不再避让。
  function updateShift() { root.dataset.shift = 'false'; }
  updateShift();

  // ---------- 工具 ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- 数学公式（KaTeX 懒加载 /assets/katex/） ----------
  function ensureKatex() {
    if (window.katex || katexState) return;
    katexState = 1;
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/assets/katex/katex.min.css';
    document.head.appendChild(css);
    var sc = document.createElement('script');
    sc.src = '/assets/katex/katex.min.js';
    sc.onload = function () { katexState = 2; onKatexReady(); };
    sc.onerror = function () { katexState = 2; };
    document.head.appendChild(sc);
  }
  function onKatexReady() {
    if (streamEl && document.body.contains(streamEl)) {
      streamEl.innerHTML = md(streamAcc);
      scrollBottom();
    } else {
      renderAll();
    }
  }
  function mathHtml(tex, display, raw) {
    if (window.katex && typeof window.katex.renderToString === 'function') {
      try {
        return window.katex.renderToString(tex, { displayMode: !!display, throwOnError: false, strict: 'ignore' });
      } catch (e) {}
    }
    ensureKatex();
    return '<span class="aia-math-raw">' + esc(raw || tex) + '</span>';
  }

  function inlineMd(s) {
    return esc(s)
      .replace(/`([^`\n]+)`/g, '<code class="aia-ic">$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  }

  /* 抽出 LaTeX 公式（$$...$$ / \[...\] / \(...\) / $...$）用占位符暂存，最后交给 KaTeX 渲染 */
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

  /* 轻量 Markdown → HTML：代码块、公式、行内代码、粗体/斜体、标题、列表、引用、段落 */
  function md(src) {
    var codes = [];
    var text = String(src).replace(/```([A-Za-z0-9_+-]*)[ \t]*\r?\n?([\s\S]*?)```/g, function (_, lang, code) {
      codes.push({ lang: lang, code: code.replace(/\n$/, '') });
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    var maths = [];
    text = extractMath(text, maths);
    var lines = text.split(/\r?\n/);
    var out = '';
    var list = '';
    function closeList() { if (list) { out += '</' + list + '>'; list = ''; } }

    lines.forEach(function (line) {
      var t = line.replace(/\s+$/, '');
      var m = t.match(/^\u0000(\d+)\u0000$/);
      if (m) {
        closeList();
        var c = codes[+m[1]] || { lang: '', code: '' };
        var lang = c.lang ? esc(c.lang) : 'code';
        out += '<div class="aia-code"><div class="aia-code-bar"><span>' + lang +
          '</span><button class="aia-copy" type="button">复制</button></div><pre><code>' +
          esc(c.code) + '</code></pre></div>';
        return;
      }
      if ((m = t.match(/^\u0001(\d+)\u0001$/)) && maths[+m[1]] && maths[+m[1]].display) {
        closeList();
        out += '<div class="aia-math-block">\u0001' + m[1] + '\u0001</div>';
        return;
      }
      if (!t.trim()) { closeList(); return; }
      if ((m = t.match(/^(#{1,4})\s+(.*)$/))) {
        closeList();
        out += '<div class="aia-h">' + inlineMd(m[2]) + '</div>';
        return;
      }
      if ((m = t.match(/^\s*[-*]\s+(.*)$/))) {
        if (list !== 'ul') { closeList(); out += '<ul>'; list = 'ul'; }
        out += '<li>' + inlineMd(m[1]) + '</li>';
        return;
      }
      if ((m = t.match(/^\s*\d+[.)]\s+(.*)$/))) {
        if (list !== 'ol') { closeList(); out += '<ol>'; list = 'ol'; }
        out += '<li>' + inlineMd(m[1]) + '</li>';
        return;
      }
      if ((m = t.match(/^>\s?(.*)$/))) {
        closeList();
        out += '<blockquote>' + inlineMd(m[1]) + '</blockquote>';
        return;
      }
      closeList();
      out += '<p>' + inlineMd(t) + '</p>';
    });
    closeList();
    out = out.replace(/\u0001(\d+)\u0001/g, function (_, i) {
      var mm = maths[+i];
      return mm ? mathHtml(mm.tex, mm.display, mm.raw) : '';
    });
    return out;
  }

  function scrollBottom() { msgsEl.scrollTop = msgsEl.scrollHeight; }

  function saveHistory() {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(messages.slice(-40))); } catch (e) {}
  }

  function makeBubble(role, content) {
    var d = document.createElement('div');
    d.className = 'aia-msg ' + role;
    if (role === 'user') d.textContent = content;
    else d.innerHTML = md(content);
    return d;
  }

  function renderAll() {
    msgsEl.innerHTML = '';
    if (!messages.length) {
      var w = document.createElement('div');
      w.className = 'aia-welcome';
      w.innerHTML = '<b>你好，我是页面小助手。</b><br>可以直接问当前页面的内容；也可以在页面上<b>选中一段文字</b>，点「问 AI」单独问它。';
      msgsEl.appendChild(w);
    } else {
      messages.forEach(function (m) { msgsEl.appendChild(makeBubble(m.role, m.content)); });
    }
    scrollBottom();
  }

  function setQuote(t) {
    quote = t || '';
    if (quote) {
      quoteBox.dataset.show = 'true';
      quoteText.textContent = quote.length > 260 ? quote.slice(0, 260) + '…' : quote;
    } else {
      quoteBox.dataset.show = 'false';
      quoteText.textContent = '';
    }
    input.placeholder = quote ? '针对选中的内容提问…' : '就当前页面内容提问…';
  }

  /* 读取当前页可见正文（临时隐藏助手自身，避免把对话内容带进去） */
  function pageContext() {
    var prev = root.style.display;
    root.style.display = 'none';
    var text = '';
    try { text = (document.body.innerText || '').replace(/\n{3,}/g, '\n\n'); } catch (e) {}
    root.style.display = prev;
    var MAX = 24000;
    if (text.length > MAX) text = text.slice(0, MAX) + '\n…（后续内容因长度截断）';
    return text;
  }

  // ---------- 面板开关 ----------
  function openPanel(sel) {
    root.dataset.open = 'true';
    try { panel.inert = false; } catch (e) {}
    if (sel) setQuote(sel);
    applyGate();
    scrollBottom();
    checkLogin().then(function () {
      applyGate();
      if (userEmail) setTimeout(function () { input.focus(); }, 260);
    });
  }
  function closePanel() {
    root.dataset.open = 'false';
    try { panel.inert = true; } catch (e) {}
  }
  try { panel.inert = true; } catch (e) {}

  // ---------- 发送 ----------
  function send() {
    if (busy) return;
    if (!userEmail) { openPanel(); return; }
    var text = input.value.trim();
    if (!text) return;
    var content = text;
    if (quote) {
      content = '【我选中的页面内容】\n' + quote + '\n\n【我的问题】\n' + text;
    }
    input.value = '';
    autoGrow();
    setQuote('');
    messages.push({ role: 'user', content: content });
    saveHistory();
    renderAll();
    askAI();
  }

  function askAI() {
    busy = true;
    sendBtn.disabled = true;

    var assistantEl = makeBubble('assistant', '');
    assistantEl.innerHTML = '<span class="aia-dots"><i></i><i></i><i></i></span>';
    msgsEl.appendChild(assistantEl);
    scrollBottom();

    var acc = '';
    var timedOut = false;
    streamEl = assistantEl;
    streamAcc = '';
    var timer = null;

    try { abortCtrl = new AbortController(); } catch (e) { abortCtrl = null; }
    if (abortCtrl) {
      timer = setTimeout(function () { timedOut = true; abortCtrl.abort(); }, 90000);
    }

    fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: messages.slice(-16),
        page: { title: document.title, url: location.href, text: pageContext() }
      }),
      signal: abortCtrl ? abortCtrl.signal : undefined
    }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (j) {
          var err = new Error((j && j.error) || ('请求失败（' + res.status + '）'));
          if (res.status === 401 && j && j.needLogin) {
            userEmail = '';
            applyGate();
            err.needLogin = true;
          }
          throw err;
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
                var choice = obj.choices && obj.choices[0];
                var delta = choice && choice.delta && choice.delta.content;
                if (delta) {
                  acc += delta;
                  streamAcc = acc;
                  assistantEl.innerHTML = md(acc);
                  scrollBottom();
                }
              } catch (e) {}
            }
            return pump();
          });
        }
        return pump();
      }
      // 上游没按 SSE 返回
      return res.text().then(function (raw) {
        var got = '';
        try {
          var j = JSON.parse(raw);
          var c0 = j.choices && j.choices[0];
          got = (c0 && ((c0.message && c0.message.content) || (c0.delta && c0.delta.content))) || '';
        } catch (e) { got = raw; }
        acc = got || '';
        streamAcc = acc;
        assistantEl.innerHTML = md(acc || '（没有返回内容）');
        scrollBottom();
      });
    }).then(function () {
      if (timer) clearTimeout(timer);
      if (!acc.trim()) {
        assistantEl.remove();
        var eb = document.createElement('div');
        eb.className = 'aia-err';
        eb.textContent = '⚠️ 模型没有返回内容，请重试。';
        msgsEl.appendChild(eb);
      } else {
        messages.push({ role: 'assistant', content: acc });
        saveHistory();
      }
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      if (err && err.needLogin) {
        assistantEl.remove();
        return;
      }
      if (err && err.name === 'AbortError' && timedOut) {
        if (acc.trim()) {
          messages.push({ role: 'assistant', content: acc });
          saveHistory();
          assistantEl.innerHTML = md(acc) + '<div class="aia-err">回复超时，已中断。</div>';
        } else {
          assistantEl.remove();
          var eb2 = document.createElement('div');
          eb2.className = 'aia-err';
          eb2.textContent = '⚠️ 请求超时，请重试。';
          msgsEl.appendChild(eb2);
        }
      } else {
        assistantEl.remove();
        var eb3 = document.createElement('div');
        eb3.className = 'aia-err';
        eb3.textContent = '⚠️ ' + (err && err.message ? err.message : '请求失败，请稍后再试。');
        msgsEl.appendChild(eb3);
      }
    }).then(function () {
      streamEl = null;
      streamAcc = '';
      busy = false;
      sendBtn.disabled = false;
      abortCtrl = null;
      scrollBottom();
    });
  }

  // ---------- 输入框 ----------
  function autoGrow() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
  }
  input.addEventListener('input', autoGrow);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      send();
    }
  });

  // ---------- 事件 ----------
  fab.addEventListener('click', function () { openPanel(); });
  el('aia-gate-btn').addEventListener('click', function () {
    var trigger = document.querySelector('[data-account-slot] .gh-acc-btn') || document.getElementById('gsync-btn');
    if (trigger) { closePanel(); trigger.click(); }
  });
  window.addEventListener('gh-account-change', function (e) {
    userEmail = (e && e.detail && e.detail.email) || '';
    applyGate();
  });
  el('aia-close').addEventListener('click', closePanel);
  el('aia-clear').addEventListener('click', function () {
    messages = [];
    saveHistory();
    renderAll();
  });
  sendBtn.addEventListener('click', send);
  el('aia-quote-x').addEventListener('click', function () { setQuote(''); input.focus(); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && root.dataset.open === 'true') closePanel();
  });

  // 代码块「复制」
  msgsEl.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.aia-copy') : null;
    if (!btn) return;
    var block = btn.closest('.aia-code');
    var codeEl = block ? block.querySelector('code') : null;
    var txt = codeEl ? codeEl.innerText : '';
    var done = function () {
      var old = btn.textContent;
      btn.textContent = '已复制';
      setTimeout(function () { btn.textContent = old; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt, done); });
    } else {
      fallbackCopy(txt, done);
    }
  });

  function fallbackCopy(txt, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    } catch (e) {}
  }

  // ---------- 选中文字 → 「问 AI」 ----------
  function hideSelBtn() { selBtn.style.display = 'none'; }

  function checkSelection() {
    if (root.contains(document.activeElement)) { hideSelBtn(); return; }
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { hideSelBtn(); return; }
    var node = sel.anchorNode;
    if (node && root.contains(node)) { hideSelBtn(); return; }
    var text = sel.toString().trim();
    if (!text) { hideSelBtn(); return; }
    var rect = sel.getRangeAt(0).getBoundingClientRect();
    if (!rect.width && !rect.height) { hideSelBtn(); return; }

    pendingSel = text.slice(0, 4000);
    selBtn.style.display = 'inline-flex';
    var bw = selBtn.offsetWidth || 68;
    var left = rect.left + rect.width / 2 - bw / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - bw - 8));
    var top = rect.top - 42;
    if (top < 8) top = rect.bottom + 8;
    selBtn.style.left = left + 'px';
    selBtn.style.top = top + 'px';
  }

  document.addEventListener('mouseup', function (e) {
    if (root.contains(e.target)) return;
    setTimeout(checkSelection, 10);
  });
  document.addEventListener('touchend', function (e) {
    if (root.contains(e.target)) return;
    setTimeout(checkSelection, 280);
  });
  document.addEventListener('mousedown', function (e) {
    if (e.target === selBtn || root.contains(e.target)) return;
    hideSelBtn();
  });
  window.addEventListener('scroll', hideSelBtn, true);

  selBtn.addEventListener('mousedown', function (e) {
    e.preventDefault();
    e.stopPropagation();
  });
  selBtn.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    var t = pendingSel;
    hideSelBtn();
    try { window.getSelection().removeAllRanges(); } catch (err) {}
    if (t) openPanel(t);
  });

  // ---------- 初始化 ----------
  subEl.textContent = document.title || location.pathname;
  applyGate();
  checkLogin().then(applyGate);
  renderAll();
})();
