/* 全站白天 / 夜间主题切换按钮（home 站共用）
 * 用法：页面 <head> 里先用一小段同步脚本按 localStorage['gh-theme']（'light' | 'dark'，缺省跟随系统）
 *      设置 <html data-theme="...">，再在页面底部引入本文件：
 *      <script src="/assets/theme.js?v=20261228a" defer></script>
 * 本文件负责：注入左下角悬浮按钮、响应点击、派发 gh-theme-change 事件、同步按钮文字。
 * 说明：左下角若已有账号悬浮按钮（.gh-acc-float），按钮会自动上移一格。
 */
(function () {
  'use strict';
  if (window.__ghThemeLoaded) return;
  window.__ghThemeLoaded = true;

  var KEY = 'gh-theme';
  var root = document.documentElement;
  var btn = null;

  var ICON_SUN = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.1"/><path d="M12 2.6v2.1M12 19.3v2.1M2.6 12h2.1M19.3 12h2.1M5.35 5.35l1.5 1.5M17.15 17.15l1.5 1.5M18.65 5.35l-1.5 1.5M6.85 17.15l-1.5 1.5"/></svg>';
  var ICON_MOON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.3 14.4A8.5 8.5 0 0 1 9.6 3.7a8.6 8.6 0 1 0 10.7 10.7Z"/></svg>';

  function current() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function sync() {
    if (!btn) return;
    var dark = current() === 'dark';
    btn.innerHTML = (dark ? ICON_SUN : ICON_MOON) + '<span>' + (dark ? '白天' : '夜间') + '</span>';
    btn.title = dark ? '当前夜间模式，点击切到白天' : '当前白天模式，点击切到夜间';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }

  function apply(theme, persist) {
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#141416' : '#faf9f6');
    if (persist) {
      try { localStorage.setItem(KEY, theme); } catch (e) {}
    }
    sync();
  }

  function toggle() {
    var next = current() === 'dark' ? 'light' : 'dark';
    apply(next, true);
    try {
      window.dispatchEvent(new CustomEvent('gh-theme-change', { detail: { theme: next, source: 'theme-button' } }));
    } catch (e) {}
  }

  function injectCss() {
    if (document.getElementById('gh-theme-style')) return;
    var st = document.createElement('style');
    st.id = 'gh-theme-style';
    st.textContent = [
      '.gh-theme-btn{position:fixed;left:max(14px,env(safe-area-inset-left));bottom:calc(16px + env(safe-area-inset-bottom));z-index:10030;',
      'display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px 0 10px;border-radius:999px;cursor:pointer;',
      'border:1px solid var(--line,var(--gh-line,#E6E1D6));background:var(--surface,var(--card,var(--panel,var(--paper,#FFFFFF))));color:var(--ink-2,var(--ink2,var(--sub,var(--muted,var(--ink,#4B4D52)))));',
      'font:600 12.5px/1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
      'box-shadow:0 8px 22px -14px rgba(0,0,0,.45);-webkit-tap-highlight-color:transparent;transition:border-color .18s,color .18s,background .18s,transform .18s}',
      '.gh-theme-btn:hover{border-color:var(--accent,#0F6E66);color:var(--accent,#0F6E66);background:var(--accent-soft,var(--soft,#E2F0ED));transform:translateY(-1px)}',
      '.gh-theme-btn:active{transform:translateY(0)}',
      '.gh-theme-btn svg{display:block;flex:none}',
      'body:has(.gh-acc-float) .gh-theme-btn{bottom:calc(58px + env(safe-area-inset-bottom))}',
      '@media (max-width:560px){.gh-theme-btn{height:32px;padding:0 11px 0 9px;font-size:12px}}',
      '@media print{.gh-theme-btn{display:none!important}}'
    ].join('');
    (document.head || document.documentElement).appendChild(st);
  }

  function build() {
    if (btn) return;
    injectCss();
    btn = document.getElementById('gh-theme-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'gh-theme-btn';
      btn.type = 'button';
      btn.className = 'gh-theme-btn';
      (document.body || document.documentElement).appendChild(btn);
    }
    btn.addEventListener('click', toggle);
    sync();
  }

  /* 跟随系统：仅当用户从未手动选择过（localStorage 没值）时生效 */
  try {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onChange = function (e) {
      var saved = '';
      try { saved = localStorage.getItem(KEY) || ''; } catch (err) {}
      if (saved === 'light' || saved === 'dark') return;
      apply(e.matches ? 'dark' : 'light', false);
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch (e) {}

  /* 页面自带主题控件（课程站等）改了主题时也会派发该事件，用来刷新按钮文字 */
  window.addEventListener('gh-theme-change', function () { sync(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
