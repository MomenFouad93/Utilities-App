/* Utilities App - HVAC pictures (v1.6): load breakdown (sensible / latent by component), air handling unit
 * schematic with the airflows and states, a room section with heat-gain arrows sized by their share, and the
 * cleanroom view (pressure cascade sketch + contaminant recovery curve). Namespace: UA.viz.hvac. SPEC 9.
 * model(input, res, cInput, cRes) is pure (tested in Node). Engine numbers are copied as they are; values this
 * file derives (mixed air, return air, condensate) use the engine psychro functions and are kept in m.ahu.derived
 * and shown with "≈".
 */
(function () {
  'use strict';
  var UA = window.UA;
  var V = UA.viz;
  var KW_PER_TR = 3.51685;     // 1 ton of refrigeration = 12 000 Btu/h
  var HFG = 2454;              // kJ/kg, latent heat of water near 20 °C (condensate estimate)
  var PARTS = ['wall', 'roof', 'glaze', 'solar', 'oa', 'people', 'light', 'equip'];

  function fin(x) { return typeof x === 'number' && isFinite(x); }

  function model(input, res, cInput, cRes) {
    input = input || {}; cInput = cInput || {};
    // the pictures use the psychrometric range of the app (-60 to 100 °C); outside it nothing is drawn
    var inRange = function (x) { return typeof x !== 'number' || !isFinite(x) || (x >= -60 && x <= 100); };
    var m = { ok: !!(res && res.ok) && inRange(input.tOut) && inRange(input.tIn), cOk: !!(cRes && cRes.ok) };
    if (m.ok) {
      var src = {
        wall: [res.qWall, 0], roof: [res.qRoof, 0], glaze: [res.qGlaze, 0], solar: [res.qSolar, 0],
        oa: [res.qOaS, res.qOaL], people: [res.qPeS, res.qPeL], light: [res.qLight, 0], equip: [res.qEq, 0]
      };
      var maxAbs = 0;
      m.parts = PARTS.map(function (k) {
        var s = src[k][0], l = src[k][1], tot = s + l;
        maxAbs = Math.max(maxAbs, Math.abs(tot), Math.abs(s) + Math.abs(l));
        return { key: k, s: s, l: l, total: tot, share: res.Qt !== 0 ? tot / res.Qt : 0, pctOk: res.Qt > 0 };
      });
      m.maxAbs = maxAbs;
      m.parts.forEach(function (p) { p.wS = maxAbs > 0 ? Math.abs(p.s) / maxAbs : 0; p.wL = maxAbs > 0 ? Math.abs(p.l) / maxAbs : 0; });
      m.Qt = res.Qt; m.Qtotal = res.Qtotal; m.Qs = res.Qs; m.Ql = res.Ql; m.shr = res.shr; m.Vsup = res.Vsup; m.ach = res.ach;
      m.Qroom = res.Qroom; m.Qcoil = res.Qcoil_s; m.rhoI = res.rhoI;
      m.TR = res.Qtotal / KW_PER_TR;
      m.floor = fin(input.floorArea) ? input.floorArea : 0;
      m.kwm2 = m.floor > 0 ? res.Qtotal / m.floor : null;
      m.sShare = res.Qt !== 0 ? res.Qs / res.Qt : null;
      // air handling unit: inputs and engine numbers as they are
      var a = m.ahu = { To: input.tOut, RHo: input.rhOut, Ti: input.tIn, RHi: input.rhIn, Voa: input.oaFlow, Vsup: res.Vsup,
        Ts: input.tIn - (fin(input.dTs) ? input.dTs : 10), heating: input.tOut < input.tIn, derived: {} };
      // derived with the engine psychro functions (shown with ≈)
      var psy = UA.calc.psychro, d = a.derived;
      if (res.Vsup > 0 && input.oaFlow >= 0 && input.oaFlow <= res.Vsup) {
        var x = input.oaFlow / res.Vsup;
        var wo = psy.wFromRH(input.tOut, input.rhOut), wi = psy.wFromRH(input.tIn, input.rhIn);
        var ho = psy.enthalpy(input.tOut, wo), hi = psy.enthalpy(input.tIn, wi);
        var wm = x * wo + (1 - x) * wi, hm = x * ho + (1 - x) * hi;
        var e0 = psy.enthalpy(0, wm), e1 = psy.enthalpy(1, wm);       // enthalpy is linear in T at fixed W
        d.xOa = x; d.Vra = res.Vsup - input.oaFlow; d.Wmix = wm; d.hMix = hm; d.Tmix = (hm - e0) / (e1 - e0);
      }
      if (res.Ql > 0) d.condKgH = res.Ql * 3600 / HFG;
    }
    if (m.cOk) {
      var ach = cRes.ach;
      m.clean = { ach: ach, trecMin: cRes.trecMin, trecH: cRes.trecH, V: cInput.roomVolume, Vsup: cInput.supplyFlow,
        decay: function (tMin) { return Math.exp(-ach * tMin / 60); } };
    }
    return m;
  }

  /* ---------- small drawing helpers ---------- */
  var el = function (a, b, c) { return V.el(a, b, c); };
  function arrow(parent, x1, y1, x2, y2, col, w, opts) {
    opts = opts || {};
    var dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    var hl = Math.max(8, w * 2.2), hw = Math.max(5, w * 1.7);
    var bx = x2 - ux * hl, by = y2 - uy * hl;
    parent.appendChild(el('line', { x1: x1, y1: y1, x2: bx, y2: by, stroke: col, 'stroke-width': w, 'stroke-linecap': 'round',
      'stroke-dasharray': opts.dash || null, class: opts.flow ? 'viz-flow' : null }));
    parent.appendChild(el('polygon', { points: [x2, y2, bx - uy * hw, by + ux * hw, bx + uy * hw, by - ux * hw].map(function (v) { return v.toFixed(1); }).join(' '), fill: col }));
  }
  function words(parent, x, y, text, o) {
    o = o || {};
    return V.text(parent, x, y, text, { size: o.size || 12, fill: o.fill || V.C.text, weight: o.weight || 600, anchor: o.anchor || 'middle', dir: UA.lang === 'ar' ? 'rtl' : 'ltr' });
  }
  function sign(x) { return x > 0 ? '+' : ''; }

  /* ---------- (b) air handling unit ---------- */
  function drawAhu(svg, m, t, W, narrow) {
    var C = V.C, a = m.ahu, d = a.derived;
    var top = narrow ? 96 : 86, ch = narrow ? 66 : 84, x0 = narrow ? 50 : 76, x1 = W - 12;
    var gap = narrow ? 104 : 96, roomTop = top + ch + gap, roomH = narrow ? 112 : 120, H = roomTop + roomH + 14;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    V.grid(svg, W, H, 20);
    var wts = [['mix', 1.25], ['filter', 0.7], ['cool', 1.1], ['heat', 0.9], ['fan', 1.25]], sumW = 0;
    wts.forEach(function (q) { sumW += q[1]; });
    var S = {}, cx = x0;
    wts.forEach(function (q) { var w = (x1 - x0) * q[1] / sumW; S[q[0]] = { x0: cx, x1: cx + w, c: cx + w / 2, w: w }; cx += w; });
    var midY = top + ch / 2, bot = top + ch;
    // casing
    svg.appendChild(el('rect', { x: x0, y: top, width: x1 - x0, height: ch, rx: 4, fill: '#13263d', stroke: C.steel, 'stroke-width': 1.6 }));
    wts.slice(1).forEach(function (q) { svg.appendChild(el('line', { x1: S[q[0]].x0, y1: top, x2: S[q[0]].x0, y2: bot, stroke: C.wallDark, 'stroke-width': 1 })); });
    // flow line through the unit
    arrow(svg, x0 + 8, midY, x1 - 6, midY, 'rgba(207,227,255,0.35)', 2, { dash: '7 6', flow: true });
    // filter: pleats
    var f = S.filter, pl = [];
    for (var i = 0; i <= 8; i++) pl.push((f.x0 + f.w * (i % 2 ? 0.7 : 0.3)).toFixed(1) + ',' + (top + 6 + i * (ch - 12) / 8).toFixed(1));
    svg.appendChild(el('polyline', { points: pl.join(' '), fill: 'none', stroke: '#e5e7eb', 'stroke-width': 1.6 }));
    // cooling coil: fins + drain pan + condensate
    var c = S.cool, cw = Math.min(c.w * 0.55, 46);
    svg.appendChild(el('rect', { x: c.c - cw / 2, y: top + 6, width: cw, height: ch - 18, fill: 'rgba(56,189,248,0.18)', stroke: C.cold, 'stroke-width': 1.4 }));
    for (var j = 1; j < 7; j++) { var fx = c.c - cw / 2 + j * cw / 7; svg.appendChild(el('line', { x1: fx, y1: top + 7, x2: fx, y2: bot - 13, stroke: C.cold, 'stroke-width': 0.8 })); }
    svg.appendChild(el('path', { d: 'M' + (c.c - cw / 2 - 5) + ' ' + (bot - 9) + 'h' + (cw + 10) + 'v5h-' + (cw + 10) + 'z', fill: C.cold2, stroke: 'none' }));
    if (fin(d.condKgH)) {
      svg.appendChild(el('line', { x1: c.c, y1: bot - 4, x2: c.c, y2: bot + 22, stroke: C.cold, 'stroke-width': 2 }));
      svg.appendChild(el('path', { d: 'M' + c.c + ' ' + (bot + 26) + 'q-4 6 0 9q4 -3 0 -9z', fill: C.cold, class: 'viz-hv-drip' }));
      V.tag(svg, c.c + 8, bot + 30, '≈ ' + V.num(d.condKgH, 1) + ' kg/h', 'cold', { anchor: 'start', size: narrow ? 10.5 : 11.5, bounds: [W, H] });
    }
    // heating coil
    var h = S.heat, hw = Math.min(h.w * 0.5, 36), hp = 'M' + (h.c - hw / 2) + ' ' + (top + 8);
    for (var k = 0; k < 6; k++) hp += 'h' + hw + 'v' + ((ch - 16) / 12) + 'h-' + hw + 'v' + ((ch - 16) / 12);
    svg.appendChild(el('path', { d: hp, fill: 'none', stroke: C.hot, 'stroke-width': 1.6, 'stroke-opacity': a.heating ? 1 : 0.35 }));
    // fan
    var fn = S.fan, r = Math.min(fn.w, ch) * 0.33;
    svg.appendChild(el('circle', { cx: fn.c, cy: midY, r: r, fill: '#0b1726', stroke: C.unit, 'stroke-width': 1.6 }));
    var blades = el('g', { class: 'viz-hv-spin' });
    for (var b = 0; b < 3; b++) {
      var an = b * 2 * Math.PI / 3;
      blades.appendChild(el('path', { d: 'M' + fn.c + ' ' + midY + ' Q' + (fn.c + Math.cos(an + 0.6) * r * 0.9) + ' ' + (midY + Math.sin(an + 0.6) * r * 0.9) + ' ' + (fn.c + Math.cos(an) * r * 0.85) + ' ' + (midY + Math.sin(an) * r * 0.85) + 'Z', fill: C.steel }));
    }
    svg.appendChild(blades);
    svg.appendChild(el('circle', { cx: fn.c, cy: midY, r: 3, fill: C.unit }));
    // mixing box: dampers
    var mx = S.mix;
    var rx = mx.x0 + mx.w * 0.66, dw = narrow ? 14 : 18;
    // outdoor air intake (left wall) with louver
    var oaY = top + ch * 0.7;
    for (var lv = 0; lv < 3; lv++) svg.appendChild(el('line', { x1: x0 - 3, y1: oaY - 12 + lv * 8, x2: x0 + 5, y2: oaY - 6 + lv * 8, stroke: C.steel, 'stroke-width': 1.4 }));
    arrow(svg, 4, oaY, x0 + 14, oaY, C.hot, 3, { dash: '8 5', flow: true });
    // room
    var rL = 12, rR = W - 12;
    svg.appendChild(el('rect', { x: rL, y: roomTop, width: rR - rL, height: roomH, rx: 4, fill: 'rgba(29,79,122,0.35)', stroke: C.cold, 'stroke-width': 1.4 }));
    // return duct (room -> mixing box) and exhaust branch
    svg.appendChild(el('rect', { x: rx - dw / 2, y: bot, width: dw, height: roomTop - bot, fill: '#13263d', stroke: C.steel, 'stroke-width': 1.2 }));
    arrow(svg, rx, roomTop + 4, rx, bot + 8, C.ok, 2.4, { dash: '7 5', flow: true });
    var eaY = bot + gap * 0.52;
    svg.appendChild(el('rect', { x: 2, y: eaY - dw / 2, width: rx - dw / 2 - 2, height: dw, fill: '#13263d', stroke: C.steel, 'stroke-width': 1.2 }));
    arrow(svg, rx - dw / 2, eaY, 4, eaY, C.warn, 2.4, { dash: '7 5', flow: true });
    // supply duct (fan -> room) and diffuser
    var sx = fn.c;
    svg.appendChild(el('rect', { x: sx - dw / 2, y: bot, width: dw, height: roomTop - bot, fill: '#13263d', stroke: C.steel, 'stroke-width': 1.2 }));
    arrow(svg, sx, bot + 2, sx, roomTop + 18, C.cold, 2.6, { dash: '7 5', flow: true });
    svg.appendChild(el('rect', { x: sx - dw, y: roomTop - 2, width: dw * 2, height: 5, fill: C.unit }));
    [-1, 1].forEach(function (s2) { arrow(svg, sx + s2 * dw * 0.6, roomTop + 6, sx + s2 * dw * 2.2, roomTop + 30, C.cold, 1.6, { dash: '4 4', flow: true }); });
    svg.appendChild(el('rect', { x: rx - dw, y: roomTop - 2, width: dw * 2, height: 5, fill: C.steel }));
    // component names above the casing (alternate heights on a phone)
    var names = { mix: 'viz.hv.a.mix', filter: 'viz.hv.a.filter', cool: 'viz.hv.a.cool', heat: 'viz.hv.a.heat', fan: 'viz.hv.a.fan' };
    wts.forEach(function (q, n) {
      var yy = narrow && n % 2 ? top - 22 : top - 7;
      words(svg, S[q[0]].c, yy, t(names[q[0]]), { size: narrow ? 10.5 : 11.5, fill: q[0] === 'heat' && !a.heating ? C.mute : C.text });
    });
    // tags (numbers, ltr)
    var fs = narrow ? 10.5 : 12, B = [W, H];
    V.tag(svg, 4, 16, 'OA ' + V.num(a.To, 1) + ' °C · ' + V.num(a.RHo, 0) + ' %', 'hot', { anchor: 'start', size: fs, bounds: B });
    V.tag(svg, 4, 40, 'V_oa ' + V.num(a.Voa, 3) + ' m³/s', 'hot', { anchor: 'start', size: fs, bounds: B });
    V.tag(svg, W - 4, 16, 'SA ' + V.num(a.Vsup, 3) + ' m³/s', 'cold', { anchor: 'end', size: fs, bounds: B });
    V.tag(svg, W - 4, 40, 'Q ' + V.num(m.Qtotal, 2) + ' kW · ' + V.num(m.TR, 2) + ' TR', 'ok', { anchor: 'end', size: fs, bounds: B });
    V.tag(svg, 4, eaY + 22, 'EA ≈ ' + V.num(a.Voa, 2) + (narrow ? '' : ' m³/s'), 'warn', { anchor: 'start', size: fs, bounds: B });
    if (fin(d.Tmix)) V.tag(svg, rx + dw / 2 + 6, bot + 14, '≈ ' + V.num(d.Tmix, 1) + ' °C', null, { anchor: 'start', size: fs, bounds: B });
    if (fin(d.Vra)) V.tag(svg, rx + dw / 2 + 6, roomTop - 14, 'RA ≈ ' + V.num(d.Vra, 2) + ' m³/s', 'ok', { anchor: 'start', size: fs, bounds: B });
    if (m.Qroom > 0) V.tag(svg, sx - dw / 2 - 6, bot + gap * 0.5, 'Ts ' + V.num(a.Ts, 1) + ' °C', 'cold', { anchor: 'end', size: fs, bounds: B });
    // room text
    var rc = (rL + rR) / 2;
    words(svg, rc, roomTop + 26, t('viz.hv.a.room'), { size: 12, fill: C.dim });
    V.tag(svg, rc, roomTop + 50, 'Ti ' + V.num(a.Ti, 1) + ' °C · ' + V.num(a.RHi, 0) + ' %', 'ok', { size: fs + 1, bounds: B });
    V.tag(svg, rc, roomTop + 78, 'Q_room_s ' + V.num(m.Qroom, 2) + ' kW' + (fin(m.ach) ? ' · ' + V.num(m.ach, 1) + ' ACH' : ''), null, { size: fs, bounds: B });
    return H;
  }

  /* ---------- (c) room section with heat-gain arrows ---------- */
  function drawRoom(svg, m, t, W, narrow) {
    var C = V.C, H = Math.round(narrow ? W * 1.12 : W * 0.66);
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    V.grid(svg, W, H, 20);
    var L = W * (narrow ? 0.2 : 0.24), R = W * (narrow ? 0.84 : 0.8), top = H * (narrow ? 0.34 : 0.34), gy = H - 34;
    var P = {}; m.parts.forEach(function (p) { P[p.key] = p; });
    var ww = function (p) { return 1.6 + 11 * Math.min(1, Math.abs(p.share)); };
    var tone = function (p) { return p.total < 0 ? C.cold : C.hot; };
    var fs = narrow ? 10.5 : 11.5, B = [W, H];
    var tagTxt = function (p) { return sign(p.total) + V.num(p.total, 2) + ' kW' + (p.pctOk ? ' · ' + V.num(p.share * 100, 0) + '%' : ''); };
    // ground and structure
    svg.appendChild(el('rect', { x: 0, y: gy, width: W, height: H - gy, fill: '#0d1d30' }));
    svg.appendChild(el('line', { x1: 0, y1: gy, x2: W, y2: gy, stroke: C.wallDark, 'stroke-width': 2 }));
    svg.appendChild(el('rect', { x: L, y: top, width: R - L, height: gy - top, fill: 'rgba(29,79,122,0.28)', stroke: 'none' }));
    svg.appendChild(el('rect', { x: L - 10, y: top - 12, width: R - L + 20, height: 12, fill: C.wallDark, stroke: C.wall, 'stroke-width': 1 }));   // roof slab
    var winT = top + (gy - top) * 0.22, winB = top + (gy - top) * 0.62;
    svg.appendChild(el('rect', { x: L - 8, y: top, width: 8, height: winT - top, fill: C.wall }));
    svg.appendChild(el('rect', { x: L - 8, y: winT, width: 8, height: winB - winT, fill: 'rgba(56,189,248,0.45)', stroke: C.cold, 'stroke-width': 1 }));
    svg.appendChild(el('rect', { x: L - 8, y: winB, width: 8, height: gy - winB, fill: C.wall }));
    svg.appendChild(el('rect', { x: R, y: top, width: 8, height: gy - top, fill: C.wall }));
    // sun and solar gain through the glazing
    var sunX = W * 0.07 + 10, sunY = top - (narrow ? 70 : 56);
    sunY = Math.max(22, sunY);
    svg.appendChild(el('circle', { cx: sunX, cy: sunY, r: 11, fill: C.warn }));
    for (var q = 0; q < 8; q++) { var an = q * Math.PI / 4; svg.appendChild(el('line', { x1: sunX + Math.cos(an) * 14, y1: sunY + Math.sin(an) * 14, x2: sunX + Math.cos(an) * 19, y2: sunY + Math.sin(an) * 19, stroke: C.warn, 'stroke-width': 2 })); }
    var sol = P.solar, gl = P.glaze, rf = P.roof, wl = P.wall, oa = P.oa, pe = P.people, li = P.light, eq = P.equip;
    if (sol.total !== 0) arrow(svg, sunX + 14, sunY + 14, L + 18, winT + (winB - winT) * 0.35, C.warn, ww(sol));
    // glazing conduction (horizontal into the window)
    if (gl.total !== 0) {
      var gyA = winT + (winB - winT) * 0.75;
      if (gl.total > 0) arrow(svg, 6, gyA, L + 14, gyA, tone(gl), ww(gl)); else arrow(svg, L + 14, gyA, 6, gyA, tone(gl), ww(gl));
    }
    // roof: three arrows through the slab
    if (rf.total !== 0) for (var r = 0; r < 3; r++) {
      var rxp = L + (R - L) * (0.18 + r * 0.16);
      if (rf.total > 0) arrow(svg, rxp, top - 46, rxp, top + 16, tone(rf), ww(rf)); else arrow(svg, rxp, top + 16, rxp, top - 46, tone(rf), ww(rf));
    }
    // wall (right side, horizontal)
    var wyA = top + (gy - top) * 0.42;
    if (wl.total !== 0) { if (wl.total > 0) arrow(svg, W - 4, wyA, R - 14, wyA, tone(wl), ww(wl)); else arrow(svg, R - 14, wyA, W - 4, wyA, tone(wl), ww(wl)); }
    // outdoor air duct through the roof
    var dx = R - (R - L) * 0.16, dwid = 16;
    svg.appendChild(el('rect', { x: dx - dwid / 2, y: top - 52, width: dwid, height: 52 + 6, fill: '#13263d', stroke: C.steel, 'stroke-width': 1.2 }));
    if (oa.total !== 0) arrow(svg, dx, top - 48, dx, top + 30, oa.total > 0 ? C.hot : C.cold, ww(oa), { dash: '7 5', flow: true });
    // lights under the ceiling
    var nl = 3;
    for (var n = 0; n < nl; n++) {
      var lx = L + (R - L) * (0.24 + n * 0.2);
      svg.appendChild(el('rect', { x: lx - 14, y: top + 2, width: 28, height: 5, fill: C.warn, 'fill-opacity': li.total > 0 ? 0.9 : 0.3 }));
      if (li.total > 0) arrow(svg, lx, top + 9, lx, top + 34, C.warn, Math.max(1.4, ww(li) * 0.6));
    }
    // people (simple figures), up to 6 drawn
    var nP = Math.max(0, Math.min(6, Math.round(fin(m.people) ? m.people : 0)));
    var px0 = L + (R - L) * 0.12, pw = (R - L) * 0.07;
    for (var k = 0; k < nP; k++) {
      var fx = px0 + k * pw, fy = gy;
      svg.appendChild(el('circle', { cx: fx, cy: fy - 34, r: 4.5, fill: C.unit }));
      svg.appendChild(el('path', { d: 'M' + fx + ' ' + (fy - 29) + 'v15m0 0l-5 14m5 -14l5 14M' + (fx - 6) + ' ' + (fy - 23) + 'h12', stroke: C.unit, 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' }));
    }
    var pcx = px0 + Math.max(0, nP - 1) * pw / 2;
    if (pe.total !== 0) arrow(svg, pcx, gy - 44, pcx, gy - 44 - (narrow ? 26 : 34), C.hot, ww(pe));
    // equipment box with heat waves
    var ex = L + (R - L) * 0.74, ew = Math.min(46, (R - L) * 0.16), eh = 30;
    svg.appendChild(el('rect', { x: ex - ew / 2, y: gy - eh, width: ew, height: eh, rx: 2, fill: '#1e3a5f', stroke: C.steel, 'stroke-width': 1.2 }));
    svg.appendChild(el('rect', { x: ex - ew / 2 + 5, y: gy - eh + 5, width: ew - 10, height: 8, fill: C.ok, 'fill-opacity': 0.6 }));
    if (eq.total !== 0) arrow(svg, ex, gy - eh - 4, ex, gy - eh - (narrow ? 30 : 38), C.hot, ww(eq));
    // labels: name (words) above the number tag
    function lab(x, y, key, p, anchor) {
      var a2 = anchor || 'middle';
      words(svg, x, y - 12, t('viz.hv.p.' + key), { size: fs, fill: C.text, anchor: a2 === 'start' ? (UA.lang === 'ar' ? 'end' : 'start') : a2 === 'end' ? (UA.lang === 'ar' ? 'start' : 'end') : 'middle' });
      V.tag(svg, x, y + 6, tagTxt(p), p.total < 0 ? 'cold' : (p.key === 'oa' || p.key === 'people') && p.l > 0 ? 'warn' : 'hot', { anchor: a2, size: fs, bounds: B });
    }
    lab(4, Math.max(30, sunY - 36), 'solar', sol, 'start');
    lab(Math.max(48, L * 0.5), winB + (narrow ? 34 : 30), 'glaze', gl);
    lab(L + (R - L) * 0.34, top - (narrow ? 66 : 64), 'roof', rf);
    lab(Math.min(W - 48, (R + W) / 2 + 4), narrow ? wyA - 26 : wyA + 32, 'wall', wl);
    lab(dx, top - (narrow ? 104 : 98), 'oa', oa, narrow ? 'end' : 'middle');
    lab(L + (R - L) * 0.5, top + (narrow ? 58 : 60), 'light', li);
    lab(Math.max(L + 40, pcx), gy - (narrow ? 100 : 108), 'people', pe);
    lab(Math.min(R - 30, ex), gy - eh - (narrow ? 60 : 70), 'equip', eq);
    return H;
  }

  /* ---------- (d) cleanroom: pressure cascade sketch + recovery curve ---------- */
  function drawClean(svg, m, t, W, narrow) {
    var C = V.C, c = m.clean, H = Math.round(narrow ? W * 1.3 : W * 0.86);
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    V.grid(svg, W, H, 20);
    var fs = narrow ? 10.5 : 12, B = [W, H];
    // cascade (plan): corridor | airlock | cleanroom, pressures rise to the right; leakage flows from high to low
    var cy0 = 46, cy1 = Math.round(H * (narrow ? 0.4 : 0.42));
    words(svg, W / 2, 20, t('viz.hv.c.cascade'), { size: fs + 1, fill: C.warn });
    var xs = [10, W * 0.3, W * 0.52, W - 10];
    var rooms = [['corr', '0 Pa', C.steel], ['lock', '+10…15 Pa', C.cold], ['clean', '+20…30 Pa', C.ok]];
    rooms.forEach(function (rm, i) {
      var x0 = xs[i], x1 = xs[i + 1];
      svg.appendChild(el('rect', { x: x0, y: cy0, width: x1 - x0, height: cy1 - cy0, fill: i === 2 ? 'rgba(74,222,128,0.10)' : 'rgba(56,189,248,0.06)', stroke: rm[2], 'stroke-width': 1.6 }));
      words(svg, (x0 + x1) / 2, cy0 + 18, t('viz.hv.c.' + rm[0]), { size: fs, fill: C.text });
      V.tag(svg, (x0 + x1) / 2, cy0 + 40, rm[1], i ? 'ok' : null, { size: fs, bounds: B });
    });
    // HEPA terminals in the cleanroom ceiling (plan squares) with down-flow marks
    var hx0 = xs[2] + 12, hx1 = xs[3] - 12, nH = narrow ? 3 : 4, yH = cy0 + 58;
    for (var i = 0; i < nH; i++) {
      var hx = hx0 + (i + 0.5) * (hx1 - hx0) / nH, s = narrow ? 16 : 20;
      svg.appendChild(el('rect', { x: hx - s / 2, y: yH, width: s, height: s, fill: 'none', stroke: C.cold, 'stroke-width': 1.3 }));
      svg.appendChild(el('path', { d: 'M' + (hx - s / 2) + ' ' + yH + 'l' + s + ' ' + s + 'm0 -' + s + 'l-' + s + ' ' + s, stroke: C.cold, 'stroke-width': 0.8 }));
    }
    // doors with leakage arrows (right to left = high to low)
    [1, 2].forEach(function (k) {
      var x = xs[k], y = cy1 - (cy1 - cy0) * 0.28;
      svg.appendChild(el('rect', { x: x - 3, y: y - 14, width: 6, height: 28, fill: C.bg }));
      arrow(svg, x + 22, y, x - 22, y, C.warn, 2.4, { dash: '6 4', flow: true });
      V.tag(svg, x, y + 26, 'ΔP 10…15 Pa', 'warn', { size: narrow ? 9.5 : 11, bounds: B });
    });
    words(svg, W / 2, cy1 + 18, t('viz.hv.c.typical'), { size: narrow ? 10 : 11, fill: C.mute, weight: 400 });
    // cleanroom numbers from the engine
    var ny = cy1 + 44;
    if (c) {
      var tagsTxt = ['V ' + (c.V > 1e9 ? '> 1e9' : V.num(c.V, 1)) + ' m³', 'V_sup ' + V.num(c.Vsup, 3) + ' m³/s', V.num(c.ach, 1) + ' ACH'];
      if (narrow) { V.tag(svg, W / 2, ny, tagsTxt[0] + ' · ' + tagsTxt[1], null, { size: fs, bounds: B }); V.tag(svg, W / 2, ny + 24, tagsTxt[2] + ' · t_rec ' + (c.trecMin > 1e5 ? '> 100000' : V.num(c.trecMin, 1)) + ' min', 'ok', { size: fs, bounds: B }); ny += 24; }
      else V.tag(svg, W / 2, ny, tagsTxt.join(' · ') + ' · t_rec ' + (c.trecMin > 1e5 ? '> 100000' : V.num(c.trecMin, 1)) + ' min', 'ok', { size: fs, bounds: B });
    }
    // recovery curve: C/C0 on a log axis from 100 % to 0.1 %
    var bx0 = narrow ? 46 : 56, bx1 = W - 16, by0 = ny + 46, by1 = H - 40;
    svg.appendChild(el('rect', { x: bx0, y: by0, width: bx1 - bx0, height: by1 - by0, fill: 'rgba(8,18,32,0.6)', stroke: C.grid2 }));
    words(svg, (bx0 + bx1) / 2, by0 - 10, t('viz.hv.c.decay'), { size: fs, fill: C.text });
    if (!c) { words(svg, (bx0 + bx1) / 2, (by0 + by1) / 2, t('viz.hv.needClean'), { size: 12, fill: C.warn }); return H; }
    // a recovery time that is not finite or beyond about 70 days cannot be drawn on a time axis: say so instead
    if (!(isFinite(c.trecMin) && c.trecMin <= 1e5)) { words(svg, (bx0 + bx1) / 2, (by0 + by1) / 2, t('viz.hv.c.tooLong'), { size: 12, fill: C.warn }); return H; }
    var tMax = Math.max(1, Math.ceil(c.trecMin * 1.5));
    var X = function (tm) { return bx0 + tm / tMax * (bx1 - bx0); };
    // frac 1 at the top (log10 = 0), 0.001 at the bottom (log10 = -3)
    var Y = function (frac) { var lg = Math.log(Math.max(frac, 1e-3)) / Math.LN10; return by0 + (-lg) / 3 * (by1 - by0); };
    [[1, '100%'], [0.1, '10%'], [0.01, '1%'], [0.001, '0.1%']].forEach(function (g) {
      var y = Y(g[0]);
      svg.appendChild(el('line', { x1: bx0, y1: y, x2: bx1, y2: y, stroke: g[0] === 0.01 ? C.ok : C.grid2, 'stroke-dasharray': g[0] === 0.01 ? '5 4' : null }));
      V.text(svg, bx0 - 5, y + 4, g[1], { size: 10.5, fill: C.mute, anchor: 'end' });
    });
    // about 6-12 ticks whatever the range (1-2-5 steps), so a huge volume or a tiny flow cannot stall the page
    var stp = (function () { var raw = tMax / 8, p10 = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), r = raw / p10; return Math.max(1, (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p10); })();
    for (var tm = 0; tm <= tMax + 1e-9; tm += stp) { var x = X(tm); svg.appendChild(el('line', { x1: x, y1: by0, x2: x, y2: by1, stroke: C.grid })); V.text(svg, x, by1 + 14, String(tm), { size: 10.5, fill: C.mute }); }
    words(svg, (bx0 + bx1) / 2, H - 8, t('viz.hv.c.tAxis'), { size: fs, fill: C.text });
    var pts = [];
    for (var u = 0; u <= 120; u++) { var tt = tMax * u / 120; if (c.decay(tt) < 1e-3) break; pts.push(X(tt).toFixed(1) + ',' + Y(c.decay(tt)).toFixed(1)); }
    svg.appendChild(el('polyline', { points: pts.join(' '), fill: 'none', stroke: C.cold, 'stroke-width': 2.4 }));
    var rx = X(c.trecMin), ry = Y(c.decay(c.trecMin));
    svg.appendChild(el('line', { x1: rx, y1: ry, x2: rx, y2: by1, stroke: C.ok, 'stroke-width': 1.4, 'stroke-dasharray': '5 4' }));
    svg.appendChild(el('circle', { cx: rx, cy: ry, r: 5, fill: C.ok, stroke: '#fff', 'stroke-width': 1.4 }));
    V.tag(svg, rx + 8, ry - 18, 't_rec ' + V.num(c.trecMin, 2) + ' min → 1%', 'ok', { anchor: rx > (bx0 + bx1) * 0.6 ? 'end' : 'start', size: fs, bounds: B });
    return H;
  }

  /* ---------- (a) breakdown: stacked sensible / latent bars (HTML) ---------- */
  function breakdown(m, t) {
    var wrap = UA.h('div', { class: 'viz-hv-bars' });
    // overall split sensible / latent
    var sS = fin(m.sShare) ? Math.max(0, Math.min(1, m.sShare)) : 0;
    wrap.appendChild(UA.h('div', { class: 'viz-hv-split' },
      UA.h('div', { class: 'viz-hv-split-row' },
        UA.h('span', null, t('viz.hv.sens') + ' ', UA.h('b', { class: 'mono' }, V.num(m.Qs, 2) + ' kW')),
        UA.h('span', null, t('viz.hv.lat') + ' ', UA.h('b', { class: 'mono' }, V.num(m.Ql, 2) + ' kW'))),
      UA.h('div', { class: 'viz-hv-track' },
        UA.h('div', { class: 'viz-hv-seg is-s', style: 'width:' + (sS * 100).toFixed(1) + '%' }),
        UA.h('div', { class: 'viz-hv-seg is-l', style: 'width:' + ((1 - sS) * 100).toFixed(1) + '%' }))));
    wrap.appendChild(UA.h('h3', { class: 'viz-sub' }, t('viz.hv.barsTitle')));
    m.parts.forEach(function (p) {
      var neg = p.total < 0;
      wrap.appendChild(UA.h('div', { class: 'viz-hv-bar' + (neg ? ' is-neg' : '') },
        UA.h('div', { class: 'viz-bar-row' },
          UA.h('span', { class: 'viz-bar-label' }, t('viz.hv.p.' + p.key)),
          UA.h('span', { class: 'viz-bar-val mono', dir: 'ltr' }, V.num(p.total, 2) + ' kW' + (p.pctOk ? '  (' + V.num(p.share * 100, 1) + '%)' : ''))),
        UA.h('div', { class: 'viz-hv-track' },
          UA.h('div', { class: 'viz-hv-seg is-s', style: 'width:' + (p.wS * 100).toFixed(1) + '%' }),
          p.l ? UA.h('div', { class: 'viz-hv-seg is-l', style: 'width:' + (p.wL * 100).toFixed(1) + '%' }) : null),
        p.l ? UA.h('div', { class: 'viz-bar-detail note' }, t('viz.hv.sens') + ' \u2066' + V.num(p.s, 2) + ' kW\u2069 · ' + t('viz.hv.lat') + ' \u2066' + V.num(p.l, 2) + ' kW\u2069') : null));
    });
    wrap.appendChild(UA.h('div', { class: 'viz-hv-key' },
      UA.h('span', null, UA.h('i', { class: 'is-s' }), t('viz.hv.sens')), UA.h('span', null, UA.h('i', { class: 'is-l' }), t('viz.hv.lat'))));
    return wrap;
  }

  var seq = 0;
  function create(t) {
    seq++;
    var state = { view: UA.storage.get('viz.hvac.view', 'bars'), m: null, people: 0 };
    var cards = UA.h('div', { class: 'viz-cards-wrap viz-hv-cards' });
    var stage = UA.h('div', { class: 'viz-stage is-plan' });
    var svg = V.svg(640, 400, 'viz-hvac');
    stage.appendChild(svg);
    var html = UA.h('div', { class: 'viz-hv-html' });
    var notes = UA.h('div');
    function drawNow() {
      V.clear(svg);
      var m = state.m || {}, view = state.view;
      stage.style.display = view === 'bars' ? 'none' : '';
      html.style.display = view === 'bars' ? '' : 'none';
      var cw = svg.getBoundingClientRect().width || stage.getBoundingClientRect().width || 640;   // measured once shown
      var W = Math.round(Math.max(340, Math.min(720, cw))), narrow = cw < 520;
      html.innerHTML = '';
      if (view === 'bars') {
        if (m.ok) html.appendChild(breakdown(m, t)); else html.appendChild(UA.h('p', { class: 'viz-empty note' }, t('viz.hv.need')));
        return;
      }
      if (view === 'clean') { drawClean(svg, m, t, W, narrow); svg.setAttribute('aria-label', t('viz.hv.tabClean')); return; }
      if (!m.ok) {
        var H0 = Math.round(W * 0.5);
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H0);
        V.grid(svg, W, H0, 20);
        words(svg, W / 2, H0 / 2, t('viz.hv.need'), { size: 13, fill: V.C.warn });
        return;
      }
      if (view === 'ahu') { drawAhu(svg, m, t, W, narrow); svg.setAttribute('aria-label', t('viz.hv.tabAhu')); }
      else { m.people = state.people; drawRoom(svg, m, t, W, narrow); svg.setAttribute('aria-label', t('viz.hv.tabRoom')); }
    }
    var redraw = V.throttle(drawNow);
    var p = V.panel({
      title: t('viz.hv.title'),
      tabs: [['bars', t('viz.hv.tabBars')], ['ahu', t('viz.hv.tabAhu')], ['room', t('viz.hv.tabRoom')], ['clean', t('viz.hv.tabClean')]],
      tab: state.view,
      onTab: function (id) { state.view = id; UA.storage.set('viz.hvac.view', id); if (state.args) update.apply(null, state.args); else { fillCards(); drawNow(); } },
      foot: t('viz.hv.foot')
    });
    p.node.classList.add('viz-hv');
    p.body.appendChild(cards);
    p.body.appendChild(stage);
    p.body.appendChild(html);
    p.body.appendChild(notes);
    function fillCards() {
      var m = state.m || {};
      cards.innerHTML = '';
      if (state.view === 'clean') {
        var c = m.clean;
        cards.appendChild(V.cards([
          { label: t('viz.hv.cAch'), value: c ? V.num(c.ach, 1) : '—', unit: '1/h', sub: c ? 'V_sup ' + V.num(c.Vsup, 3) + ' m³/s' : t('viz.hv.needClean'), tone: 'cold' },
          { label: t('viz.hv.cTrec'), value: c ? (c.trecMin > 1e5 ? '> 100000' : V.num(c.trecMin, 2)) : '—', unit: 'min', sub: c && c.trecMin <= 1e5 ? V.num(c.trecH, 4) + ' h' : '', tone: 'ok' },
          { label: t('viz.hv.cVol'), value: c ? (c.V > 1e9 ? '> 1e9' : V.num(c.V, 1)) : '—', unit: 'm³', sub: t('viz.hv.cModel'), tone: 'warn' }
        ]));
        return;
      }
      cards.appendChild(V.cards([
        { label: t('viz.hv.cTotal'), value: m.ok ? V.num(m.Qtotal, 2) : '—', unit: 'kW', sub: m.ok ? t('viz.hv.beforeSf') + ' ' + V.num(m.Qt, 2) : t('viz.hv.need'), tone: 'ok' },
        { label: t('viz.hv.cTR'), value: m.ok ? V.num(m.TR, 2) : '—', unit: 'TR', sub: m.ok && m.kwm2 !== null ? V.num(m.kwm2, 3) + ' kW/m²' : '', tone: 'hot' },
        { label: 'SHR', value: m.ok && fin(m.shr) ? V.num(m.shr, 2) : '—', unit: '', sub: m.ok ? 'Qs ' + V.num(m.Qs, 1) + ' · Ql ' + V.num(m.Ql, 1) : '', tone: 'warn' },
        { label: t('viz.hv.cVsup'), value: m.ok ? V.num(m.Vsup, 3) : '—', unit: 'm³/s', sub: m.ok ? V.num(m.Vsup * 3600, 0) + ' m³/h' + (fin(m.ach) ? ' · ' + V.num(m.ach, 1) + ' ACH' : '') : '', tone: 'cold' }
      ]));
    }
    function update(input, res, cInput, cRes) {
      state.args = [input, res, cInput, cRes];
      state.m = model(input, res && res.ok ? res : null, cInput, cRes && cRes.ok ? cRes : null);
      state.people = input && fin(input.people) ? input.people : 0;
      fillCards();
      notes.innerHTML = '';
      var m = state.m, list = [];
      if (m.ok && m.ahu.heating) list.push({ text: t('viz.hv.n.heating'), tone: 'cold' });
      if (m.ok && m.ahu.Voa > m.Vsup) list.push({ text: t('viz.hv.n.oa'), tone: 'warn' });
      if (m.ok && state.view === 'ahu') list.push({ text: t('viz.hv.n.derived'), tone: 'cold' });
      var nn = V.notes(t('viz.hv.notes'), list);
      if (nn) notes.appendChild(nn);
      redraw();
    }
    // the section's own tab (block load / cleanroom) moves the drawing to the matching view
    function showMode(mode) {
      if (mode === 'clean' && state.view !== 'clean') p.setTab('clean');
      else if (mode === 'block' && state.view === 'clean') p.setTab('bars');
    }
    return { node: p.node, update: update, showMode: showMode, redrawNow: drawNow, state: state };
  }

  UA.viz.hvac = { model: model, create: create, KW_PER_TR: KW_PER_TR };
})();

(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    'viz.hv.title': 'رسومات أحمال التكييف — تتحدث مع كل رقم تكتبه', 'viz.hv.tabBars': 'تفصيل الأحمال', 'viz.hv.tabAhu': 'وحدة مناولة الهواء', 'viz.hv.tabRoom': 'قطاع الغرفة', 'viz.hv.tabClean': 'الغرفة النظيفة',
    'viz.hv.foot': 'الأرقام من نفس معادلات الجدول. القيم المسبوقة بـ ≈ (هواء الخلط، الهواء الراجع، ماء التكثف) تقديرات من معادلات السايكرومتري للبرنامج للعرض فقط.',
    'viz.hv.need': 'أكمل حقول حمل الكتلة بقيم صحيحة لعرض الرسم', 'viz.hv.needClean': 'أدخل حجم الغرفة النظيفة وتدفق الإمداد', 'viz.hv.c.tooLong': 'زمن الاسترجاع أطول من أن يُرسم (راجع الحجم وتدفق الإمداد)',
    'viz.hv.cTotal': 'الحمل الكلي للتصميم', 'viz.hv.beforeSf': 'قبل SF', 'viz.hv.cTR': 'طن تبريد', 'viz.hv.cVsup': 'هواء الإمداد',
    'viz.hv.cAch': 'تغيّر الهواء', 'viz.hv.cTrec': 'زمن الاسترجاع', 'viz.hv.cVol': 'حجم الغرفة', 'viz.hv.cModel': 'مزج مثالي',
    'viz.hv.sens': 'محسوس', 'viz.hv.lat': 'كامن', 'viz.hv.barsTitle': 'الأحمال حسب المصدر (النسبة من الحمل الكلي قبل معامل الأمان)',
    'viz.hv.p.wall': 'الجدران', 'viz.hv.p.roof': 'السقف', 'viz.hv.p.glaze': 'توصيل الزجاج', 'viz.hv.p.solar': 'الإشعاع الشمسي', 'viz.hv.p.oa': 'الهواء الخارجي',
    'viz.hv.p.people': 'الأشخاص', 'viz.hv.p.light': 'الإضاءة', 'viz.hv.p.equip': 'المعدات',
    'viz.hv.a.mix': 'صندوق خلط', 'viz.hv.a.filter': 'فلتر', 'viz.hv.a.cool': 'ملف تبريد', 'viz.hv.a.heat': 'ملف تسخين', 'viz.hv.a.fan': 'مروحة', 'viz.hv.a.room': 'الغرفة المكيفة',
    'viz.hv.c.cascade': 'تدرج الضغط (مخطط توضيحي)', 'viz.hv.c.corr': 'ممر', 'viz.hv.c.lock': 'غرفة عبور', 'viz.hv.c.clean': 'غرفة نظيفة',
    'viz.hv.c.typical': 'قيم تصميم نموذجية للتوضيح — غير محسوبة هنا', 'viz.hv.c.decay': 'استرجاع التركيز C/C₀ (مزج مثالي)', 'viz.hv.c.tAxis': 'الزمن (دقيقة)',
    'viz.hv.notes': 'ملاحظات', 'viz.hv.n.heating': 'الحرارة الخارجية أقل من الداخلية: حالة تسخين، والأحمال السالبة فقد حراري (أسهم زرقاء للخارج).',
    'viz.hv.n.oa': 'الهواء الخارجي أكبر من هواء الإمداد: لا يوجد هواء راجع (وحدة هواء خارجي 100 %).',
    'viz.hv.n.derived': 'حرارة الخلط والهواء الراجع وماء التكثف تقديرية (≈) وليست من جدول النتائج.'
  });
  UA.addStrings('en', {
    'viz.hv.title': 'HVAC load pictures — they follow every number you type', 'viz.hv.tabBars': 'Breakdown', 'viz.hv.tabAhu': 'Air handling unit', 'viz.hv.tabRoom': 'Room section', 'viz.hv.tabClean': 'Cleanroom',
    'viz.hv.foot': 'Numbers come from the same equations as the table. Values marked ≈ (mixed air, return air, condensate) are display estimates from the app psychrometric equations.',
    'viz.hv.need': 'Complete the block-load fields with valid values to draw', 'viz.hv.needClean': 'Enter cleanroom volume and supply flow', 'viz.hv.c.tooLong': 'Recovery time too long to draw (check the volume and supply flow)',
    'viz.hv.cTotal': 'Design total load', 'viz.hv.beforeSf': 'before SF', 'viz.hv.cTR': 'Tons of refrigeration', 'viz.hv.cVsup': 'Supply air',
    'viz.hv.cAch': 'Air changes', 'viz.hv.cTrec': 'Recovery time (1 %)', 'viz.hv.cVol': 'Room volume', 'viz.hv.cModel': 'ideal well-mixed model',
    'viz.hv.sens': 'Sensible', 'viz.hv.lat': 'Latent', 'viz.hv.barsTitle': 'Loads by source (share of the total before the safety factor)',
    'viz.hv.p.wall': 'Walls', 'viz.hv.p.roof': 'Roof', 'viz.hv.p.glaze': 'Glazing conduction', 'viz.hv.p.solar': 'Solar gain', 'viz.hv.p.oa': 'Outdoor air',
    'viz.hv.p.people': 'People', 'viz.hv.p.light': 'Lighting', 'viz.hv.p.equip': 'Equipment',
    'viz.hv.a.mix': 'Mixing box', 'viz.hv.a.filter': 'Filter', 'viz.hv.a.cool': 'Cooling coil', 'viz.hv.a.heat': 'Heating coil', 'viz.hv.a.fan': 'Supply fan', 'viz.hv.a.room': 'Conditioned room',
    'viz.hv.c.cascade': 'Pressure cascade (illustrative sketch)', 'viz.hv.c.corr': 'Corridor', 'viz.hv.c.lock': 'Airlock', 'viz.hv.c.clean': 'Cleanroom',
    'viz.hv.c.typical': 'Typical design values for illustration — not calculated here', 'viz.hv.c.decay': 'Concentration recovery C/C₀ (well mixed)', 'viz.hv.c.tAxis': 'Time (min)',
    'viz.hv.notes': 'Notes', 'viz.hv.n.heating': 'Outdoor is colder than indoor: heating case; negative loads are heat losses (blue arrows outwards).',
    'viz.hv.n.oa': 'Outdoor air exceeds supply air: no return air (100 % outdoor-air unit).',
    'viz.hv.n.derived': 'Mixed-air temperature, return air and condensate are estimates (≈), not values from the result table.'
  });
})();
