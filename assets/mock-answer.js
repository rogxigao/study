/* C语言模拟考：逐题作答（粘贴代码 / 上传 .c 文件 / 拍照）+ OJ 判题（默认，不耗 token）+ AI 讲解（按需） */
(function () {
  'use strict';
  var m = /mock(\d+)/.exec(location.pathname || '');
  if (!m) return;
  var KEY = 'mock' + m[1];
  var wrap = document.querySelector('.wrap');
  if (!wrap || document.getElementById('mockAnswerBar')) return;

  var TITLES = { mock1: '模拟考一（考试 2043 · 17 题）', mock2: '模拟考二（考试 2044 · 17 题）',
    mock3: '模拟考三（考前模拟 · 基础与循环 · 17 题）',
    mock4: '模拟考四（考前模拟 · 数组与矩阵 · 17 题）',
    mock5: '模拟考五（考前模拟 · 函数与综合 · 17 题）' };
  var TITLE = TITLES[KEY] || ('C语言模拟考 · ' + KEY);
  var STORE = 'review:mock:v2:' + KEY;
  var CODE_RE = /\.(c|h|cc|cpp|cxx|txt)$/i;
  var MAX_FILE_BYTES = 96 * 1024;
  var MAX_FILES = 12;
  var MAX_PHOTOS = 4;
  var MAX_Q_CHARS = 2800;
  var MAX_A_CHARS = 4800;
  var MAX_CODE_FOR_JUDGE = 20000;

  var state = {};
  var rt = {};
  var uis = {};
  var paintTimers = {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clipText(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n) + '…' : s;
  }
  function fmtSize(bytes) {
    if (bytes >= 1024) return (bytes / 1024).toFixed(bytes >= 10240 ? 0 : 1) + ' KB';
    return bytes + ' B';
  }

  // ---------- 草稿持久化（文字 / 文件名 / 判题结果 / AI 讲解；图片不落盘） ----------
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (raw && raw.q && typeof raw.q === 'object') state = raw.q;
  } catch (e) { state = {}; }
  function getSt(n) {
    var s = state[n];
    if (!s || typeof s !== 'object') s = state[n] = {};
    if (typeof s.text !== 'string') s.text = '';
    if (!Array.isArray(s.names)) s.names = [];
    if (typeof s.result !== 'string') s.result = '';
    if (!s.judge || typeof s.judge !== 'object' || !s.judge.verdict) s.judge = null;
    return s;
  }
  function getRt(n) {
    if (!rt[n]) rt[n] = { photos: [], busyAI: false, busyJudge: false, error: '', judgeError: '', meta: null, showRef: false, refLoading: false, refError: '' };
    return rt[n];
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ v: 2, q: state })); } catch (e) {}
  }
  var saveTimer = 0;
  function saveSoon() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () { saveTimer = 0; save(); }, 220);
  }
  function flushSave() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
    save();
  }
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushSave();
  });

  // ---------- 收集题卡 ----------
  var questions = [];
  var qMap = {};
  var cards = wrap.querySelectorAll('.card[id^="p"]');
  for (var ci = 0; ci < cards.length; ci++) {
    var card = cards[ci];
    var noEl = card.querySelector('.head .no');
    if (!noEl) continue;
    var n = String(noEl.textContent || '').replace(/\D/g, '');
    if (!n) continue;
    var tagEls = card.querySelectorAll('.head .tag');
    var tags = [];
    for (var ti = 0; ti < tagEls.length; ti++) tags.push(String(tagEls[ti].textContent || '').trim());
    var h2 = card.querySelector('.head h2');
    var bodyEl = card.querySelector('pre.body');
    var isFill = tags.join(' ').indexOf('填空') >= 0;
    var q = {
      n: n,
      el: card,
      title: h2 ? String(h2.textContent || '').trim() : ('第 ' + n + ' 题'),
      isFill: isFill,
      isOJ: !isFill,
      bodyText: bodyEl ? String(bodyEl.textContent || '') : ''
    };
    questions.push(q);
    qMap[n] = q;
  }
  if (!questions.length) return;

  // ---------- 判题 / AI 结果解析 ----------
  function parseVerdict(text) {
    var plain = String(text || '').replace(/[*`_~#]/g, '');
    var res = { verdict: '', kind: '', score: '' };
    var mv = /结论\s*[：:]\s*[^\u4e00-\u9fa5]{0,6}(部分正确|正确|错误)/.exec(plain);
    if (mv) {
      res.verdict = mv[1];
      res.kind = mv[1] === '正确' ? 'ok' : (mv[1] === '部分正确' ? 'part' : 'bad');
    }
    var ms = /(?:预估得分|得分)\s*[：:]\s*(\d{1,3})/.exec(plain);
    if (ms) res.score = ms[1];
    return res;
  }
  function verdictText(v) {
    return v.verdict === '正确' ? '✓ 正确' : (v.verdict === '部分正确' ? '◐ 部分正确' : '✗ 错误');
  }
  function judgeKind(j) {
    if (!j || !j.verdict) return '';
    if (j.verdict === 'AC') return 'ok';
    if (j.passed > 0) return 'part';
    return 'bad';
  }
  var JUDGE_NAMES = { AC: '通过', WA: '答案错误', CE: '编译错误', RE: '运行错误', TLE: '运行超时' };
  function judgeName(j) { return JUDGE_NAMES[j.verdict] || j.verdict || '未判题'; }
  function hasAnswer(n) {
    var st = getSt(n), r = getRt(n);
    return !!(String(st.text || '').trim() || r.photos.length);
  }
  function statusOf(n) {
    var r = getRt(n), st = getSt(n);
    if (r.busyJudge || r.busyAI) return 'busy';
    if (st.judge) return judgeKind(st.judge) || 'done';
    if (st.result) return parseVerdict(st.result).kind || 'done';
    return '';
  }
  function statusLabel(n, s) {
    var st = getSt(n), r = getRt(n);
    if (s === 'busy') return '处理中';
    if (st.judge) {
      if (st.judge.verdict === 'AC') return '通过';
      return (st.judge.passed > 0 ? '部分通过 · ' : '') + judgeName(st.judge);
    }
    if (st.result && !r.busyAI) {
      var v = parseVerdict(st.result);
      if (v.verdict === '正确') return '通过';
      if (v.verdict === '部分正确') return '部分通过';
      if (v.verdict === '错误') return '未通过';
      return '已批改';
    }
    return '';
  }

  // ---------- 顶部总览条 ----------
  var bar = document.createElement('section');
  bar.className = 'ma-bar';
  bar.id = 'mockAnswerBar';
  bar.innerHTML =
    '<div class="ma-bar-top">' +
      '<div class="ma-bar-title"><b>在线作答 · OJ 判题</b><span class="ma-stat" data-stat></span></div>' +
      '<div class="ma-bar-btns">' +
        '<button type="button" class="ma-btn" data-all-ai>整卷 AI 批改</button>' +
        '<button type="button" class="ma-btn pri" data-all-judge>提交整卷判题</button>' +
      '</div>' +
    '</div>' +
    '<p class="ma-bar-sub">编程题：粘贴 C 代码或上传 <code>.c</code> 文件后点「提交判题」，由 gcc 编译并跑测试点，几秒给出 通过 / 答案错误 / 编译错误 / 运行错误 / 超时（<b>不消耗 token</b>）；讲解按需点「参考题解」或「AI 讲解」。填空题、改错题和手写拍照仍走 AI 批改。草稿与判题结果自动保存在本机浏览器。</p>' +
    '<p class="ma-msg" data-barmsg></p>';
  var rule = wrap.querySelector('.rule');
  if (rule && rule.parentNode === wrap) wrap.insertBefore(bar, rule.nextSibling);
  else {
    var crumb = wrap.querySelector('.crumb');
    if (crumb && crumb.parentNode === wrap) wrap.insertBefore(bar, crumb.nextSibling);
    else wrap.insertBefore(bar, wrap.firstChild);
  }
  var allJudgeBtn = bar.querySelector('[data-all-judge]');
  var allAiBtn = bar.querySelector('[data-all-ai]');
  var statEl = bar.querySelector('[data-stat]');
  var barMsg = bar.querySelector('[data-barmsg]');
  function setBarMsg(t) { barMsg.textContent = t || ''; }

  // 题号导航状态
  var navMap = {};
  var navLinks = wrap.querySelectorAll('.nav a[href^="#p"]');
  for (var li = 0; li < navLinks.length; li++) {
    var lm = /#p(\d+)$/.exec(navLinks[li].getAttribute('href') || '');
    if (lm) navMap[lm[1]] = navLinks[li];
  }

  function updateSummary() {
    var total = questions.length, answered = 0, graded = 0, ok = 0, part = 0, bad = 0, busy = 0, readyJudge = 0;
    questions.forEach(function (q) {
      var st = getSt(q.n), ans = hasAnswer(q.n), s = statusOf(q.n);
      if (ans) answered++;
      if (q.isOJ && String(st.text || '').trim()) readyJudge++;
      if (s === 'busy') busy++;
      else if (ans && (s === 'ok' || s === 'part' || s === 'bad' || s === 'done')) {
        graded++;
        if (s === 'ok') ok++; else if (s === 'part') part++; else if (s === 'bad') bad++;
      }
      var link = navMap[q.n];
      if (!link) return;
      link.classList.remove('is-ans', 'is-ok', 'is-part', 'is-bad', 'is-busy');
      var label = '';
      if (!ans) { /* 无作答（如刷新后图片丢失）不标记题号 */ }
      else if (s === 'busy') { link.classList.add('is-busy'); label = '处理中'; }
      else if (s === 'ok' || s === 'part' || s === 'bad') { link.classList.add('is-' + s); label = statusLabel(q.n, s); }
      else { link.classList.add('is-ans'); label = '已作答'; }
      link.setAttribute('aria-label', '第 ' + q.n + ' 题' + (label ? '（' + label + '）' : ''));
      if (label) link.title = '第 ' + q.n + ' 题 · ' + label; else link.removeAttribute('title');
    });
    statEl.textContent = '已作答 ' + answered + ' / ' + total + ' · 已批改 ' + graded + ' / ' + total +
      (graded ? '（通过 ' + ok + ' · 部分通过 ' + part + ' · 未通过 ' + bad + '）' : '') +
      (busy ? ' · 处理中 ' + busy : '');
    allJudgeBtn.disabled = busy > 0;
    allJudgeBtn.textContent = busy > 0 ? '处理中…' : (readyJudge > 0 ? '提交整卷判题（' + readyJudge + ' 题）' : '提交整卷判题');
    allAiBtn.disabled = busy > 0;
    allAiBtn.textContent = busy > 0 ? '处理中…' : (answered > 0 ? '整卷 AI 批改（' + answered + ' 题）' : '整卷 AI 批改');
  }

  // ---------- 逐题 UI 渲染 ----------
  function setMsg(n, text) {
    var ui = uis[n];
    if (ui) ui.msg.textContent = text || '';
  }
  function paintFiles(n) {
    var ui = uis[n], st = getSt(n);
    if (!ui) return;
    ui.files.textContent = st.names.length ? '已载入：' + st.names.join('、') : '';
  }
  function paintImgs(n) {
    var ui = uis[n], r = getRt(n);
    if (!ui) return;
    if (!r.photos.length) { ui.imgs.hidden = true; ui.imgs.innerHTML = ''; return; }
    ui.imgs.hidden = false;
    ui.imgs.innerHTML = r.photos.map(function (p, i) {
      return '<span class="ma-thumb"><img src="' + p.dataUrl + '" alt="作答图片 ' + (i + 1) + '"><button type="button" class="ma-thumb-x" data-rm="' + i + '" aria-label="移除图片">✕</button></span>';
    }).join('');
    var xs = ui.imgs.querySelectorAll('[data-rm]');
    for (var i = 0; i < xs.length; i++) xs[i].addEventListener('click', function () {
      var k = parseInt(this.getAttribute('data-rm'), 10);
      getRt(n).photos.splice(k, 1);
      invalidateAi(n);
      paintImgs(n);
      updateSummary();
    });
  }
  function paintJudge(n) {
    var ui = uis[n];
    if (!ui || !qMap[n] || !qMap[n].isOJ) return;
    var st = getSt(n), r = getRt(n), j = st.judge;

    if (r.busyJudge) {
      ui.judge.hidden = false;
      ui.judge.innerHTML = '<div class="ma-res-h"><span class="ma-badge busy">判题中…</span><span class="ma-res-note">gcc 编译 + 测试点运行</span></div>' +
        '<div class="ma-body">' + (j ? '正在重新判题，请稍候…' : '正在编译并运行测试点，通常 2–4 秒…') + '</div>';
      return;
    }
    if (!j) {
      if (r.judgeError) {
        ui.judge.hidden = false;
        ui.judge.innerHTML = '<div class="ma-res-h"><span class="ma-badge bad">判题失败</span><span class="ma-res-note">可稍后重试，或改用 AI 讲解</span></div><div class="ma-body">' + esc(r.judgeError) + '</div>';
      } else {
        ui.judge.hidden = true;
        ui.judge.innerHTML = '';
      }
      return;
    }

    var kind = judgeKind(j);
    var badge;
    if (j.verdict === 'AC') badge = '✓ 通过（AC）';
    else {
      var prefix = j.passed > 0 ? '◐ 部分通过 · ' : '✗ ';
      badge = prefix + judgeName(j) + '（' + j.verdict + '）';
    }
    var html = '<div class="ma-res-h"><span class="ma-badge ' + kind + '">' + badge + '</span>' +
      '<span class="ma-score">通过 ' + j.passed + ' / ' + j.total + ' 组测试点</span>' +
      '<span class="ma-res-note">OJ 判题 · gcc 13.2' + (j.ms ? ' · ' + (j.ms / 1000).toFixed(1) + 's' : '') + '</span></div>';

    if (Array.isArray(j.tests) && j.tests.length) {
      html += '<div class="ma-chips">' + j.tests.map(function (t) {
        var ok = t.status === 'ok';
        var name = ok ? '通过' : (t.status === 'wa' ? '答案错误' : t.status === 're' ? '运行错误' : t.status === 'tle' ? '超时' : t.status === 'ce' ? '编译错误' : String(t.status));
        return '<span class="ma-chip ' + (ok ? 'ok' : 'bad') + '">#' + t.index + ' ' + (ok ? '✓' : '✗') + ' ' + esc(name) + '</span>';
      }).join('') + '</div>';
    }

    if (j.verdict === 'CE' && j.compile_error) {
      html += '<div class="ma-k">编译错误（gcc）</div><pre class="ma-judge-pre">' + esc(j.compile_error) + '</pre>';
    }
    var fails = [];
    if (Array.isArray(j.tests)) j.tests.forEach(function (t) { if (t.status !== 'ok' && t.status !== 'ce') fails.push(t); });
    fails.forEach(function (t) {
      var name = t.status === 'wa' ? '答案错误' : t.status === 're' ? '运行错误' : t.status === 'tle' ? '运行超时' : String(t.status);
      html += '<details class="ma-case" open><summary>第 ' + t.index + ' 组 · ' + name + '</summary><div class="ma-case-grid">';
      if (t.input !== undefined) html += '<div><span class="ma-k">输入</span><pre>' + esc(t.input) + '</pre></div>';
      if (t.status === 'tle') {
        html += '<div><span class="ma-k">说明</span><pre>程序运行超过 8 秒被终止（可能是死循环或复杂度过高）</pre></div>';
      } else {
        if (t.expected !== undefined) html += '<div><span class="ma-k">期望输出</span><pre>' + esc(t.expected) + '</pre></div>';
        html += '<div><span class="ma-k">实际输出</span><pre>' + esc(t.actual != null ? t.actual : (t.status === 're' ? '（无输出）' : '')) + '</pre></div>';
        if (t.stderr) html += '<div><span class="ma-k">运行信息</span><pre>' + esc(t.stderr) + '</pre></div>';
      }
      html += '</div></details>';
    });
    if (j.skipped) html += '<p class="ma-note-line">超时后跳过了剩余 ' + j.skipped + ' 组测试点。</p>';

    html += '<div class="ma-judge-act">' +
      '<button type="button" class="ma-btn" data-ref>' + (r.showRef ? '收起参考题解' : (r.refLoading ? '加载题解中…' : '参考题解')) + '</button>' +
      '<button type="button" class="ma-btn" data-jai' + (r.busyAI ? ' disabled' : '') + '>' + (r.busyAI ? 'AI 讲解中…' : 'AI 讲解') + '</button>' +
      '</div>';
    if (r.showRef && r.meta) {
      html += '<div class="ma-ref"><div class="ma-ref-h">参考题解 · 静态内容（不消耗 token）</div>' +
        (r.meta.note ? '<p class="ma-ref-note">' + esc(r.meta.note) + '</p>' : '') +
        '<pre class="ai-code"><code>' + esc(r.meta.solution) + '</code></pre></div>';
    } else if (r.refError) {
      html += '<p class="ma-msg">参考题解加载失败：' + esc(r.refError) + '</p>';
    }
    ui.judge.hidden = false;
    ui.judge.innerHTML = html;
  }
  function paintRes(n) {
    var ui = uis[n];
    if (!ui) return;
    var st = getSt(n), r = getRt(n), text = st.result || '';
    if (!text) {
      if (r.error) {
        ui.res.hidden = false;
        ui.res.innerHTML = '<div class="ma-res-h"><span class="ma-badge bad">' + (st.judge ? 'AI 讲解失败' : '批改失败') + '</span><span class="ma-res-note">可稍后重新提交</span></div><div class="ma-body">' + esc(r.error) + '</div>';
      } else {
        ui.res.hidden = true;
        ui.res.innerHTML = '';
      }
      return;
    }
    var hasJudge = !!(st.judge && st.judge.verdict);
    var v = parseVerdict(text);
    var kind = '', badge = '';
    if (r.busyAI) {
      if (hasJudge) { kind = 'busy'; badge = 'AI 讲解中…'; }
      else if (v.verdict) { kind = v.kind; badge = verdictText(v); }
      else { kind = 'busy'; badge = '批改中…'; }
    } else if (hasJudge) {
      kind = ''; badge = 'AI 讲解';
    } else if (v.verdict) {
      kind = v.kind; badge = verdictText(v);
    } else {
      badge = '已批改';
    }
    var html = '<div class="ma-res-h"><span class="ma-badge ' + kind + '">' + badge + '</span>' +
      (!hasJudge && v.score ? '<span class="ma-score">预估 ' + esc(v.score) + ' / 100</span>' : '') +
      '<span class="ma-res-note">' + (hasJudge ? 'AI 讲解 · 仅供参考，以 OJ 判题结果为准' : 'AI 批改 · 仅供参考，以 OJ 为准') + '</span></div>' +
      '<div class="ma-body">' + (window.ReviewAI ? window.ReviewAI.md(text) : esc(text)) + '</div>';
    ui.res.hidden = false;
    ui.res.innerHTML = html;
  }
  function paintResNow(n) {
    if (paintTimers[n]) { clearTimeout(paintTimers[n]); paintTimers[n] = 0; }
    paintRes(n);
  }
  function schedulePaint(n) {
    if (paintTimers[n]) return;
    paintTimers[n] = setTimeout(function () { paintTimers[n] = 0; paintRes(n); }, 70);
  }
  function invalidateAi(n) {
    var st = getSt(n);
    if (st.result) { st.result = ''; paintResNow(n); }
  }
  function invalidateResults(n) {
    var st = getSt(n), r = getRt(n);
    if (!st.judge && !st.result && !r.error && !r.judgeError) return;
    var hadJudge = !!st.judge;
    st.judge = null; st.result = ''; r.error = ''; r.judgeError = ''; r.showRef = false; r.refError = '';
    if (hadJudge) paintJudge(n);
    paintResNow(n);
  }

  // ---------- 读取上传的代码文件 ----------
  function decodeBytes(buf) {
    var u8 = new Uint8Array(buf), off = 0;
    if (u8.length >= 3 && u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) off = 3;
    var slice = off && buf.slice ? buf.slice(off) : buf;
    try { return new TextDecoder('utf-8', { fatal: true }).decode(slice); } catch (e) {}
    try { return new TextDecoder('gb18030').decode(buf); } catch (e2) {}
    return new TextDecoder('utf-8').decode(buf);
  }
  function readFileText(file) {
    if (file.arrayBuffer) return file.arrayBuffer().then(decodeBytes);
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(decodeBytes(fr.result)); };
      fr.onerror = function () { reject(new Error('读取文件失败')); };
      fr.readAsArrayBuffer(file);
    });
  }
  function appendCode(n, file, content) {
    var ui = uis[n], st = getSt(n);
    var text = String(content || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
    var block = '/* ===== ' + file.name + ' ===== */\n' + text + '\n';
    var cur = ui.ta.value.replace(/\s+$/, '');
    ui.ta.value = (cur ? cur + '\n\n' : '') + block;
    st.text = ui.ta.value;
    if (st.names.indexOf(file.name) < 0) st.names.push(file.name);
    paintFiles(n);
    if (st.judge || st.result) invalidateResults(n);
    save();
  }
  function onPickFiles(n, fileList) {
    var st = getSt(n);
    var list = Array.prototype.slice.call(fileList || []);
    if (!list.length) return;
    var accepted = [], errors = [];
    list.forEach(function (f) {
      if (st.names.length + accepted.length >= MAX_FILES) { errors.push(f.name + '：每题最多载入 ' + MAX_FILES + ' 个文件'); return; }
      if (!CODE_RE.test(f.name || '')) { errors.push((f.name || '未命名文件') + '：只支持 .c / .h / .cpp / .txt 等代码或文本文件'); return; }
      if (f.size > MAX_FILE_BYTES) { errors.push(f.name + '：超过 96KB，不像是一道题的代码'); return; }
      accepted.push(f);
    });
    if (!accepted.length) { setMsg(n, errors.join('；')); return; }
    setMsg(n, '正在读取 ' + accepted.length + ' 个文件…');
    Promise.all(accepted.map(function (f) {
      return readFileText(f).then(function (text) {
        if (/\u0000/.test(text) || (text.match(/\uFFFD/g) || []).length > Math.max(8, text.length * 0.02)) {
          throw new Error(f.name + '：不是可识别的文本代码（可能是二进制文件或编码不支持）');
        }
        return { file: f, text: text };
      });
    })).then(function (arr) {
      var names = [];
      arr.forEach(function (item) {
        appendCode(n, item.file, item.text);
        names.push(item.file.name + '（' + fmtSize(item.file.size) + '）');
      });
      setMsg(n, '已载入 ' + names.join('、') + '，点「提交判题」即可判题。' + (errors.length ? ' 已忽略：' + errors.join('；') : ''));
      updateSummary();
    }).catch(function (err) {
      setMsg(n, (err && err.message) || '读取文件失败，请重试');
    });
  }
  function addPhotos(n, files) {
    if (!window.ReviewAI) { setMsg(n, 'AI 批改脚本未加载，请刷新页面'); return; }
    var r = getRt(n);
    var left = MAX_PHOTOS - r.photos.length;
    var list = Array.prototype.slice.call(files || []).slice(0, Math.max(0, left));
    if (!list.length) { setMsg(n, '每题最多 ' + MAX_PHOTOS + ' 张图片'); return; }
    setMsg(n, '正在压缩图片…');
    Promise.all(list.map(function (f) { return window.ReviewAI.readImage(f); })).then(function (arr) {
      r.photos = r.photos.concat(arr).slice(0, MAX_PHOTOS);
      invalidateAi(n);
      paintImgs(n);
      setMsg(n, '已添加 ' + arr.length + ' 张图片（仅本次页面有效，刷新后需重传）。');
      updateSummary();
    }).catch(function (err) { setMsg(n, (err && err.message) || '图片读取失败'); });
  }

  // ---------- 构造每道题的作答区 ----------
  questions.forEach(function (q) {
    var n = q.n, st = getSt(n);
    var box = document.createElement('div');
    box.className = 'ma-ans';
    box.setAttribute('data-q', n);
    var placeholder = q.isFill
      ? '第 ' + n + ' 题：把填空处的代码 / 答案写在这里，或点「上传代码文件」载入 .c / .txt 文件…'
      : '第 ' + n + ' 题：把 C 代码粘贴到这里，或点「上传代码文件」直接载入本地 .c 文件…';
    var hint = q.isFill ? '支持 .c / .h / .txt，可多选' : '支持 .c / .h / .cpp / .txt，可多选';
    var aiBtnHtml = q.isOJ
      ? '<button type="button" class="ma-btn ma-ai" data-ai>AI 讲解</button>'
      : '<button type="button" class="ma-btn pri" data-ai>提交 AI 批改</button>';
    var judgeBtnHtml = q.isOJ
      ? '<button type="button" class="ma-btn pri" data-judge>提交判题</button>'
      : '';
    box.innerHTML =
      '<div class="ma-ans-head"><span class="ma-ans-label">' + (q.isFill ? '我的答案' : '我的代码') + '</span><span class="ma-files" data-files></span></div>' +
      '<textarea class="ma-code" data-ta spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="' + esc(placeholder) + '"></textarea>' +
      '<div class="ma-imgs" data-imgs hidden></div>' +
      '<div class="ma-ans-bar">' +
        '<button type="button" class="ma-btn" data-up>上传代码文件</button>' +
        '<button type="button" class="ma-btn" data-pic>拍照 / 图片</button>' +
        '<button type="button" class="ma-btn ma-ghost" data-clr>清空</button>' +
        '<span class="ma-hint">' + hint + '</span>' +
        aiBtnHtml +
        judgeBtnHtml +
      '</div>' +
      '<input type="file" data-file hidden multiple accept=".c,.h,.cpp,.cc,.cxx,.txt,text/plain,text/x-csrc,text/x-c">' +
      '<input type="file" data-picfile hidden multiple accept="image/*">' +
      '<p class="ma-msg" data-msg></p>' +
      '<div class="ma-judge" data-judgebox hidden></div>' +
      '<div class="ma-res" data-res hidden></div>';
    var bodyNode = q.el.querySelector('pre.body');
    if (bodyNode && bodyNode.parentNode === q.el) q.el.insertBefore(box, bodyNode.nextSibling);
    else q.el.appendChild(box);

    var ui = {
      box: box,
      ta: box.querySelector('[data-ta]'),
      files: box.querySelector('[data-files]'),
      imgs: box.querySelector('[data-imgs]'),
      msg: box.querySelector('[data-msg]'),
      judge: box.querySelector('[data-judgebox]'),
      res: box.querySelector('[data-res]'),
      up: box.querySelector('[data-up]'),
      pic: box.querySelector('[data-pic]'),
      clr: box.querySelector('[data-clr]'),
      aiBtn: box.querySelector('[data-ai]'),
      judgeBtn: box.querySelector('[data-judge]'),
      fileIn: box.querySelector('[data-file]'),
      picIn: box.querySelector('[data-picfile]')
    };
    uis[n] = ui;
    ui.ta.value = st.text;

    ui.ta.addEventListener('input', function () {
      var s = getSt(n);
      s.text = ui.ta.value;
      if (!ui.ta.value.trim() && s.names.length) { s.names = []; paintFiles(n); }
      invalidateResults(n);
      saveSoon();
      updateSummary();
    });
    ui.up.addEventListener('click', function () { ui.fileIn.click(); });
    ui.fileIn.addEventListener('change', function () { onPickFiles(n, this.files); this.value = ''; });
    ui.pic.addEventListener('click', function () { ui.picIn.click(); });
    ui.picIn.addEventListener('change', function () { addPhotos(n, this.files); this.value = ''; });
    ui.aiBtn.addEventListener('click', function () { gradeAI(n); });
    if (ui.judgeBtn) ui.judgeBtn.addEventListener('click', function () { gradeJudge(n); });
    ui.judge.addEventListener('click', function (e) {
      var t = e.target;
      var refBtn = t && t.closest ? t.closest('[data-ref]') : null;
      if (refBtn) { toggleRef(n); return; }
      var jai = t && t.closest ? t.closest('[data-jai]') : null;
      if (jai) { gradeAI(n); }
    });
    ui.clr.addEventListener('click', function () {
      if (getRt(n).busyAI || getRt(n).busyJudge) { setMsg(n, '正在处理中，稍候再清空'); return; }
      var s = getSt(n), r = getRt(n);
      if (!ui.ta.value && !s.names.length && !r.photos.length && !s.result && !s.judge) return;
      var ok = true;
      try { ok = window.confirm('清空第 ' + n + ' 题的作答和批改结果？'); } catch (e) {}
      if (!ok) return;
      s.text = ''; s.names = []; s.result = ''; s.judge = null;
      r.photos = []; r.error = ''; r.judgeError = ''; r.showRef = false; r.refError = '';
      ui.ta.value = '';
      setMsg(n, '');
      paintFiles(n); paintImgs(n); paintJudge(n); paintResNow(n); save(); updateSummary();
    });

    paintFiles(n);
    paintImgs(n);
    paintJudge(n);
    paintRes(n);
  });

  // ---------- 构造批改 prompt ----------
  function judgeSummary(j) {
    return judgeName(j) + '（' + j.verdict + '），通过 ' + j.passed + ' / ' + j.total + ' 组测试点';
  }
  function buildPrompt(q, st, r) {
    var body = String(q.bodyText || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (body.length > MAX_Q_CHARS) body = body.slice(0, MAX_Q_CHARS) + '\n…（题面较长，已截断）';
    var answer = String(st.text || '').replace(/\r\n?/g, '\n').trim();
    if (answer.length > MAX_A_CHARS) answer = answer.slice(0, MAX_A_CHARS) + '\n…（作答较长，已截断）';
    var lines = [];
    lines.push('你是《高级语言程序设计（C语言）》课程的阅卷助教。');
    lines.push('');
    lines.push('【试卷】' + TITLE + ' · 第 ' + q.n + ' 题：' + q.title);
    lines.push('【题型】' + (q.isFill ? '填空题 / 改错题（补全空缺或改正错误，并判断对错）' : '编程题（完整 C 程序）'));
    lines.push('【题目原文】');
    lines.push(body || '（题面见当前页面）');
    lines.push('');
    lines.push('【学生作答】' + (answer ? '' : '（没有文字作答，作答见附图）') + (st.names.length ? '（来自文件：' + st.names.join('、') + '）' : ''));
    if (answer) lines.push(answer);
    if (r.photos.length) lines.push('（另附 ' + r.photos.length + ' 张学生作答图片，请先识别图片里的代码或手写内容再批改；看不清就直说，不要编造）');

    if (st.judge && st.judge.verdict) {
      var j = st.judge;
      lines.push('');
      lines.push('【OJ 判题结果】' + judgeSummary(j));
      (j.tests || []).filter(function (t) { return t.status !== 'ok'; }).slice(0, 4).forEach(function (t) {
        lines.push('第 ' + t.index + ' 组：' + (t.status === 'wa' ? '答案错误' : t.status === 're' ? '运行错误' : t.status === 'tle' ? '运行超时' : String(t.status)) +
          (t.input !== undefined ? '；输入：' + clipText(t.input, 160) : '') +
          (t.expected !== undefined ? '；期望输出：' + clipText(t.expected, 160) : '') +
          (t.actual !== undefined ? '；实际输出：' + clipText(t.actual, 160) : '') +
          (t.stderr ? '；运行信息：' + clipText(t.stderr, 160) : ''));
      });
      if (j.verdict === 'CE' && j.compile_error) lines.push('gcc 编译错误：' + clipText(j.compile_error, 600));
      lines.push('');
      if (j.verdict === 'AC') {
        lines.push('学生代码已通过全部测试点。请用中文简洁输出，不要写「结论：」「预估得分：」：');
        lines.push('【思路】本题的解题思路与关键点；');
        lines.push('【易错点】1–3 条常见错误。');
      } else {
        lines.push('学生代码已由 gcc 编译并在测试点上运行，上面是 OJ 判题结果。请针对这个判题结果用中文讲解，不要重复写「结论：」「预估得分：」（对错已由 OJ 判定）：');
        lines.push('1. 【错在哪】结合具体代码行和失败的测试点，指出语法、逻辑、边界或输出格式问题；');
        lines.push('2. 【为什么错】用失败的测试数据走查，解释期望输出与实际输出为什么不同；');
        lines.push('3. 【怎么改】给出关键修改，并附上能通过本题的完整 C 语言参考代码（用 ```c 代码块包裹）；');
        lines.push('4. 【易错点】1–3 条。');
      }
    } else {
      lines.push('');
      lines.push('【批改要求】');
      lines.push('1. 编程题：先按 C 语言语法检查能否编译，再用题目给出的样例输入/输出手动走查代码，并检查常见边界（0、负数、多位数、换行、数组越界、浮点精度、输出格式与空格等）。填空题：逐空判断应填代码是否正确；改错题：判断是否改对了错误。');
      lines.push('2. 第一行必须且只能是下面三种之一（不要加粗、不要加符号，也不要写别的内容）：');
      lines.push('结论：正确');
      lines.push('结论：部分正确');
      lines.push('结论：错误');
      lines.push('（思路与实现正确、样例和边界都对写「正确」；主体正确但有小错、漏边界或格式问题写「部分正确」；编译不过、逻辑错误或未作答写「错误」。未作答时结论写「错误」并说明未作答。）');
      lines.push('3. 第二行固定写：预估得分：X/100（按本题满分 100 折算）。');
      lines.push('4. 之后用中文简洁分段输出，不要重复粘贴题面：');
      lines.push('【解析】正确思路与关键点；');
      lines.push('【问题】逐条指出具体错在哪一行/哪个语句、为什么错（没有就写「无」）；');
      lines.push('【修改建议】给出关键改法；如果有错误，附上本题能通过的完整 C 语言参考代码，用 ```c 代码块包裹；');
      lines.push('【易错点】1–3 条。');
    }
    return lines.join('\n');
  }

  // ---------- OJ 判题（/api/judge） ----------
  function gradeJudge(n) {
    return new Promise(function (resolve) {
      var r = getRt(n), ui = uis[n], q = qMap[n], st = getSt(n);
      if (!q || !q.isOJ) { resolve(false); return; }
      if (r.busyJudge || r.busyAI) { resolve(false); return; }
      var code = String(st.text || '');
      if (!code.trim()) {
        setMsg(n, r.photos.length ? '图片/手写作答不能自动判题，请点「AI 讲解」让 AI 批改。' : '先粘贴代码或上传 .c 文件，再提交判题。');
        resolve(false); return;
      }
      if (code.length > MAX_CODE_FOR_JUDGE) {
        setMsg(n, '代码超过 ' + MAX_CODE_FOR_JUDGE + ' 字符，请精简后再提交。');
        resolve(false); return;
      }
      r.busyJudge = true; r.judgeError = '';
      ui.judgeBtn.disabled = true;
      ui.aiBtn.disabled = true;
      setBarMsg('');
      setMsg(n, '');
      paintJudge(n); paintRes(n); updateSummary();

      fetch('/api/judge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qid: KEY + ':' + n, code: code })
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (j) { return { ok: res.ok, status: res.status, j: j || {} }; });
      }).then(function (out) {
        r.busyJudge = false;
        ui.judgeBtn.disabled = false;
        ui.aiBtn.disabled = false;
        if (!out.ok || !out.j.verdict) {
          r.judgeError = out.j.error || ('判题服务返回异常（' + out.status + '）');
          setMsg(n, '判题失败：' + r.judgeError + (st.judge ? '（已保留上一次结果，可稍后重试）' : ''));
          paintJudge(n); updateSummary();
          resolve(false);
          return;
        }
        st.judge = out.j;
        save();
        paintJudge(n); paintRes(n); updateSummary();
        resolve(true);
      }).catch(function () {
        r.busyJudge = false;
        ui.judgeBtn.disabled = false;
        ui.aiBtn.disabled = false;
        r.judgeError = '连不上判题服务，请检查网络后再试';
        setMsg(n, '判题失败：' + r.judgeError + (st.judge ? '（已保留上一次结果，可稍后重试）' : ''));
        paintJudge(n); updateSummary();
        resolve(false);
      });
    });
  }

  // ---------- 参考题解（GET /api/judge?qid=…，静态内容） ----------
  function toggleRef(n) {
    var r = getRt(n);
    if (r.refLoading) return;
    if (r.showRef) { r.showRef = false; paintJudge(n); return; }
    if (r.meta) { r.showRef = true; paintJudge(n); return; }
    r.refLoading = true; r.refError = ''; paintJudge(n);
    fetch('/api/judge?qid=' + encodeURIComponent(KEY + ':' + n))
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (j) {
          if (!res.ok || !j || !j.solution) throw new Error((j && j.error) || ('题解加载失败（' + res.status + '）'));
          return j;
        });
      })
      .then(function (j) {
        r.refLoading = false;
        r.meta = { note: j.note || '', solution: j.solution };
        r.showRef = true;
        paintJudge(n);
      })
      .catch(function (err) {
        r.refLoading = false;
        r.refError = (err && err.message) || '加载失败';
        paintJudge(n);
      });
  }

  // ---------- AI 批改 / 讲解（/api/chat，按需） ----------
  function gradeAI(n) {
    return new Promise(function (resolve) {
      var r = getRt(n);
      if (r.busyAI || r.busyJudge) { resolve(false); return; }
      var ui = uis[n], q = qMap[n], st = getSt(n);
      if (!ui || !q) { resolve(false); return; }
      if (!hasAnswer(n)) {
        setMsg(n, q.isOJ ? '先粘贴代码、上传 .c 文件或添加图片，再让 AI 讲解。' : '先粘贴代码、上传 .c 文件或添加图片，再提交 AI 批改。');
        resolve(false); return;
      }
      if (!window.ReviewAI) {
        setMsg(n, 'AI 批改脚本未加载，请刷新页面再试。');
        resolve(false); return;
      }
      var prevResult = st.result;
      r.busyAI = true; r.error = '';
      st.result = '正在讲解，请稍候…';
      save();
      setMsg(n, '');
      ui.aiBtn.disabled = true;
      if (ui.judgeBtn) ui.judgeBtn.disabled = true;
      paintResNow(n); paintJudge(n); updateSummary();
      var prompt = buildPrompt(q, st, r);
      var images = r.photos.map(function (p) { return p.dataUrl; });
      window.ReviewAI.grade({
        prompt: prompt,
        images: images,
        pageText: (q.title + '\n' + q.bodyText).slice(0, 3000),
        title: 'C语言 · ' + TITLE + ' · 第 ' + n + ' 题 ' + (st.judge ? 'AI 讲解' : 'AI 批改'),
        timeout: 180000,
        onDelta: function (t) {
          st.result = t;
          schedulePaint(n);
        }
      }).then(function (full) {
        r.busyAI = false; r.error = '';
        ui.aiBtn.disabled = false;
        if (ui.judgeBtn) ui.judgeBtn.disabled = false;
        st.result = full;
        save();
        paintResNow(n); paintJudge(n); updateSummary();
        resolve(true);
      }).catch(function (err) {
        r.busyAI = false;
        ui.aiBtn.disabled = false;
        if (ui.judgeBtn) ui.judgeBtn.disabled = false;
        st.result = prevResult || '';
        r.error = (err && err.message) || '批改失败，请稍后再试';
        save();
        paintResNow(n); paintJudge(n); updateSummary();
        if (prevResult) setMsg(n, (st.judge ? 'AI 讲解失败：' : 'AI 批改失败：') + r.error + '（已保留上一次结果，可重新提交）');
        resolve(false);
      });
    });
  }

  // ---------- 整卷操作（并发 2） ----------
  function runBatch(targets, fn) {
    if (!targets.length) return;
    var idx = 0;
    function next() {
      if (idx >= targets.length) { setBarMsg(''); updateSummary(); return; }
      var target = targets[idx++];
      fn(target.n).then(next, next);
    }
    var workers = Math.min(2, targets.length);
    for (var w = 0; w < workers; w++) next();
  }
  allJudgeBtn.addEventListener('click', function () {
    var targets = questions.filter(function (q) {
      var r = getRt(q.n);
      return q.isOJ && String(getSt(q.n).text || '').trim() && !r.busyJudge && !r.busyAI;
    });
    if (!targets.length) {
      var anyBusy = questions.some(function (q) { var r = getRt(q.n); return r.busyJudge || r.busyAI; });
      setBarMsg(anyBusy ? '正在处理中，请稍候…' : '还没有可判题的代码：编程题需先粘贴代码或上传 .c 文件（填空题、改错题请用「整卷 AI 批改」）。');
      return;
    }
    setBarMsg('');
    runBatch(targets, gradeJudge);
  });
  allAiBtn.addEventListener('click', function () {
    var targets = questions.filter(function (q) {
      var r = getRt(q.n);
      return hasAnswer(q.n) && !r.busyAI && !r.busyJudge;
    });
    if (!targets.length) {
      var anyBusy = questions.some(function (q) { var r = getRt(q.n); return r.busyJudge || r.busyAI; });
      setBarMsg(anyBusy ? '正在处理中，请稍候…' : '还没有可提交的作答：先粘贴代码、上传 .c 文件或添加图片。');
      return;
    }
    setBarMsg('');
    runBatch(targets, gradeAI);
  });

  updateSummary();
})();
