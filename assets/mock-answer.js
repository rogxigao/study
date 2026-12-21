/* C语言模拟考页：底部在线作答 + 拍照上传 + AI 批改（题面已在页面，无需下载） */
(function () {
  'use strict';
  var KEY = /mock1/.test(location.pathname) ? 'mock1' : (/mock2/.test(location.pathname) ? 'mock2' : '');
  if (!KEY) return;
  var wrap = document.querySelector('.wrap');
  if (!wrap || document.getElementById('mockAnswer')) return;
  var title = KEY === 'mock1' ? '模拟考一（考试 2043 · 17 题）' : '模拟考二（考试 2044 · 17 题）';
  var storeKey = 'review:mock:v1:' + KEY;
  var state = { text: '', aiText: '' };
  try { var s = JSON.parse(localStorage.getItem(storeKey) || 'null'); if (s && typeof s === 'object') { state.text = s.text || ''; state.aiText = s.aiText || ''; } } catch (e) {}
  var photos = [];
  var busy = false;

  var card = document.createElement('section');
  card.className = 'ma-card'; card.id = 'mockAnswer';
  card.innerHTML =
    '<h2>在线作答 · 发布你的答案</h2>' +
    '<p class="ma-sub">整卷 17 道编程/填空题已经在上面了，不用下载。按题号写代码或关键步骤；编程题长、公式多，建议写在纸上/IDE 里后「拍照」或「上传图片」交给 AI 批改。作答草稿自动存在本机浏览器。</p>' +
    '<textarea id="maText" placeholder="例：\n1. 字符变换：读入字符串，大写转小写后输出……\n2. 分段函数：……"></textarea>' +
    '<div class="ma-photos" id="maPhotos"></div>' +
    '<input type="file" id="maCam" accept="image/*" capture="environment" hidden>' +
    '<input type="file" id="maFile" accept="image/*" multiple hidden>' +
    '<div class="ma-row">' +
      '<button type="button" class="ma-btn" id="maCamBtn">📷 拍照</button>' +
      '<button type="button" class="ma-btn" id="maFileBtn">🖼 上传图片</button>' +
      '<button type="button" class="ma-btn pri" id="maAiBtn">AI 批改</button>' +
      '<span class="ma-hint">最多 4 张 · 照片只用于本次批改</span>' +
    '</div>' +
    '<p class="ma-msg" id="maMsg"></p>' +
    '<div class="ma-out" id="maOut" hidden></div>';

  var back = wrap.querySelector('a.back');
  if (back && back.parentNode) wrap.insertBefore(card, back); else wrap.appendChild(card);

  var ta = document.getElementById('maText');
  ta.value = state.text || '';
  var msg = document.getElementById('maMsg');
  var out = document.getElementById('maOut');
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function save() { try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (e) {} }
  function paintPhotos() {
    var box = document.getElementById('maPhotos');
    box.innerHTML = photos.map(function (p, i) {
      return '<span class="ma-thumb"><img src="' + p.dataUrl + '" alt="手写答案 ' + (i + 1) + '"><button type="button" class="ma-thumb-x" data-rm="' + i + '" aria-label="移除照片">✕</button></span>';
    }).join('');
    var xs = box.querySelectorAll('[data-rm]');
    for (var i = 0; i < xs.length; i++) xs[i].addEventListener('click', function () { photos.splice(parseInt(this.getAttribute('data-rm'), 10), 1); paintPhotos(); });
  }
  function paintOut() {
    if (!state.aiText) { out.hidden = true; out.innerHTML = ''; return; }
    out.hidden = false;
    out.innerHTML = '<div class="ma-head"><b>AI 批改</b><span>仅供参考 · 以 OJ 与课堂讲解为准</span></div><div class="ma-body">' + ReviewAI.md(state.aiText) + '</div>';
  }
  function addPhotos(files) {
    if (!window.ReviewAI) { msg.textContent = 'AI 脚本未加载，请刷新页面'; return; }
    var list = Array.prototype.slice.call(files || []).slice(0, Math.max(0, 4 - photos.length));
    if (!list.length) { msg.textContent = '最多上传 4 张照片'; return; }
    msg.textContent = '正在压缩图片…';
    Promise.all(list.map(function (f) { return ReviewAI.readImage(f); })).then(function (arr) {
      photos = photos.concat(arr).slice(0, 4); paintPhotos(); msg.textContent = '';
    }).catch(function (err) { msg.textContent = (err && err.message) || '图片读取失败'; });
  }
  ta.addEventListener('input', function () { state.text = ta.value; save(); });
  var cam = document.getElementById('maCam'), file = document.getElementById('maFile');
  document.getElementById('maCamBtn').addEventListener('click', function () { cam.click(); });
  document.getElementById('maFileBtn').addEventListener('click', function () { file.click(); });
  cam.addEventListener('change', function () { addPhotos(this.files); this.value = ''; });
  file.addEventListener('change', function () { addPhotos(this.files); this.value = ''; });

  document.getElementById('maAiBtn').addEventListener('click', function () {
    var btn = this;
    if (busy) return;
    if (!window.ReviewAI) { msg.textContent = 'AI 批改脚本未加载，请刷新页面'; return; }
    if (!state.text.trim() && !photos.length) { msg.textContent = '先写点文字答案，或把纸上/IDE 里的作答拍照上传。'; return; }
    busy = true; btn.disabled = true; msg.textContent = '';
    state.aiText = '正在批改，请稍候…'; paintOut();
    var pageText = '';
    try { pageText = (wrap.innerText || '').slice(0, 4000); } catch (e) {}
    var prompt = '你是一位大学 C 语言课程助教。请批改这份《C语言 · ' + title + '》的作答。\n【题面】已给在当前页面正文中（共 17 题，含编程题与填空题）；如果不确定原题，可结合常见考点指出思路问题。\n【学生作答】\n' + (state.text.trim() || '（学生没有输入文字，作答见附图手写/代码照片）') +
      (photos.length ? '\n（另附 ' + photos.length + ' 张学生作答照片，请先识别代码/手写内容再批改；看不清就直说）' : '') +
      '\n\n请用中文简洁批改：\n1. **总体评价**：预估掌握度（0–100）与一句话结论；\n2. **按题号指出**：哪些思路/代码是对的，哪些有语法错误、边界漏判或逻辑错误；\n3. **修改建议**：每道错题给出关键改法（关键代码行即可），并提醒易错点（输入输出格式、边界、数组越界等）。';
    ReviewAI.grade({
      prompt: prompt, images: photos.map(function (p) { return p.dataUrl; }), pageText: pageText,
      title: 'C语言 · ' + title + ' · AI 批改',
      onDelta: function (t) { state.aiText = t; paintOut(); }
    }).then(function (full) {
      state.aiText = full; save(); paintOut(); busy = false; btn.disabled = false;
    }).catch(function (err) {
      state.aiText = ''; save(); out.hidden = false;
      out.innerHTML = '<div class="ma-head"><b>AI 批改</b><span>失败</span></div><div class="ma-body">' + esc((err && err.message) || '批改失败，请稍后再试') + '</div>';
      busy = false; btn.disabled = false;
    });
  });
  paintPhotos(); paintOut();
})();
