/* 原卷模考（原卷逐页展示 + 选择题自动判分 + 非选择题手写/拍照 AI 批改 + 原卷参考答案） */
(function () {
  'use strict';
  var BOX = document.getElementById('papersApp');
  var ALL_BANKS = window.REVIEW_PAPER_BANK;
  var PAGE_KEY = (document.body && document.body.getAttribute('data-key')) || '';
  var BANK = ALL_BANKS && (ALL_BANKS[PAGE_KEY] || ALL_BANKS);
  if (!BOX || !BANK || !Array.isArray(BANK.papers) || !BANK.papers.length) return;

  var IMG_ROOT = '../papers-img/' + BANK.imgBase + '/';
  var view = 'list';           // list | runner
  var current = null;          // paper object
  var draft = null;            // per-paper working state
  var photos = [];             // 本次会话照片
  var showRef = false;
  var pane = 'paper';          // mobile pane: paper | sheet
  var root = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function imgUrl(p, kind, i) {
    var dir;
    if (kind === 'q') dir = p.qDir || (p.id + '/q');
    else dir = p.refDir || (p.id + '/a');
    return IMG_ROOT + dir + '/p-' + pad2(i) + '.jpg';
  }
  function storeKey(p) { return 'review:paper:v1:' + BANK.key + ':' + p.id; }
  function readDraft(p) {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(storeKey(p)) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    var n = p.key ? p.key.length : 0;
    var ch = Array.isArray(d.choices) ? d.choices.slice(0, n) : [];
    while (ch.length < n) ch.push('');
    return {
      choices: ch,
      submitted: !!d.submitted,
      text: typeof d.text === 'string' ? d.text : '',
      aiText: typeof d.aiText === 'string' ? d.aiText : ''
    };
  }
  function saveDraft() {
    if (!current || !draft) return;
    try {
      localStorage.setItem(storeKey(current), JSON.stringify({
        choices: draft.choices, submitted: draft.submitted, text: draft.text, aiText: draft.aiText
      }));
    } catch (e) {}
  }
  function gradeChoice(p, d) {
    var key = p.key || '';
    var correct = 0, wrong = [], blank = [];
    for (var i = 0; i < key.length; i++) {
      var v = (d.choices[i] || '').toUpperCase();
      if (!v) blank.push(i + 1);
      else if (v === key[i]) correct++;
      else wrong.push(i + 1);
    }
    return { correct: correct, total: key.length, wrong: wrong, blank: blank, score: correct * (p.score || 0), full: key.length * (p.score || 0) };
  }

  // ---------- 列表 ----------
  function renderList() {
    view = 'list'; current = null; draft = null; photos = []; showRef = false;
    var cards = BANK.papers.map(function (p) {
      var d = readDraft(p);
      var state = '未作答', cls = '';
      if (p.key) {
        var g = gradeChoice(p, d);
        if (d.submitted) {
          state = '选择题 ' + g.correct + '/' + g.total + ' · ' + g.score + '/' + g.full + ' 分';
          cls = g.correct === g.total ? ' ok' : '';
        } else {
          var answered = d.choices.filter(Boolean).length;
          if (answered) state = '已选 ' + answered + '/' + g.total + ' 题（未交卷）';
        }
      } else if (d.text.trim() || d.aiText) {
        state = d.aiText ? '已有 AI 批改记录' : '已写 ' + d.text.trim().length + ' 字';
        cls = ' ok';
      }
      var tags = [];
      if (p.key) tags.push('<span class="pc-tag">' + p.key.length + ' 道选择 · 自动判分</span>');
      if (p.a > 0) tags.push('<span class="pc-tag gold">含原卷参考答案</span>');
      if (!p.key) tags.push('<span class="pc-tag">拍照作答 · AI 批改</span>');
      return '<button type="button" class="paper-card" data-paper="' + esc(p.id) + '">' +
        '<div class="pc-top"><span class="pc-year">' + esc(p.id.split('-')[0]) + '</span>' +
        (p.key ? '<span class="pc-badge">A 卷</span>' : '<span class="pc-badge">例卷</span>') + '</div>' +
        '<h4>' + esc(p.title) + '</h4>' +
        '<div class="pc-meta">' + esc(p.meta) + '</div>' +
        '<div class="pc-tags">' + tags.join('') + '</div>' +
        '<div class="pc-state' + cls + '"><span>' + esc(state) + '</span><span>打开原卷 →</span></div>' +
        '</button>';
    }).join('');
    BOX.innerHTML = '<div class="papers-wrap"><div class="papers-head"><h3>' + esc(BANK.subject) + ' · 原卷模考</h3><p>' + esc(BANK.note) + '</p></div>' +
      '<div class="paper-grid">' + cards + '</div></div>';
    var btns = BOX.querySelectorAll('[data-paper]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () { openPaper(this.getAttribute('data-paper')); });
    }
  }

  function openPaper(id) {
    var p = BANK.papers.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    current = p; draft = readDraft(p); photos = []; showRef = false; pane = 'paper'; view = 'runner';
    renderRunner();
    scrollToBox();
    setTimeout(scrollToBox, 60);
    setTimeout(scrollToBox, 220);
  }

  function scrollToBox() {
    try {
      var r = BOX.getBoundingClientRect();
      var y = r.top + (window.pageYOffset || document.documentElement.scrollTop || 0) - 62;
      window.scrollTo(0, Math.max(0, y));
    } catch (e) {}
  }

  function paintAI() {
    var box = document.getElementById('prAiOut');
    if (!box || !draft) return;
    if (!draft.aiText) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<div class="ai-head"><span class="ai-tag">AI 批改</span><span class="ai-done-tag">仅供参考 · 以原卷答案为准</span></div><div class="ai-body">' + ReviewAI.md(draft.aiText) + '</div>';
  }

  // ---------- 试卷运行页 ----------
  function renderRunner() {
    var p = current, d = draft;
    var qPages = '';
    for (var i = 1; i <= p.q; i++) {
      qPages += '<figure class="pr-page"><img loading="lazy" src="' + imgUrl(p, 'q', i) + '" alt="' + esc(p.title) + ' 第 ' + i + ' 页" data-zoom="' + imgUrl(p, 'q', i) + '" data-lb-title="' + esc(p.title + ' · 原卷第 ' + i + ' 页') + '"><figcaption><span>原卷第 ' + i + ' / ' + p.q + ' 页</span><button type="button" data-zoom="' + imgUrl(p, 'q', i) + '" data-lb-title="' + esc(p.title + ' · 原卷第 ' + i + ' 页') + '">放大看</button></figcaption></figure>';
    }

    var sheet = '';
    if (p.key) {
      var g = gradeChoice(p, d);
      var grid = '<div class="pr-choice-grid">';
      for (var qi = 0; qi < p.key.length; qi++) {
        var sel = (d.choices[qi] || '').toUpperCase();
        var cls = 'pr-choice', res = '';
        if (d.submitted) {
          if (sel === p.key[qi]) { cls += ' is-ok'; res = 'ok'; }
          else { cls += ' is-bad'; res = 'bad'; }
        }
        grid += '<div class="' + cls + '"><span class="qn">' + (qi + 1) + '.</span><span class="pc-btns">';
        for (var li = 0; li < 4; li++) {
          var L = 'ABCD'.charAt(li), bc = '';
          if (sel === L) bc += ' sel';
          if (d.submitted) {
            if (L === p.key[qi]) bc += ' ok';
            else if (sel === L) bc += ' bad';
          }
          grid += '<button type="button" data-q="' + qi + '" data-l="' + L + '" class="' + bc.trim() + '"' + (d.submitted ? ' disabled' : '') + '>' + L + '</button>';
        }
        grid += '</span></div>';
      }
      grid += '</div>';
      var result = '';
      if (d.submitted) {
        var okAll = g.correct === g.total;
        result = '<div class="pr-result ' + (okAll ? 'good' : 'bad') + '"><b>选择题 ' + g.score + ' / ' + g.full + ' 分</b>（答对 ' + g.correct + ' / ' + g.total + ' 题）。' +
          (g.wrong.length ? '错题：' + g.wrong.join('、') + '（绿色为正确选项，红色为你的错选）。' : '全对，这一部分稳了。') + '</div>';
      }
      sheet += '<div class="pr-sec"><h4>一、选择题（在线作答）</h4><p class="pr-note">每题 ' + (p.score || 0) + ' 分，共 ' + g.total + ' 题。全部选完后点「提交选择题」，自动判分并标出正确答案。</p>' + grid +
        '<div class="pr-actions">' +
        (!d.submitted
          ? '<button type="button" class="btn primary" id="prSubmitChoice">提交选择题判分</button>'
          : '<button type="button" class="btn" id="prRedoChoice">重做选择题</button>') +
        '</div><div class="pr-tip" id="prChoiceTip"></div>' + result + '</div>';
    }

    var thumbHtml = '';
    if (photos.length) {
      thumbHtml = '<div class="ans-photos">';
      for (var pi = 0; pi < photos.length; pi++) {
        thumbHtml += '<span class="ans-thumb"><img src="' + photos[pi].dataUrl + '" alt="手写答案 ' + (pi + 1) + '"><button type="button" class="ans-thumb-x" data-rmphoto="' + pi + '" aria-label="移除照片">✕</button></span>';
      }
      thumbHtml += '</div>';
    }
    var refBlock = '';
    if (p.a > 0) {
      if (showRef) {
        var refImgs = '';
        for (var ri = 1; ri <= p.a; ri++) {
          var rurl = imgUrl(p, 'a', ri);
          refImgs += '<button type="button" data-zoom="' + rurl + '" data-lb-title="' + esc(p.title + ' · 参考答案第 ' + ri + ' 页') + '"><img loading="lazy" src="' + rurl + '" alt="参考答案第 ' + ri + ' 页"></button>';
        }
        refBlock = '<div class="pr-ref"><h5>原卷参考答案 · 共 ' + p.a + ' 页（点击放大）</h5><div class="pr-ref-grid">' + refImgs + '</div></div>';
      }
    }
    sheet += '<div class="pr-sec"><h4>' + (p.key ? '二、非选择题（填空 / 计算 / 证明 / 问答）' : '非选择题（填空 / 简答 / 绘图 / 问答）') + '</h4>' +
      '<p class="pr-note">按题号写关键步骤；公式、证明、画图不方便打字时，直接写在纸上后「拍照」或「上传图片」交给 AI 批改。' + (p.note ? ' ' + esc(p.note) : '') + '</p>' +
      '<textarea class="pr-text" id="prText" placeholder="例：\n二、1. ……\n三、1. 解：……">' + esc(d.text) + '</textarea>' +
      thumbHtml +
      '<div class="photo-actions">' +
        '<input type="file" id="prPhotoCam" accept="image/*" capture="environment" hidden>' +
        '<input type="file" id="prPhotoFile" accept="image/*" multiple hidden>' +
        '<button type="button" class="btn small" id="prCamBtn">📷 拍照</button>' +
        '<button type="button" class="btn small" id="prFileBtn">🖼 上传图片</button>' +
        '<span class="photo-hint">最多 4 张；照片只用于本次 AI 批改，不上传保存</span>' +
      '</div>' +
      '<div class="pr-actions">' +
        '<button type="button" class="btn primary" id="prAiBtn">AI 批改非选择题</button>' +
        (p.a > 0 ? '<button type="button" class="btn" id="prRefBtn">' + (showRef ? '收起参考答案' : '查看原卷参考答案（' + p.a + ' 页）') + '</button>' : '<span class="photo-hint">原卷未附答案，可交 AI 批改</span>') +
      '</div>' +
      (p.a > 0 ? refBlock : '') +
      '<div class="ai-box" id="prAiOut" hidden></div>' +
      '<div class="pr-tip" id="prTip"></div></div>';

    BOX.innerHTML = '<div class="papers-wrap"><div class="pr-runner" data-pane="' + pane + '">' +
      '<div class="pr-head">' +
        '<button type="button" class="btn small" id="prBack">← 全部原卷</button>' +
        '<div class="pr-title"><h3>' + esc(p.title) + '</h3><p>' + esc(p.meta) + ' · 原卷 ' + p.q + ' 页' + (p.a > 0 ? ' · 参考答案 ' + p.a + ' 页' : '') + '</p></div>' +
        '<div class="pr-switch" role="tablist" aria-label="手机端切换原卷与答题卡"><button type="button" data-pane="paper" class="' + (pane === 'paper' ? 'on' : '') + '">原卷</button><button type="button" data-pane="sheet" class="' + (pane === 'sheet' ? 'on' : '') + '">答题卡</button></div>' +
      '</div>' +
      '<div class="pr-layout">' +
        '<section class="pr-paper" data-pane="paper"><div class="pr-pane-label"><span>原卷试题（滑动看完整试卷，点图放大）</span><span>' + p.q + ' 页</span></div>' + qPages + '</section>' +
        '<section class="pr-sheet" data-pane="sheet"><div class="pr-pane-label"><span>在线答题卡</span><span>自动保存到本机浏览器</span></div>' + sheet + '</section>' +
      '</div></div></div>';

    bindRunner();
    paintAI();
  }

  function bindRunner() {
    var p = current;
    var back = document.getElementById('prBack');
    if (back) back.addEventListener('click', function () { saveDraft(); renderList(); scrollToBox(); });

    // mobile pane switch
    var paneBtns = BOX.querySelectorAll('.pr-switch [data-pane]');
    for (var i = 0; i < paneBtns.length; i++) {
      paneBtns[i].addEventListener('click', function () {
        pane = this.getAttribute('data-pane');
        var runner = BOX.querySelector('.pr-runner');
        if (runner) runner.setAttribute('data-pane', pane);
        for (var j = 0; j < paneBtns.length; j++) paneBtns[j].classList.toggle('on', paneBtns[j].getAttribute('data-pane') === pane);
      });
    }

    // choice buttons
    var cbtns = BOX.querySelectorAll('[data-q]');
    for (var c = 0; c < cbtns.length; c++) {
      cbtns[c].addEventListener('click', function () {
        if (!draft || draft.submitted) return;
        var qi = parseInt(this.getAttribute('data-q'), 10), L = this.getAttribute('data-l');
        draft.choices[qi] = L;
        saveDraft();
        renderRunner();
        try { var el = BOX.querySelector('[data-q="' + qi + '"][data-l="' + L + '"]'); if (el) el.focus({ preventScroll: true }); } catch (e) {}
      });
    }
    var subBtn = document.getElementById('prSubmitChoice');
    if (subBtn) subBtn.addEventListener('click', function () {
      var g = gradeChoice(p, draft);
      if (g.blank.length) {
        var tip = document.getElementById('prChoiceTip');
        if (tip) tip.textContent = '还有 ' + g.blank.length + ' 题没选（第 ' + g.blank.join('、') + ' 题），全部选完再提交。';
        return;
      }
      draft.submitted = true; saveDraft(); renderRunner();
    });
    var redoBtn = document.getElementById('prRedoChoice');
    if (redoBtn) redoBtn.addEventListener('click', function () {
      draft.submitted = false;
      draft.choices = draft.choices.map(function () { return ''; });
      saveDraft(); renderRunner();
    });

    // textarea
    var ta = document.getElementById('prText');
    if (ta) ta.addEventListener('input', function () { draft.text = ta.value; saveDraft(); });

    // photos
    var cam = document.getElementById('prCamBtn'), file = document.getElementById('prFileBtn');
    var camI = document.getElementById('prPhotoCam'), fileI = document.getElementById('prPhotoFile');
    function addPhotos(files) {
      if (!window.ReviewAI) { setTip('AI 批改脚本未加载，请刷新页面'); return; }
      var left = Math.max(0, 4 - photos.length);
      var list = Array.prototype.slice.call(files || []).slice(0, left);
      if (!list.length) { setTip('最多上传 4 张照片'); return; }
      setTip('正在压缩图片…');
      Promise.all(list.map(function (f) { return ReviewAI.readImage(f); })).then(function (arr) {
        photos = photos.concat(arr).slice(0, 4);
        renderRunner();
        setTip('');
      }).catch(function (err) { setTip((err && err.message) || '图片读取失败'); });
    }
    if (cam && camI) cam.addEventListener('click', function () { camI.click(); });
    if (file && fileI) file.addEventListener('click', function () { fileI.click(); });
    if (camI) camI.addEventListener('change', function () { addPhotos(this.files); this.value = ''; });
    if (fileI) fileI.addEventListener('change', function () { addPhotos(this.files); this.value = ''; });
    var rms = BOX.querySelectorAll('[data-rmphoto]');
    for (var r = 0; r < rms.length; r++) {
      rms[r].addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-rmphoto'), 10);
        photos.splice(idx, 1); renderRunner();
      });
    }

    // AI grade
    var aiBtn = document.getElementById('prAiBtn');
    if (aiBtn) aiBtn.addEventListener('click', function () {
      var ta2 = document.getElementById('prText');
      var txt = ta2 ? ta2.value : draft.text;
      draft.text = txt;
      var imgs = photos.map(function (x) { return x.dataUrl; });
      if (!txt.trim() && !imgs.length) { setTip('先写文字答案，或点「拍照 / 上传图片」把你纸上写的答案拍下来。'); return; }
      if (!window.ReviewAI) { setTip('AI 批改脚本未加载，请刷新页面'); return; }
      saveDraft();
      draft.aiText = '正在识别与批改，请稍候…';
      aiBtn.disabled = true;
      paintAI();
      setTip('');
      var prompt = '你是一位认真、严格的大学课程阅卷老师。\n【科目】' + BANK.subject + '\n【试卷】' + p.title + '（' + p.meta + '）\n【批改范围】原卷的非选择题：填空题、计算题、证明题、简答/问答题等（选择题已在答题卡单独作答）。' +
        (p.note ? '\n【说明】' + p.note : '') +
        '\n\n【学生文字作答】\n' + (txt.trim() || '（学生没有输入文字，作答见附图手写照片）') +
        (imgs.length ? '\n\n（另附 ' + imgs.length + ' 张学生手写答案照片，请先识别图片里的题号、步骤和答案，再批改；如果照片模糊或没拍全，请直接指出哪些题看不清，不要编造）' : '') +
        '\n\n请用中文简洁批改：\n1. **总体评价**：掌握度（0–100）与一句话结论；\n2. **做得好的/可能得分的地方**：尽量按题号列；\n3. **错误或漏步**：指出具体错在哪一步、缺什么条件；\n4. **改进建议**：优先补哪 2–3 个点；\n5. 如果你无法确定原题或照片看不清，请明确说明，并建议查看原卷参考答案。';
      var acc = '';
      ReviewAI.grade({
        prompt: prompt, images: imgs, title: BANK.subject + ' · 原卷模考 AI 批改',
        onDelta: function (t) { acc = t; draft.aiText = t || '正在识别与批改，请稍候…'; paintAI(); }
      }).then(function (full) {
        draft.aiText = full; saveDraft(); paintAI(); renderRunner();
      }).catch(function (err) {
        draft.aiText = '';
        var ab = document.getElementById('prAiBtn'); if (ab) ab.disabled = false;
        var box = document.getElementById('prAiOut');
        if (box) { box.hidden = false; box.innerHTML = '<div class="ai-head"><span class="ai-tag">AI 批改</span><span class="ai-err-tag">失败</span></div><div class="ai-body">' + esc((err && err.message) || '批改失败，请稍后再试') + '</div>'; }
      });
    });

    // reference toggle
    var refBtn = document.getElementById('prRefBtn');
    if (refBtn) refBtn.addEventListener('click', function () { showRef = !showRef; renderRunner(); });

    // zoom
    var zs = BOX.querySelectorAll('[data-zoom]');
    for (var z = 0; z < zs.length; z++) {
      zs[z].addEventListener('click', function (e) {
        e.preventDefault();
        openLightbox(this.getAttribute('data-zoom'), this.getAttribute('data-lb-title') || p.title);
      });
    }
  }

  function setTip(msg) {
    var el = document.getElementById('prTip');
    if (el) el.textContent = msg || '';
  }

  // ---------- 全屏看图 ----------
  function openLightbox(src, title) {
    closeLightbox();
    var lb = document.createElement('div');
    lb.className = 'pr-lightbox'; lb.id = 'prLightbox';
    lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', title || '查看原卷');
    lb.innerHTML = '<div class="pr-lb-bar"><span class="lb-title">' + esc(title || '') + '</span><span class="pr-lb-btns"><button type="button" id="lbZoomOut" aria-label="缩小">−</button><button type="button" id="lbZoomIn" aria-label="放大">＋</button><button type="button" id="lbClose">关闭 ✕</button></span></div><div class="pr-lb-body"><img id="lbImg" src="' + src + '" alt="' + esc(title || '原卷') + '"></div>';
    document.body.appendChild(lb);
    document.body.style.overflow = 'hidden';
    var img = document.getElementById('lbImg'), zoom = 100;
    function setZoom(v) { zoom = Math.max(60, Math.min(320, v)); img.style.width = zoom + '%'; }
    setZoom(100);
    document.getElementById('lbZoomIn').addEventListener('click', function () { setZoom(zoom + 25); });
    document.getElementById('lbZoomOut').addEventListener('click', function () { setZoom(zoom - 25); });
    document.getElementById('lbClose').addEventListener('click', closeLightbox);
    img.addEventListener('click', function () { setZoom(zoom > 130 ? 100 : 190); });
    lb.addEventListener('click', function (e) { if (e.target === lb || e.target.classList.contains('pr-lb-body')) closeLightbox(); });
    document.addEventListener('keydown', escClose);
  }
  function closeLightbox() {
    var lb = document.getElementById('prLightbox');
    if (lb && lb.parentNode) lb.parentNode.removeChild(lb);
    document.body.style.overflow = '';
    document.removeEventListener('keydown', escClose);
  }
  function escClose(e) { if (e.key === 'Escape') closeLightbox(); }

  // ---------- 启动 ----------
  renderList();
  window.__papersRender = function () { if (!BOX.innerHTML) renderList(); };
  if (location.hash === '#papers') {
    setTimeout(function () {
      var b = document.querySelector('.switch button[data-tab="papers"]');
      if (b) b.click();
    }, 0);
  }
})();
