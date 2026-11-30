/* Utilities App - psychro pictures (v1.6): a real psychrometric chart drawn from the app's own engine
 * (UA.calc.psychro) at the pressure the user entered. Namespace: UA.viz.psychro. SPEC 9.
 * model(input, res, opt) is pure (tested in Node): axes, scale, every curve and the state point.
 *   x = dry-bulb T (°C), y = humidity ratio W (g/kg dry air, right axis).
 *   Curves: saturation (RH 100 %), RH 10..90 %, constant enthalpy h (inverted from engine enthalpy, linear in W),
 *   constant specific volume v = (1 + W) / rho (rho from engine density, solved for W by bisection).
 * create(t) returns {node, update(input, res)}.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var V = UA.viz;
  var P_STD = 101325;

  function fin(x) { return typeof x === 'number' && isFinite(x); }
  function psy() { return UA.calc.psychro; }
  function floorTo(x, s) { return Math.floor(x / s) * s; }
  function ceilTo(x, s) { return Math.ceil(x / s) * s; }

  // humidity ratio in g/kg on the curve RH at T; NaN where the air would boil (p_w >= P)
  function wRH(T, RH, P) {
    var pw = RH / 100 * psy().pws(T);
    if (!(pw < P * 0.98)) return NaN;
    return psy().wFromRH(T, RH, P) * 1000;
  }
  // W (kg/kg) on the constant-enthalpy line h at T: engine enthalpy is linear in W
  function wOfH(T, h) {
    var e0 = psy().enthalpy(T, 0), e1 = psy().enthalpy(T, 1);
    return (h - e0) / (e1 - e0);
  }
  function specVol(T, W, P) { return (1 + W) / psy().density(T, W, P); }
  // W (kg/kg) at T where the specific volume equals v; NaN if not between W = 0 and wHi
  function wOfV(T, v, P, wHi) {
    var f0 = specVol(T, 0, P) - v, f1 = specVol(T, wHi, P) - v;
    if (!(f0 <= 0 && f1 >= 0)) return NaN;
    var lo = 0, hi = wHi;
    for (var i = 0; i < 40; i++) { var mid = (lo + hi) / 2; if (specVol(T, mid, P) < v) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  /* What the chart shows. opt: {w, h, view: 'chart' | 'zoom', narrow} (screen size of the drawing). */
  function model(input, res, opt) {
    opt = opt || {};
    var w = opt.w || 640, hgt = opt.h || 440, view = opt.view === 'zoom' ? 'zoom' : 'chart';
    var Pin = input ? input.pressure : null;
    var pOk = fin(Pin) && Pin >= 50000 && Pin <= 150000;
    var P = pOk ? Pin : P_STD;
    var m = { P: P, pFallback: !pOk, view: view, w: w, h: hgt, ok: false };
    var T = input ? input.dryBulb : NaN, RH = input ? input.rh : NaN;
    m.T = T; m.RH = RH;
    if (res && res.ok && fin(res.value.W)) {
      var W = res.value.W;
      m.ok = true;
      m.pt = { T: T, RH: res.value.RH, W: W, Wg: W * 1000, h: res.value.h, Tdp: res.value.Tdp, rho: res.value.rho, pws: res.value.pws,
        v: fin(res.value.rho) && res.value.rho > 0 ? (1 + W) / res.value.rho : NaN, basis: res.value.basis };
    }
    var p = m.pt;
    var good = !!(p && fin(p.T) && p.Wg >= 0 && p.Wg < 400);
    // axes
    var tMin, tMax, wMin, wMax;
    if (view === 'zoom' && good) {
      tMin = Math.max(-60, floorTo(p.T - 8, 2)); tMax = Math.min(100, ceilTo(p.T + 8, 2));
      if (fin(p.Tdp) && p.Tdp > tMin - 6 && p.Tdp < tMin) tMin = floorTo(p.Tdp - 1, 2);
      var span = Math.max(4, p.Wg * 0.35);
      wMin = Math.max(0, floorTo(p.Wg - span, 1)); wMax = ceilTo(p.Wg + span, 1);
    } else {
      tMin = -10; tMax = 50;
      if (good) { tMin = Math.max(-60, Math.min(tMin, floorTo(p.T - 5, 5))); tMax = Math.min(100, Math.max(tMax, ceilTo(p.T + 5, 5))); }
      wMin = 0; wMax = 30;
      if (good) wMax = Math.min(250, Math.max(30, ceilTo(p.Wg * 1.25, 5)));
      // keep the curves readable: at low pressure saturation rises faster, the axis follows
      if (!good && !pOk) wMax = 30;
    }
    m.tMin = tMin; m.tMax = tMax; m.wMin = wMin; m.wMax = wMax;
    // plot box
    var narrow = opt.narrow === undefined ? w < 480 : !!opt.narrow;
    m.narrow = narrow;
    var box = { x0: 14, x1: w - (narrow ? 44 : 54), y0: 30, y1: hgt - 40 };
    m.box = box;
    var X = function (t) { return box.x0 + (t - tMin) / (tMax - tMin) * (box.x1 - box.x0); };
    var Y = function (wg) { return box.y1 - (wg - wMin) / (wMax - wMin) * (box.y1 - box.y0); };
    m.X = X; m.Y = Y;
    // sample temperatures (always includes whole degrees)
    var step = (tMax - tMin) > 40 ? 0.5 : 0.25;
    var Ts = [];
    for (var tt = tMin; tt <= tMax + 1e-9; tt += step) Ts.push(Math.round(tt * 100) / 100);
    m.Ts = Ts;
    // saturation and RH curves: [T, Wg] pairs, cut one point beyond the top so the clip shows the exit
    function curve(rh) {
      var pts = [];
      for (var i = 0; i < Ts.length; i++) {
        var wg = wRH(Ts[i], rh, P);
        if (!fin(wg) || wg < 0) break;
        pts.push([Ts[i], wg]);
        if (wg > wMax) break;
      }
      return pts;
    }
    m.sat = curve(100);
    m.rh = [];
    for (var r = 10; r <= 90; r += 10) m.rh.push({ rh: r, pts: curve(r) });
    // constant enthalpy lines (kJ/kg dry air), between W = max(0, wMin) and saturation
    var hStep = view === 'zoom' ? 5 : ((tMax - tMin) > 70 || wMax > 60 ? 20 : 10);
    var hLo = ceilTo(psy().enthalpy(tMin, wMin / 1000), hStep);
    var tTop = tMax, hHi = psy().enthalpy(tTop, Math.min(wMax, fin(wRH(tTop, 100, P)) ? wRH(tTop, 100, P) : wMax) / 1000);
    m.hLines = [];
    for (var hv = hLo; hv <= hHi && m.hLines.length < 40; hv += hStep) {
      var hp = [];
      for (var j = 0; j < Ts.length; j++) {
        var wk = wOfH(Ts[j], hv), sat = wRH(Ts[j], 100, P);
        if (!fin(sat)) continue;
        if (wk * 1000 > sat + 1e-9) continue;       // above saturation
        if (wk * 1000 < wMin - 1e-9) continue;       // below the axis
        hp.push([Ts[j], wk * 1000]);
      }
      if (hp.length >= 2) m.hLines.push({ h: hv, pts: hp });
    }
    // constant specific volume lines (m³/kg dry air), only when the engine density is available
    m.vLines = [];
    if (!narrow || view === 'zoom') {
      var vStep = view === 'zoom' ? 0.01 : 0.05;
      var vLo = ceilTo(specVol(tMin, wMin / 1000, P), vStep), vHi = specVol(tMax, Math.min(wMax, wRH(tMax, 100, P) || wMax) / 1000, P);
      for (var vv = vLo; vv <= vHi + 1e-9 && m.vLines.length < 30; vv = Math.round((vv + vStep) * 1000) / 1000) {
        var vp = [];
        for (var k = 0; k < Ts.length; k++) {
          var s2 = wRH(Ts[k], 100, P);
          if (!fin(s2)) continue;
          var wv = wOfV(Ts[k], vv, P, Math.min(s2, wMax) / 1000);
          if (fin(wv) && wv * 1000 >= wMin - 1e-9) vp.push([Ts[k], wv * 1000]);
        }
        if (vp.length >= 2) m.vLines.push({ v: vv, pts: vp });
      }
    }
    // example room band (illustrative): 20..24 °C, 30..60 %RH
    m.zone = { t0: 20, t1: 24, rh0: 30, rh1: 60, pts: [] };
    if (tMin < 24 && tMax > 20) {
      var zl = [], zu = [];
      for (var z = 20; z <= 24 + 1e-9; z += 0.5) { zl.push([z, wRH(z, 30, P)]); zu.push([z, wRH(z, 60, P)]); }
      m.zone.pts = zl.concat(zu.reverse());
    }
    // state point on screen
    if (m.ok) {
      m.inside = good && p.T >= tMin && p.T <= tMax && p.Wg >= wMin && p.Wg <= wMax;
      m.screen = { x: X(p.T), y: Y(p.Wg) };
      if (fin(p.Tdp)) m.dew = { x: X(p.Tdp), y: Y(p.Wg) };
      // enthalpy line through the point: from W = wMin (or 0) up to saturation
      var hl = [];
      for (var q = 0; q < Ts.length; q++) {
        var wq = wOfH(Ts[q], p.h) * 1000, sq = wRH(Ts[q], 100, P);
        if (fin(sq) && wq <= sq && wq >= wMin) hl.push([Ts[q], wq]);
      }
      m.hThrough = hl;
    }
    return m;
  }

  /* ---------- drawing ---------- */
  var seq = 0;
  function pathOf(m, pts) {
    var s = '';
    for (var i = 0; i < pts.length; i++) {
      var x = m.X(pts[i][0]), y = m.Y(pts[i][1]);
      if (!fin(x) || !fin(y)) continue;
      s += (s ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    return s;
  }
  function inBox(m, x, y) { return x >= m.box.x0 - 0.5 && x <= m.box.x1 + 0.5 && y >= m.box.y0 - 0.5 && y <= m.box.y1 + 0.5; }
  // last point of a curve still inside the box
  function lastInside(m, pts) {
    for (var i = pts.length - 1; i >= 0; i--) { var x = m.X(pts[i][0]), y = m.Y(pts[i][1]); if (inBox(m, x, y)) return [x, y]; }
    return null;
  }
  function firstInside(m, pts) {
    for (var i = 0; i < pts.length; i++) { var x = m.X(pts[i][0]), y = m.Y(pts[i][1]); if (inBox(m, x, y)) return [x, y]; }
    return null;
  }

  function draw(svg, m, t, uid) {
    var C = V.C, el = V.el, b = m.box, W = m.w, H = m.h;
    svg.appendChild(el('rect', { x: 0, y: 0, width: W, height: H, fill: C.bg }));
    var clipId = 'viz-ps-clip-' + uid;
    svg.appendChild(el('defs', null, [el('clipPath', { id: clipId }, [el('rect', { x: b.x0, y: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0 })])]));
    // grid: dry bulb verticals and W horizontals
    var g = el('g', { class: 'viz-ps-grid' });
    svg.appendChild(g);
    var tStep = (m.tMax - m.tMin) > 60 ? 10 : (m.tMax - m.tMin) > 24 ? 5 : 2;
    var wRange = m.wMax - m.wMin, wStep = wRange > 120 ? 20 : wRange > 50 ? 10 : wRange > 16 ? 2 : 1;
    var labelEvery = m.narrow ? (wRange > 16 && wStep === 2 ? 2 : 1) : 1;
    var i;
    for (var tv = Math.ceil(m.tMin / tStep) * tStep; tv <= m.tMax + 1e-9; tv += tStep) {
      var x = m.X(tv);
      g.appendChild(el('line', { x1: x, y1: b.y0, x2: x, y2: b.y1, stroke: tv === 0 ? C.grid2 : C.grid, 'stroke-width': 1 }));
      V.text(svg, x, b.y1 + 15, String(tv), { size: 11, fill: C.mute });
    }
    var n = 0;
    for (var wv = Math.ceil(m.wMin / wStep) * wStep; wv <= m.wMax + 1e-9; wv += wStep, n++) {
      var y = m.Y(wv);
      g.appendChild(el('line', { x1: b.x0, y1: y, x2: b.x1, y2: y, stroke: C.grid, 'stroke-width': 1 }));
      if (n % labelEvery === 0) V.text(svg, b.x1 + 5, y + 4, String(wv), { size: 11, fill: C.mute, anchor: 'start' });
    }
    // curves (clipped to the plot box)
    var cg = el('g', { 'clip-path': 'url(#' + clipId + ')' });
    svg.appendChild(cg);
    // example zone
    if (m.zone.pts.length) {
      cg.appendChild(el('path', { d: pathOf(m, m.zone.pts) + 'Z', fill: 'rgba(74,222,128,0.13)', stroke: C.ok, 'stroke-width': 1, 'stroke-dasharray': '4 3', class: 'viz-ps-zone' }));
    }
    m.vLines.forEach(function (l) { cg.appendChild(el('path', { d: pathOf(m, l.pts), fill: 'none', stroke: '#a78bfa', 'stroke-width': 0.9, 'stroke-opacity': 0.55, 'stroke-dasharray': '2 3' })); });
    m.hLines.forEach(function (l) { cg.appendChild(el('path', { d: pathOf(m, l.pts), fill: 'none', stroke: C.warn, 'stroke-width': 0.9, 'stroke-opacity': 0.45 })); });
    m.rh.forEach(function (c) { cg.appendChild(el('path', { d: pathOf(m, c.pts), fill: 'none', stroke: C.cold, 'stroke-width': c.rh === 50 ? 1.3 : 0.9, 'stroke-opacity': c.rh === 50 ? 0.85 : 0.5 })); });
    // area above saturation (fog region) shaded, then the saturation curve
    if (m.sat.length > 1) {
      var fog = pathOf(m, m.sat), lastS = m.sat[m.sat.length - 1];
      fog += 'L' + m.X(lastS[0]).toFixed(1) + ' ' + (b.y0 - 2) + 'L' + (b.x0 - 2) + ' ' + (b.y0 - 2) + 'L' + (b.x0 - 2) + ' ' + m.Y(m.sat[0][1]).toFixed(1) + 'Z';
      cg.appendChild(el('path', { d: fog, fill: '#050c17', 'fill-opacity': 0.85, stroke: 'none' }));
      cg.appendChild(el('path', { d: pathOf(m, m.sat), fill: 'none', stroke: C.cold, 'stroke-width': 2.4, class: 'viz-ps-sat' }));
    }
    svg.appendChild(el('rect', { x: b.x0, y: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0, fill: 'none', stroke: C.grid2, 'stroke-width': 1.2 }));
    // labels of the families (avoid overlaps)
    var used = [];
    function free(x, y, w, h) {
      if (x < b.x0 + 1 || x + w > b.x1 - 1 || y < b.y0 + 1 || y + h > b.y1 - 1) return false;
      for (var k = 0; k < used.length; k++) { var u = used[k]; if (x < u[0] + u[2] && x + w > u[0] && y < u[1] + u[3] && y + h > u[1]) return false; }
      used.push([x, y, w, h]);
      lastBox = [x, y, w, h];
      return true;
    }
    var lastBox = null, labs = [];
    function keep(node) { labs.push({ r: lastBox, el: node }); }
    var lab = el('g', { class: 'viz-ps-labels' });
    svg.appendChild(lab);
    // reserve the state point area first
    if (m.ok && m.inside) used.push([m.screen.x - 10, m.screen.y - 10, 20, 20]);
    m.rh.forEach(function (c) {
      if (m.narrow && c.rh % 20 !== 0 && c.rh !== 50) return;
      var p = lastInside(m, c.pts);
      if (!p) return;
      var txt = c.rh + '%', w = txt.length * 6.4 + 4, lx = p[0] - w - 2, ly = p[1] - 12;
      if (p[0] > b.x1 - 3) { lx = b.x1 - w - 3; ly = p[1] - 13; }
      else if (ly < b.y0 + 2) { lx = p[0] + 3; ly = b.y0 + 3; }      // leaves through the top: label just inside
      if (free(lx, ly, w, 12)) keep(V.text(lab, lx + w / 2, ly + 10, txt, { size: 10.5, fill: C.cold, weight: 600 }));
    });
    m.hLines.forEach(function (l, k) {
      if (m.narrow && k % 2) return;
      var p = firstInside(m, l.pts);   // saturated (upper-left) end, like a printed chart
      if (!p) return;
      var txt = String(Math.round(l.h)), w = txt.length * 6.4 + 4, lx = p[0] - w - 4, ly = p[1] - 14;
      if (p[1] < b.y0 + 4) { lx = p[0] + 3; ly = b.y0 + 3; }
      if (free(lx, ly, w, 12)) keep(V.text(lab, lx + w / 2, ly + 10, txt, { size: 10.5, fill: C.warn }));
    });
    m.vLines.forEach(function (l) {
      var p = firstInside(m, l.pts);
      if (!p) return;
      var txt = V.num(l.v, m.view === 'zoom' ? 2 : 2), w = txt.length * 6 + 4, lx = p[0] + 2, ly = p[1] - 14;
      if (free(lx, ly, w, 12)) keep(V.text(lab, lx + w / 2, ly + 10, txt, { size: 10, fill: '#c4b5fd' }));
    });
    if (m.zone.pts.length && !m.narrow) {
      var zx = m.X(22), zy = m.Y(wRH(22, 56, m.P));
      var zw = t('viz.ps.zone').length * 5.6 + 4;
      if (inBox(m, zx, zy) && free(zx - zw / 2, zy - 6, zw, 12)) keep(V.text(lab, zx, zy + 4, t('viz.ps.zone'), { size: 10, fill: C.ok, dir: UA.lang === 'ar' ? 'rtl' : 'ltr' }));
    }
    // axis titles and pressure
    var rtl = UA.lang === 'ar' ? 'rtl' : 'ltr';
    V.text(svg, (b.x0 + b.x1) / 2, H - 8, t('viz.ps.axT'), { size: 12, fill: C.text, weight: 600, dir: rtl });
    // turned 90°, the glyphs grow towards +x from the baseline: keep the baseline 16 px in so the label is not cut
    var ax = V.text(svg, W - 16, (b.y0 + b.y1) / 2, 'W  g/kg', { size: 12, fill: C.text, weight: 600 });
    ax.setAttribute('transform', 'rotate(90 ' + (W - 16) + ' ' + (b.y0 + b.y1) / 2 + ')');
    V.tag(svg, b.x0 + 4, 15, 'P = ' + V.num(m.P / 1000, 3) + ' kPa', m.pFallback ? 'warn' : null, { anchor: 'start', size: 11 });
    // legend keys (symbols only, words are in the HTML legend)
    // state point
    if (m.ok) {
      // the point's tags win: a curve label they would cover is removed
      var tags = drawPoint(svg, m, t, clipId) || [];
      labs.forEach(function (L) {
        var r = L.r; if (!r) return;
        for (var q = 0; q < tags.length; q++) { var u = tags[q]; if (r[0] < u[0] + u[2] && r[0] + r[2] > u[0] && r[1] < u[1] + u[3] && r[1] + r[3] > u[1]) { if (L.el && L.el.parentNode) L.el.parentNode.removeChild(L.el); return; } }
      });
    }
  }

  function drawPoint(svg, m, t, clipId) {
    var C = V.C, el = V.el, p = m.pt, b = m.box, s = m.screen;
    if (!m.inside) {
      var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      svg.appendChild(el('rect', { x: cx - 130, y: cy - 16, width: 260, height: 30, rx: 6, fill: 'rgba(8,18,32,0.92)', stroke: C.warn }));
      V.text(svg, cx, cy + 4, t('viz.ps.off'), { size: 12, fill: C.warn, weight: 600, dir: UA.lang === 'ar' ? 'rtl' : 'ltr' });
      return;
    }
    var g = el('g', { class: 'viz-ps-point' });
    svg.appendChild(g);
    var cg = el('g', { 'clip-path': 'url(#' + clipId + ')' });
    g.appendChild(cg);
    // enthalpy line through the point
    if (m.hThrough && m.hThrough.length > 1) cg.appendChild(el('path', { d: pathOf(m, m.hThrough), fill: 'none', stroke: C.warn, 'stroke-width': 1.8, 'stroke-dasharray': '6 4' }));
    // dry-bulb drop and W line to the right axis
    cg.appendChild(el('line', { x1: s.x, y1: s.y, x2: s.x, y2: b.y1, stroke: C.hot, 'stroke-width': 1.4, 'stroke-dasharray': '5 4' }));
    cg.appendChild(el('line', { x1: s.x, y1: s.y, x2: b.x1, y2: s.y, stroke: C.text, 'stroke-width': 1.2, 'stroke-dasharray': '5 4', 'stroke-opacity': 0.8 }));
    // dew (or frost) point: horizontal to the saturation curve
    if (m.dew && fin(m.dew.x)) {
      cg.appendChild(el('line', { x1: Math.max(b.x0, m.dew.x), y1: s.y, x2: s.x, y2: s.y, stroke: C.cold, 'stroke-width': 1.8 }));
      if (inBox(m, m.dew.x, m.dew.y)) g.appendChild(el('circle', { cx: m.dew.x, cy: m.dew.y, r: 4, fill: C.bg, stroke: C.cold, 'stroke-width': 2 }));
    }
    g.appendChild(el('circle', { cx: s.x, cy: s.y, r: 9, fill: 'rgba(251,146,60,0.18)', stroke: 'none', class: 'viz-ps-halo' }));
    g.appendChild(el('circle', { cx: s.x, cy: s.y, r: 5.5, fill: C.hot, stroke: '#fff', 'stroke-width': 1.6 }));
    // tags: each tries its preferred spot, then steps up / down until it does not cover an earlier one
    var fs = m.narrow ? 11 : 12, used = [[s.x - 8, s.y - 8, 16, 16]];
    function place(x, y, text, tone, anchor, size, steps) {
      var f = size || fs, w = Math.max(24, String(text).length * f * 0.6 + 12), h = f + f * 0.8 + 4;
      var offs = steps || [0, -22, 22, -44, 44, -66, 66, -88, 88];
      for (var k = 0; k < offs.length; k++) {
        var yy = Math.max(b.y0 + h / 2 + 2, Math.min(b.y1 - h / 2 - 2, y + offs[k]));   // stay inside the plot
        var ax = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
        ax = Math.max(4, Math.min(m.w - w - 4, ax));
        var r = [ax - 2, yy - h / 2 - 2, w + 4, h + 4], hit = false;
        for (var u = 0; u < used.length; u++) { var q = used[u]; if (r[0] < q[0] + q[2] && r[0] + r[2] > q[0] && r[1] < q[1] + q[3] && r[1] + r[3] > q[1]) { hit = true; break; } }
        if (!hit) { used.push(r); V.tag(g, ax, yy, text, tone, { anchor: 'start', size: f }); return true; }
      }
      return false;
    }
    var right = s.x < (b.x0 + b.x1) / 2, ax0 = s.x + (right ? 12 : -12), anc = right ? 'start' : 'end';
    var up = s.y - 28 >= b.y0 + 30;
    place(ax0, up ? s.y - 28 : s.y + 28, V.num(p.T, 1) + ' °C · ' + V.num(p.RH, 0) + ' %', 'hot', anc);
    place(ax0, up ? s.y - 50 : s.y + 50, 'h ' + V.num(p.h, 1) + ' kJ/kg', 'warn', anc);
    place(b.x1 - 4, s.y - 13 < b.y0 + 8 ? s.y + 13 : s.y - 13, 'W ' + V.num(p.Wg, 2), null, 'end');
    if (m.dew && fin(m.dew.x) && inBox(m, m.dew.x, m.dew.y)) {
      var dl = (p.basis === 'frost' ? 'Tf ' : 'Tdp ') + V.num(p.Tdp, 1) + ' °C';
      place(Math.max(b.x0 + 4, m.dew.x - 4), m.dew.y + 18 > b.y1 - 8 ? m.dew.y - 18 : m.dew.y + 18, dl, 'cold', m.dew.x - 4 < b.x0 + 70 ? 'start' : 'end');
    }
    // T on the bottom axis, only where it is free
    place(s.x, b.y1 - 11, 'T ' + V.num(p.T, 1), 'hot', 'middle', 10.5, [0]);
    return used;
  }

  function create(t) {
    var uid = ++seq;
    var state = { view: UA.storage.get('viz.psychro.view', 'chart'), input: null, res: null, m: null };
    var cards = UA.h('div', { class: 'viz-cards-wrap' });
    var stage = UA.h('div', { class: 'viz-stage is-plan viz-ps-stage' });
    var svg = V.svg(640, 440, 'viz-psychro');
    stage.appendChild(svg);
    var legend = UA.h('div', { class: 'viz-ps-legend' },
      [['sat', 'viz-ps-k-sat'], ['rh', 'viz-ps-k-rh'], ['h', 'viz-ps-k-h'], ['v', 'viz-ps-k-v'], ['zone', 'viz-ps-k-zone'], ['dew', 'viz-ps-k-dew']].map(function (k) {
        return UA.h('span', { class: 'viz-ps-key' }, UA.h('i', { class: k[1], 'aria-hidden': 'true' }), t('viz.ps.lg.' + k[0]));
      }));
    var notes = UA.h('div', { class: 'viz-ps-notes' });
    function drawNow() {
      V.clear(svg);
      var cw = svg.getBoundingClientRect().width || 640;
      var W = Math.round(Math.max(340, Math.min(720, cw)));
      var H = Math.round(W * (cw < 520 ? 0.95 : 0.7));
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      var m = state.m = model(state.input || {}, state.res, { w: W, h: H, view: state.view });
      svg.setAttribute('aria-label', m.ok ? t('viz.ps.aria', { T: V.num(m.pt.T, 1), RH: V.num(m.pt.RH, 0), W: V.num(m.pt.Wg, 2) }) : t('viz.ps.title'));
      draw(svg, m, t, uid);
      if (!m.ok) {
        var bw = Math.min(W - 40, 330);
        svg.appendChild(V.el('rect', { x: W / 2 - bw / 2, y: H / 2 - 18, width: bw, height: 32, rx: 6, fill: 'rgba(8,18,32,0.92)', stroke: V.C.warn }));
        V.text(svg, W / 2, H / 2 + 3, t('viz.ps.need'), { size: 13, fill: V.C.warn, weight: 600, dir: UA.lang === 'ar' ? 'rtl' : 'ltr' });
      }
    }
    var redraw = V.throttle(drawNow);
    var p = V.panel({
      title: t('viz.ps.title'),
      tabs: [['chart', t('viz.ps.tabChart')], ['zoom', t('viz.ps.tabZoom')]],
      tab: state.view,
      onTab: function (id) { state.view = id; UA.storage.set('viz.psychro.view', id); drawNow(); },
      foot: t('viz.ps.foot')
    });
    p.body.appendChild(cards);
    p.body.appendChild(stage);
    p.body.appendChild(legend);
    p.body.appendChild(notes);
    function update(input, res) {
      state.input = input; state.res = res && res.ok ? res : null;
      var m = model(input || {}, state.res, { view: state.view });
      cards.innerHTML = '';
      var pt = m.pt;
      cards.appendChild(V.cards([
        { label: t('viz.ps.cW'), value: pt ? V.num(pt.Wg, 2) : '—', unit: 'g/kg', sub: pt ? V.num(pt.W, 5) + ' kg/kg' : t('viz.ps.need'), tone: 'cold' },
        { label: t('viz.ps.cH'), value: pt ? V.num(pt.h, 2) : '—', unit: 'kJ/kg', sub: pt ? 'ρ ' + V.num(pt.rho, 3) + ' kg/m³' : '', tone: 'warn' },
        { label: pt && pt.basis === 'frost' ? t('viz.ps.cTf') : t('viz.ps.cTdp'), value: pt ? V.num(pt.Tdp, 2) : '—', unit: '°C', sub: pt ? 'v ' + V.num(pt.v, 3) + ' m³/kg' : '', tone: 'ok' }
      ]));
      notes.innerHTML = '';
      var list = [];
      if (m.pFallback) list.push({ text: t('viz.ps.n.p'), tone: 'warn' });
      if (pt && !(pt.Wg >= 0 && pt.Wg < 400)) list.push({ text: t('viz.ps.n.boil'), tone: 'warn' });
      if (pt && pt.RH >= 100) list.push({ text: t('viz.ps.n.sat'), tone: 'cold' });
      var nn = V.notes(t('viz.ps.notes'), list);
      if (nn) notes.appendChild(nn);
      redraw();
    }
    return { node: p.node, update: update, redrawNow: drawNow, state: state };
  }

  UA.viz.psychro = { model: model, create: create, _wOfH: wOfH, _specVol: specVol };
})();

