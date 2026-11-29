/* Utilities App - core runtime.
 * Classic script (no ES modules) so the app opens from file:// on a phone or PC.
 * Global namespace: window.UA. Contract: docs/CONTRACT.md
 */
(function () {
  'use strict';
  var UA = (window.UA = window.UA || {});

  UA.version = '0.1.0';
  UA.calc = UA.calc || {};   // pure engine functions, see docs/CONTRACT.md
  UA.cad = UA.cad || {};     // drawing model + symbols
  UA.pdf = UA.pdf || {};     // vector PDF writer
  UA.examples = UA.examples || {}; // moduleId -> [{id, name, data}]

  /* ---------- module registry ---------- */
  UA.modules = [];
  // order 0 is valid (Home), so only a missing order sorts last.
  function orderOf(m) { return typeof m.order === 'number' && isFinite(m.order) ? m.order : 99; }
  UA.registerModule = function (m) {
    if (!m || !m.id || typeof m.mount !== 'function') {
      throw new Error('registerModule: id and mount() are required');
    }
    UA.modules = UA.modules.filter(function (x) { return x.id !== m.id; }).concat([m]);
    UA.modules.sort(function (a, b) { return orderOf(a) - orderOf(b); });
  };

  /* ---------- storage (localStorage, safe on file:// and in private mode) ---------- */
  UA.storage = {
    get: function (key, def) {
      try {
        var raw = window.localStorage.getItem('ua.' + key);
        return raw === null ? def : JSON.parse(raw);
      } catch (e) { return def; }
    },
    set: function (key, val) {
      try { window.localStorage.setItem('ua.' + key, JSON.stringify(val)); return true; }
      catch (e) { return false; }
    }
  };

  /* ---------- i18n (Arabic default, RTL; English available) ---------- */
  var dict = { ar: {}, en: {} };
  UA.lang = UA.storage.get('lang', 'ar') === 'en' ? 'en' : 'ar';

  UA.addStrings = function (lang, obj) {
    Object.keys(obj).forEach(function (k) { dict[lang][k] = obj[k]; });
  };
  UA._dictKeys = function (lang) { return Object.keys(dict[lang] || {}); };   // used by the parity test
  UA.t = function (key, vars) {
    var s = dict[UA.lang][key];
    if (s === undefined) s = dict.en[key];
    if (s === undefined) s = key;
    if (vars) {
      Object.keys(vars).forEach(function (v) {
        s = s.split('{' + v + '}').join(String(vars[v]));
      });
    }
    return s;
  };
  UA.setLang = function (lang) {
    UA.lang = lang === 'en' ? 'en' : 'ar';
    UA.storage.set('lang', UA.lang);
    document.documentElement.lang = UA.lang;
    document.documentElement.dir = UA.lang === 'ar' ? 'rtl' : 'ltr';
    window.dispatchEvent(new CustomEvent('ua:lang', { detail: UA.lang }));
  };

  /* ---------- numbers ---------- */
  // Arabic-Indic and Persian digits typed by the user are converted to Latin digits.
  UA.num = function (v) {
    if (typeof v === 'number') return v;
    if (v === null || v === undefined) return NaN;
    var s = String(v).trim()
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/,/g, '.')
      .replace(/٫/g, '.');
    if (s === '') return NaN;
    // "1,000" or "12,345.6" is ambiguous (thousands separator or decimal comma). Reject it, so the
    // field shows its invalid-number message instead of being read 1000x too small (review defect 1).
    if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(String(v).trim())) return NaN;
    return Number(s);
  };
  // Engineering display: Latin digits, fixed decimals, dash for missing values.
  // No thousands separator, so a displayed result can be typed or pasted back into a field (UA.num rejects "1,000").
  UA.fmt = function (n, digits) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    var d = digits === undefined ? 2 : digits;
    return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });
  };
  // One unit notation on screen: m2 -> m², m3 -> m³, degC -> °C, kg/m3 -> kg/m³.
  UA.unit = function (u) {
    if (!u) return '';
    return String(u).replace(/degC/g, '°C').replace(/m2(?![\d²])/g, 'm²').replace(/m3(?![\d³])/g, 'm³');
  };

  /* ---------- DOM helper ---------- */
  // UA.h('div', {class:'card', onclick: fn, 'data-x': 1}, child, [children], 'text')
  UA.h = function (tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.indexOf('on') === 0 && typeof v === 'function') {
        el.addEventListener(k.slice(2), v);
      } else if (k === 'class') {
        el.className = v;
      } else if (k === 'html') {
        el.innerHTML = v; // only used with trusted strings
      } else if (v === true) {
        el.setAttribute(k, '');
      } else {
        el.setAttribute(k, String(v));
      }
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  };
  function append(parent, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(parent, c); }); return; }
    if (child instanceof Node) { parent.appendChild(child); return; }
    parent.appendChild(document.createTextNode(String(child)));
  }

  /* ---------- UI building blocks (shared classes live in css/app.css) ---------- */
  // Number input. opts: {id, label, value, unit, min, max, step, help, onChange}
  UA.field = function (opts) {
    var id = opts.id || ('f' + Math.random().toString(36).slice(2, 8));
    var input = UA.h('input', {
      // opts.text: free text (names, tags), so phones show a text keyboard, not a numeric pad.
      id: id, type: 'text', inputmode: opts.text ? 'text' : 'decimal', class: 'input',
      value: opts.value === undefined || opts.value === null ? '' : String(opts.value),
      'data-min': opts.min, 'data-max': opts.max,
      oninput: function (e) {
        var n = opts.text ? NaN : UA.num(e.target.value);
        if (opts.onChange) opts.onChange(n, e.target.value);
      }
    });
    return UA.h('label', { class: 'field', for: id },
      UA.h('span', { class: 'field-label' }, opts.label),
      UA.h('span', { class: 'field-row' }, input, opts.unit ? UA.h('span', { class: 'unit' }, UA.unit(opts.unit)) : null),
      opts.help ? UA.h('span', { class: 'field-help' }, opts.help) : null
    );
  };

  // Select. opts: {id, label, options:[{value,label}], value, onChange(value)}
  UA.select = function (opts) {
    var id = opts.id || ('s' + Math.random().toString(36).slice(2, 8));
    var sel = UA.h('select', {
      id: id, class: 'input',
      onchange: function (e) { if (opts.onChange) opts.onChange(e.target.value); }
    }, opts.options.map(function (o) {
      // A label that starts with a number ("100 mm") is isolated left-to-right so RTL does not flip it.
      var lbl = /^[\d.+\-−]/.test(String(o.label)) ? '\u2066' + o.label + '\u2069' : o.label;
      return UA.h('option', { value: o.value, selected: String(o.value) === String(opts.value) }, lbl);
    }));
    return UA.h('label', { class: 'field', for: id },
      UA.h('span', { class: 'field-label' }, opts.label), sel,
      opts.help ? UA.h('span', { class: 'field-help' }, opts.help) : null);
  };

  // variant: 'primary' | 'ghost' | 'danger'
  UA.button = function (label, onClick, variant) {
    return UA.h('button', { type: 'button', class: 'btn ' + (variant ? 'btn-' + variant : ''), onclick: onClick }, label);
  };

  UA.card = function (title) {
    var children = Array.prototype.slice.call(arguments, 1);
    return UA.h('section', { class: 'card' },
      title ? UA.h('h2', { class: 'card-title' }, title) : null, children);
  };

  // rows: [{label, value (number|string), unit, digits, note}]
  UA.resultTable = function (rows) {
    return UA.h('table', { class: 'result-table' },
      UA.h('tbody', null, rows.map(function (r) {
        var val = typeof r.value === 'number' ? UA.fmt(r.value, r.digits === undefined ? 2 : r.digits) : (r.value == null ? '—' : r.value);
        return UA.h('tr', null,
          UA.h('th', { scope: 'row' }, r.label),
          UA.h('td', { class: 'mono' }, val),
          UA.h('td', { class: 'unit' }, UA.unit(r.unit)),
          UA.h('td', { class: 'note' }, r.note || ''));
      })));
  };

  // steps: [{label, formula, value, unit, digits}] - shows the calculation trail
  UA.stepsBlock = function (steps) {
    return UA.h('ol', { class: 'steps' }, steps.map(function (s) {
      var val = typeof s.value === 'number' ? UA.fmt(s.value, s.digits === undefined ? 3 : s.digits) : (s.value == null ? '' : s.value);
      return UA.h('li', null,
        UA.h('div', { class: 'step-label' }, s.label),
        s.formula ? UA.h('code', { class: 'formula' }, s.formula) : null,
        val !== '' ? UA.h('span', { class: 'mono step-value' }, val + (s.unit ? ' ' + UA.unit(s.unit) : '')) : null);
    }));
  };

  // list of strings (already translated). kind: 'warn' | 'info' | 'error'
  UA.warnings = function (list, kind) {
    if (!list || !list.length) return null;
    return UA.h('ul', { class: 'alerts alerts-' + (kind || 'warn'), role: 'alert' },
      list.map(function (w) { return UA.h('li', null, w); }));
  };

  UA.toast = function (msg) {
    var t = UA.h('div', { class: 'toast', role: 'status' }, msg);
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('toast-out'); }, 2200);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  };

  // Triggers a file download (works on iOS Safari 13+ and desktop).
  UA.download = function (filename, data, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = UA.h('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  };

  /* ---------- examples ---------- */
  // Register a worked example for a module. data must be plain JSON-like (no fetch: works on file://).
  UA.registerExample = function (moduleId, example) {
    UA.examples[moduleId] = (UA.examples[moduleId] || []).filter(function (e) { return e.id !== example.id; });
    UA.examples[moduleId].push(example);
  };
  UA.getExamples = function (moduleId) { return UA.examples[moduleId] || []; };
})();
