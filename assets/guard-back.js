/* 返回主站（gahaga.eu.cc）管理员验证守卫
 * 用法：study 站全站引入 <script src="/assets/guard-back.js?v=20261222a" defer></script>
 *
 * 行为：
 *   - 点击任何指向 https://gahaga.eu.cc/ 的链接（含「← 返回 gahaga.eu.cc」）时不直接跳转，改为弹出管理员登录框；
 *   - 只有用管理员账号（默认 rogxigao@gmail.com）或管理员在后台「主站访问」加入白名单的邮箱登录成功后，才放行跳转
 *     （服务端 /api/auth?action=access 校验：管理员或主站白名单）；
 *   - 未登录、取消、或使用未授权账号登录：留在课程页并给出明确拦截提示；
 *   - 只拦截指向 gahaga.eu.cc 的链接，课程页内其它链接、账号弹层、AI 等逻辑不受影响。
 */
(function () {
  'use strict';
  if (window.__ghBackGuardLoaded) return;
  window.__ghBackGuardLoaded = true;

  var TARGET_HOST = 'gahaga.eu.cc';
  var root = null, modal = null, form = null, emailInp = null, passInp = null, msgEl = null, submitBtn = null, descEl = null;
  var pendingTarget = 'https://gahaga.eu.cc/';
  var DESC_DEFAULT = '<b>gahaga.eu.cc</b> 仅对授权邮箱开放：管理员账号 <b>rogxigao@gmail.com</b>，或管理员在后台加入「主站访问名单」的邮箱。请登录验证；未登录或未授权账号无法返回。';
  var busy = false;

  function isGuarded(a) {
    if (!a || a.tagName !== 'A') return false;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#') return false;
    try {
      var u = new URL(a.href, location.href);
      return u.hostname === TARGET_HOST;
    } catch (e) { return false; }
  }

  function injectStyle() {
    if (document.getElementById('gb-style')) return;
    var st = document.createElement('style');
    st.id = 'gb-style';
    st.textContent =
      '.gb-mask{position:fixed;inset:0;z-index:100200;background:rgba(10,14,12,.5);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:18px}' +
      '.gb-mask[hidden]{display:none!important}' +
      '.gb-card{width:min(390px,100%);background:#fff;color:#1b2420;border:1px solid #e4e1d8;border-radius:18px;box-shadow:0 24px 60px -24px rgba(0,0,0,.55);padding:22px 22px 18px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;text-align:left}' +
      '.gb-card *{box-sizing:border-box}' +
      '.gb-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:6px}' +
      '.gb-title{font-size:17px;font-weight:700;line-height:1.4}' +
      '.gb-x{border:0;background:transparent;color:#8b8c90;font-size:18px;line-height:1;padding:2px 6px;border-radius:8px;cursor:pointer}' +
      '.gb-x:hover{background:#f4f1ea;color:#1b2420}' +
      '.gb-desc{font-size:12.5px;line-height:1.7;color:#5b665f;margin:0 0 14px}' +
      '.gb-desc b{color:#1b2420}' +
      '.gb-label{display:block;font-size:12px;color:#5b665f;margin:0 0 5px}' +
      '.gb-inp{width:100%;padding:10px 12px;border:1px solid #e4e1d8;border-radius:10px;background:#f6f4ef;color:#1b2420;font:14px/1.4 inherit;outline:none;margin-bottom:10px}' +
      '.gb-inp:focus{border-color:#1f5e4f;box-shadow:0 0 0 3px rgba(31,94,79,.16)}' +
      '.gb-btn{display:inline-flex;align-items:center;justify-content:center;padding:10px 16px;border-radius:10px;font-weight:600;font-size:13px;cursor:pointer;border:1px solid #e4e1d8;background:#fff;color:#1b2420}' +
      '.gb-btn:hover{border-color:#1f5e4f;color:#1f5e4f}' +
      '.gb-btn.pri{width:100%;background:#1f5e4f;border-color:#1f5e4f;color:#fff;margin-top:2px}' +
      '.gb-btn.pri:hover{color:#fff;filter:brightness(1.06)}' +
      '.gb-btn:disabled{opacity:.55;cursor:default}' +
      '.gb-btn.ghost{border-color:transparent;background:transparent;color:#5b665f;padding:8px 10px}' +
      '.gb-msg{min-height:1.5em;font-size:12.5px;line-height:1.65;margin:10px 0 0;color:#b23a2e;white-space:pre-wrap}' +
      '.gb-msg.ok{color:#1f5e4f}' +
      '.gb-foot{display:flex;justify-content:flex-end;margin-top:10px}' +
      'html[data-theme="dark"] .gb-card{background:#1c211e;color:#ecefe9;border-color:#2e3631}' +
      'html[data-theme="dark"] .gb-title{color:#ecefe9}' +
      'html[data-theme="dark"] .gb-desc,html[data-theme="dark"] .gb-label{color:#a6b1aa}' +
      'html[data-theme="dark"] .gb-desc b{color:#ecefe9}' +
      'html[data-theme="dark"] .gb-inp{background:#141916;border-color:#303933;color:#ecefe9}' +
      'html[data-theme="dark"] .gb-x{color:#8e9992}' +
      'html[data-theme="dark"] .gb-x:hover{background:#262e29;color:#ecefe9}' +
      'html[data-theme="dark"] .gb-btn{background:#1c211e;border-color:#333c36;color:#ecefe9}' +
      'html[data-theme="dark"] .gb-btn.ghost{color:#a6b1aa}' +
      'html[data-theme="dark"] .gb-btn.pri{background:#8fbfb0;border-color:#8fbfb0;color:#121815}' +
      'html[data-theme="dark"] .gb-btn.pri:hover{color:#121815}' +
      'html[data-theme="dark"] .gb-msg{color:#e79b8c}' +
      'html[data-theme="dark"] .gb-msg.ok{color:#8fbfb0}';;
    document.head.appendChild(st);
  }

  function buildModal() {
    if (root) return;
    injectStyle();
    root = document.createElement('div');
    root.id = 'gb-root';
    root.innerHTML =
      '<div class="gb-mask" id="gb-mask" hidden>' +
        '<div class="gb-card" role="dialog" aria-modal="true" aria-labelledby="gb-title">' +
          '<div class="gb-top"><div class="gb-title" id="gb-title">返回主站需要授权验证</div><button type="button" class="gb-x" id="gb-close" aria-label="关闭">✕</button></div>' +
          '<p class="gb-desc" id="gb-desc">' + DESC_DEFAULT + '</p>' +
          '<form id="gb-form" autocomplete="on">' +
            '<label class="gb-label" for="gb-email">授权邮箱</label>' +
            '<input class="gb-inp" id="gb-email" type="email" placeholder="rogxigao@gmail.com" autocomplete="username" inputmode="email" spellcheck="false" required>' +
            '<label class="gb-label" for="gb-pass">密码</label>' +
            '<input class="gb-inp" id="gb-pass" type="password" placeholder="账号密码" autocomplete="current-password" required>' +
            '<button type="submit" class="gb-btn pri" id="gb-submit">登录并验证</button>' +
          '</form>' +
          '<p class="gb-msg" id="gb-msg"></p>' +
          '<div class="gb-foot"><button type="button" class="gb-btn ghost" id="gb-cancel">留在课程页</button></div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(root);
    modal = document.getElementById('gb-mask');
    form = document.getElementById('gb-form');
    emailInp = document.getElementById('gb-email');
    passInp = document.getElementById('gb-pass');
    msgEl = document.getElementById('gb-msg');
    submitBtn = document.getElementById('gb-submit');
    descEl = document.getElementById('gb-desc');

    document.getElementById('gb-close').addEventListener('click', close);
    document.getElementById('gb-cancel').addEventListener('click', close);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal && !modal.hidden) close(); });
    form.addEventListener('submit', onSubmit);
  }

  function setMsg(t, ok) {
    msgEl.textContent = t || '';
    msgEl.className = 'gb-msg' + (ok ? ' ok' : '');
  }

  function open(target) {
    pendingTarget = target || 'https://gahaga.eu.cc/';
    buildModal();
    busy = false;
    submitBtn.disabled = false;
    submitBtn.textContent = '登录并验证';
    passInp.value = '';
    setMsg('');
    descEl.innerHTML = DESC_DEFAULT;
    modal.hidden = false;
    setTimeout(function () { try { emailInp.focus(); } catch (e) {} }, 40);
  }

  function close() {
    if (modal) modal.hidden = true;
    busy = false;
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '登录并验证'; }
    if (passInp) passInp.value = '';
  }

  function checkAccess() {
    return fetch('/api/auth?action=access', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j || {} }; }); })
      .catch(function () { return { ok: false, status: 0, j: { error: '网络不通' } }; });
  }

  function onSubmit(e) {
    e.preventDefault();
    if (busy) return;
    var email = emailInp.value.trim().toLowerCase();
    var pass = passInp.value;
    if (!email) { setMsg('请填写授权邮箱'); return; }
    if (!pass) { setMsg('请填写密码'); return; }
    busy = true;
    submitBtn.disabled = true;
    submitBtn.textContent = '验证中…';
    setMsg('');
    fetch('/api/auth?action=login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, password: pass }),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j || {} }; });
    }).then(function (res) {
      if (!res.ok) {
        busy = false; submitBtn.disabled = false; submitBtn.textContent = '登录并验证';
        setMsg(res.j.error || ('登录失败（' + res.status + '）'));
        passInp.value = '';
        return;
      }
      var logged = (res.j.email || email).toLowerCase();
      return checkAccess().then(function (chk) {
        if (chk.ok && chk.j && chk.j.allowed === true) {
          setMsg('验证通过，正在前往 gahaga.eu.cc…', true);
          submitBtn.textContent = '验证通过，正在跳转…';
          setTimeout(function () { location.href = pendingTarget; }, 260);
          return;
        }
        busy = false; submitBtn.disabled = false; submitBtn.textContent = '登录并验证';
        passInp.value = '';
        var safe = logged.replace(/[<>&"]/g, '');
        descEl.innerHTML = '<b style="color:#b23a2e">已拦截返回</b>：当前账号 <b>' + safe + '</b> 不在主站访问授权名单中，不能返回 gahaga.eu.cc。<br>请换用管理员账号 rogxigao@gmail.com，或管理员已在后台加入「主站访问」名单的邮箱重新登录；课程内容仍可正常使用。';
        setMsg('已阻止跳转，你仍停留在课程精读页面。');
      });
    }).catch(function () {
      busy = false; submitBtn.disabled = false; submitBtn.textContent = '登录并验证';
      setMsg('网络不通，请稍后再试');
    });
  }

  function onActivate(e) {
    if (e.defaultPrevented) return;
    if (e.type === 'click' && e.button !== 0) return;
    if (e.type === 'auxclick' && e.button !== 1) return;
    var t = e.target;
    var a = t && t.closest ? t.closest('a[href]') : null;
    if (!isGuarded(a)) return;
    e.preventDefault();
    e.stopPropagation();
    open(a.href);
  }

  document.addEventListener('click', onActivate, true);
  document.addEventListener('auxclick', onActivate, true);

  // 暴露给调试/测试：window.__ghBackGuard.check() 返回是否处于守卫态
  window.__ghBackGuard = { open: open, close: close, isGuarded: isGuarded };
})();
