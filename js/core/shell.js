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
      }, (m.icon ? m.icon + ' ' : '') + UA.t(m.navKey || m.titleKey));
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
    // Static header and footer text follow the language too.
    var bn = document.querySelector('.brand-name'); if (bn) bn.textContent = UA.t('appName');
    var fn = document.querySelector('.footer-note'); if (fn) fn.textContent = UA.t('disclaimer');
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
  function mirrorText(c) {
    if (c.tagName === 'SELECT') return c.selectedIndex >= 0 ? c.options[c.selectedIndex].text : '';
    return c.value || '';
  }
  function mirrorOne(c) {
    if (!c || !c.matches || !c.matches('td input, td select, td textarea')) return;
    var m = c.nextSibling && c.nextSibling.classList && c.nextSibling.classList.contains('print-mirror') ? c.nextSibling : null;
    if (!m) { m = document.createElement('span'); m.className = 'print-mirror'; c.parentNode.insertBefore(m, c.nextSibling); }
    var t = mirrorText(c);
    if (m.textContent !== t) m.textContent = t;
  }
  function syncMirrors(root) {
    Array.prototype.forEach.call(root.querySelectorAll('td input, td select, td textarea'), mirrorOne);
  }

  function runSelfTest() {
    var report = $('#selftest-report');
    var lines = [];
    var errors = [];
    window.addEventListener('error', function (e) { errors.push(e.message); });
    function exampleIds(m) { return (UA.getExamples(m.id) || []).map(function (x) { return x.id; }); }

    // One pass per module with its current form, then one pass per worked example.
    UA.modules.forEach(function (m) {
      var runs = [''].concat(exampleIds(m));
      var failed = 0, clicked = 0, total = 0;
      runs.forEach(function (exId) {
        var box = UA.h('div');
        var rerender = function () { box.innerHTML = ''; m.mount(box, { lang: UA.lang, rerender: rerender }); };
        try { m.mount(box, { lang: UA.lang, rerender: rerender }); }
        catch (e) { failed++; lines.push('MOUNT-ERROR ' + m.id + ': ' + e.message); return; }
        if (exId) {
          var sel = box.querySelector('select[id$="example"]');
          if (!sel) { lines.push('NOTE ' + m.id + ' ' + exId + ': no example picker found, example loaded by its own button'); }
          errors.length = 0;
          try {
            if (sel) {
              sel.value = exId;
              sel.dispatchEvent(new Event('change', { bubbles: true }));
            }
            // sections that apply an example with a button
            var applyBtn = box.querySelector('[data-example-apply]');
            if (applyBtn) applyBtn.click();
          } catch (e) { failed++; lines.push('EXAMPLE-ERROR ' + m.id + ' ' + exId + ': ' + e.message); }
          if (errors.length) { failed++; lines.push('UNCAUGHT ' + m.id + ' ' + exId + ': ' + errors.join(' | ')); }
        }
        // Click every control once, re-reading the live page after each click so controls that appear after a
        // calculation or a re-render are reached too. Controls are tracked by label, so a re-rendered button is not
        // clicked twice. data-selftest-skip (print, file pickers, external links) is left out.
        var seenKeys = {};
        for (var guard = 0; guard < 400; guard++) {
          var next = null;
          var live = box.querySelectorAll('button, a[href]');
          for (var i = 0; i < live.length; i++) {
            var key = live[i].tagName + '|' + live[i].textContent.trim() + '|' + (live[i].getAttribute('href') || '') + '|' + (live[i].getAttribute('data-tool') || '');
            if (!seenKeys[key]) { seenKeys[key] = true; next = live[i]; break; }
          }
          if (!next) break;
          total++;
          if (next.hasAttribute('data-selftest-skip') || next.disabled) continue;
          // an example-apply button would reset the example under test
          if (exId && next.hasAttribute('data-example-apply')) continue;
          errors.length = 0;
          try { next.click(); clicked++; } catch (e) { failed++; lines.push('CLICK-ERROR ' + m.id + (exId ? ' ' + exId : '') + ': ' + e.message); }
          if (errors.length) { failed++; lines.push('UNCAUGHT ' + m.id + (exId ? ' ' + exId : '') + ': ' + errors.join(' | ')); }
        }
        var text = box.textContent;
        var raw = (text.match(/\b(?:home|cad|psychro|coldroom|refrig|hvac|electrical|bms|qual|takeoff|viz)\.[a-z][\w.]*[a-zA-Z]\b/g) || [])
          .filter(function (k) { return !/\.(js|json|csv|html|pdf|svg)$/.test(k); });
        if (raw.length) { failed++; lines.push('RAW-KEY ' + m.id + (exId ? ' ' + exId : '') + ': ' + raw.slice(0, 5).join(', ')); }
        // v1.6: every calculation section must show its drawing (the drawing workspace is its own picture)
        if (m.id !== 'cad' && !box.querySelector('.viz-panel svg')) { failed++; lines.push('NO-DRAWING ' + m.id + (exId ? ' ' + exId : '')); }
        if (/\bNaN\b|\bundefined\b|Infinity/.test(text)) { failed++; lines.push('BAD-VALUE ' + m.id + (exId ? ' ' + exId : '') + ': NaN/undefined/Infinity shown'); }
      });
      lines.push((failed ? 'FAIL ' : 'OK   ') + m.id + ' runs=' + runs.length + ' controls=' + total + ' clicked=' + clicked + ' failures=' + failed);
    });
    report.textContent = 'SELFTEST ' + (lines.some(function (l) { return /^(FAIL|MOUNT|CLICK|UNCAUGHT|RAW-KEY|BAD-VALUE|EXAMPLE|NO-DRAWING)/.test(l); }) ? 'FAILED' : 'PASSED') + '\n' + lines.join('\n');
  }

  function init() {
    // ?lang=en or ?lang=ar picks the language from the link (and remembers it).
    var lm = /[?&]lang=(en|ar)\b/.exec(location.search);
    if (lm) { UA.lang = lm[1]; UA.storage.set('lang', lm[1]); }
    document.documentElement.lang = UA.lang;
    document.documentElement.dir = UA.lang === 'ar' ? 'rtl' : 'ltr';
    bindLangToggle();
    window.addEventListener('hashchange', render);
    // Print mirrors: form controls inside table cells cannot wrap on paper, so each one gets a text twin
    // (span.print-mirror) that print CSS shows instead. Kept live by input/change events and a DOM observer,
    // so it also works for print-to-PDF without a beforeprint event. Empty dates print blank.
    var app = $('#app');
    var mirrorQueued = false;
    function queueMirrors() {
      if (mirrorQueued) return;
      mirrorQueued = true;
      setTimeout(function () { mirrorQueued = false; syncMirrors(app); }, 0);
    }
    // Canvas redraws (drawing section SVG) are ignored, so the observer costs nothing while drawing.
    if (window.MutationObserver) new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var t = list[i].target;
        if (!(t && (t.namespaceURI === 'http://www.w3.org/2000/svg' || (t.closest && t.closest('svg'))))) { queueMirrors(); return; }
      }
    }).observe(app, { childList: true, subtree: true });
    document.addEventListener('input', function (e) { mirrorOne(e.target); }, true);
    document.addEventListener('change', function (e) { mirrorOne(e.target); }, true);
    window.addEventListener('beforeprint', function () { syncMirrors(app); });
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
