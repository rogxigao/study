/* 全站账号入口（非进度同步页面用）：右上角「登录 / 注册」+ 弹层
 * 接口：/api/auth?action=send|register|login|reset|logout|me
 * 带进度同步的课程页（cs/discrete/math/mcm）由 sync-client.js 接管，不加载本文件。
 */
(function () {
  'use strict';
  if (window.__ghAccountLoaded) return;
  window.__ghAccountLoaded = true;

  var state = { email: '', mode: 'login', busy: false };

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
    '    <p class="gh-sub">用邮箱登录 / 注册课程精读账号；两站（gahaga.eu.cc 与 gahagahaga.eu.cc）账号互通，但需各登一次。</p>',
    '    <input id="gh-acc-email" type="email" placeholder="邮箱" autocomplete="username" inputmode="email" spellcheck="false">',
    '    <input id="gh-acc-pass" type="password" placeholder="密码（至少 8 位）" autocomplete="current-password">',
    '    <div class="gh-acc-row" id="gh-acc-code-row" hidden>',
    '      <input id="gh-acc-code" type="text" inputmode="numeric" maxlength="6" placeholder="6 位验证码" autocomplete="one-time-code">',
    '      <button type="button" id="gh-acc-send">发送验证码</button>',
    '    </div>',
    '    <button type="button" class="gh-pri" id="gh-acc-primary">登录</button>',
    '    <div class="gh-acc-links"><button type="button" id="gh-acc-switch">没有账号？注册</button><button type="button" id="gh-acc-forgot">忘记密码</button></div>',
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
  function applyMode() {
    var isLogin = state.mode === 'login';
    el('gh-acc-code-row').hidden = isLogin;
    el('gh-acc-send').hidden = isLogin;
    el('gh-acc-forgot').hidden = !isLogin;
    el('gh-acc-switch').textContent = isLogin ? '没有账号？注册' : '已有账号？去登录';
    el('gh-acc-primary').textContent = isLogin ? '登录' : (state.mode === 'register' ? '验证并注册' : '重设密码并登录');
    el('gh-acc-title').textContent = isLogin ? '邮箱登录' : (state.mode === 'register' ? '注册新账号' : '重设密码');
    el('gh-acc-pass').setAttribute('autocomplete', isLogin ? 'current-password' : 'new-password');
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
  }
  function afterLogin(email) {
    state.email = email || '';
    setMsg('登录成功', true);
    paintButtons();
    applyMode();
    close();
    try { window.dispatchEvent(new CustomEvent('gh-account-change', { detail: { email: state.email } })); } catch (e) {}
  }

  el('gh-acc-close').addEventListener('click', close);
  mask.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) close(); });

  el('gh-acc-switch').addEventListener('click', function () {
    state.mode = state.mode === 'login' ? 'register' : 'login';
    setMsg(''); applyMode();
  });
  el('gh-acc-forgot').addEventListener('click', function () {
    state.mode = 'reset'; setMsg(''); applyMode();
  });
  el('gh-acc-send').addEventListener('click', function () {
    var email = el('gh-acc-email').value.trim().toLowerCase();
    if (!email) { setMsg('先填邮箱'); return; }
    if (state.busy) return;
    state.busy = true; this.disabled = true; setMsg('发送中…', true);
    api('send', { email: email, purpose: state.mode === 'reset' ? 'reset' : 'register' }).then(function (r) {
      state.busy = false; el('gh-acc-send').disabled = false;
      if (r.ok) setMsg(r.j.message || '验证码已发送，10 分钟内有效', true);
      else setMsg(r.j.error || ('发送失败（' + r.status + '）'));
    }).catch(function () { state.busy = false; el('gh-acc-send').disabled = false; setMsg('网络不通，稍后再试'); });
  });
  el('gh-acc-primary').addEventListener('click', function () {
    var email = el('gh-acc-email').value.trim().toLowerCase();
    var pass = el('gh-acc-pass').value;
    var code = el('gh-acc-code').value.trim();
    if (!email) { setMsg('先填邮箱'); return; }
    if (!pass) { setMsg('先填密码'); return; }
    if (state.mode !== 'login' && !code) { setMsg('先点「发送验证码」并填入邮箱里的 6 位码'); return; }
    if (state.busy) return;
    state.busy = true; this.disabled = true; setMsg('请稍候…', true);
    var act = state.mode === 'login' ? 'login' : state.mode;
    var body = { email: email, password: pass };
    if (state.mode !== 'login') body.code = code;
    api(act, body).then(function (r) {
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
    if (t.id === 'gh-acc-code') { e.preventDefault(); el('gh-acc-primary').click(); }
    else if (t.id === 'gh-acc-pass') { e.preventDefault(); el('gh-acc-primary').click(); }
  });

  paintButtons();

  // 查询当前登录态
  fetch('/api/auth?action=me', { credentials: 'same-origin' }).then(function (r) {
    return r.ok ? r.json() : null;
  }).then(function (j) {
    if (j && j.ok && j.email) { state.email = j.email; paintButtons(); }
  }).catch(function () {});
})();
