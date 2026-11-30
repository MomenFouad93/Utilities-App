/* Utilities App - drawing kit for the section visuals (SVG, no library). Namespace: UA.viz. SPEC 9 [v1.6].
 * A dark engineering display panel with tabs and tools, result cards, load bars, label tags, a 3D projector with
 * drag-to-rotate (mouse and touch), and painter-sorted faces. Each section draws its own pictures with this kit
 * (js/viz/<section>.js); the pictures read the same result object as the tables.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var NS = 'http://www.w3.org/2000/svg';
  var V = UA.viz = UA.viz || {};

  V.C = {   // palette of the display
    bg: '#0a1626', grid: '#12243a', grid2: '#183150', line: '#cfe3ff', dim: '#7fb3e6', text: '#e6f0ff', mute: '#8ba3c1',
    cold: '#38bdf8', cold2: '#0ea5e9', hot: '#fb923c', hot2: '#ef4444', ok: '#4ade80', warn: '#fbbf24', steel: '#9fb7d3',
    wall: '#b9cde6', wallDark: '#6f8fb5', floor: '#1d4f7a', glass: 'rgba(56,189,248,0.10)', unit: '#d9e2ec'
  };

  function el(tag, attrs, kids) {
    var n = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, String(attrs[k]));
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  V.el = el;
  V.svg = function (w, h, cls) {
    return el('svg', { viewBox: '0 0 ' + w + ' ' + h, class: 'viz-svg ' + (cls || ''), role: 'img', preserveAspectRatio: 'xMidYMid meet' });
  };
  V.clear = function (n) { while (n.firstChild) n.removeChild(n.firstChild); };
  V.num = function (x, d) { return (typeof x === 'number' && isFinite(x)) ? UA.fmt(x, d === undefined ? 1 : d) : '—'; };

  // background grid of the display
  V.grid = function (svg, w, h, step) {
    var g = el('g', { class: 'viz-grid' });
    for (var x = 0; x <= w; x += step) g.appendChild(el('line', { x1: x, y1: 0, x2: x, y2: h, stroke: (x / step) % 5 ? V.C.grid : V.C.grid2, 'stroke-width': 1 }));
    for (var y = 0; y <= h; y += step) g.appendChild(el('line', { x1: 0, y1: y, x2: w, y2: y, stroke: (y / step) % 5 ? V.C.grid : V.C.grid2, 'stroke-width': 1 }));
    svg.appendChild(el('rect', { x: 0, y: 0, width: w, height: h, fill: V.C.bg }));
    svg.appendChild(g);
  };

  // label tag: rounded box with text. tone: 'cold' | 'hot' | 'ok' | 'warn' | undefined (neutral)
  V.tag = function (parent, x, y, text, tone, opts) {
    opts = opts || {};
    var fs = opts.size || 13, pad = 6, w = Math.max(24, String(text).length * fs * 0.6 + pad * 2), h = fs + pad * 1.6;
    var col = tone ? V.C[tone] : V.C.text;
    var ax = opts.anchor === 'start' ? x : opts.anchor === 'end' ? x - w : x - w / 2;
    if (opts.bounds) { ax = Math.max(4, Math.min(opts.bounds[0] - w - 4, ax)); y = Math.max(h / 2 + 4, Math.min(opts.bounds[1] - h / 2 - 4, y)); }
    var g = el('g', { class: 'viz-tag' }, [
      el('rect', { x: ax, y: y - h / 2, width: w, height: h, rx: 5, fill: 'rgba(8,18,32,0.88)', stroke: tone ? col : V.C.grid2, 'stroke-width': 1 }),
      el('text', { x: ax + w / 2, y: y + fs * 0.36, 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 700, fill: col, direction: 'ltr' }, [String(text)])
    ]);
    parent.appendChild(g);
    return g;
  };
  V.text = function (parent, x, y, text, opts) {
    opts = opts || {};
    var t = el('text', { x: x, y: y, 'font-size': opts.size || 12, fill: opts.fill || V.C.mute, 'text-anchor': opts.anchor || 'middle',
      'font-weight': opts.weight || 400, direction: opts.dir || 'ltr' }, [String(text)]);
    parent.appendChild(t);
    return t;
  };

  /* ---------- 3D: orthographic view with yaw (drag) and a fixed elevation ---------- */
  // camera looks from -y towards +y, raised by elev degrees; yaw turns the model around the vertical axis at c
  V.camera = function (yawDeg, elevDeg, c) {
    var a = yawDeg * Math.PI / 180, e = elevDeg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
    return {
      p: function (x, y, z) {
        var dx = x - c[0], dy = y - c[1], dz = z - c[2];
        var xr = dx * ca - dy * sa, yr = dx * sa + dy * ca;
        return { x: xr, y: -dz * ce - yr * se, d: yr * ce - dz * se };   // d: larger = farther
      },
      view: [-sa * ce, -ca * ce, se]   // direction from the model towards the camera, in model axes
    };
  };
  // fit projected points into a box; returns a function model point -> screen [x, y]
  V.fit = function (cam, pts, w, h, pad, zoom) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pts.forEach(function (q) { var s = cam.p(q[0], q[1], q[2]); minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y); });
    var k = Math.min((w - 2 * pad) / Math.max(1e-6, maxX - minX), (h - 2 * pad) / Math.max(1e-6, maxY - minY)) * (zoom || 1);
    var ox = w / 2 - (minX + maxX) / 2 * k, oy = h / 2 - (minY + maxY) / 2 * k;
    var f = function (x, y, z) { var s = cam.p(x, y, z); return [ox + s.x * k, oy + s.y * k, s.d]; };
    f.k = k;
    return f;
  };
  // a face: {pts: [[x,y,z]...], fill, stroke, opacity, normal: [nx,ny,nz] (optional)}; drawn far to near
  V.drawFaces = function (parent, P, cam, faces) {
    faces.forEach(function (f) {
      var s = f.pts.map(function (q) { return P(q[0], q[1], q[2]); });
      f._d = s.reduce(function (a, q) { return a + q[2]; }, 0) / s.length + (f.bias || 0);
      f._s = s;
    });
    faces.sort(function (a, b) { return b._d - a._d; }).forEach(function (f) {
      if (f.cull && f.normal) {
        var v = cam.view, dot = f.normal[0] * v[0] + f.normal[1] * v[1] + f.normal[2] * v[2];
        if (dot <= 0) return;
      }
      var shade = f.normal && f.shade !== false ? light(f.fill, f.normal) : f.fill;
      var node = el(f.closed === false ? 'polyline' : 'polygon', {
        points: f._s.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '),
        fill: f.closed === false ? 'none' : shade, stroke: f.stroke || 'none', 'stroke-width': f.sw || 1,
        'fill-opacity': f.opacity === undefined ? 1 : f.opacity, 'stroke-dasharray': f.dash || null, 'stroke-linejoin': 'round', class: f.cls || null
      });
      parent.appendChild(node);
      if (f.after) f.after(parent, f._s);
    });
  };
  // simple light from the upper left front
  function light(hex, n) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    var L = [-0.45, -0.55, 0.7], len = Math.hypot(n[0], n[1], n[2]) || 1;
    var k = 0.72 + 0.34 * Math.max(-0.3, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / len);
    var v = parseInt(hex.slice(1), 16), r = Math.min(255, ((v >> 16) & 255) * k), g = Math.min(255, ((v >> 8) & 255) * k), b = Math.min(255, (v & 255) * k);
    return 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
  }
  // box faces (x0..x1, y0..y1, z0..z1)
  V.box = function (x0, y0, z0, x1, y1, z1, style) {
    var f = function (pts, n) { return Object.assign({ pts: pts, normal: n, cull: true }, style); };
    return [
      f([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]),
      f([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]),
      f([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0]),
      f([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], [0, 1, 0]),
      f([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], [-1, 0, 0]),
      f([[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], [0, 0, -1])
    ];
  };

  // drag to turn (mouse, pen, touch); onTurn(deltaDegrees)
  V.dragRotate = function (svg, onTurn) {
    var last = null;
    svg.style.touchAction = 'pan-y';
    svg.addEventListener('pointerdown', function (ev) { last = ev.clientX; try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* optional */ } });
    svg.addEventListener('pointermove', function (ev) {
      if (last === null) return;
      var dx = ev.clientX - last;
      if (Math.abs(dx) < 2) return;
      last = ev.clientX;
      onTurn(dx * 0.6);
    });
    var end = function () { last = null; };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end); svg.addEventListener('pointerleave', end);
  };

  /* ---------- HTML parts: panel, cards, bars ---------- */
  // panel({title, tabs: [[id, label]], tab, onTab, tools: [nodes]}) -> {node, body, setTab}
  V.panel = function (o) {
    var body = UA.h('div', { class: 'viz-body' });
    var tabs = UA.h('div', { class: 'viz-tabs', role: 'tablist' });
    var btns = {};
    function setTab(id) {
      Object.keys(btns).forEach(function (k) { btns[k].setAttribute('aria-selected', k === id ? 'true' : 'false'); btns[k].classList.toggle('is-active', k === id); });
      if (o.onTab) o.onTab(id);
    }
    (o.tabs || []).forEach(function (t) {
      btns[t[0]] = UA.h('button', { type: 'button', role: 'tab', class: 'viz-tab', 'data-view': t[0], onclick: function () { setTab(t[0]); } }, t[1]);
      tabs.appendChild(btns[t[0]]);
    });
    var node = UA.h('section', { class: 'viz-panel', 'aria-label': o.title },
      UA.h('div', { class: 'viz-head' }, UA.h('h2', { class: 'viz-title' }, o.title), UA.h('div', { class: 'viz-tools' }, o.tools || [])),
      o.tabs && o.tabs.length ? tabs : null, body, o.foot ? UA.h('p', { class: 'viz-foot' }, o.foot) : null);
    if (o.tab) setTimeout(function () { setTab(o.tab); }, 0);
    return { node: node, body: body, setTab: setTab };
  };
  V.toolBtn = function (label, title, onClick) {
    return UA.h('button', { type: 'button', class: 'viz-tool', title: title, 'aria-label': title, onclick: onClick }, label);
  };
  // cards: [{label, value, unit, sub, tone}]
  V.cards = function (list) {
    return UA.h('div', { class: 'viz-cards' }, list.map(function (c) {
      return UA.h('div', { class: 'viz-card tone-' + (c.tone || 'cold') },
        UA.h('div', { class: 'viz-card-label' }, c.label),
        UA.h('div', { class: 'viz-card-value mono' }, c.value, c.unit ? UA.h('span', { class: 'viz-card-unit' }, ' ' + c.unit) : null),
        c.sub ? UA.h('div', { class: 'viz-card-sub mono' }, c.sub) : null);
    }));
  };
  // bars: [{label, value, unit, share (0..1), tone, detail}]
  V.bars = function (title, list) {
    return UA.h('div', { class: 'viz-bars' }, title ? UA.h('h3', { class: 'viz-sub' }, title) : null, list.map(function (b) {
      var pct = Math.max(0, Math.min(1, b.share || 0));
      return UA.h('div', { class: 'viz-bar' },
        UA.h('div', { class: 'viz-bar-row' }, UA.h('span', { class: 'viz-bar-label' }, b.label),
          UA.h('span', { class: 'viz-bar-val mono' }, V.num(b.value, 2) + ' ' + (b.unit || '') + '  (' + V.num(pct * 100, 0) + '%)')),
        UA.h('div', { class: 'viz-bar-track' }, UA.h('div', { class: 'viz-bar-fill tone-' + (b.tone || 'cold'), style: 'width:' + (pct * 100).toFixed(1) + '%' })),
        b.detail ? UA.h('div', { class: 'viz-bar-detail note' }, b.detail) : null);
    }));
  };
  // a callout list (notes for the engineer): [{text, tone}]
  V.notes = function (title, list) {
    if (!list.length) return null;
    return UA.h('div', { class: 'viz-notes' }, UA.h('h3', { class: 'viz-sub' }, title),
      list.map(function (n) { return UA.h('p', { class: 'viz-note tone-' + (n.tone || 'cold') }, n.text); }));
  };

  // two-column page: drawing beside the form on a laptop, above it on a phone
  V.layout = function (formNode, vizNode) {
    return UA.h('div', { class: 'viz-layout' }, UA.h('div', { class: 'viz-col-form' }, formNode), UA.h('div', { class: 'viz-col-viz' }, vizNode));
  };
  // run fn at most once per animation frame
  V.throttle = function (fn) {
    var q = false;
    return function () { if (q) return; q = true; requestAnimationFrame(function () { q = false; fn(); }); };
  };
})();

(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', { 'viz.reset': 'إعادة الضبط', 'viz.zoomIn': 'تكبير', 'viz.zoomOut': 'تصغير', 'viz.drag': 'اسحب للتدوير 360°' });
  UA.addStrings('en', { 'viz.reset': 'Reset view', 'viz.zoomIn': 'Zoom in', 'viz.zoomOut': 'Zoom out', 'viz.drag': 'Drag to turn 360°' });
})();
