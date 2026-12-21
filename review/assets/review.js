/* 期末复习板块 · 刷题引擎 + 总览进度
 * 数据：各科页面 window.REVIEW_QUIZ = [{id,type,tag,q,opts,answer,accept,explain,ref}]
 * 存储：localStorage['review:v1:<key>'] = {ans:{qid:{value,answered,correct,revealed}}, idx, wrongOnly, order, summary}
 */
(function () {
  'use strict';

  var LS_PREFIX = 'review:v1:';

  function readStore(key) {
    try {
      var raw = localStorage.getItem(LS_PREFIX + key);
      var s = raw ? JSON.parse(raw) : null;
      if (s && typeof s === 'object') { s.ans = s.ans || {}; return s; }
    } catch (e) {}
    return null;
  }

  function updateHub() {
    var els = document.querySelectorAll('[data-progress-key]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var key = el.getAttribute('data-progress-key');
      var total = parseInt(el.getAttribute('data-progress-total') || '0', 10);
      var s = readStore(key);
      var ans = (s && s.ans) || {};
      var ids = Object.keys(ans).filter(function (k) { return ans[k] && ans[k].answered; });
      var done = ids.length;
      var ok = ids.filter(function (k) { return ans[k].correct; }).length;
      var fill = el.querySelector('.prog i');
      var left = el.querySelector('.prog-txt .p-left');
      var right = el.querySelector('.prog-txt .p-right');
      if (fill) fill.style.width = (total && done ? Math.min(100, done / total * 100) : 0) + '%';
      if (left) left.textContent = done ? ('已刷 ' + done + ' / ' + total + ' 题') : '尚未开始刷题';
      if (right) right.textContent = done ? ('正确率 ' + Math.round(ok / done * 100) + '%') : ('共 ' + total + ' 题');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateHub);
  } else {
    updateHub();
  }

  // ---------- 标签切换（学习 / 刷题） ----------
  var switchBtns = document.querySelectorAll('.switch button[data-tab]');
  function showTab(name, updateHash) {
    if (!document.getElementById('tab-learn') || !document.getElementById('tab-quiz')) return;
    var learn = document.getElementById('tab-learn');
    var quiz = document.getElementById('tab-quiz');
    var isQuiz = name === 'quiz';
    learn.hidden = isQuiz;
    quiz.hidden = !isQuiz;
    for (var i = 0; i < switchBtns.length; i++) {
      var b = switchBtns[i];
      var on = b.getAttribute('data-tab') === name;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (updateHash) {
      try { history.replaceState(null, '', isQuiz ? '#quiz' : location.pathname + location.search); } catch (e) {}
    }
    if (isQuiz && window.__reviewRender) window.__reviewRender();
  }
  for (var sb = 0; sb < switchBtns.length; sb++) {
    switchBtns[sb].addEventListener('click', function () {
      showTab(this.getAttribute('data-tab'), true);
    });
  }
  if (location.hash === '#quiz') showTab('quiz', false);

  // ---------- 刷题 ----------
  var QUIZ = window.REVIEW_QUIZ;
  if (!Array.isArray(QUIZ) || !QUIZ.length) return;

  var KEY = window.REVIEW_KEY || location.pathname.replace(/\/+$/, '').split('/').pop() || 'quiz';
  var STORE_KEY = LS_PREFIX + KEY;
  var quizRoot = document.getElementById('quizApp');
  if (!quizRoot) return;

  QUIZ.forEach(function (q, i) { if (!q.id) q.id = 'q' + (i + 1); });
  var byId = {};
  QUIZ.forEach(function (q) { byId[q.id] = q; });

  var state = readStore(KEY);
  if (!state) state = { ans: {}, idx: 0 };
  if (!state.ans) state.ans = {};
  if (typeof state.idx !== 'number') state.idx = 0;
  if (typeof state.wrongOnly !== 'boolean') state.wrongOnly = false;
  if (!Array.isArray(state.order)) state.order = null;

  var draftMulti = null; // 当前多选未提交的选择
  var draftFor = null;   // 对应题目 id
  var tipMsg = '';
  var tipTimer = null;

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
    updateHub();
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function plain(s) {
    return String(s == null ? '' : s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  }
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[\s\u3000,，。.;；:：'"“”‘’()（）\[\]【】\-_/]/g, '');
  }
  function listIndices() {
    if (state.wrongOnly && state.order && state.order.length) return state.order.slice();
    return QUIZ.map(function (_, i) { return i; });
  }
  function answerOf(q) { return state.ans[q.id]; }
  function isAnswered(q) { var a = answerOf(q); return !!(a && a.answered); }
  function typeLabel(t) {
    return ({ single: '单选题', multi: '多选题', judge: '判断题', fill: '填空题', short: '简答题' })[t] || '题目';
  }
  function answerText(q) {
    if (q.type === 'single') return esc(q.opts[q.answer]);
    if (q.type === 'judge') return q.answer ? '正确' : '错误';
    if (q.type === 'multi') {
      return q.answer.slice().sort().map(function (i) { return esc(q.opts[i]); }).join('　/　');
    }
    if (q.type === 'fill') return esc(q.accept[0]);
    return '';
  }
  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    var x = a.slice().sort(), y = b.slice().sort();
    for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }
  function submit(q, value, correct) {
    state.ans[q.id] = { value: value, answered: true, correct: !!correct };
    state.summary = false;
    draftMulti = null; draftFor = null;
    save(); render();
  }
  function showTip(msg) {
    tipMsg = msg;
    if (tipTimer) clearTimeout(tipTimer);
    var el = document.getElementById('quizTip');
    if (el) el.textContent = msg;
    tipTimer = setTimeout(function () { tipMsg = ''; var e = document.getElementById('quizTip'); if (e) e.textContent = ''; }, 4000);
  }

  function progressBar(list) {
    var done = list.filter(function (i) { return isAnswered(QUIZ[i]); }).length;
    return '<div class="qbar"><i style="width:' + (list.length ? Math.round(done / list.length * 100) : 0) + '%"></i></div>';
  }

  function renderStat(list) {
    var done = 0, ok = 0;
    list.forEach(function (i) { var a = state.ans[QUIZ[i].id]; if (a && a.answered) { done++; if (a.correct) ok++; } });
    var html = '<span>已答 <b>' + done + '</b> / ' + list.length + '</span>' +
      '<span class="ok">✓ ' + ok + '</span><span class="bad">✗ ' + (done - ok) + '</span>';
    if (state.wrongOnly) html += '<span>错题重做模式</span>';
    return html;
  }

  function renderDots(list) {
    var html = '<div class="qdots" role="tablist" aria-label="题目导航">';
    list.forEach(function (qi, pos) {
      var q = QUIZ[qi], a = state.ans[q.id], cls = 'qdot';
      if (pos === state.idx) cls += ' cur';
      if (a && a.answered) cls += a.correct ? ' ok' : ' bad';
      html += '<button class="' + cls + '" data-jump="' + pos + '" title="第 ' + (pos + 1) + ' 题" aria-label="第 ' + (pos + 1) + ' 题">' + (pos + 1) + '</button>';
    });
    return html + '</div>';
  }

  function feedbackHTML(q, a) {
    var good = a && a.correct;
    var ans = answerText(q);
    return '<div class="feedback ' + (good ? 'good' : 'bad') + '">' +
      '<div class="verdict">' + (good ? '✓ 答对了' : '✗ 答错了') + '</div>' +
      (ans ? '<div class="ans-line">正确答案：' + ans + '</div>' : '') +
      (q.explain ? '<div class="explain">' + q.explain + '</div>' : '') +
      '</div>';
  }

  function renderQuestion() {
    var list = listIndices();
    if (!list.length) {
      quizRoot.innerHTML = '<div class="empty-quiz">当前没有可刷的题目。</div>';
      return;
    }
    var total = list.length;
    if (state.summary) { renderSummary(list); return; }
    if (state.idx < 0) state.idx = 0;
    if (state.idx >= total) state.idx = total - 1;
    var qi = list[state.idx], q = QUIZ[qi], a = state.ans[q.id];
    var answered = isAnswered(q);

    var optsHtml = '';
    if (q.type === 'single' || q.type === 'judge') {
      var opts = q.type === 'judge' ? ['正确', '错误'] : q.opts;
      var correctIdx = q.type === 'judge' ? (q.answer ? 0 : 1) : q.answer;
      optsHtml = '<div class="opts">';
      for (var i = 0; i < opts.length; i++) {
        var cls = 'opt';
        if (answered) {
          if (i === correctIdx) cls += ' ok';
          else if (a.value === i) cls += ' bad';
        }
        optsHtml += '<button class="' + cls + '" data-opt="' + i + '"' + (answered ? ' disabled' : '') + '>' +
          '<span class="key">' + (q.type === 'judge' ? (i === 0 ? 'T' : 'F') : String.fromCharCode(65 + i)) + '</span>' +
          '<span class="txt">' + opts[i] + '</span></button>';
      }
      optsHtml += '</div>';
    } else if (q.type === 'multi') {
      if (draftFor !== q.id || !Array.isArray(draftMulti)) {
        draftMulti = answered && Array.isArray(a.value) ? a.value.slice() : [];
        draftFor = q.id;
      }
      optsHtml = '<div class="opts">';
      for (var m = 0; m < q.opts.length; m++) {
        var mcls = 'opt';
        if (answered) {
          if (q.answer.indexOf(m) >= 0) mcls += ' ok';
          else if (a.value.indexOf(m) >= 0) mcls += ' bad';
        } else if (draftMulti.indexOf(m) >= 0) mcls += ' chosen';
        optsHtml += '<button class="' + mcls + '" data-multi="' + m + '"' + (answered ? ' disabled' : '') + '>' +
          '<span class="key">' + String.fromCharCode(65 + m) + '</span><span class="txt">' + q.opts[m] + '</span></button>';
      }
      optsHtml += '</div>';
      if (!answered) optsHtml += '<div class="actions"><button class="btn primary" id="multiSubmit"' + (draftMulti.length ? '' : ' disabled') + '>提交答案</button></div>';
    } else if (q.type === 'fill') {
      optsHtml = '<div class="fill-row"><input class="fill-input" id="fillInput" type="text" autocomplete="off" spellcheck="false" placeholder="' + esc(q.placeholder || '在此输入答案，回车提交') + '"' + (answered ? ' disabled' : '') + '>' +
        (!answered ? '<button class="btn primary" id="fillSubmit">提交</button>' : '') + '</div>';
    } else if (q.type === 'short') {
      var revealed = !!(a && a.revealed);
      optsHtml = '<textarea class="short-input" id="shortInput" placeholder="先自己写要点，再查看参考答案"' + (revealed ? ' readonly' : '') + '>' + (a && a.value ? esc(a.value) : '') + '</textarea>';
      if (!revealed) {
        optsHtml += '<div class="actions"><button class="btn primary" id="shortReveal">查看参考答案</button></div>';
      } else {
        optsHtml += '<div class="feedback good"><div class="verdict">参考答案</div><div class="explain" style="color:var(--ink)">' + q.ref + '</div></div>';
        if (!answered) {
          optsHtml += '<div class="actions"><button class="btn" id="shortRight">我答到了要点 ✓</button><button class="btn" id="shortWrong">没答到 ✗</button></div>';
        } else {
          optsHtml += '<div class="feedback ' + (a.correct ? 'good' : 'bad') + '"><div class="verdict">' + (a.correct ? '已记为掌握' : '已记为需回看') + '</div></div>';
        }
      }
    }

    var fb = '';
    if (answered && q.type !== 'short') fb = feedbackHTML(q, a);
    if (answered && q.type === 'short') fb = '';

    var prevDis = state.idx <= 0 ? ' disabled' : '';
    var isLast = state.idx === total - 1;
    var nextLabel = isLast ? '查看成绩' : '下一题 →';

    quizRoot.innerHTML =
      '<div class="quiz-top">' +
        '<div class="quiz-stat" id="quizStat">' + renderStat(list) + '</div>' +
        '<div><button class="btn small ghost" id="qReset" title="清空本页所有作答记录">重置本页</button></div>' +
      '</div>' +
      '<div class="quiz-tip" id="quizTip">' + esc(tipMsg) + '</div>' +
      progressBar(list) +
      '<div class="qcard" id="qcard">' +
        '<div class="qmeta"><span class="qtype">' + typeLabel(q.type) + '</span>' +
          '<span class="qtag">' + esc(q.tag || '综合') + '</span>' +
          '<span>' + (state.idx + 1) + ' / ' + total + ' 题</span></div>' +
        '<div class="qtext">' + q.q + '</div>' +
        optsHtml +
        fb +
        '<div class="qnav">' +
          '<button class="btn" id="qPrev"' + prevDis + '>← 上一题</button>' +
          '<button class="btn primary" id="qNext">' + nextLabel + '</button>' +
        '</div>' +
      '</div>' +
      renderDots(list);

    // --- bind ---
    if (q.type === 'single' || q.type === 'judge') {
      var optBtns = quizRoot.querySelectorAll('[data-opt]');
      for (var b = 0; b < optBtns.length; b++) {
        optBtns[b].addEventListener('click', function () {
          if (isAnswered(q)) return;
          var val = parseInt(this.getAttribute('data-opt'), 10);
          var correctIdx = q.type === 'judge' ? (q.answer ? 0 : 1) : q.answer;
          submit(q, val, val === correctIdx);
        });
      }
    } else if (q.type === 'multi') {
      var mBtns = quizRoot.querySelectorAll('[data-multi]');
      for (var mb = 0; mb < mBtns.length; mb++) {
        mBtns[mb].addEventListener('click', function () {
          if (isAnswered(q)) return;
          var idx = parseInt(this.getAttribute('data-multi'), 10);
          var pos = draftMulti.indexOf(idx);
          if (pos >= 0) draftMulti.splice(pos, 1); else draftMulti.push(idx);
          render();
        });
      }
      var ms = document.getElementById('multiSubmit');
      if (ms) ms.addEventListener('click', function () {
        if (!draftMulti.length) return;
        submit(q, draftMulti.slice(), sameSet(draftMulti, q.answer));
      });
    } else if (q.type === 'fill') {
      var fi = document.getElementById('fillInput');
      if (fi && a && a.value != null) fi.value = a.value;
      function doFill() {
        if (isAnswered(q)) return;
        var raw = fi.value;
        if (!raw.trim()) { fi.focus(); return; }
        var ok = q.accept.some(function (x) { return norm(x) === norm(raw); });
        submit(q, raw, ok);
      }
      if (!answered) {
        var fs = document.getElementById('fillSubmit');
        if (fs) fs.addEventListener('click', doFill);
        if (fi) fi.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); doFill(); }
        });
        if (fi) setTimeout(function () { try { fi.focus({ preventScroll: true }); } catch (e) {} }, 0);
      }
    } else if (q.type === 'short') {
      if (!answered) {
        var rv = document.getElementById('shortReveal');
        if (rv) rv.addEventListener('click', function () {
          var ta = document.getElementById('shortInput');
          state.ans[q.id] = { value: ta ? ta.value : '', revealed: true, answered: false, correct: null };
          save(); render();
        });
        var sr = document.getElementById('shortRight'), sw = document.getElementById('shortWrong');
        if (sr) sr.addEventListener('click', function () {
          var e = state.ans[q.id]; if (!e) return;
          e.answered = true; e.correct = true; state.summary = false; save(); render();
        });
        if (sw) sw.addEventListener('click', function () {
          var e = state.ans[q.id]; if (!e) return;
          e.answered = true; e.correct = false; state.summary = false; save(); render();
        });
      }
    }

    // nav
    var prevBtn = document.getElementById('qPrev');
    if (prevBtn) prevBtn.addEventListener('click', function () {
      if (state.idx > 0) { state.idx--; draftMulti = null; draftFor = null; save(); render(); }
    });
    var nextBtn = document.getElementById('qNext');
    if (nextBtn) nextBtn.addEventListener('click', function () {
      if (state.idx < total - 1) { state.idx++; draftMulti = null; draftFor = null; save(); render(); }
      else {
        var un = list.filter(function (i) { return !isAnswered(QUIZ[i]); });
        if (!un.length) { state.summary = true; save(); render(); }
        else {
          var firstPos = list.indexOf(un[0]);
          state.idx = firstPos; draftMulti = null; draftFor = null; save(); render();
          showTip('还有 ' + un.length + ' 题未答，已跳到第 ' + (firstPos + 1) + ' 题。');
        }
      }
    });
    var resetBtn = document.getElementById('qReset');
    if (resetBtn) resetBtn.addEventListener('click', function () {
      if (!confirm('确定清空本页的全部作答记录？此操作不可恢复。')) return;
      state = { ans: {}, idx: 0, wrongOnly: false, order: null, summary: false };
      draftMulti = null; draftFor = null;
      save(); render();
    });
    var dots = quizRoot.querySelectorAll('[data-jump]');
    for (var d = 0; d < dots.length; d++) {
      dots[d].addEventListener('click', function () {
        state.idx = parseInt(this.getAttribute('data-jump'), 10);
        state.summary = false; draftMulti = null; draftFor = null;
        save(); render();
      });
    }
  }

  function renderSummary(list) {
    var qs = list.map(function (i) { return QUIZ[i]; });
    var done = 0, ok = 0, wrong = [];
    qs.forEach(function (q) {
      var a = state.ans[q.id];
      if (a && a.answered) { done++; if (a.correct) ok++; else wrong.push(q); }
    });
    var pct = done ? Math.round(ok / done * 100) : 0;
    var comment = !done ? '还没有作答记录。' :
      pct >= 90 ? '很稳，考前再把错题过一遍就行。' :
      pct >= 75 ? '基础不错，重点看错题的解析。' :
      pct >= 60 ? '刚过线，建议回到学习内容把错题对应的小节重读一遍。' :
      '别急，先看学习内容，再用“重做错题”把错的刷到会。';
    var html = '<div class="summary">' +
      '<p class="kicker">QUIZ RESULT' + (state.wrongOnly ? ' · 错题重做' : '') + '</p>' +
      '<h3>' + (state.wrongOnly ? '错题重做完成' : '本页刷题完成') + '</h3>' +
      '<div class="big">' + ok + ' / ' + qs.length + '</div>' +
      '<p class="sub">已答 ' + done + ' 题 · 正确率 ' + pct + '% · ' + comment + '</p>';
    if (wrong.length) {
      html += '<p style="font-size:13px;color:var(--ink-2);margin:12px 0 4px">仍错的题（' + wrong.length + '）：</p><ol class="wrong-list">';
      wrong.forEach(function (q) {
        html += '<li>[' + esc(q.tag || '') + '] ' + esc(plain(q.q).slice(0, 70)) + (plain(q.q).length > 70 ? '…' : '') + '</li>';
      });
      html += '</ol>';
    } else if (done) {
      html += '<div class="callout tip" style="margin:12px 0 16px"><span class="label">全对</span>这一组没有错题。</div>';
    }
    html += '<div class="actions">';
    if (wrong.length) html += '<button class="btn primary" id="redoWrong">只重做错题（' + wrong.length + '）</button>';
    if (state.wrongOnly) html += '<button class="btn" id="backAll">回到全部题目</button>';
    html += '<button class="btn" id="restartAll">重新开始本页</button>';
    html += '</div></div>';
    quizRoot.innerHTML = html;

    var rw = document.getElementById('redoWrong');
    if (rw) rw.addEventListener('click', function () {
      var wrongIds = wrong.map(function (q) { return q.id; });
      wrongIds.forEach(function (id) { delete state.ans[id]; });
      state.order = QUIZ.map(function (q, i) { return q.id; }).map(function (id, i) { return wrongIds.indexOf(id) >= 0 ? i : -1; }).filter(function (i) { return i >= 0; });
      state.wrongOnly = true; state.summary = false; state.idx = 0;
      draftMulti = null; draftFor = null;
      save(); render();
    });
    var ba = document.getElementById('backAll');
    if (ba) ba.addEventListener('click', function () {
      state.wrongOnly = false; state.order = null; state.summary = false; state.idx = 0;
      draftMulti = null; draftFor = null;
      save(); render();
    });
    var ra = document.getElementById('restartAll');
    if (ra) ra.addEventListener('click', function () {
      if (!confirm('确定清空本页全部作答记录并从头开始？')) return;
      state = { ans: {}, idx: 0, wrongOnly: false, order: null, summary: false };
      draftMulti = null; draftFor = null;
      save(); render();
    });
  }

  function render() { renderQuestion(); }
  window.__reviewRender = render;

  // 首次渲染（若默认在学习标签，也先渲染好，切过去即用）
  render();

  // 如果 URL 带 #quiz，刷新后自动滚到刷题区
  if (location.hash === '#quiz') showTab('quiz', false);
})();
