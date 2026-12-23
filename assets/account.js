/* 全站账号入口（非进度同步页面用）：右上角「登录 / 注册」+ 弹层
 * 接口：/api/auth?action=send|register|login|reset|logout|me
 * 带进度同步的课程页（cs/discrete/math/mcm）由 sync-client.js 接管，不加载本文件。
 */
(function () {
  'use strict';
  if (window.__ghAccountLoaded) return;
  window.__ghAccountLoaded = true;

  var state = { email: '', mode: 'login', busy: false, codeLeft: 0, codeTimer: 0 };

  function el(id) { return document.getElementById(id); }
  function api(action, body) {
    var opt = { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } };
    if (body) opt.body = JSON.stringify(body);
    return fetch('/api/auth?action=' + action, opt).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        return { ok: res.ok, status: res.status, j: j || {} };
      });
    });
  }

  // ---------- DOM ----------
  var root = document.createElement('div');
  root.id = 'gh-account-root';
  root.innerHTML = [
    '<div class="gh-acc-mask" id="gh-acc-mask" hidden></div>',
    '<div class="gh-acc-pop" id="gh-acc-pop" role="dialog" aria-modal="true" aria-label="登录或注册" hidden>',
    '  <button type="button" class="gh-acc-close" id="gh-acc-close" aria-label="关闭">✕</button>',
    '  <div class="guest-only">',
    '    <h4 id="gh-acc-title">邮箱登录</h4>',
    '    <p class="gh-sub" id="gh-acc-sub">用邮箱注册 / 登录：注册需邮箱验证码，登录后可使用 AI 小助手；两站（gahaga.eu.cc 与 gahagahaga.eu.cc）账号互通，但需各登一次。</p>',
    '    <input id="gh-acc-email" type="email" placeholder="邮箱" autocomplete="username" inputmode="email" spellcheck="false">',
    '    <input id="gh-acc-pass" type="password" placeholder="密码（至少 8 位）" autocomplete="current-password">',
    '    <div class="gh-acc-row" id="gh-acc-code-row" hidden>',
    '      <input id="gh-acc-code" type="text" inputmode="numeric" maxlength="6" placeholder="6 位邮箱验证码" autocomplete="one-time-code">',
    '      <button type="button" id="gh-acc-send">获取验证码</button>',
    '    </div>',
    '    <button type="button" class="gh-pri" id="gh-acc-primary">登录</button>',
    '    <div class="gh-acc-links">',
    '      <button type="button" id="gh-acc-switch">没有账号？注册</button>',
    '      <button type="button" id="gh-acc-forgot" hidden>忘记密码？</button>',
    '    </div>',
    '    <p class="gh-acc-msg" id="gh-acc-msg"></p>',
    '  </div>',
    '  <div class="user-only">',
    '    <h4>我的账号</h4>',
    '    <p class="gh-acc-email" id="gh-acc-email-view"></p>',
    '    <button type="button" class="gh-blk" id="gh-acc-logout">退出登录</button>',
    '    <p class="gh-sub" style="margin-top:10px">退出后，刷题与阅读记录仍保存在这台设备的浏览器里。</p>',
    '  </div>',
    '</div>'
  ].join('\n');
  document.body.appendChild(root);

  // 页面没有预留 [data-account-slot] 时，左下角浮一个账号入口（home 站各页用）
  if (!document.querySelector('[data-account-slot]')) {
    var autoSlot = document.createElement('span');
    autoSlot.className = 'gh-account-slot gh-acc-float';
    autoSlot.setAttribute('data-account-slot', '');
    document.body.appendChild(autoSlot);
  }

  var mask = el('gh-acc-mask'), pop = el('gh-acc-pop'), msg = el('gh-acc-msg');
  function setMsg(t, ok) {
    msg.textContent = t || '';
    msg.className = 'gh-acc-msg' + (ok ? ' ok' : '');
  }
  function paintButtons() {
    var slots = document.querySelectorAll('[data-account-slot]');
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var btn = slot.querySelector('.gh-acc-btn');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gh-acc-btn';
        btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); open(); });
        slot.appendChild(btn);
      }
      if (state.email) {
        btn.textContent = state.email.length > 20 ? state.email.slice(0, 18) + '…' : state.email;
        btn.title = state.email + ' · 点击查看账号';
        btn.classList.add('is-user');
      } else {
        btn.textContent = '登录 / 注册';
        btn.title = '登录或注册邮箱账号';
        btn.classList.remove('is-user');
      }
    }
  }
  function resetCodeCountdown() {
    clearInterval(state.codeTimer);
    state.codeLeft = 0;
    var send = el('gh-acc-send');
    if (send) { send.textContent = '获取验证码'; send.disabled = false; }
  }
  function startCodeCountdown() {
    clearInterval(state.codeTimer);
    state.codeLeft = 60;
    var send = el('gh-acc-send');
    send.disabled = true;
    send.textContent = state.codeLeft + 's 后重发';
    state.codeTimer = setInterval(function () {
      state.codeLeft--;
      if (state.codeLeft <= 0) { resetCodeCountdown(); return; }
      send.textContent = state.codeLeft + 's 后重发';
    }, 1000);
  }
  function applyMode() {
    var isLogin = state.mode === 'login';
    var isReset = state.mode === 'reset';
    el('gh-acc-switch').textContent = isLogin ? '没有账号？注册' : '已有账号？去登录';
    el('gh-acc-forgot').hidden = !isLogin;
    el('gh-acc-primary').textContent = isLogin ? '登录' : (isReset ? '重设密码并登录' : '注册并登录');
    el('gh-acc-title').textContent = isLogin ? '邮箱登录' : (isReset ? '重设密码' : '注册新账号');
    el('gh-acc-sub').textContent = isLogin
      ? '用邮箱注册 / 登录：注册需邮箱验证码，登录后可使用 AI 小助手；两站账号互通，但需各登一次。'
      : (isReset
        ? '输入已注册邮箱，获取验证码后设置新密码，重设成功即登录。'
        : '填写邮箱与密码（至少 8 位），先获取邮箱验证码再完成注册；注册成功即登录。');
    el('gh-acc-pass').setAttribute('autocomplete', isLogin ? 'current-password' : 'new-password');
    el('gh-acc-pass').placeholder = isLogin ? '密码（至少 8 位）' : '设置密码（至少 8 位）';
    el('gh-acc-code-row').hidden = isLogin;
    el('gh-acc-code').value = '';
    resetCodeCountdown();
    pop.setAttribute('data-view', state.email ? 'user' : 'guest');
  }
  function open() {
    pop.hidden = false;
    mask.hidden = false;
    document.body.classList.add('gh-acc-open');
    el('gh-acc-email-view').textContent = state.email || '';
    setMsg('');
    applyMode();
    if (!state.email) {
      var inp = el('gh-acc-email');
      if (inp && window.innerWidth > 560) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 30);
    }
  }
  function close() {
    pop.hidden = true;
    mask.hidden = true;
    document.body.classList.remove('gh-acc-open');
    resetCodeCountdown();
  }
  function afterLogin(email) {
    state.email = email || '';
    state.mode = 'login';
    setMsg('登录成功', true);
    paintButtons();
    applyMode();
    close();
    try { window.dispatchEvent(new CustomEvent('gh-account-change', { detail: { email: state.email } })); } catch (e) {}
  }
  function getValidEmail() {
    var email = el('gh-acc-email').value.trim().toLowerCase();
    if (!email) { setMsg('先填邮箱'); return ''; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setMsg('邮箱格式不对'); return ''; }
    return email;
  }

  el('gh-acc-close').addEventListener('click', close);
  mask.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) close(); });

  el('gh-acc-switch').addEventListener('click', function () {
    state.mode = state.mode === 'login' ? 'register' : 'login';
    setMsg(''); applyMode();
  });
  el('gh-acc-forgot').addEventListener('click', function () {
    state.mode = 'reset';
    setMsg(''); applyMode();
    try { el('gh-acc-email').focus(); } catch (e) {}
  });
  el('gh-acc-send').addEventListener('click', function () {
    if (state.codeLeft > 0) return;
    var email = getValidEmail();
    if (!email) return;
    var btn = this; btn.disabled = true; btn.textContent = '发送中…';
    setMsg('', true);
    api('send', { email: email, purpose: state.mode === 'reset' ? 'reset' : 'register' }).then(function (r) {
      if (r.ok) { startCodeCountdown(); setMsg(r.j.message || '验证码已发送，10 分钟内有效（含垃圾邮件）', true); try { el('gh-acc-code').focus(); } catch (e) {} }
      else { btn.disabled = false; btn.textContent = '获取验证码'; setMsg(r.j.error || ('发送失败（' + r.status + '）')); }
    }).catch(function () { btn.disabled = false; btn.textContent = '获取验证码'; setMsg('网络不通，稍后再试'); });
  });
  el('gh-acc-primary').addEventListener('click', function () {
    var email = getValidEmail();
    if (!email) return;
    var pass = el('gh-acc-pass').value;
    if (!pass) { setMsg('先填密码'); return; }
    if (state.mode === 'login') {
      if (state.busy) return;
      state.busy = true; this.disabled = true; setMsg('请稍候…', true);
      return api('login', { email: email, password: pass }).then(function (r) {
        state.busy = false; el('gh-acc-primary').disabled = false;
        if (r.ok) afterLogin(r.j.email || email);
        else setMsg(r.j.error || ('操作失败（' + r.status + '）'));
      }).catch(function () { state.busy = false; el('gh-acc-primary').disabled = false; setMsg('网络不通，稍后再试'); });
    }
    if (pass.length < 8) { setMsg('密码至少 8 位'); return; }
    var code = el('gh-acc-code').value.trim();
    if (!/^\d{6}$/.test(code)) { setMsg('请填写 6 位邮箱验证码'); return; }
    if (state.busy) return;
    state.busy = true; this.disabled = true; setMsg('请稍候…', true);
    var act = state.mode === 'reset' ? 'reset' : 'register';
    api(act, { email: email, code: code, password: pass }).then(function (r) {
      state.busy = false; el('gh-acc-primary').disabled = false;
      if (r.ok) afterLogin(r.j.email || email);
      else setMsg(r.j.error || ('操作失败（' + r.status + '）'));
    }).catch(function () { state.busy = false; el('gh-acc-primary').disabled = false; setMsg('网络不通，稍后再试'); });
  });
  el('gh-acc-logout').addEventListener('click', function () {
    var btn = this; btn.disabled = true;
    api('logout', {}).then(function () {
      btn.disabled = false;
      state.email = '';
      paintButtons(); applyMode(); close();
      try { window.dispatchEvent(new CustomEvent('gh-account-change', { detail: { email: '' } })); } catch (e) {}
    }).catch(function () { btn.disabled = false; setMsg('退出失败，稍后再试'); });
  });

  // 回车提交
  root.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var t = e.target;
    if (!t || t.tagName !== 'INPUT') return;
    if (t.id === 'gh-acc-pass' || t.id === 'gh-acc-email' || t.id === 'gh-acc-code') {
      e.preventDefault();
      if (t.id === 'gh-acc-code' && state.codeLeft <= 0) el('gh-acc-send').click();
      else el('gh-acc-primary').click();
    }
  });

  paintButtons();

  // 查询当前登录态
  fetch('/api/auth?action=me', { credentials: 'same-origin' }).then(function (r) {
    return r.ok ? r.json() : null;
  }).then(function (j) {
    if (j && j.ok && j.email) { state.email = j.email; paintButtons(); }
  }).catch(function () {});
})();
