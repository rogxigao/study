/* C语言模拟考：逐题作答（粘贴代码 / 上传 .c 文件 / 拍照）+ AI 判对错与解析 */
(function () {
  'use strict';
  var m = /mock(\d+)/.exec(location.pathname || '');
  if (!m) return;
  var KEY = 'mock' + m[1];
  var wrap = document.querySelector('.wrap');
  if (!wrap || document.getElementById('mockAnswerBar')) return;

  var TITLES = { mock1: '模拟考一（考试 2043 · 17 题）', mock2: '模拟考二（考试 2044 · 17 题）' };
  var TITLE = TITLES[KEY] || ('C语言模拟考 · ' + KEY);
  var STORE = 'review:mock:v2:' + KEY;
  var CODE_RE = /\.(c|h|cc|cpp|cxx|txt)$/i;
  var MAX_FILE_BYTES = 96 * 1024;
  var MAX_FILES = 12;
  var MAX_PHOTOS = 4;
  var MAX_Q_CHARS = 2800;
  var MAX_A_CHARS = 4800;

  var state = {};
  var rt = {};
  var uis = {};
  var paintTimers = {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtSize(bytes) {
    if (bytes >= 1024) return (bytes / 1024).toFixed(bytes >= 10240 ? 0 : 1) + ' KB';
    return bytes + ' B';
  }

  // ---------- 草稿持久化（按题保存文字/文件名/批改结果；图片不落盘） ----------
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
    return s;
  }
  function getRt(n) {
    if (!rt[n]) rt[n] = { photos: [], busy: false, error: '' };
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
    var q = {
      n: n,
      el: card,
      title: h2 ? String(h2.textContent || '').trim() : ('第 ' + n + ' 题'),
      isFill: tags.join(' ').indexOf('填空') >= 0,
      bodyText: bodyEl ? String(bodyEl.textContent || '') : ''
    };
    questions.push(q);
    qMap[n] = q;
  }
  if (!questions.length) return;

  // ---------- 评测结果解析 ----------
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
  function hasAnswer(n) {
    var st = getSt(n), r = getRt(n);
    return !!(String(st.text || '').trim() || r.photos.length);
  }
  function statusOf(n) {
    var r = getRt(n), st = getSt(n);
    if (r.busy) return 'busy';
    if (!st.result) return '';
    var v = parseVerdict(st.result);
    return v.kind || 'done';
  }

  // ---------- 顶部总览条 ----------
  var bar = document.createElement('section');
  bar.className = 'ma-bar';
  bar.id = 'mockAnswerBar';
  bar.innerHTML =
    '<div class="ma-bar-top">' +
      '<div class="ma-bar-title"><b>在线作答 · AI 判题</b><span class="ma-stat" data-stat></span></div>' +
      '<button type="button" class="ma-btn pri" data-all>提交整卷 AI 批改</button>' +
    '</div>' +
    '<p class="ma-bar-sub">每道题下面都有作答框：直接粘贴 C 代码，或点「上传代码文件」载入你写好的 <code>.c</code> 文件（支持多选），也可以拍照上传手写答案。点「提交 AI 批改」后，AI 会给出对错结论、预估得分、解析和修改建议。草稿自动保存在本机浏览器。</p>' +
    '<p class="ma-msg" data-barmsg></p>';
  var rule = wrap.querySelector('.rule');
  if (rule && rule.parentNode === wrap) wrap.insertBefore(bar, rule.nextSibling);
  else {
    var crumb = wrap.querySelector('.crumb');
    if (crumb && crumb.parentNode === wrap) wrap.insertBefore(bar, crumb.nextSibling);
    else wrap.insertBefore(bar, wrap.firstChild);
  }
  var allBtn = bar.querySelector('[data-all]');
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
    var total = questions.length, answered = 0, graded = 0, ok = 0, part = 0, bad = 0, busy = 0;
    questions.forEach(function (q) {
      var ans = hasAnswer(q.n), s = statusOf(q.n);
      if (ans) answered++;
      if (s === 'busy') busy++;
      else if (ans && (s === 'ok' || s === 'part' || s === 'bad' || s === 'done')) {
        graded++;
        if (s === 'ok') ok++; else if (s === 'part') part++; else if (s === 'bad') bad++;
      }
      var link = navMap[q.n];
      if (!link) return;
      link.classList.remove('is-ans', 'is-ok', 'is-part', 'is-bad', 'is-busy');
      var label = '';
      if (!ans) { /* 无作答（如刷新后图片丢失）暂不标记题号 */ }
      else if (s === 'busy') { link.classList.add('is-busy'); label = '批改中'; }
      else if (s === 'ok' || s === 'part' || s === 'bad') {
        link.classList.add('is-' + s);
        label = s === 'ok' ? '正确' : (s === 'part' ? '部分正确' : '错误');
      } else { link.classList.add('is-ans'); label = '已作答'; }
      link.setAttribute('aria-label', '第 ' + q.n + ' 题' + (label ? '（' + label + '）' : ''));
      if (label) link.title = '第 ' + q.n + ' 题 · ' + label;
      else link.removeAttribute('title');
    });
    statEl.textContent = '已作答 ' + answered + ' / ' + total + ' · 已批改 ' + graded + ' / ' + total +
      (graded ? '（正确 ' + ok + ' · 部分正确 ' + part + ' · 错误 ' + bad + '）' : '') +
      (busy ? ' · 批改中 ' + busy : '');
    allBtn.disabled = busy > 0;
    allBtn.textContent = busy > 0 ? 'AI 批改中…' : (answered > 0 ? '提交整卷 AI 批改（' + answered + ' 题）' : '提交整卷 AI 批改');
  }

  // ---------- 逐题作答框 ----------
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
      paintImgs(n);
      updateSummary();
    });
  }
  function paintRes(n) {
    var ui = uis[n];
    if (!ui) return;
    var st = getSt(n), r = getRt(n), text = st.result || '';
    if (!text) {
      if (r.error) {
        ui.res.hidden = false;
        ui.res.innerHTML = '<div class="ma-res-h"><span class="ma-badge bad">批改失败</span><span class="ma-res-note">可稍后重新提交</span></div><div class="ma-body">' + esc(r.error) + '</div>';
      } else {
        ui.res.hidden = true;
        ui.res.innerHTML = '';
      }
      return;
    }
    var v = parseVerdict(text);
    var kind = '', badge = '';
    if (v.verdict) {
      kind = v.kind;
      badge = v.verdict === '正确' ? '✓ 正确' : (v.verdict === '部分正确' ? '◐ 部分正确' : '✗ 错误');
    } else if (r.busy) {
      kind = 'busy';
      badge = '批改中…';
    } else {
      badge = '已批改';
    }
    var html = '<div class="ma-res-h"><span class="ma-badge ' + kind + '">' + badge + '</span>' +
      (v.score ? '<span class="ma-score">预估 ' + esc(v.score) + ' / 100</span>' : '') +
      '<span class="ma-res-note">AI 批改 · 仅供参考，以 OJ 为准</span></div>' +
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
    save();
  }
  function onPickFiles(n, fileList) {
    var st = getSt(n), ui = uis[n];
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
      setMsg(n, '已载入 ' + names.join('、') + '，点「提交 AI 批改」即可判题。' + (errors.length ? ' 已忽略：' + errors.join('；') : ''));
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
    box.innerHTML =
      '<div class="ma-ans-head"><span class="ma-ans-label">' + (q.isFill ? '我的答案' : '我的代码') + '</span><span class="ma-files" data-files></span></div>' +
      '<textarea class="ma-code" data-ta spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="' + esc(placeholder) + '"></textarea>' +
      '<div class="ma-imgs" data-imgs hidden></div>' +
      '<div class="ma-ans-bar">' +
        '<button type="button" class="ma-btn" data-up>上传代码文件</button>' +
        '<button type="button" class="ma-btn" data-pic>拍照 / 图片</button>' +
        '<button type="button" class="ma-btn ma-ghost" data-clr>清空</button>' +
        '<span class="ma-hint">' + hint + '</span>' +
        '<button type="button" class="ma-btn pri" data-submit>提交 AI 批改</button>' +
      '</div>' +
      '<input type="file" data-file hidden multiple accept=".c,.h,.cpp,.cc,.cxx,.txt,text/plain,text/x-csrc,text/x-c">' +
      '<input type="file" data-picfile hidden multiple accept="image/*">' +
      '<p class="ma-msg" data-msg></p>' +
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
      res: box.querySelector('[data-res]'),
      up: box.querySelector('[data-up]'),
      pic: box.querySelector('[data-pic]'),
      clr: box.querySelector('[data-clr]'),
      submit: box.querySelector('[data-submit]'),
      fileIn: box.querySelector('[data-file]'),
      picIn: box.querySelector('[data-picfile]')
    };
    uis[n] = ui;
    ui.ta.value = st.text;

    ui.ta.addEventListener('input', function () {
      var s = getSt(n);
      s.text = ui.ta.value;
      if (!ui.ta.value.trim() && s.names.length) { s.names = []; paintFiles(n); }
      saveSoon();
      updateSummary();
    });
    ui.up.addEventListener('click', function () { ui.fileIn.click(); });
    ui.fileIn.addEventListener('change', function () { onPickFiles(n, this.files); this.value = ''; });
    ui.pic.addEventListener('click', function () { ui.picIn.click(); });
    ui.picIn.addEventListener('change', function () { addPhotos(n, this.files); this.value = ''; });
    ui.submit.addEventListener('click', function () { gradeQuestion(n); });
    ui.clr.addEventListener('click', function () {
      if (getRt(n).busy) { setMsg(n, '正在批改中，稍候再清空'); return; }
      var s = getSt(n);
      if (!ui.ta.value && !s.names.length && !getRt(n).photos.length && !s.result) return;
      var ok = true;
      try { ok = window.confirm('清空第 ' + n + ' 题的作答和批改结果？'); } catch (e) {}
      if (!ok) return;
      s.text = ''; s.names = []; s.result = '';
      getRt(n).photos = []; getRt(n).error = '';
      ui.ta.value = '';
      setMsg(n, '');
      paintFiles(n); paintImgs(n); paintResNow(n); save(); updateSummary();
    });

    paintFiles(n);
    paintImgs(n);
    paintRes(n);
  });

  // ---------- 构造批改 prompt ----------
  function buildPrompt(q, st, r) {
    var body = String(q.bodyText || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (body.length > MAX_Q_CHARS) body = body.slice(0, MAX_Q_CHARS) + '\n…（题面较长，已截断）';
    var answer = String(st.text || '').replace(/\r\n?/g, '\n').trim();
    if (answer.length > MAX_A_CHARS) answer = answer.slice(0, MAX_A_CHARS) + '\n…（作答较长，已截断）';
    var lines = [];
    lines.push('你是《高级语言程序设计（C语言）》课程的阅卷助教，请批改下面这道模拟题的作答。');
    lines.push('');
    lines.push('【试卷】' + TITLE + ' · 第 ' + q.n + ' 题：' + q.title);
    lines.push('【题型】' + (q.isFill ? '填空题 / 改错题（补全空缺或改正错误，并判断对错）' : '编程题（完整 C 程序）'));
    lines.push('【题目原文】');
    lines.push(body || '（题面见当前页面）');
    lines.push('');
    lines.push('【学生作答】' + (answer ? '' : '（没有文字作答，作答见附图）') + (st.names.length ? '（来自文件：' + st.names.join('、') + '）' : ''));
    if (answer) lines.push(answer);
    if (r.photos.length) lines.push('（另附 ' + r.photos.length + ' 张学生作答图片，请先识别图片里的代码或手写内容再批改；看不清就直说，不要编造）');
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
    return lines.join('\n');
  }

  // ---------- 单题 AI 批改 ----------
  function gradeQuestion(n) {
    return new Promise(function (resolve) {
      var r = getRt(n);
      if (r.busy) { resolve(false); return; }
      var ui = uis[n], q = qMap[n], st = getSt(n);
      if (!ui || !q) { resolve(false); return; }
      if (!hasAnswer(n)) {
        setMsg(n, '先粘贴代码、上传 .c 文件或添加图片作答，再提交 AI 批改。');
        resolve(false);
        return;
      }
      if (!window.ReviewAI) {
        setMsg(n, 'AI 批改脚本未加载，请刷新页面再试。');
        resolve(false);
        return;
      }
      var prevResult = st.result;
      r.busy = true;
      r.error = '';
      st.result = '正在批改，请稍候…';
      save();
      setMsg(n, '');
      ui.submit.disabled = true;
      paintResNow(n);
      updateSummary();
      var prompt = buildPrompt(q, st, r);
      var images = r.photos.map(function (p) { return p.dataUrl; });
      window.ReviewAI.grade({
        prompt: prompt,
        images: images,
        pageText: (q.title + '\n' + q.bodyText).slice(0, 3000),
        title: 'C语言 · ' + TITLE + ' · 第 ' + n + ' 题 AI 批改',
        timeout: 180000,
        onDelta: function (t) {
          st.result = t;
          schedulePaint(n);
        }
      }).then(function (full) {
        r.busy = false;
        r.error = '';
        ui.submit.disabled = false;
        st.result = full;
        save();
        paintResNow(n);
        updateSummary();
        resolve(true);
      }).catch(function (err) {
        r.busy = false;
        ui.submit.disabled = false;
        st.result = prevResult || '';
        r.error = (err && err.message) || '批改失败，请稍后再试';
        save();
        paintResNow(n);
        updateSummary();
        if (prevResult) setMsg(n, 'AI 批改失败：' + r.error + '（已保留上一次结果，可重新提交）');
        resolve(false);
      });
    });
  }

  // ---------- 整卷提交（并发 2，逐题批改） ----------
  allBtn.addEventListener('click', function () {
    var targets = questions.filter(function (q) { return hasAnswer(q.n) && !getRt(q.n).busy; });
    if (!targets.length) {
      var anyBusy = questions.some(function (q) { return getRt(q.n).busy; });
      setBarMsg(anyBusy ? '正在批改中，请稍候…' : '还没有可提交的作答：先在题目下方粘贴代码、上传 .c 文件或添加图片。');
      return;
    }
    setBarMsg('');
    var idx = 0;
    function next() {
      if (idx >= targets.length) { setBarMsg(''); updateSummary(); return; }
      var target = targets[idx++];
      gradeQuestion(target.n).then(next, next);
    }
    var workers = Math.min(2, targets.length);
    for (var w = 0; w < workers; w++) next();
  });

  updateSummary();
})();