(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    'viz.ps.title': 'المخطط السايكرومتري — مرسوم من معادلات البرنامج عند الضغط المدخل', 'viz.ps.tabChart': 'المخطط الكامل', 'viz.ps.tabZoom': 'تكبير حول النقطة',
    'viz.ps.foot': 'الرسم يتحدث وأنت تكتب. المنحنيات محسوبة بنفس معادلات الجدول (Hyland-Wexler) عند الضغط المدخل؛ المنطقة الخضراء مثال توضيحي فقط وليست مواصفة.',
    'viz.ps.axT': 'درجة الحرارة الجافة T (°C)', 'viz.ps.zone': 'منطقة مثال', 'viz.ps.off': 'النقطة خارج حدود المخطط',
    'viz.ps.need': 'أدخل الحرارة والرطوبة النسبية لرسم النقطة', 'viz.ps.aria': 'مخطط سايكرومتري: {T} °C و{RH} % ، W = {W} g/kg',
    'viz.ps.cW': 'الرطوبة المطلقة W', 'viz.ps.cH': 'الإنثالبي h', 'viz.ps.cTdp': 'نقطة الندى', 'viz.ps.cTf': 'نقطة الصقيع',
    'viz.ps.lg.sat': 'منحنى التشبع \u2066100 %\u2069', 'viz.ps.lg.rh': 'رطوبة نسبية \u206610–90 %\u2069', 'viz.ps.lg.h': 'إنثالبي ثابت kJ/kg', 'viz.ps.lg.v': 'حجم نوعي m³/kg',
    'viz.ps.lg.zone': 'منطقة مثال \u206620–24 °C, 30–60 %\u2069', 'viz.ps.lg.dew': 'خط نقطة الندى',
    'viz.ps.notes': 'ملاحظات', 'viz.ps.n.p': 'الضغط المدخل خارج \u206650000–150000 Pa\u2069، فالمخطط مرسوم عند الضغط القياسي 101325 Pa.',
    'viz.ps.n.boil': 'عند هذه الحرارة والضغط يقترب بخار الماء من ضغط الهواء الكلي؛ النقطة خارج نطاق المخطط.',
    'viz.ps.n.sat': 'الهواء مشبع (\u2066RH 100 %\u2069): نقطة الندى = الحرارة الجافة، ويبدأ التكثف.'
  });
  UA.addStrings('en', {
    'viz.ps.title': 'Psychrometric chart — drawn from the app equations at the entered pressure', 'viz.ps.tabChart': 'Full chart', 'viz.ps.tabZoom': 'Close-up',
    'viz.ps.foot': 'The chart follows what you type. Curves use the same equations as the table (Hyland-Wexler) at the entered pressure; the green zone is an illustrative example, not a specification.',
    'viz.ps.axT': 'Dry-bulb temperature T (°C)', 'viz.ps.zone': 'example zone', 'viz.ps.off': 'State point is outside the chart',
    'viz.ps.need': 'Enter temperature and RH to plot the point', 'viz.ps.aria': 'Psychrometric chart: {T} °C, {RH} % RH, W = {W} g/kg',
    'viz.ps.cW': 'Humidity ratio W', 'viz.ps.cH': 'Enthalpy h', 'viz.ps.cTdp': 'Dew point', 'viz.ps.cTf': 'Frost point',
    'viz.ps.lg.sat': 'Saturation 100 %', 'viz.ps.lg.rh': 'RH 10–90 %', 'viz.ps.lg.h': 'Constant enthalpy kJ/kg', 'viz.ps.lg.v': 'Specific volume m³/kg',
    'viz.ps.lg.zone': 'Example zone 20–24 °C, 30–60 %', 'viz.ps.lg.dew': 'Dew-point line',
    'viz.ps.notes': 'Notes', 'viz.ps.n.p': 'Entered pressure is outside 50000–150000 Pa, so the chart is drawn at standard pressure 101325 Pa.',
    'viz.ps.n.boil': 'At this temperature and pressure the vapour pressure approaches the total pressure; the point is off the chart.',
    'viz.ps.n.sat': 'Saturated air (RH 100 %): dew point equals dry bulb, condensation starts.'
  });
})();
