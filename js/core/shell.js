/* App shell: navigation, hash routing, language switch, ?selftest=1 smoke mode. */
(function () {
  'use strict';
  var UA = window.UA;

  function $(sel) { return document.querySelector(sel); }

  function currentId() {
    var id = (location.hash || '').replace(/^#\/?/, '');
    if (UA.modules.some(function (m) { return m.id === id; })) return id;
    return UA.modules.length ? UA.modules[0].id : '';
  }

  function renderNav() {
    var nav = $('#nav');
    nav.innerHTML = '';
    var active = currentId();
    UA.modules.forEach(function (m) {
      var a = UA.h('a', {
        href: '#' + m.id, class: 'nav-link' + (m.id === active ? ' is-active' : ''),
        'aria-current': m.id === active ? 'page' : null
      }, (m.icon ? m.icon + ' ' : '') + UA.t(m.titleKey));
      nav.appendChild(a);
    });
  }

  function render() {
    var id = currentId();
    var mod = UA.modules.filter(function (m) { return m.id === id; })[0];
    var app = $('#app');
    app.innerHTML = '';
    renderNav();
    document.title = (mod ? UA.t(mod.titleKey) + ' — ' : '') + UA.t('appName');
    if (!mod) { app.appendChild(UA.h('p', null, UA.t('noModules'))); return; }
    try {
      mod.mount(app, { lang: UA.lang, rerender: render });
    } catch (err) {
      app.appendChild(UA.warnings([UA.t('moduleError', { id: mod.id }) + ' ' + err.message], 'error'));
      console.error(err);
    }
  }

  function bindLangToggle() {
    var btn = $('#lang-toggle');
    btn.textContent = UA.lang === 'ar' ? 'English' : 'العربية';
    btn.onclick = function () {
      UA.setLang(UA.lang === 'ar' ? 'en' : 'ar');
      btn.textContent = UA.lang === 'ar' ? 'English' : 'العربية';
      render();
    };
  }

  // Smoke test: mounts each module and clicks every button/link (except data-selftest-skip).
  // Errors are written into #selftest-report, readable with `chrome --dump-dom`.
  function runSelfTest() {
    var report = $('#selftest-report');
    var lines = [];
    var errors = [];
    window.addEventListener('error', function (e) { errors.push(e.message); });
    UA.modules.forEach(function (m) {
      var box = UA.h('div');
      var failed = 0, clicked = 0;
      try { m.mount(box, { lang: UA.lang, rerender: function () {} }); }
      catch (e) { lines.push('MOUNT-ERROR ' + m.id + ': ' + e.message); return; }
      var controls = box.querySelectorAll('button, a[href]');
      Array.prototype.forEach.call(controls, function (c) {
        if (c.hasAttribute('data-selftest-skip') || c.disabled) return;
        errors.length = 0;
        try { c.click(); clicked++; } catch (e) { failed++; lines.push('CLICK-ERROR ' + m.id + ': ' + e.message); }
        if (errors.length) { failed++; lines.push('UNCAUGHT ' + m.id + ': ' + errors.join(' | ')); }
      });
      lines.push((failed ? 'FAIL ' : 'OK   ') + m.id + ' controls=' + controls.length + ' clicked=' + clicked + ' failures=' + failed);
    });
    report.textContent = 'SELFTEST ' + (lines.some(function (l) { return /^(FAIL|MOUNT|CLICK|UNCAUGHT)/.test(l); }) ? 'FAILED' : 'PASSED') + '\n' + lines.join('\n');
  }

  function init() {
    document.documentElement.lang = UA.lang;
    document.documentElement.dir = UA.lang === 'ar' ? 'rtl' : 'ltr';
    bindLangToggle();
    window.addEventListener('hashchange', render);
    window.addEventListener('ua:lang', function () {
      document.documentElement.dir = UA.lang === 'ar' ? 'rtl' : 'ltr';
    });
    if (!location.hash) location.hash = '#' + (UA.modules[0] ? UA.modules[0].id : '');
    render();
    if (/[?&]selftest=1/.test(location.search)) runSelfTest();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
