/* Utilities App - BMS pictures (v1.6): a live HMI-style plant schematic (room, coil and valve, heater, PI controller,
 * sensors, alarm lamp) that replays the simulation with a time slider, dark trend charts with a shared time cursor,
 * and result cards. Namespace: UA.viz.bms. SPEC 9.
 * model(input, sim, simInput) is pure (tested in Node). input: the live form parameters (setpoints and geometry are drawn
 * from them at once); sim: the last engine result; simInput: the parameters that sim actually ran with (valve %, heater %
 * and the control error are computed from these, so a stale run is never mixed with new caps).
 */
(function () {
  'use strict';
  var UA = window.UA;
  var V = UA.viz;

  function fin(x) { return typeof x === 'number' && isFinite(x); }
  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }

  // Form data (strings or numbers, duration in hours) -> engine parameters (duration in seconds). Shared by the module
  // and the tests, so both run the engine with the same numbers.
  function params(form) {
    var p = {};
    Object.keys(form || {}).forEach(function (k) { if (k !== 'duration_h') p[k] = UA.num(form[k]); });
    p.duration = UA.num(form && form.duration_h) * 3600;
    return p;
  }

  // Room fill colour from the temperature: green inside the setpoints, amber to red above, blue below.
  function tempColor(T, spH, spC) {
    if (!fin(T) || !fin(spH) || !fin(spC)) return '#123049';
    var hue = 150;
    if (T > spC) hue = 150 - Math.min(150, (T - spC) / 3 * 150);
    else if (T < spH) hue = 150 + Math.min(60, (spH - T) / 3 * 60);
    return 'hsl(' + Math.round(hue) + ',62%,27%)';
  }
  function zoneOf(T, spH, spC, band) {
    if (!fin(T) || !fin(spH) || !fin(spC)) return 'none';
    var b = fin(band) ? band : 0, eps = 0.005;   // half of the shown 0.01 K
    if (T > spC + b + eps) return 'high';
    if (T < spH - b - eps) return 'low';
    if (T > spC + eps) return 'warm';
    if (T < spH - eps) return 'cool';
    return 'ok';
  }

  function model(input, sim, simInput) {
    var p = input || {}, q = simInput || p;
    var m = {
      spC: p.T_sp_c, spH: p.T_sp_h, bandT: p.band_T, rhSp: p.RH_sp, bandRH: p.band_RH,
      V: p.V, UA: p.UA, Tout: p.T_out, RHout: p.RH_out, Qgain: p.Q_gain, Tinit: p.T_init, RHinit: p.RH_init,
      capC: p.Q_cool_max, capH: p.Q_heat_max, ok: !!(sim && sim.ok && sim.trace && sim.trace.t && sim.trace.t.length)
    };
    if (m.ok) {
      var tr = sim.trace, s = sim.summary;
      m.trace = tr;
      m.n = tr.t.length;
      m.tEnd = tr.t[m.n - 1];
      // values the run used (for the trend bands and the percentages)
      m.run = { spC: q.T_sp_c, spH: q.T_sp_h, bandT: q.band_T, rhSp: q.RH_sp, bandRH: q.band_RH, capC: q.Q_cool_max, capH: q.Q_heat_max,
        UA: q.UA, Tout: q.T_out, Qgain: q.Q_gain };
      m.cards = {
        Tfinal: s.T_final, Ttail: s.T_tail_mean, RHfinal: s.RH_final,
        Ecool: s.energy_cool_kWh, Eheat: s.energy_heat_kWh, E: s.energy_cool_kWh + s.energy_heat_kWh,
        alarms: s.alarm_events, alarmsT: s.alarm_events_T, alarmsRH: s.alarm_events_RH, alarmTime_h: s.alarm_time_s / 3600
      };
    }
    // state at trace index k (slider position). Time comes from trace.t (the trace is decimated, not k·dt).
    m.at = function (k) {
      if (!m.ok) return null;
      var i = clamp(Math.round(fin(k) ? k : m.n - 1), 0, m.n - 1), tr = m.trace, r = m.run;
      var T = tr.T[i], Qc = tr.Qcool[i], Qh = tr.Qheat[i];
      return {
        k: i, t: tr.t[i], T: T, RH: tr.RH[i], W: tr.W[i], Qcool: Qc, Qheat: Qh, alarm: tr.alarm[i] === 1,
        valve: r.capC > 0 ? Qc / r.capC * 100 : 0,
        heater: r.capH > 0 ? Qh / r.capH * 100 : 0,
        eCool: T - r.spC, eHeat: r.spH - T,
        qWall: r.UA * (r.Tout - T),
        mode: Qc > 1e-9 ? 'cool' : (Qh > 1e-9 ? 'heat' : 'idle'),
        zone: zoneOf(T, r.spH, r.spC, r.bandT),
        color: tempColor(T, r.spH, r.spC)
      };
    };
    return m;
  }

  /* ---------- drawing helpers ---------- */
  var C = V.C;
  var el = V.el;
  function rtl() { return UA.lang === 'ar'; }
  // text in the reading direction of the page (labels); numbers use V.text (always ltr)
  // o.align: 'left' (text starts at x and runs right), 'right' (text ends at x) or centred; works in both directions
  function label(parent, x, y, s, o) {
    o = o || {};
    var anc = o.align === 'left' ? (rtl() ? 'end' : 'start') : o.align === 'right' ? (rtl() ? 'start' : 'end') : 'middle';
    var t = el('text', { x: x, y: y, 'font-size': o.size || 11, fill: o.fill || C.mute, 'text-anchor': anc,
      'font-weight': o.weight || 400, direction: rtl() ? 'rtl' : 'ltr' }, [String(s)]);
    parent.appendChild(t);
    return t;
  }
  function line(parent, x1, y1, x2, y2, a) { parent.appendChild(el('line', Object.assign({ x1: x1, y1: y1, x2: x2, y2: y2 }, a))); }
  function rect(parent, x, y, w, h, a) { var r = el('rect', Object.assign({ x: x, y: y, width: w, height: h }, a)); parent.appendChild(r); return r; }
  function pct(x) { return fin(x) ? V.num(x, 0) + ' %' : '—'; }
  function degC(x, d) { return fin(x) ? V.num(x, d === undefined ? 1 : d) + ' °C' : '—'; }
  function signed(x, d) { return fin(x) ? (x > 0 ? '+' : '') + V.num(x, d) : '—'; }
  function hours(s) { return fin(s) ? V.num(s / 3600, 2) + ' h' : '—'; }

  function defs(svg) {
    svg.appendChild(el('defs', null, [
      el('marker', { id: 'vbms-arr', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
        [el('path', { d: 'M0,0 L10,5 L0,10 z', fill: C.cold })]),
      el('marker', { id: 'vbms-arr-hot', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
        [el('path', { d: 'M0,0 L10,5 L0,10 z', fill: C.hot })]),
      el('linearGradient', { id: 'vbms-scale', x1: 0, y1: 0, x2: 1, y2: 0 }, [
        el('stop', { offset: '0', 'stop-color': 'hsl(210,62%,27%)' }), el('stop', { offset: '0.33', 'stop-color': 'hsl(150,62%,27%)' }),
        el('stop', { offset: '0.66', 'stop-color': 'hsl(150,62%,27%)' }), el('stop', { offset: '1', 'stop-color': 'hsl(0,62%,27%)' })])
    ]));
  }

  /* ---------- (a) plant / HMI schematic ---------- */
  function drawPlant(svg, m, a, W, H, t) {
    V.grid(svg, W, H, 20);
    defs(svg);
    var narrow = W < 520, R = rtl();
    var ctrlW = narrow ? 140 : 168, cx0 = W - ctrlW - 10, cx1 = W - 10;
    var dx0 = 14, dx1 = cx0 - 18, Ld = dx1 - dx0;
    var dy0 = 44, dy1 = 76, roomTop = 132, roomBot = H - 14;
    var fanX = dx0 + Ld * 0.2, coilX = dx0 + Ld * 0.45, heatX = dx0 + Ld * 0.7, dropX = dx0 + Ld * 0.9;
    var g = el('g');
    svg.appendChild(g);
    var running = !!a;
    var valve = a ? a.valve : 0, heater = a ? a.heater : 0;

    // duct (outdoor air in on the left, supply down into the room on the right)
    rect(g, dx0, dy0, dropX + 14 - dx0, dy1 - dy0, { fill: '#102238', stroke: C.steel, 'stroke-width': 1.4 });
    rect(g, dropX - 14, dy1 - 1, 28, roomTop - dy1 + 1, { fill: '#102238', stroke: C.steel, 'stroke-width': 1.4 });
    line(g, dropX - 13, dy1, dropX + 13, dy1, { stroke: '#102238', 'stroke-width': 3 });   // open elbow
    for (var i = 0; i < 4; i++) line(g, dx0 + 3 + i * 3, dy0 + 4, dx0 + 3 + i * 3, dy1 - 4, { stroke: C.dim, 'stroke-width': 1 });   // intake louvre
    // air flow
    g.appendChild(el('polyline', { points: [dx0 + 18, (dy0 + dy1) / 2, dropX, (dy0 + dy1) / 2, dropX, roomTop + 18].join(' ').replace(/(\d) (\d)/g, '$1,$2'),
      fill: 'none', stroke: running ? '#8fd3ff' : C.dim, 'stroke-width': 1.3, 'stroke-dasharray': '6 5', class: running ? 'viz-flow' : null,
      'marker-end': 'url(#vbms-arr)', opacity: 0.85 }));
    // fan
    var fg = el('g', { transform: 'translate(' + fanX + ' ' + (dy0 + dy1) / 2 + ')' });
    fg.appendChild(el('circle', { r: 12, fill: '#0b1726', stroke: C.unit, 'stroke-width': 1.5 }));
    var bl = el('g');
    for (var b = 0; b < 3; b++) bl.appendChild(el('path', { d: 'M0,0 Q5,-5 10,-2 Q6,3 0,0', fill: C.unit, transform: 'rotate(' + (b * 120) + ')' }));
    if (running) bl.appendChild(el('animateTransform', { attributeName: 'transform', type: 'rotate', from: '0', to: '360', dur: '1.2s', repeatCount: 'indefinite' }));
    fg.appendChild(bl);
    fg.appendChild(el('circle', { r: 2.2, fill: '#0b1726', stroke: C.unit }));
    g.appendChild(fg);
    // cooling coil (fins) and its valve below the duct
    var coilOn = valve > 0.5;
    rect(g, coilX - 9, dy0 + 2, 18, dy1 - dy0 - 4, { fill: coilOn ? 'rgba(56,189,248,0.25)' : '#0b1726', stroke: C.cold, 'stroke-width': 1.4 });
    for (var f = 0; f < 5; f++) line(g, coilX - 9, dy0 + 6 + f * 5.5, coilX + 9, dy0 + 6 + f * 5.5, { stroke: C.cold, 'stroke-width': 0.8 });
    line(g, coilX - 4, dy1, coilX - 4, 88, { stroke: C.cold, 'stroke-width': 2 });
    line(g, coilX + 4, dy1, coilX + 4, 102, { stroke: C.cold, 'stroke-width': 2, 'stroke-opacity': 0.5 });
    var vy = 95, vcol = coilOn ? C.cold : C.mute;
    g.appendChild(el('path', { d: 'M' + (coilX - 13) + ',' + (vy - 6) + ' L' + (coilX - 13) + ',' + (vy + 6) + ' L' + (coilX - 4) + ',' + vy + ' Z M' + (coilX + 5) + ',' + (vy - 6) + ' L' + (coilX + 5) + ',' + (vy + 6) + ' L' + (coilX - 4) + ',' + vy + ' Z',
      fill: coilOn ? 'rgba(56,189,248,0.35)' : '#0b1726', stroke: vcol, 'stroke-width': 1.3 }));
    line(g, coilX - 4, vy - 6, coilX - 4, vy - 12, { stroke: vcol, 'stroke-width': 1.3 });
    rect(g, coilX - 9, vy - 16, 10, 5, { fill: '#0b1726', stroke: vcol, 'stroke-width': 1 });   // actuator
    // heater (resistance zig-zag) and its power controller below the duct
    var heatOn = heater > 0.5;
    rect(g, heatX - 10, dy0 + 2, 20, dy1 - dy0 - 4, { fill: heatOn ? 'rgba(251,146,60,0.28)' : '#0b1726', stroke: C.hot, 'stroke-width': 1.4 });
    g.appendChild(el('polyline', { points: [heatX - 6, dy0 + 6, heatX + 6, dy0 + 10, heatX - 6, dy0 + 14, heatX + 6, dy0 + 18, heatX - 6, dy0 + 22, heatX + 6, dy0 + 26].join(' ').replace(/(\d) (\d)/g, '$1,$2'),
      fill: 'none', stroke: heatOn ? '#fdba74' : C.hot, 'stroke-width': 1.3 }));
    line(g, heatX, dy1, heatX, 88, { stroke: C.hot, 'stroke-width': 1.2 });
    rect(g, heatX - (narrow ? 15 : 11), 88, narrow ? 30 : 22, 14, { rx: 2, fill: '#0b1726', stroke: heatOn ? C.hot : C.mute, 'stroke-width': 1.2 });
    V.text(g, heatX, 98.8, 'SCR', { size: narrow ? 10.8 : 8, fill: heatOn ? C.hot : C.mute, weight: 700 });
    // component names and live outputs above the duct
    var cap = narrow ? 10.5 : 10;
    label(g, fanX, 13, t('viz.bms.fan'), { size: cap });
    label(g, coilX, 13, t('viz.bms.coil'), { size: cap, fill: C.cold });
    label(g, heatX, 13, t('viz.bms.heater'), { size: cap, fill: C.hot });
    V.tag(g, coilX, 29, running ? pct(valve) : '—', coilOn ? 'cold' : null, { size: 11 });
    V.tag(g, heatX, 29, running ? pct(heater) : '—', heatOn ? 'hot' : null, { size: 11 });
    V.tag(g, dx0 - 4, 29, 'OA ' + degC(m.Tout, 0), null, { size: narrow ? 11.5 : 10, anchor: 'start' });

    // room
    var Tnow = a ? a.T : m.Tinit, RHnow = a ? a.RH : m.RHinit;
    var fill = a ? a.color : '#123049';
    rect(g, dx0, roomTop, Ld, roomBot - roomTop, { fill: fill, stroke: C.wall, 'stroke-width': 3, class: 'vbms-room' });
    rect(g, dropX - 14, roomTop - 1.5, 28, 3, { fill: '#9fb7d3' });   // diffuser
    for (var d = -1; d <= 1; d++) line(g, dropX + d * 8, roomTop + 4, dropX + d * 16, roomTop + 20, { stroke: '#8fd3ff', 'stroke-width': 1.2, 'stroke-dasharray': '3 3', class: running ? 'viz-flow' : null });
    V.text(g, dx0 + 8, roomTop + 16, 'V = ' + V.num(m.V, 0) + ' m³', { size: 11, anchor: 'start', fill: '#cfe3ff' });
    var rcx = dx0 + (Ld - 40) / 2 + 4, rcy = roomTop + (roomBot - roomTop) * 0.42;
    V.text(g, rcx, rcy, degC(Tnow, narrow ? 1 : 2), { size: narrow ? 24 : 30, fill: '#ffffff', weight: 800 });
    V.text(g, rcx, rcy + 22, 'RH ' + (fin(RHnow) ? V.num(RHnow, 1) + ' %' : '—'), { size: 14, fill: '#e6f0ff', weight: 700 });
    if (a) label(g, rcx, rcy + 42, t('viz.bms.zone.' + a.zone), { size: 11, fill: '#e6f0ff', weight: 700 });
    else label(g, rcx, rcy + 42, t('viz.bms.initial'), { size: 11, fill: '#e6f0ff' });
    // gains into the room (bottom-left)
    var gy = roomBot - 30;
    for (var w = 0; w < 3; w++) g.appendChild(el('path', { d: 'M' + (dx0 + 12 + w * 6) + ',' + (gy + 16) + ' q-3,-5 0,-9 q3,-5 0,-10', fill: 'none', stroke: C.hot, 'stroke-width': 1.3 }));
    V.text(g, dx0 + 36, gy, 'Q_gain ' + (fin(m.Qgain) ? V.num(m.Qgain, 1) + ' kW' : '—'), { size: narrow ? 11.5 : 10, anchor: 'start', fill: '#ffd9b8' });
    V.text(g, dx0 + 36, gy + 14, 'UA·ΔT ' + (a ? V.num(a.qWall, 2) + ' kW' : '—'), { size: narrow ? 11.5 : 10, anchor: 'start', fill: '#ffd9b8' });
    // temperature colour scale (wide only): heating SP at 1/3, cooling SP at 2/3 of the bar
    if (!narrow && fin(m.spH) && fin(m.spC) && m.spC >= m.spH) {
      var sx = dx1 - 118, sw = 100, sy = roomBot - 22, span = Math.max(0.5, m.spC - m.spH);
      var lo = m.spC - 2 * span, hi = m.spH + 2 * span, X = function (v) { return sx + clamp((v - lo) / (hi - lo), 0, 1) * sw; };
      rect(g, sx, sy, sw, 6, { fill: 'url(#vbms-scale)', stroke: '#0b1726', 'stroke-width': 0.6 });
      [m.spH, m.spC].forEach(function (v) {
        line(g, X(v), sy - 2, X(v), sy + 8, { stroke: '#e6f0ff', 'stroke-width': 1 });
        V.text(g, X(v), sy + 17, V.num(v, 0), { size: 9, fill: '#cfe3ff' });
      });
      if (a && fin(a.T)) g.appendChild(el('path', { d: 'M' + X(a.T) + ',' + (sy - 1) + ' l-4,-6 h8 z', fill: '#ffffff' }));
    }
    // sensors on the right wall, wired to the controller
    var ctrlTop = 44;
    [['TT', roomTop + 34], ['MT', roomTop + 72]].forEach(function (s) {
      var sx2 = dx1 - 20;
      line(g, sx2 + 13, s[1], cx0, s[1], { stroke: C.cold, 'stroke-width': 1, 'stroke-dasharray': '4 3' });
      g.appendChild(el('circle', { cx: sx2, cy: s[1], r: 13, fill: '#0b1726', stroke: '#e6f0ff', 'stroke-width': 1.3 }));
      V.text(g, sx2, s[1] + 4, s[0], { size: narrow ? 11 : 10, fill: '#e6f0ff', weight: 700 });
    });
    // controller outputs to the valve actuator and the heater power controller
    var oy = 112;
    g.appendChild(el('polyline', { points: [cx0, oy, heatX, oy, heatX, 102].join(' ').replace(/(\d) (\d)/g, '$1,$2'), fill: 'none', stroke: C.hot, 'stroke-width': 1, 'stroke-dasharray': '4 3' }));
    g.appendChild(el('polyline', { points: [cx0, oy + 6, coilX - 4, oy + 6, coilX - 4, vy + 7].join(' ').replace(/(\d) (\d)/g, '$1,$2'), fill: 'none', stroke: C.cold, 'stroke-width': 1, 'stroke-dasharray': '4 3' }));

    // PI controller faceplate
    var rows = [
      [t('viz.bms.spc'), degC(m.spC), C.cold],
      [t('viz.bms.sph'), degC(m.spH), C.hot],
      ['PV', a ? degC(a.T, 2) : '—', '#ffffff'],
      // while the inputs differ from the run, the live setpoint and the run's error would not agree: show no error
      [t('viz.bms.err'), a && !m.stale ? signed(a.mode === 'heat' ? a.eHeat : a.eCool, 2) + ' K' : '—', C.warn],
      [t('viz.bms.outc'), a ? pct(a.valve) : '—', C.cold],
      [t('viz.bms.outh'), a ? pct(a.heater) : '—', C.hot],
      ['RH / SP', (a ? V.num(a.RH, 0) : '—') + ' / ' + (fin(m.rhSp) ? V.num(m.rhSp, 0) : '—') + ' %', '#c4b5fd']
    ];
    var rh = 21, ch = 26 + rows.length * rh + 8;
    rect(g, cx0, ctrlTop, ctrlW, ch, { rx: 6, fill: '#0c1c30', stroke: '#2b5582', 'stroke-width': 1.2 });
    rect(g, cx0, ctrlTop, ctrlW, 24, { rx: 6, fill: '#0e3050' });
    rect(g, cx0, ctrlTop + 18, ctrlW, 6, { fill: '#0e3050' });
    label(g, cx0 + ctrlW / 2, ctrlTop + 16, t('viz.bms.ctrl'), { size: 11, fill: '#e6f7ff', weight: 700 });
    rows.forEach(function (r, j) {
      var y = ctrlTop + 26 + j * rh + 15;
      if (j % 2 === 0) rect(g, cx0 + 3, y - 14, ctrlW - 6, rh - 1, { fill: 'rgba(255,255,255,0.03)' });
      label(g, R ? cx1 - 8 : cx0 + 8, y, r[0], { size: narrow ? 11 : 10.5, align: R ? 'right' : 'left', fill: '#9fb7d3' });
      V.text(g, R ? cx0 + 8 : cx1 - 8, y, r[1], { size: 11.5, anchor: R ? 'start' : 'end', fill: r[2], weight: 700 });
    });
    // mode and alarm lamp
    var ly = ctrlTop + ch + 34, lx = cx0 + 26;
    var alarm = a && a.alarm;
    if (alarm) g.appendChild(el('circle', { cx: lx, cy: ly, r: 20, fill: C.hot2, opacity: 0.25, class: 'vbms-blink' }));
    g.appendChild(el('circle', { cx: lx, cy: ly, r: 13, fill: alarm ? C.hot2 : '#14301f', stroke: alarm ? '#fecaca' : C.ok, 'stroke-width': 1.6 }));
    g.appendChild(el('circle', { cx: lx - 4, cy: ly - 4, r: 3.5, fill: '#ffffff', opacity: alarm ? 0.7 : 0.25 }));
    label(g, lx + 22, ly - 3, alarm ? t('viz.bms.alarmOn') : t('viz.bms.alarmOff'), { size: 11, align: 'left', fill: alarm ? '#fecaca' : C.ok, weight: 700 });
    if (a) label(g, lx + 22, ly + 12, t('viz.bms.mode.' + a.mode), { size: 10.5, align: 'left', fill: a.mode === 'cool' ? C.cold : a.mode === 'heat' ? C.hot : C.mute });
    // clock
    V.tag(g, cx0 + ctrlW / 2, 22, a ? 't = ' + hours(a.t) : 't = —', null, { size: 11 });
  }

  /* ---------- (b) trend charts ---------- */
  function niceStep(span, n) {
    var raw = span / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function trendLayout(W, H) {
    var narrow = W < 520, L = narrow ? 38 : 46, Rm = 12, top = 22, gap = 26, bottom = 26;
    var ph = (H - top - bottom - 2 * gap) / 3;
    return { L: L, R: W - Rm, panels: [0, 1, 2].map(function (i) { return { y: top + i * (ph + gap), h: ph }; }), narrow: narrow, H: H };
  }
  function drawTrends(svg, m, W, H, t) {
    V.grid(svg, W, H, 20);
    var lay = trendLayout(W, H), tr = m.trace, r = m.run, n = m.n, tEnd = m.tEnd || 1;
    var X = function (s) { return lay.L + s / tEnd * (lay.R - lay.L); };
    var g = el('g');
    svg.appendChild(g);
    function range(arrs, extra, zero) {
      var lo = Infinity, hi = -Infinity;
      arrs.forEach(function (a) { for (var i = 0; i < a.length; i++) { if (fin(a[i])) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); } } });
      extra.forEach(function (v) { if (fin(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
      if (zero) lo = 0;
      if (!(hi - lo > 1e-9)) { hi = lo + 1; }
      var pad = (hi - lo) * 0.08;
      return [zero ? 0 : lo - pad, hi + pad];
    }
    var defsP = [
      { key: 'T', title: t('viz.bms.trT'), arrs: [tr.T], extra: [r.spC + r.bandT, r.spH - r.bandT], band: [r.spH - r.bandT, r.spC + r.bandT],
        sps: [[r.spC, C.cold, 'SPc'], [r.spH, C.hot, 'SPh']], series: [[tr.T, '#f1f7ff', 2]], d: 1 },
      { key: 'RH', title: t('viz.bms.trRH'), arrs: [tr.RH], extra: [r.rhSp + r.bandRH, r.rhSp - r.bandRH], band: [r.rhSp - r.bandRH, r.rhSp + r.bandRH],
        sps: [[r.rhSp, '#c4b5fd', 'SP']], series: [[tr.RH, '#c4b5fd', 2]], d: 0 },
      { key: 'Q', title: t('viz.bms.trQ'), arrs: [tr.Qcool, tr.Qheat], extra: [r.capC, r.capH], zero: true,
        sps: [[r.capC, C.cold, 'max'], [r.capH, C.hot, 'max']], series: [[tr.Qcool, C.cold, 2, true], [tr.Qheat, C.hot, 2, true]], d: 1 }
    ];
    var Ys = [];
    defsP.forEach(function (d, pi) {
      var P = lay.panels[pi], rg = range(d.arrs, d.extra, d.zero);
      var Y = function (v) { return P.y + P.h - (v - rg[0]) / (rg[1] - rg[0]) * P.h; };
      Ys.push(Y);
      rect(g, lay.L, P.y, lay.R - lay.L, P.h, { fill: 'rgba(8,18,32,0.75)', stroke: '#1d3a5c', 'stroke-width': 1 });
      // alarm periods
      var s0 = -1;
      for (var i = 0; i <= n; i++) {
        var on = i < n && tr.alarm[i] === 1;
        if (on && s0 < 0) s0 = i;
        if (!on && s0 >= 0) { rect(g, X(tr.t[s0]), P.y, Math.max(1, X(tr.t[i - 1]) - X(tr.t[s0])), P.h, { fill: 'rgba(239,68,68,0.16)' }); s0 = -1; }
      }
      // normal band
      if (d.band && fin(d.band[0]) && fin(d.band[1])) {
        var y0 = clamp(Y(d.band[1]), P.y, P.y + P.h), y1 = clamp(Y(d.band[0]), P.y, P.y + P.h);
        rect(g, lay.L, y0, lay.R - lay.L, Math.max(0, y1 - y0), { fill: 'rgba(74,222,128,0.09)' });
        line(g, lay.L, y0, lay.R, y0, { stroke: 'rgba(74,222,128,0.45)', 'stroke-width': 0.8 });
        line(g, lay.L, y1, lay.R, y1, { stroke: 'rgba(74,222,128,0.45)', 'stroke-width': 0.8 });
      }
      // y ticks
      var st = niceStep(rg[1] - rg[0], 3);
      for (var v = Math.ceil(rg[0] / st) * st; v <= rg[1] + 1e-9; v += st) {
        line(g, lay.L, Y(v), lay.R, Y(v), { stroke: C.grid2, 'stroke-width': 0.6 });
        V.text(g, lay.L - 5, Y(v) + 3.5, V.num(v, st < 1 ? 1 : 0), { size: lay.narrow ? 11.5 : 10, anchor: 'end', fill: C.mute });
      }
      // setpoints / caps
      d.sps.forEach(function (s) {
        if (!fin(s[0])) return;
        line(g, lay.L, Y(s[0]), lay.R, Y(s[0]), { stroke: s[1], 'stroke-width': 1, 'stroke-dasharray': '5 4', opacity: 0.85 });
      });
      // series (Q as filled areas)
      d.series.forEach(function (s) {
        var pts = [];
        for (var j = 0; j < n; j++) pts.push(X(tr.t[j]).toFixed(1) + ',' + Y(s[0][j]).toFixed(1));
        if (s[3]) g.appendChild(el('polygon', { points: X(0).toFixed(1) + ',' + Y(0).toFixed(1) + ' ' + pts.join(' ') + ' ' + X(tr.t[n - 1]).toFixed(1) + ',' + Y(0).toFixed(1), fill: s[1], 'fill-opacity': 0.13 }));
        g.appendChild(el('polyline', { points: pts.join(' '), fill: 'none', stroke: s[1], 'stroke-width': s[2], 'stroke-linejoin': 'round' }));
      });
      label(g, rtl() ? lay.R - 2 : lay.L + 2, P.y - 7, d.title, { size: 11, align: rtl() ? 'right' : 'left', fill: '#e6f0ff', weight: 700 });
    });
    // time axis
    var hEnd = tEnd / 3600, hs = niceStep(hEnd, lay.narrow ? 4 : 6), last = lay.panels[2];
    for (var h = 0; h <= hEnd + 1e-9; h += hs) {
      line(g, X(h * 3600), last.y + last.h, X(h * 3600), last.y + last.h + 4, { stroke: C.mute });
      V.text(g, X(h * 3600), last.y + last.h + 16, V.num(h, hs < 1 ? 1 : 0) + ' h', { size: lay.narrow ? 11.5 : 10, fill: C.mute });
    }
    var cur = el('g', { class: 'vbms-cursor' });
    svg.appendChild(cur);
    return { X: X, Ys: Ys, lay: lay, cursor: cur };
  }
  function drawCursor(ctx, m, a) {
    var g = ctx.cursor, lay = ctx.lay;
    V.clear(g);
    if (!a) return;
    var x = ctx.X(a.t), top = lay.panels[0].y, bot = lay.panels[2].y + lay.panels[2].h;
    line(g, x, top, x, bot, { stroke: '#fde68a', 'stroke-width': 1.3 });
    var right = x < lay.L + (lay.R - lay.L) * 0.7, B = { anchor: right ? 'start' : 'end', size: 11 };
    var dx = right ? 8 : -8;
    function dot(y, col) { g.appendChild(el('circle', { cx: x, cy: y, r: 3.6, fill: col, stroke: '#0a1626', 'stroke-width': 1.2 })); }
    var y0 = ctx.Ys[0](a.T), y1 = ctx.Ys[1](a.RH), y2 = ctx.Ys[2](a.Qcool), y3 = ctx.Ys[2](a.Qheat);
    dot(y0, '#f1f7ff'); dot(y1, '#c4b5fd'); dot(y2, C.cold); dot(y3, C.hot);
    var P = lay.panels;
    V.tag(g, x + dx, clamp(y0, P[0].y + 10, P[0].y + P[0].h - 10), degC(a.T, 2), a.alarm ? 'hot2' : null, B);
    V.tag(g, x + dx, clamp(y1, P[1].y + 10, P[1].y + P[1].h - 10), V.num(a.RH, 1) + ' %', null, B);
    var qTxt = (a.mode === 'heat' ? 'Qh ' + V.num(a.Qheat, 2) : 'Qc ' + V.num(a.Qcool, 2)) + ' kW';
    V.tag(g, x + dx, clamp(Math.min(y2, y3), P[2].y + 10, P[2].y + P[2].h - 10), qTxt, a.mode === 'heat' ? 'hot' : 'cold', B);
  }

  /* ---------- node: panel, cards, stage, time controls ---------- */
  function create(t) {
    var state = { view: UA.storage.get('viz.bms.view', 'plant'), m: null, k: 0, playing: false, stale: false, raf: 0, sim: null };
    var cards = UA.h('div', { class: 'viz-cards-wrap' });
    var stage = UA.h('div', { class: 'viz-stage is-plan' });
    var svg = V.svg(640, 380, 'viz-bms');
    stage.appendChild(svg);
    var note = UA.h('p', { class: 'viz-empty note vbms-note' });
    var playBtn = UA.h('button', { type: 'button', class: 'viz-tool vbms-play', title: t('viz.bms.play'), 'aria-label': t('viz.bms.play'), onclick: function () { toggle(); } }, '▶');
    var range = UA.h('input', { type: 'range', class: 'vbms-range', min: 0, max: 0, step: 1, value: 0, 'aria-label': t('viz.bms.time'),
      oninput: function (e) { stop(); setK(Number(e.target.value)); } });
    var clock = UA.h('span', { class: 'vbms-clock mono' }, '—');
    var controls = UA.h('div', { class: 'vbms-controls', dir: 'ltr' }, playBtn, range, clock);
    var trendCtx = null, W = 640, H = 380;

    function size() {
      var cw = svg.getBoundingClientRect().width || 640;
      W = Math.round(Math.max(400, Math.min(640, cw)));
      H = state.view === 'trend' ? Math.round(W < 520 ? 440 : 400) : (W < 520 ? 380 : 360);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    }
    function drawNow() {
      var m = state.m;
      V.clear(svg);
      size();
      trendCtx = null;
      if (!m) { V.grid(svg, W, H, 20); return; }
      var a = m.ok ? m.at(state.k) : null;
      m.stale = state.stale;
      if (state.view === 'trend') {
        if (!m.ok) {
          V.grid(svg, W, H, 20);
          V.text(svg, W / 2, H / 2, t('viz.bms.needRun'), { size: 14, fill: C.mute, dir: rtl() ? 'rtl' : 'ltr' });
        } else {
          trendCtx = drawTrends(svg, m, W, H, t);
          drawCursor(trendCtx, m, a);
        }
        svg.setAttribute('aria-label', t('viz.bms.ariaTrend'));
      } else {
        drawPlant(svg, m, a, W, H, t);
        svg.setAttribute('aria-label', t('viz.bms.ariaPlant'));
      }
    }
    var redraw = V.throttle(drawNow);
    function readout() {
      var m = state.m, a = m && m.ok ? m.at(state.k) : null;
      clock.textContent = a ? hours(a.t) + ' / ' + hours(m.tEnd) : '—';
      range.value = String(state.k);
    }
    function setK(k) {
      var m = state.m;
      if (!m || !m.ok) return;
      state.k = clamp(Math.round(k), 0, m.n - 1);
      readout();
      if (state.view === 'trend' && trendCtx) drawCursor(trendCtx, m, m.at(state.k));
      else redraw();
    }
    function stop() {
      state.playing = false;
      if (state.raf) { cancelAnimationFrame(state.raf); state.raf = 0; }
      playBtn.textContent = '▶';
      playBtn.setAttribute('aria-label', t('viz.bms.play')); playBtn.title = t('viz.bms.play');
    }
    function toggle() {
      var m = state.m;
      if (!m || !m.ok) return;
      if (state.playing) { stop(); return; }
      if (state.k >= m.n - 1) setK(0);
      state.playing = true;
      playBtn.textContent = '❚❚';
      playBtn.setAttribute('aria-label', t('viz.bms.pause')); playBtn.title = t('viz.bms.pause');
      if (typeof requestAnimationFrame !== 'function') return;
      var stepK = Math.max(1, (m.n - 1) / 480), pos = state.k;   // about 8 s for the whole run
      var tick = function () {
        if (!state.playing) return;
        if (!p.node.isConnected) { stop(); return; }
        pos = Math.min(m.n - 1, pos + stepK);
        setK(pos);
        if (pos >= m.n - 1) { stop(); return; }
        state.raf = requestAnimationFrame(tick);
      };
      state.raf = requestAnimationFrame(tick);
    }

    var p = V.panel({
      title: t('viz.bms.title'),
      tabs: [['plant', t('viz.bms.plant')], ['trend', t('viz.bms.trend')]],
      tab: state.view,
      onTab: function (id) { state.view = id; UA.storage.set('viz.bms.view', id); stage.classList.toggle('is-plan', id === 'plant'); drawNow(); },
      foot: t('viz.bms.foot')
    });
    p.node.classList.add('viz-bms-panel');
    p.body.appendChild(cards);
    p.body.appendChild(stage);
    p.body.appendChild(controls);
    p.body.appendChild(note);
    // click or drag on the trends to move the time cursor
    var dragging = false;
    function fromPointer(ev) {
      if (state.view !== 'trend' || !trendCtx || !state.m || !state.m.ok) return;
      var b = svg.getBoundingClientRect();
      if (!b.width) return;
      var x = (ev.clientX - b.left) / b.width * W, lay = trendCtx.lay, m = state.m;
      var tt = clamp((x - lay.L) / (lay.R - lay.L), 0, 1) * m.tEnd, tr = m.trace, lo = 0, hi = m.n - 1;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (tr.t[mid] < tt) lo = mid; else hi = mid; }
      stop();
      setK(Math.abs(tr.t[lo] - tt) <= Math.abs(tr.t[hi] - tt) ? lo : hi);
    }
    svg.addEventListener('pointerdown', function (ev) { dragging = true; fromPointer(ev); });
    svg.addEventListener('pointermove', function (ev) { if (dragging) fromPointer(ev); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { svg.addEventListener(n, function () { dragging = false; }); });

    // input: live form parameters; sim and simInput: the last run and the parameters it used
    function update(input, sim, simInput) {
      var m = state.m = model(input, sim, simInput);
      if (sim !== state.sim) { stop(); state.sim = sim; state.k = m.ok ? m.n - 1 : 0; }
      state.stale = !!(m.ok && simInput && input && JSON.stringify(simInput) !== JSON.stringify(input));
      range.max = String(m.ok ? m.n - 1 : 0);
      range.disabled = !m.ok;
      playBtn.disabled = !m.ok;
      var c = m.cards || {};
      cards.innerHTML = '';
      cards.appendChild(V.cards([
        { label: t('viz.bms.cT'), value: m.ok ? V.num(c.Tfinal, 2) : '—', unit: '°C', sub: m.ok ? t('viz.bms.cTsub', { v: V.num(c.Ttail, 2) }) : '', tone: 'cold' },
        { label: t('viz.bms.cRH'), value: m.ok ? V.num(c.RHfinal, 1) : '—', unit: '%', sub: m.ok ? 'SP ' + V.num(m.run.rhSp, 0) + ' %' : '', tone: 'ok' },
        { label: t('viz.bms.cE'), value: m.ok ? V.num(c.E, 2) : '—', unit: 'kWh', sub: m.ok ? t('viz.bms.cEsub', { c: V.num(c.Ecool, 2), h: V.num(c.Eheat, 2) }) : '', tone: 'hot' },
        { label: t('viz.bms.cA'), value: m.ok ? V.num(c.alarms, 0) : '—', unit: '', sub: m.ok ? t('viz.bms.cAsub', { h: V.num(c.alarmTime_h, 2) }) : '', tone: m.ok && c.alarms > 0 ? 'warn' : 'ok' }
      ]));
      note.textContent = !m.ok ? t('viz.bms.needRun') : (state.stale ? t('viz.bms.stale') : '');
      note.style.display = note.textContent ? '' : 'none';
      readout();
      redraw();
    }
    return { node: p.node, update: update, redrawNow: drawNow, state: state, setK: setK, toggle: toggle };
  }

  UA.viz.bms = { model: model, create: create, params: params, tempColor: tempColor };
})();

(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    'viz.bms.title': 'شاشة التحكم — الغرفة والملف والسخان ومتحكم PI', 'viz.bms.plant': 'مخطط المحطة (HMI)', 'viz.bms.trend': 'منحنيات الاتجاه',
    'viz.bms.foot': 'نقاط الضبط والحجم والحمل تتحدث وأنت تكتب. القيم المتحركة (الحرارة والصمام والسخان والإنذار) من آخر تشغيل للمحاكاة؛ حرّك المؤشر أو اضغط تشغيل لإعادة العرض.',
    'viz.bms.fan': 'مروحة', 'viz.bms.coil': 'ملف تبريد', 'viz.bms.heater': 'سخان',
    'viz.bms.ctrl': 'متحكم PI · TIC-01', 'viz.bms.spc': 'ضبط التبريد', 'viz.bms.sph': 'ضبط التسخين', 'viz.bms.err': 'الخطأ e', 'viz.bms.outc': 'خرج الصمام', 'viz.bms.outh': 'خرج السخان',
    'viz.bms.alarmOn': 'إنذار', 'viz.bms.alarmOff': 'طبيعي',
    'viz.bms.mode.cool': 'تبريد', 'viz.bms.mode.heat': 'تسخين', 'viz.bms.mode.idle': 'خامل',
    'viz.bms.zone.ok': 'داخل نقاط الضبط', 'viz.bms.zone.warm': 'فوق ضبط التبريد', 'viz.bms.zone.cool': 'تحت ضبط التسخين',
    'viz.bms.zone.high': 'أعلى من نطاق الإنذار', 'viz.bms.zone.low': 'أقل من نطاق الإنذار', 'viz.bms.zone.none': '—',
    'viz.bms.initial': 'الحالة الابتدائية (قبل التشغيل)',
    'viz.bms.trT': 'حرارة الغرفة T (°C) — الشريط الأخضر: نطاق الإنذار', 'viz.bms.trRH': 'الرطوبة النسبية RH (%)', 'viz.bms.trQ': 'قدرة التبريد والتسخين Q (kW)',
    'viz.bms.play': 'تشغيل العرض', 'viz.bms.pause': 'إيقاف مؤقت', 'viz.bms.time': 'زمن المحاكاة',
    'viz.bms.needRun': 'اضغط «تشغيل المحاكاة» لعرض الحركة والمنحنيات',
    'viz.bms.stale': 'المدخلات تغيّرت بعد آخر تشغيل: نقاط الضبط محدّثة، أما الحركة والمنحنيات فمن التشغيل السابق. اضغط «تشغيل المحاكاة».',
    'viz.bms.cT': 'الحرارة النهائية', 'viz.bms.cTsub': 'متوسط آخر 10 د: {v}', 'viz.bms.cRH': 'الرطوبة النهائية',
    'viz.bms.cE': 'الطاقة', 'viz.bms.cEsub': 'تبريد {c} · تسخين {h}', 'viz.bms.cA': 'أحداث الإنذار', 'viz.bms.cAsub': 'زمن الإنذار {h} h',
    'viz.bms.ariaPlant': 'مخطط الغرفة ووحدة المعالجة ومتحكم PI', 'viz.bms.ariaTrend': 'منحنيات الحرارة والرطوبة والقدرة عبر الزمن'
  });
  UA.addStrings('en', {
    'viz.bms.title': 'Control display — room, coil, heater and PI controller', 'viz.bms.plant': 'Plant schematic (HMI)', 'viz.bms.trend': 'Trends',
    'viz.bms.foot': 'Setpoints, volume and gains follow what you type. The moving values (temperature, valve, heater, alarm) come from the last simulation run; drag the slider or press play to replay it.',
    'viz.bms.fan': 'Fan', 'viz.bms.coil': 'Cooling coil', 'viz.bms.heater': 'Heater',
    'viz.bms.ctrl': 'PI controller · TIC-01', 'viz.bms.spc': 'SP cooling', 'viz.bms.sph': 'SP heating', 'viz.bms.err': 'Error e', 'viz.bms.outc': 'Valve out', 'viz.bms.outh': 'Heater out',
    'viz.bms.alarmOn': 'ALARM', 'viz.bms.alarmOff': 'Normal',
    'viz.bms.mode.cool': 'Cooling', 'viz.bms.mode.heat': 'Heating', 'viz.bms.mode.idle': 'Idle',
    'viz.bms.zone.ok': 'Between setpoints', 'viz.bms.zone.warm': 'Above cooling SP', 'viz.bms.zone.cool': 'Below heating SP',
    'viz.bms.zone.high': 'Above alarm band', 'viz.bms.zone.low': 'Below alarm band', 'viz.bms.zone.none': '—',
    'viz.bms.initial': 'Initial state (before the run)',
    'viz.bms.trT': 'Room temperature T (°C) — green band: alarm limits', 'viz.bms.trRH': 'Relative humidity RH (%)', 'viz.bms.trQ': 'Cooling and heating power Q (kW)',
    'viz.bms.play': 'Play replay', 'viz.bms.pause': 'Pause', 'viz.bms.time': 'Simulation time',
    'viz.bms.needRun': 'Press "Run simulation" to see the replay and trends',
    'viz.bms.stale': 'Inputs changed since the last run: setpoints are updated, the replay and trends are from the previous run. Press "Run simulation".',
    'viz.bms.cT': 'Final temperature', 'viz.bms.cTsub': '10-min mean {v}', 'viz.bms.cRH': 'Final RH',
    'viz.bms.cE': 'Energy', 'viz.bms.cEsub': 'cool {c} · heat {h}', 'viz.bms.cA': 'Alarm events', 'viz.bms.cAsub': 'in alarm {h} h',
    'viz.bms.ariaPlant': 'Schematic of the room, air handler and PI controller', 'viz.bms.ariaTrend': 'Trends of temperature, humidity and power over time'
  });
})();
