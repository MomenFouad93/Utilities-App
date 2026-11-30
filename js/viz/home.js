/* Utilities App - home pictures (v1.6): one tile per section with a small engineering illustration in the dark display
 * style, its title and one line, linking to the section. Namespace: UA.viz.home. SPEC 9.
 * The illustrations carry no words (only universal symbols such as M, kV, °C), so they read the same in both languages.
 * No element ids are used, because eight inline SVGs share one page.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var V = UA.viz;
  var el = V.el, C = V.C;
  var IW = 220, IH = 112;

  function pl(pts) { return pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }
  function line(g, x1, y1, x2, y2, a) { g.appendChild(el('line', Object.assign({ x1: x1, y1: y1, x2: x2, y2: y2 }, a))); }
  function txt(g, x, y, s, a) { g.appendChild(el('text', Object.assign({ x: x, y: y, 'font-size': 10, fill: C.mute, 'text-anchor': 'middle', direction: 'ltr', 'font-weight': 700 }, a), [s])); }
  function arrowHead(g, x, y, ang, col) {
    var a = ang * Math.PI / 180, s = 5;
    g.appendChild(el('path', { d: 'M' + x + ',' + y + ' L' + (x - s * Math.cos(a - 0.5)) + ',' + (y - s * Math.sin(a - 0.5)) + ' L' + (x - s * Math.cos(a + 0.5)) + ',' + (y - s * Math.sin(a + 0.5)) + ' Z', fill: col }));
  }

  var DRAW = {
    // floor plan with walls, door swing, equipment and a dimension line
    cad: function (g) {
      g.appendChild(el('rect', { x: 34, y: 28, width: 150, height: 70, fill: 'rgba(56,189,248,0.06)', stroke: C.line, 'stroke-width': 3 }));
      line(g, 104, 28, 104, 70, { stroke: C.line, 'stroke-width': 2 });
      line(g, 104, 84, 104, 98, { stroke: C.line, 'stroke-width': 2 });
      g.appendChild(el('path', { d: 'M104,70 A14,14 0 0 1 118,84', fill: 'none', stroke: C.hot, 'stroke-width': 1.2, 'stroke-dasharray': '3 2' }));
      line(g, 104, 70, 118, 70, { stroke: C.hot, 'stroke-width': 1.6 });
      g.appendChild(el('rect', { x: 44, y: 38, width: 26, height: 16, fill: '#13263d', stroke: C.cold, 'stroke-width': 1.2 }));
      g.appendChild(el('circle', { cx: 150, cy: 60, r: 12, fill: '#13263d', stroke: C.ok, 'stroke-width': 1.2 }));
      line(g, 142, 52, 158, 68, { stroke: C.ok, 'stroke-width': 1 });
      line(g, 34, 15, 184, 15, { stroke: C.dim, 'stroke-width': 1 });
      arrowHead(g, 34, 15, 180, C.dim); arrowHead(g, 184, 15, 0, C.dim);
      line(g, 34, 11, 34, 26, { stroke: C.dim, 'stroke-width': 0.8 }); line(g, 184, 11, 184, 26, { stroke: C.dim, 'stroke-width': 0.8 });
      g.appendChild(el('rect', { x: 92, y: 9, width: 34, height: 12, fill: C.bg }));
      txt(g, 109, 18, '6000', { fill: C.text, 'font-size': 9 });
      line(g, 196, 84, 210, 84, { stroke: C.warn, 'stroke-width': 1 }); line(g, 203, 77, 203, 91, { stroke: C.warn, 'stroke-width': 1 });
    },
    // psychrometric chart: saturation curve, RH lines, a cooling process
    psychro: function (g) {
      var X = function (T) { return 22 + (T + 5) / 50 * 180; }, Y = function (w) { return 100 - w / 30 * 88; };
      var ws = function (T, rh) { var p = 0.61094 * Math.exp(17.625 * T / (T + 243.04)) * rh; return 622 * p / (101.325 - p); };
      line(g, 22, 100, 206, 100, { stroke: C.dim, 'stroke-width': 1 }); line(g, 206, 100, 206, 10, { stroke: C.dim, 'stroke-width': 1 });
      [0.25, 0.5, 0.75].forEach(function (rh) {
        var pts = []; for (var T = -5; T <= 45; T += 2) { var w = ws(T, rh); if (w <= 30) pts.push([X(T), Y(w)]); }
        g.appendChild(el('polyline', { points: pl(pts), fill: 'none', stroke: C.grid2, 'stroke-width': 1.2 }));
      });
      var sat = []; for (var T2 = -5; T2 <= 45; T2 += 1) { var w2 = ws(T2, 1); if (w2 <= 30) sat.push([X(T2), Y(w2)]); }
      g.appendChild(el('polyline', { points: pl(sat), fill: 'none', stroke: C.cold, 'stroke-width': 2.2 }));
      var a = [X(32), Y(ws(32, 0.5))], b = [X(16.5), Y(ws(32, 0.5))], c = [X(13), Y(ws(13, 0.95))];
      g.appendChild(el('polyline', { points: pl([a, b, c]), fill: 'none', stroke: C.hot, 'stroke-width': 1.8 }));
      arrowHead(g, c[0], c[1], 200, C.hot);
      g.appendChild(el('circle', { cx: a[0], cy: a[1], r: 4, fill: C.hot }));
      g.appendChild(el('circle', { cx: c[0], cy: c[1], r: 3.5, fill: C.cold }));
      txt(g, 196, 108, '°C', { 'font-size': 9 });
    },
    // cold room box (2.5D) with door, evaporator and condensing unit
    coldroom: function (g) {
      var P = function (x, y, z) { return [30 + x * 1.0 + y * 0.62, 98 - z * 1.0 - y * 0.36]; };
      var face = function (pts, fill) { g.appendChild(el('polygon', { points: pl(pts), fill: fill, stroke: '#ffffff', 'stroke-width': 1, 'stroke-linejoin': 'round' })); };
      face([P(0, 0, 0), P(110, 0, 0), P(110, 0, 52), P(0, 0, 52)], '#b9cde6');
      face([P(110, 0, 0), P(110, 60, 0), P(110, 60, 52), P(110, 0, 52)], '#8fa9c8');
      face([P(0, 0, 52), P(110, 0, 52), P(110, 60, 52), P(0, 60, 52)], '#dde7f2');
      face([P(62, 0, 0), P(84, 0, 0), P(84, 0, 40), P(62, 0, 40)], '#3b5677');
      for (var i = 1; i < 5; i++) line(g, P(i * 12, 0, 1)[0], P(i * 12, 0, 1)[1], P(i * 12, 0, 51)[0], P(i * 12, 0, 51)[1], { stroke: '#8ea6c4', 'stroke-width': 0.7 });
      var cu = [P(120, 18, 0), P(140, 18, 0), P(140, 18, 26), P(120, 18, 26)];
      face(cu, C.unit);
      var cc = P(130, 18, 13);
      g.appendChild(el('circle', { cx: cc[0], cy: cc[1], r: 8, fill: '#0b1726', stroke: C.hot, 'stroke-width': 1.3 }));
      line(g, cc[0] - 6, cc[1], cc[0] + 6, cc[1], { stroke: C.hot }); line(g, cc[0], cc[1] - 6, cc[0], cc[1] + 6, { stroke: C.hot });
      var s = P(30, 30, 52);
      g.appendChild(el('g', { transform: 'translate(' + (s[0] + 6) + ' ' + (s[1] + 2) + ')' }, [0, 60, 120].map(function (r) {
        return el('line', { x1: -7, y1: 0, x2: 7, y2: 0, stroke: C.cold2, 'stroke-width': 2, transform: 'rotate(' + r + ')' });
      })));
      txt(g, P(86, 30, 52)[0], P(86, 30, 52)[1] + 4, '−20 °C', { fill: C.cold2, 'font-size': 10 });
    },
    // AHU: filter, cooling coil, fan, air in and out
    hvac: function (g) {
      g.appendChild(el('rect', { x: 36, y: 34, width: 150, height: 50, rx: 3, fill: '#13263d', stroke: C.steel, 'stroke-width': 1.5 }));
      line(g, 12, 59, 34, 59, { stroke: C.dim, 'stroke-width': 2 }); arrowHead(g, 36, 59, 0, C.dim);
      line(g, 186, 59, 208, 59, { stroke: C.cold, 'stroke-width': 2 }); arrowHead(g, 212, 59, 0, C.cold);
      g.appendChild(el('polyline', { points: pl([[56, 38], [62, 46], [56, 54], [62, 62], [56, 70], [62, 80]]), fill: 'none', stroke: C.warn, 'stroke-width': 1.4 }));
      g.appendChild(el('rect', { x: 84, y: 38, width: 16, height: 42, fill: 'rgba(56,189,248,0.2)', stroke: C.cold, 'stroke-width': 1.3 }));
      for (var i = 0; i < 6; i++) line(g, 84, 43 + i * 6.5, 100, 43 + i * 6.5, { stroke: C.cold, 'stroke-width': 0.8 });
      g.appendChild(el('circle', { cx: 144, cy: 59, r: 17, fill: '#0b1726', stroke: C.unit, 'stroke-width': 1.5 }));
      for (var b = 0; b < 4; b++) g.appendChild(el('path', { d: 'M144,59 q7,-10 14,-4 q-6,5 -14,4', fill: C.unit, transform: 'rotate(' + (b * 90) + ' 144 59)' }));
      line(g, 186, 34, 186, 18, { stroke: C.steel, 'stroke-width': 1.2 }); line(g, 196, 34, 196, 18, { stroke: C.steel, 'stroke-width': 1.2 });
      txt(g, 112, 100, 'ACH', { fill: C.dim, 'font-size': 10 });
    },
    // single-line diagram: utility, transformer, busbar, breakers, loads
    electrical: function (g) {
      var col = C.line;
      g.appendChild(el('circle', { cx: 110, cy: 14, r: 8, fill: 'none', stroke: col, 'stroke-width': 1.4 }));
      g.appendChild(el('path', { d: 'M104,14 q3,-5 6,0 q3,5 6,0', fill: 'none', stroke: col, 'stroke-width': 1.2 }));
      line(g, 110, 22, 110, 30, { stroke: col, 'stroke-width': 1.4 });
      g.appendChild(el('circle', { cx: 110, cy: 37, r: 7, fill: 'none', stroke: C.warn, 'stroke-width': 1.6 }));
      g.appendChild(el('circle', { cx: 110, cy: 47, r: 7, fill: 'none', stroke: C.warn, 'stroke-width': 1.6 }));
      line(g, 110, 54, 110, 62, { stroke: col, 'stroke-width': 1.4 });
      line(g, 34, 62, 186, 62, { stroke: C.hot, 'stroke-width': 4, 'stroke-linecap': 'round' });
      [50, 90, 130, 170].forEach(function (x, i) {
        line(g, x, 62, x, 72, { stroke: col, 'stroke-width': 1.3 });
        g.appendChild(el('rect', { x: x - 5, y: 72, width: 10, height: 9, fill: '#0b1726', stroke: col, 'stroke-width': 1.2 }));
        line(g, x, 81, x, 89, { stroke: col, 'stroke-width': 1.3 });
        g.appendChild(el('circle', { cx: x, cy: 97, r: 8, fill: '#0b1726', stroke: i === 3 ? C.cold : C.ok, 'stroke-width': 1.4 }));
        txt(g, x, 100.5, i === 3 ? '~' : 'M', { fill: i === 3 ? C.cold : C.ok, 'font-size': 9 });
      });
      txt(g, 140, 44, '11/0.4 kV', { fill: C.warn, 'font-size': 9, 'text-anchor': 'start' });
    },
    // BMS trend: setpoint band, damped response, cooling output
    bms: function (g) {
      g.appendChild(el('rect', { x: 22, y: 40, width: 186, height: 16, fill: 'rgba(74,222,128,0.10)' }));
      line(g, 22, 48, 208, 48, { stroke: C.cold, 'stroke-dasharray': '5 4', 'stroke-width': 1 });
      var pts = []; for (var i = 0; i <= 60; i++) { var t = i / 60; pts.push([22 + t * 186, 48 - 34 * Math.exp(-t * 4.5) * Math.cos(t * 13)]); }
      g.appendChild(el('polyline', { points: pl(pts), fill: 'none', stroke: '#f1f7ff', 'stroke-width': 2 }));
      var q = []; for (var j = 0; j <= 60; j++) { var u = j / 60; q.push([22 + u * 186, 102 - 26 * Math.min(1, Math.exp(-u * 3) + 0.3)]); }
      g.appendChild(el('polygon', { points: pl([[22, 102]].concat(q, [[208, 102]])), fill: C.cold, 'fill-opacity': 0.18 }));
      g.appendChild(el('polyline', { points: pl(q), fill: 'none', stroke: C.cold, 'stroke-width': 1.6 }));
      line(g, 22, 102, 208, 102, { stroke: C.dim }); line(g, 22, 8, 22, 102, { stroke: C.dim });
      line(g, 120, 8, 120, 102, { stroke: '#fde68a', 'stroke-width': 1.2 });
      g.appendChild(el('circle', { cx: 196, cy: 16, r: 6, fill: C.ok, stroke: '#bbf7d0' }));
    },
    // vapour-compression circuit: compressor, condenser, expansion valve, evaporator
    refrig: function (g) {
      var hot = C.hot, cold = C.cold;
      g.appendChild(el('polyline', { points: pl([[40, 80], [40, 22], [180, 22], [180, 80]]), fill: 'none', stroke: hot, 'stroke-width': 2 }));
      g.appendChild(el('polyline', { points: pl([[180, 80], [180, 96], [40, 96], [40, 80]]), fill: 'none', stroke: cold, 'stroke-width': 2 }));
      g.appendChild(el('rect', { x: 78, y: 12, width: 64, height: 20, fill: '#2a1608', stroke: hot, 'stroke-width': 1.4 }));
      g.appendChild(el('polyline', { points: pl([[84, 22], [90, 15], [96, 29], [102, 15], [108, 29], [114, 15], [120, 29], [126, 15], [132, 29], [136, 22]]), fill: 'none', stroke: hot, 'stroke-width': 1.2 }));
      g.appendChild(el('rect', { x: 78, y: 86, width: 64, height: 20, fill: '#06202f', stroke: cold, 'stroke-width': 1.4 }));
      g.appendChild(el('polyline', { points: pl([[84, 96], [90, 89], [96, 103], [102, 89], [108, 103], [114, 89], [120, 103], [126, 89], [132, 103], [136, 96]]), fill: 'none', stroke: cold, 'stroke-width': 1.2 }));
      g.appendChild(el('circle', { cx: 40, cy: 60, r: 15, fill: '#0b1726', stroke: C.unit, 'stroke-width': 1.6 }));
      g.appendChild(el('path', { d: 'M31,66 L49,60 L31,54', fill: 'none', stroke: C.unit, 'stroke-width': 1.4 }));
      g.appendChild(el('path', { d: 'M172,52 L188,52 L172,66 L188,66 Z', fill: '#0b1726', stroke: C.warn, 'stroke-width': 1.4 }));
      arrowHead(g, 66, 22, 0, hot); arrowHead(g, 180, 40, 90, hot); arrowHead(g, 66, 96, 180, cold); arrowHead(g, 40, 84, -90, cold);
    },
    // V-model with five stages and verification links
    qualification: function (g) {
      var P = [[30, 22], [70, 58], [110, 94], [150, 58], [190, 22]], cols = [C.ok, C.ok, C.ok, C.warn, '#5b7392'];
      g.appendChild(el('polyline', { points: pl(P), fill: 'none', stroke: '#13304d', 'stroke-width': 16, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      g.appendChild(el('polyline', { points: pl(P), fill: 'none', stroke: C.dim, 'stroke-width': 1.4 }));
      line(g, 44, 22, 176, 22, { stroke: C.cold, 'stroke-dasharray': '5 4', 'stroke-width': 1.2 });
      line(g, 84, 58, 136, 58, { stroke: C.cold, 'stroke-dasharray': '5 4', 'stroke-width': 1.2 });
      ['URS', 'DQ', 'IQ', 'OQ', 'PQ'].forEach(function (s, i) {
        g.appendChild(el('rect', { x: P[i][0] - 16, y: P[i][1] - 10, width: 32, height: 20, rx: 5, fill: '#0b1a2c', stroke: cols[i], 'stroke-width': 1.5 }));
        txt(g, P[i][0], P[i][1] + 4, s, { fill: '#f1f7ff', 'font-size': 10 });
      });
    }
  };

  function icon(id) {
    var svg = V.svg(IW, IH, 'viz-home-ill');
    svg.setAttribute('aria-hidden', 'true');
    V.grid(svg, IW, IH, 14);
    var g = el('g');
    svg.appendChild(g);
    if (DRAW[id]) DRAW[id](g);
    return svg;
  }

  // sections: [{id, ar, en, d: {ar, en}}]; returns the panel node with one tile (link) per section
  function create(t, sections) {
    var lang = UA.lang;
    var grid = UA.h('div', { class: 'viz-home-grid' }, sections.map(function (s) {
      var count = UA.getExamples(s.id).length;
      return UA.h('a', { href: '#' + s.id, class: 'viz-home-tile', 'data-section': s.id },
        UA.h('div', { class: 'viz-home-pic' }, icon(s.id)),
        UA.h('div', { class: 'viz-home-text' },
          UA.h('span', { class: 'viz-home-name' }, lang === 'ar' ? s.ar : s.en),
          UA.h('span', { class: 'viz-home-line' }, lang === 'ar' ? s.d.ar : s.d.en),
          count ? UA.h('span', { class: 'viz-home-badge' }, t(count === 1 ? 'home.examples.one' : 'home.examples.many', { n: count })) : null),
        UA.h('span', { class: 'viz-home-go', 'aria-hidden': 'true' }, lang === 'ar' ? '←' : '→'));
    }));
    var p = V.panel({ title: t('viz.home.title'), foot: t('viz.home.foot') });
    p.node.classList.add('viz-home-panel');
    p.body.appendChild(grid);
    return { node: p.node };
  }

  UA.viz.home = { create: create, icon: icon, ids: Object.keys(DRAW) };
})();

(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    'viz.home.title': 'الأقسام — اضغط على الصورة لفتح القسم',
    'viz.home.foot': 'كل قسم فيه رسومات تتحرك مع المدخلات، ومثال محمّل جاهز للتجربة.'
  });
  UA.addStrings('en', {
    'viz.home.title': 'Sections — tap a picture to open it',
    'viz.home.foot': 'Every section has drawings that follow the inputs, and a loaded worked example to try.'
  });
})();
