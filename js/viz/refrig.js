/* Utilities App - refrigeration pictures (v1.6): result cards, the refrigeration circuit schematic with LP/HP gauges,
 * the saturation pressure-temperature chart of the refrigerant, and compressor coverage bars.
 * Namespace: UA.viz.refrig. Pattern of js/viz/coldroom.js:
 *   compute(st)            the same engine calls the section's tables make (UA.calc.refrig), from the form state
 *   model(input, res, ref) pure: what is drawn (tested in Node: tests/viz-refrig.test.js)
 *   create(t)              {node, update(input, res)} — the panel in the page
 * Pressures come from UA.calc.refdata (published tables, docs/refdata-sources.md). A refrigerant without a verified
 * table is drawn with temperatures only. Blends: LP = dew pressure at T0, HP = bubble pressure at Tk.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var V = UA.viz;

  function fin(x) { return typeof x === 'number' && isFinite(x); }
  function pos(x) { return fin(x) && x > 0; }
  var KCAL = 859.845;   // kcal/h per kW

  /* ---------- the same engine calls as the section tables (js/modules/refrig.js run* functions) ---------- */
  function airRho(T) {
    if (!fin(T) || !UA.calc.psychro || !UA.calc.psychro.density) return null;
    return UA.calc.psychro.density(T, 0);   // dry air at the coil air temperature, as the section does
  }
  function compute(st) {
    var R = UA.calc.refrig;
    st = st || {};
    var n = function (k) { return fin(st[k]) ? st[k] : NaN; };
    var input = {
      Q0: n('Q0'), refrigerant: st.refrigerant || '', voltage: st.voltage || '',
      maxCover: fin(st.maxCover) ? st.maxCover / 100 : 1.2,
      T0: n('T0'), Tk: n('Tk'), Ts: n('Ts'), Tl: n('Tl'), hpT0: n('hpT0'), hpTk: n('hpTk'), hpHours: n('hpHours'),
      Pelec: n('Pelec')
    };
    var res = { sel: null, swept: null, evap: null, qk: null, cond: null, hp: null, audit: null, P: null, pSrc: null };
    var cat = String(st.catalogText || '').trim() ? R.parseCatalog(st.catalogText) : null;
    if (cat && cat.ok) {
      var sel = R.select(cat.rows, { Q0: st.Q0, maxCover: input.maxCover, refrigerant: st.refrigerant || null, voltage: st.voltage || null });
      if (sel.ok) res.sel = sel;
    }
    var sw = R.swept({ Q0: st.Q0, q: st.q, vs: st.vs, etaV: fin(st.etaV) ? st.etaV / 100 : NaN });
    if (sw.ok) res.swept = sw;
    var ev = R.coil({ Q: st.Q0, K: st.coilK, dT: st.coilDT, dTair: st.coilDTair, vol: fin(st.roomVol) ? st.roomVol : null, rho: airRho(st.coilTair) });
    if (ev.ok) res.evap = ev;
    // compressor power: typed P_elec, else the best catalog model (as the section does)
    var P = fin(st.Pelec) ? st.Pelec : (res.sel && res.sel.best ? res.sel.best.P_kW : NaN);
    if (fin(P)) { res.P = P; res.pSrc = fin(st.Pelec) ? 'input' : 'model'; }
    var qk = R.condenserHeat(st.Q0, P);
    if (qk.ok) {
      res.qk = qk;
      var cd = R.coil({ Q: qk.value, K: st.condK, dT: st.condDT, dTair: st.condDTair, vol: null, rho: airRho(st.condTair) });
      if (cd.ok) res.cond = cd;
    }
    var hp = R.heatPump({ Q0: st.Q0, P: P, T0: st.hpT0, Tk: st.hpTk, hours: st.hpHours });
    if (hp.ok) res.hp = hp;
    var au = R.audit({ T0: st.T0, Tk: st.Tk, Ts: st.Ts, Tl: st.Tl, shMin: st.shMin, shMax: st.shMax, scMin: st.scMin, scMax: st.scMax });
    if (au.ok) res.audit = au;
    return { input: input, res: res };
  }

  /* ---------- model: what the pictures show ---------- */
  // pick: refrigerant chosen in the panel ('' = take it from the section 1 refrigerant field)
  function model(input, res, pick) {
    var RD = UA.calc.refdata;
    res = res || {};
    var m = {};
    // refrigerant
    var typed = String(input.refrigerant || '').trim();
    m.refText = pick || typed;
    m.ref = pick ? (RD.find(pick) || null) : (typed ? RD.find(typed) : null);
    m.refFrom = pick ? 'pick' : (typed ? 'field' : null);
    m.refUnknown = !!m.refText && !m.ref;          // named, but no verified table
    m.info = m.ref ? RD.info(m.ref) : null;
    m.glide = !!(m.info && m.info.glide);
    // saturation temperatures: field audit (gauges, section 4) first, then the design values (section 3)
    var aT0 = fin(input.T0), aTk = fin(input.Tk), dT0 = fin(input.hpT0), dTk = fin(input.hpTk);
    m.T0 = aT0 ? input.T0 : (dT0 ? input.hpT0 : null);
    m.Tk = aTk ? input.Tk : (dTk ? input.hpTk : null);
    m.T0src = aT0 ? 'audit' : (dT0 ? 'design' : null);
    m.Tksrc = aTk ? 'audit' : (dTk ? 'design' : null);
    m.lift = m.T0 !== null && m.Tk !== null ? m.Tk - m.T0 : null;
    // pressures
    m.lp = null; m.hp = null; m.ratio = null; m.lpOut = false; m.hpOut = false;
    if (m.ref && m.T0 !== null) {
      var lp = RD.sat(m.ref, m.T0, 'dew');
      if (lp === null) m.lpOut = true; else m.lp = { abs: lp, g: RD.gauge(lp), t: m.T0 };
    }
    if (m.ref && m.Tk !== null) {
      var hp = RD.sat(m.ref, m.Tk, 'bubble');
      if (hp === null) m.hpOut = true; else m.hp = { abs: hp, g: RD.gauge(hp), t: m.Tk };
    }
    if (m.lp && m.hp) m.ratio = m.hp.abs / m.lp.abs;
    // glide: the other saturation temperature at the same pressure
    if (m.glide && m.lp) m.T0bubble = RD.tsat(m.ref, m.lp.abs, 'bubble');
    if (m.glide && m.hp) m.Tkdew = RD.tsat(m.ref, m.hp.abs, 'dew');
    // design Tk of a blend may be a dew (catalog) or mean value: give the dew reading beside the bubble one
    m.hpDewAlt = null;
    if (m.glide && m.hp && m.Tksrc === 'design') {
      var hd = RD.sat(m.ref, m.Tk, 'dew');
      if (hd !== null) m.hpDewAlt = { abs: hd, g: RD.gauge(hd), ratio: m.lp ? hd / m.lp.abs : null };
    }
    // audit: superheat and subcooling (engine)
    var au = res.audit;
    m.sh = au ? au.superheat : null; m.sc = au ? au.subcooling : null;
    m.Ts = au ? input.Ts : null; m.Tl = au ? input.Tl : null;
    m.auditWarn = au ? au.warnings.map(function (w) { return w.key; }) : [];
    // loads and power
    m.Q0 = pos(input.Q0) ? input.Q0 : null;
    m.kcal = m.Q0 !== null ? m.Q0 * KCAL : null;
    m.P = fin(res.P) ? res.P : null; m.pSrc = res.pSrc || null;
    m.Qk = res.qk ? res.qk.value : null;
    m.copC = res.hp ? res.hp.copC : null; m.copH = res.hp ? res.hp.copH : null; m.carnot = res.hp ? res.hp.shareH : null;
    m.Vb = res.swept ? res.swept.value : null;
    m.evapA = res.evap ? res.evap.value : null; m.condA = res.cond ? res.cond.value : null;
    // compressor coverage (selection)
    m.sel = null;
    if (res.sel) {
      var maxC = fin(input.maxCover) ? input.maxCover : 1.2;
      m.sel = {
        maxCover: maxC,
        best: res.sel.best ? { brand: res.sel.best.brand, model: res.sel.best.model, cover: res.sel.best.cover, P: res.sel.best.P_kW, Q: res.sel.best.Q_kW } : null,
        rows: res.sel.rows.map(function (r) { return { brand: r.brand, model: r.model, cover: r.cover, status: r.status, Q: r.Q_kW, P: r.P_kW, Vb: r.Vb_m3h }; })
      };
    }
    return m;
  }

  /* ---------- drawing helpers ---------- */
  var COL = { dis: '#ef4444', liq: '#fb923c', suc: '#38bdf8', two: '#93dcfb', body: '#13263d', edge: '#9fb7d3' };
  function pts(a) { return a.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }
  function line(g, a, attrs) { g.appendChild(V.el('polyline', Object.assign({ points: pts(a), fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, attrs))); }
  function pipe(g, a, col, w, dashed) {
    line(g, a, { stroke: '#050b14', 'stroke-width': w + 3 });
    line(g, a, { stroke: col, 'stroke-width': w, 'stroke-dasharray': dashed ? '7 4' : null, class: 'rf-pipe' });
    line(g, a, { stroke: 'rgba(255,255,255,0.75)', 'stroke-width': Math.max(1.2, w - 2), 'stroke-dasharray': '2 15', class: 'rf-flow' });
  }
  // multi-line label box. lines[0] bold, the rest smaller. anchor 'start' | 'middle' | 'end'. y = centre.
  function mtag(g, x, y, lines, tone, anchor, W, H, k) {
    lines = lines.filter(function (s) { return s; });
    if (!lines.length) return null;
    k = k || 1;
    var f1 = 13 * k, f2 = 11 * k, pad = 6;
    var w = 0;
    lines.forEach(function (s, i) { w = Math.max(w, String(s).length * (i ? f2 : f1) * 0.58); });
    w += pad * 2;
    var h = f1 + 8 + (lines.length - 1) * (f2 + 4);
    var ax = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    ax = Math.max(3, Math.min(W - w - 3, ax));
    var ay = Math.max(3, Math.min(H - h - 3, y - h / 2));
    var col = tone ? V.C[tone] : V.C.text;
    var t = V.el('g', { class: 'rf-tag' });
    t.appendChild(V.el('rect', { x: ax, y: ay, width: w, height: h, rx: 5, fill: 'rgba(8,18,32,0.9)', stroke: tone ? col : V.C.grid2, 'stroke-width': 1 }));
    lines.forEach(function (s, i) {
      t.appendChild(V.el('text', { x: ax + w / 2, y: ay + (i ? f1 + 6 + i * (f2 + 4) - 2 : f1 + 1), 'text-anchor': 'middle', 'font-size': i ? f2 : f1,
        'font-weight': i ? 500 : 700, fill: i ? '#cfe3ff' : col, direction: /[\u0600-\u06ff]/.test(s) ? 'rtl' : 'ltr' }, [String(s)]));
    });
    g.appendChild(t);
    return { x: ax, y: ay, w: w, h: h };
  }
  function badge(g, x, y, n) {
    g.appendChild(V.el('circle', { cx: x, cy: y, r: 8, fill: '#0b1726', stroke: V.C.dim, 'stroke-width': 1 }));
    g.appendChild(V.el('text', { x: x, y: y + 3.6, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: V.C.text, direction: 'ltr' }, [String(n)]));
  }
  // valve body: two triangles tip to tip on a line; vertical or horizontal
  function bowtie(g, x, y, s, vertical, col) {
    var a = vertical ? [[x - s * 0.8, y - s], [x + s * 0.8, y - s], [x, y], [x - s * 0.8, y + s], [x + s * 0.8, y + s], [x, y]]
      : [[x - s, y - s * 0.8], [x - s, y + s * 0.8], [x, y], [x + s, y - s * 0.8], [x + s, y + s * 0.8], [x, y]];
    g.appendChild(V.el('polygon', { points: pts(a.slice(0, 3)), fill: '#0b1726', stroke: col, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
    g.appendChild(V.el('polygon', { points: pts(a.slice(3)), fill: '#0b1726', stroke: col, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
  }
  function fan(g, cx, cy, r, col) {
    g.appendChild(V.el('circle', { cx: cx, cy: cy, r: r, fill: '#0b1726', stroke: col, 'stroke-width': 1.5 }));
    var b = V.el('g', { class: 'rf-fan' });
    for (var i = 0; i < 3; i++) {
      var a = i * 2 * Math.PI / 3, a2 = a + 0.75;
      b.appendChild(V.el('path', { d: 'M' + cx + ' ' + cy + ' L' + (cx + Math.cos(a) * r * 0.85) + ' ' + (cy + Math.sin(a) * r * 0.85) +
        ' A' + r * 0.85 + ' ' + r * 0.85 + ' 0 0 1 ' + (cx + Math.cos(a2) * r * 0.85) + ' ' + (cy + Math.sin(a2) * r * 0.85) + ' Z', fill: col, 'fill-opacity': 0.55 }));
    }
    g.appendChild(b);
    g.appendChild(V.el('circle', { cx: cx, cy: cy, r: 2.2, fill: col }));
  }
  // heat exchanger box: serpentine tube and fans on the right
  function coilBox(g, x0, y0, x1, y1, nFan, tube, fanCol) {
    var h = y1 - y0, fr = Math.min(h * 0.4, 17);
    g.appendChild(V.el('rect', { x: x0, y: y0, width: x1 - x0, height: h, rx: 4, fill: '#0f2036', stroke: COL.edge, 'stroke-width': 1.4 }));
    var cx1 = x1 - nFan * (fr * 2 + 8) - 4, d = 'M' + (x0 + 6) + ' ' + (y0 + h / 2), n = Math.max(4, Math.round((cx1 - x0 - 12) / 12));
    var step = (cx1 - x0 - 12) / n;
    for (var i = 0; i < n; i++) {
      var xa = x0 + 6 + i * step, up = i % 2 === 0;
      d += ' L' + (xa + step * 0.25) + ' ' + (up ? y0 + 6 : y1 - 6) + ' L' + (xa + step * 0.75) + ' ' + (up ? y0 + 6 : y1 - 6) + ' L' + (xa + step) + ' ' + (y0 + h / 2);
    }
    g.appendChild(V.el('path', { d: d, fill: 'none', stroke: tube, 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'stroke-opacity': 0.9 }));
    for (var k = 0; k < nFan; k++) fan(g, x1 - 4 - fr - 4 - k * (fr * 2 + 8), y0 + h / 2, fr, fanCol);
  }
  // dial gauge, 270° sweep; needle at value/max
  function gauge(g, cx, cy, r, value, max, col) {
    g.appendChild(V.el('circle', { cx: cx, cy: cy, r: r + 2, fill: '#0b1726', stroke: col, 'stroke-width': 2 }));
    g.appendChild(V.el('circle', { cx: cx, cy: cy, r: r - 1, fill: '#e8eef6' }));
    for (var i = 0; i <= 10; i++) {
      var a = (135 + i * 27) * Math.PI / 180, r1 = r - 2, r2 = r - (i % 5 ? 4.5 : 7);
      g.appendChild(V.el('line', { x1: cx + Math.cos(a) * r1, y1: cy + Math.sin(a) * r1, x2: cx + Math.cos(a) * r2, y2: cy + Math.sin(a) * r2, stroke: '#1e293b', 'stroke-width': i % 5 ? 0.8 : 1.4 }));
    }
    var arc = function (f0, f1, c) {
      var a0 = (135 + f0 * 270) * Math.PI / 180, a1 = (135 + f1 * 270) * Math.PI / 180, rr = r - 2;
      g.appendChild(V.el('path', { d: 'M' + (cx + Math.cos(a0) * rr) + ' ' + (cy + Math.sin(a0) * rr) + ' A' + rr + ' ' + rr + ' 0 ' + ((f1 - f0) * 270 > 180 ? 1 : 0) + ' 1 ' + (cx + Math.cos(a1) * rr) + ' ' + (cy + Math.sin(a1) * rr), fill: 'none', stroke: c, 'stroke-width': 2.4 }));
    };
    arc(0, 0.999, col);
    var f = fin(value) && max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    var an = (135 + f * 270) * Math.PI / 180;
    g.appendChild(V.el('line', { x1: cx, y1: cy, x2: cx + Math.cos(an) * (r - 5), y2: cy + Math.sin(an) * (r - 5), stroke: fin(value) ? '#b91c1c' : '#94a3b8', 'stroke-width': 1.8, 'stroke-linecap': 'round' }));
    g.appendChild(V.el('circle', { cx: cx, cy: cy, r: 2.4, fill: '#1e293b' }));
  }
  function niceMax(v) {
    var s = [2, 4, 6, 10, 16, 25, 40, 60, 100, 160];
    for (var i = 0; i < s.length; i++) if (v * 1.15 <= s[i]) return s[i];
    return Math.ceil(v * 1.2);
  }
  function deg(x) { return fin(x) ? V.num(x, 1) + ' °C' : '—'; }
  // keep "113 %" / "3.00 kW" in one left-to-right piece inside Arabic sentences
  function iso(s) { return '\u2066' + s + '\u2069'; }

  /* ---------- circuit schematic ---------- */
  var WIDE = {
    W: 720, H: 440, comp: [120, 225, 34], cond: [250, 58, 480, 102], ev: [250, 338, 480, 382], lx: 600,
    rec: [118, 186], fd: [210, 236], sg: 258, sol: 292, txv: [560, 360], bulb: 205, cap: 398, hpG: [62, 130], lpG: [62, 318], gR: 20,
    tHP: [134, 132, 'start'], tLP: [134, 316, 'start'], tTk: [365, 124], tT0: [365, 316], tQk: [365, 32], tQ0: [365, 418],
    tSC: [668, 160], tSH: [186, 418], tP: [80, 225, 'end'], ratio: [365, 212],
    b: [[84, 189], [242, 50], [628, 118], [626, 212], [620, 258], [644, 292], [540, 342], [242, 330]], side: true, fs: 1.2
  };
  var NARROW = {
    W: 380, H: 600, comp: [58, 300, 28], cond: [118, 64, 300, 104], ev: [118, 476, 300, 516], lx: 345,
    rec: [124, 182], fd: [204, 228], sg: 250, sol: 284, txv: [322, 496], bulb: 88, cap: 542, hpG: [24, 150], lpG: [24, 410], gR: 15,
    tHP: [70, 150, 'start'], tLP: [70, 410, 'start'], tTk: [209, 126], tT0: [209, 454], tQk: [209, 34], tQ0: [209, 574],
    tSC: [328, 176, 'end'], tSH: [42, 576], tP: [94, 336, 'start'], ratio: [209, 250],
    b: [[30, 268], [108, 56], [369, 124], [367, 206], [364, 250], [326, 284], [304, 478], [108, 468]], side: false, fs: 1
  };

  function drawCircuit(svg, m, L, t) {
    var W = L.W, H = L.H, C = V.C;
    V.grid(svg, W, H, 20);
    var g = V.el('g');
    svg.appendChild(g);
    var cx = L.comp[0], cy = L.comp[1], cr = L.comp[2], lx = L.lx;
    var cnd = L.cond, ev = L.ev, cm = (cnd[1] + cnd[3]) / 2, em = (ev[1] + ev[3]) / 2;
    // high side / low side tint, split through the compressor and the expansion valve
    var split = [[0, cy], [cx, cy], [L.txv[0], L.txv[1]], [W, L.txv[1]]];
    g.appendChild(V.el('polygon', { points: pts([[0, 0], [W, 0]].concat(split.slice().reverse())), fill: 'rgba(239,68,68,0.06)' }));
    g.appendChild(V.el('polygon', { points: pts(split.concat([[W, H], [0, H]])), fill: 'rgba(56,189,248,0.06)' }));
    line(g, split, { stroke: '#64748b', 'stroke-width': 1, 'stroke-dasharray': '3 5' });
    // right-aligned in both languages (ltr element, so the end is the right edge; Arabic runs still read correctly)
    var sideLab = function (y, key, col) { V.text(g, W - 8, y, t(key), { size: 11, fill: col, weight: 700, dir: 'ltr', anchor: 'end' }); };
    sideLab(L.side ? 22 : 18, 'viz.rf.high', '#fca5a5'); sideLab(L.side ? H - 12 : H - 8, 'viz.rf.low', '#7dd3fc');
    // pipes (flow direction = point order): discharge, liquid, two-phase, suction
    pipe(g, [[cx, cy - cr], [cx, cm], [cnd[0], cm]], COL.dis, 4);
    pipe(g, [[cnd[2], cm], [lx, cm], [lx, L.txv[1]], [L.txv[0] + 9, L.txv[1]]], COL.liq, 4);
    pipe(g, [[L.txv[0] - 9, L.txv[1]], [ev[2], em]], COL.two, 3, true);
    pipe(g, [[ev[0], em], [cx, em], [cx, cy + cr]], COL.suc, 5);
    // capillary of the expansion valve to its bulb on the suction line
    line(g, [[L.txv[0], L.txv[1] + 9], [L.txv[0], L.cap], [L.bulb, L.cap], [L.bulb, em + 6]], { stroke: '#cbd5e1', 'stroke-width': 1, 'stroke-dasharray': '3 3' });
    // components
    coilBox(g, cnd[0], cnd[1], cnd[2], cnd[3], 1, COL.liq, C.hot);
    coilBox(g, ev[0], ev[1], ev[2], ev[3], L.side ? 2 : 1, COL.suc, C.cold);
    // air arrows: warm air off the condenser, cold air off the evaporator
    [0.12, 0.26].forEach(function (f) {
      var x = cnd[0] + (cnd[2] - cnd[0]) * f;
      line(g, [[x, cnd[1] - 3], [x, cnd[1] - 17]], { stroke: C.hot, 'stroke-width': 1.6, 'marker-end': 'url(#rf-ar-h)', class: 'rf-air' });
      var x2 = ev[0] + (ev[2] - ev[0]) * f;
      line(g, [[x2, ev[1] - 3], [x2, ev[1] - 17]], { stroke: C.cold, 'stroke-width': 1.6, 'marker-end': 'url(#rf-ar-c)', class: 'rf-air' });
    });
    // compressor (ISO symbol: circle with converging lines)
    g.appendChild(V.el('circle', { cx: cx, cy: cy, r: cr, fill: COL.body, stroke: COL.edge, 'stroke-width': 2 }));
    line(g, [[cx - cr * 0.72, cy + cr * 0.68], [cx - cr * 0.3, cy - cr * 0.92]], { stroke: COL.edge, 'stroke-width': 1.6 });
    line(g, [[cx + cr * 0.72, cy + cr * 0.68], [cx + cr * 0.3, cy - cr * 0.92]], { stroke: COL.edge, 'stroke-width': 1.6 });
    // receiver with a liquid level
    var rw = 28, ry0 = L.rec[0], ry1 = L.rec[1];
    g.appendChild(V.el('rect', { x: lx - rw / 2, y: ry0, width: rw, height: ry1 - ry0, rx: 12, fill: COL.body, stroke: COL.edge, 'stroke-width': 1.6 }));
    g.appendChild(V.el('rect', { x: lx - rw / 2 + 3, y: ry0 + (ry1 - ry0) * 0.5, width: rw - 6, height: (ry1 - ry0) * 0.5 - 3, rx: 9, fill: COL.liq, 'fill-opacity': 0.55 }));
    // filter drier
    g.appendChild(V.el('rect', { x: lx - 9, y: L.fd[0], width: 18, height: L.fd[1] - L.fd[0], rx: 3, fill: COL.body, stroke: COL.edge, 'stroke-width': 1.5 }));
    for (var k = 1; k <= 3; k++) { var yy = L.fd[0] + k * (L.fd[1] - L.fd[0]) / 4; line(g, [[lx - 6, yy], [lx + 6, yy - 4]], { stroke: COL.edge, 'stroke-width': 1 }); }
    // sight glass
    g.appendChild(V.el('circle', { cx: lx, cy: L.sg, r: 9, fill: COL.body, stroke: COL.edge, 'stroke-width': 1.5 }));
    g.appendChild(V.el('circle', { cx: lx, cy: L.sg, r: 5, fill: '#67e8f9', 'fill-opacity': 0.8 }));
    // solenoid valve: valve body + coil
    bowtie(g, lx, L.sol, 9, true, COL.edge);
    line(g, [[lx, L.sol], [lx + 15, L.sol]], { stroke: COL.edge, 'stroke-width': 1.4 });
    g.appendChild(V.el('rect', { x: lx + 15, y: L.sol - 7, width: 12, height: 14, rx: 2, fill: '#1e3a5f', stroke: COL.edge, 'stroke-width': 1.2 }));
    // expansion valve with diaphragm head, and its bulb
    bowtie(g, L.txv[0], L.txv[1], 9, false, COL.edge);
    line(g, [[L.txv[0], L.txv[1]], [L.txv[0], L.txv[1] - 12]], { stroke: COL.edge, 'stroke-width': 1.4 });
    g.appendChild(V.el('path', { d: 'M' + (L.txv[0] - 8) + ' ' + (L.txv[1] - 12) + ' A8 6 0 0 1 ' + (L.txv[0] + 8) + ' ' + (L.txv[1] - 12) + ' Z', fill: '#1e3a5f', stroke: COL.edge, 'stroke-width': 1.2 }));
    line(g, [[L.txv[0] - 11, L.txv[1] + 10], [L.txv[0] + 11, L.txv[1] - 10]], { stroke: '#e2e8f0', 'stroke-width': 1.2 });
    g.appendChild(V.el('rect', { x: L.bulb - 9, y: em - 5, width: 18, height: 10, rx: 4, fill: '#cbd5e1', stroke: '#0b1726', 'stroke-width': 1 }));
    // gauges on the discharge and suction lines
    var gr = L.gR;
    line(g, [[L.hpG[0] + gr, L.hpG[1]], [cx, L.hpG[1]]], { stroke: COL.edge, 'stroke-width': 1.6 });
    line(g, [[L.lpG[0] + gr, L.lpG[1]], [cx, L.lpG[1]]], { stroke: COL.edge, 'stroke-width': 1.6 });
    var gmax = niceMax(Math.max(m.hp ? m.hp.g : 0, m.lp ? m.lp.g : 0, 1));
    gauge(g, L.hpG[0], L.hpG[1], gr, m.hp ? m.hp.g : null, gmax, COL.dis);
    gauge(g, L.lpG[0], L.lpG[1], gr, m.lp ? m.lp.g : null, niceMax(Math.max(m.lp ? m.lp.g : 0, 1)), COL.suc);
    // numbers on the parts (legend below the drawing)
    var bg = V.el('g');
    g.appendChild(bg);
    L.b.forEach(function (p, i) { badge(bg, p[0], p[1], i + 1); });
    // value tags
    var tg = V.el('g', { class: 'rf-tags' });
    svg.appendChild(tg);
    var K = L.fs;
    var hpLines = m.hp ? ['HP ' + V.num(m.hp.g, 1) + ' bar g', V.num(m.hp.abs, 2) + ' bar abs'] : ['HP —', m.hpOut ? t('viz.rf.outShort') : ''];
    var lpLines = m.lp ? ['LP ' + V.num(m.lp.g, 2) + ' bar g', V.num(m.lp.abs, 2) + ' bar abs'] : ['LP —', m.lpOut ? t('viz.rf.outShort') : ''];
    mtag(tg, L.tHP[0], L.tHP[1], hpLines, 'hot2', L.tHP[2], W, H, K);
    mtag(tg, L.tLP[0], L.tLP[1], lpLines, 'cold', L.tLP[2], W, H, K);
    mtag(tg, L.tTk[0], L.tTk[1], ['Tk ' + deg(m.Tk), m.glide && fin(m.Tkdew) ? t('viz.rf.dewS') + ' ' + iso(deg(m.Tkdew)) : ''], 'hot', 'middle', W, H, K);
    mtag(tg, L.tT0[0], L.tT0[1], ['T0 ' + deg(m.T0), m.glide && fin(m.T0bubble) ? t('viz.rf.bubS') + ' ' + iso(deg(m.T0bubble)) : ''], 'cold', 'middle', W, H, K);
    mtag(tg, L.tQk[0], L.tQk[1], ['Qk ' + (fin(m.Qk) ? V.num(m.Qk, 2) + ' kW' : '—')], 'hot', 'middle', W, H, K);
    mtag(tg, L.tQ0[0], L.tQ0[1], ['Q0 ' + (fin(m.Q0) ? V.num(m.Q0, 2) + ' kW' : '—'), fin(m.Q0) ? V.num(m.kcal, 0) + ' kcal/h' : ''], 'ok', 'middle', W, H, K);
    mtag(tg, L.tSC[0], L.tSC[1], ['SC ' + (fin(m.sc) ? V.num(m.sc, 1) + ' K' : '—'), fin(m.Tl) ? 'TL ' + deg(m.Tl) : ''], 'hot', L.tSC[2] || 'middle', W, H, K);
    mtag(tg, L.tSH[0], L.tSH[1], ['SH ' + (fin(m.sh) ? V.num(m.sh, 1) + ' K' : '—'), fin(m.Ts) ? 'Ts ' + deg(m.Ts) : ''], 'cold', L.tSH[2] || 'middle', W, H, K);
    mtag(tg, L.tP[0], L.tP[1], ['P ' + (fin(m.P) ? V.num(m.P, 2) + ' kW' : '—')], null, L.tP[2], W, H, K);
    // compression ratio block
    var rx = L.ratio[0], ry = L.ratio[1];
    var bw = 140 * K, bh = 60 * K;
    tg.appendChild(V.el('rect', { x: rx - bw / 2, y: ry - bh / 2, width: bw, height: bh, rx: 8, fill: 'rgba(8,18,32,0.92)', stroke: '#fbbf24', 'stroke-width': 1.2 }));
    V.text(tg, rx, ry - 14 * K, 'HP / LP', { size: 11 * K, fill: V.C.mute, weight: 700 });
    V.text(tg, rx, ry + 8 * K, fin(m.ratio) ? V.num(m.ratio, 2) : '—', { size: 20 * K, fill: '#fde68a', weight: 800 });
    V.text(tg, rx, ry + 24 * K, 'ΔT ' + (fin(m.lift) ? V.num(m.lift, 1) + ' K' : '—'), { size: 11 * K, fill: '#cfe3ff' });
    // arrow heads
    var defs = V.el('defs', null, [
      V.el('marker', { id: 'rf-ar-h', viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, [V.el('path', { d: 'M0,0 L10,5 L0,10 z', fill: C.hot })]),
      V.el('marker', { id: 'rf-ar-c', viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, [V.el('path', { d: 'M0,0 L10,5 L0,10 z', fill: C.cold })])
    ]);
    svg.insertBefore(defs, svg.firstChild);
  }

  /* ---------- saturation P-T chart (log pressure) ---------- */
  function drawPT(svg, m, W, H, t) {
    var RD = UA.calc.refdata, C = V.C;
    V.grid(svg, W, H, 20);
    var narrow = W < 500;
    var ml = narrow ? 46 : 58, mr = 14, mt = narrow ? 40 : 34, mb = 42;
    var cb = RD.curve(m.ref, 'bubble'), cd = RD.curve(m.ref, 'dew');
    var tMin = Math.min(cb[0][0], cd[0][0]), tMax = Math.max(cb[cb.length - 1][0], cd[cd.length - 1][0]);
    var pMin = Math.min(cb[0][1], cd[0][1]), pMax = Math.max(cb[cb.length - 1][1], cd[cd.length - 1][1]);
    var lo = Math.floor(Math.log10(pMin) * 2) / 2, hi = Math.ceil(Math.log10(pMax) * 2) / 2;
    var X = function (tc) { return ml + (tc - tMin) / (tMax - tMin) * (W - ml - mr); };
    var Y = function (p) { return H - mb - (Math.log10(p) - lo) / (hi - lo) * (H - mt - mb); };
    var g = V.el('g');
    svg.appendChild(g);
    g.appendChild(V.el('rect', { x: ml, y: mt, width: W - ml - mr, height: H - mt - mb, fill: 'rgba(8,18,32,0.55)', stroke: '#27486e' }));
    // pressure grid 1-2-5 per decade
    for (var e = Math.floor(lo); e <= Math.ceil(hi); e++) {
      [1, 2, 5].forEach(function (k) {
        var p = k * Math.pow(10, e), lp = Math.log10(p);
        if (lp < lo - 1e-9 || lp > hi + 1e-9) return;
        var y = Y(p);
        g.appendChild(V.el('line', { x1: ml, y1: y, x2: W - mr, y2: y, stroke: k === 1 ? '#2f5583' : '#1c3757', 'stroke-width': 1 }));
        V.text(g, ml - 5, y + 4, p < 1 ? String(Math.round(p * 10) / 10) : String(p), { size: 12, fill: C.mute, anchor: 'end' });
      });
    }
    // temperature grid
    var step = (tMax - tMin) > 90 ? 20 : 10;
    for (var tc = Math.ceil(tMin / step) * step; tc <= tMax + 1e-9; tc += step) {
      var x = X(tc);
      g.appendChild(V.el('line', { x1: x, y1: mt, x2: x, y2: H - mb, stroke: '#1c3757', 'stroke-width': 1 }));
      V.text(g, x, H - mb + 16, String(tc), { size: 12, fill: C.mute });
    }
    V.text(g, (ml + W - mr) / 2, H - 8, t('viz.rf.axT'), { size: 12, fill: '#cfe3ff', dir: 'auto' });
    var yl = V.text(g, 13, (mt + H - mb) / 2, t('viz.rf.axP'), { size: 12, fill: '#cfe3ff', dir: 'auto' });
    yl.setAttribute('transform', 'rotate(-90 13 ' + (mt + H - mb) / 2 + ')');
    // curves, drawn by the same interpolation the numbers use (1 K steps), table rows as dots
    var path = function (kind, col, dash) {
      var c = kind === 'bubble' ? cb : cd, a = [];
      for (var tt = c[0][0]; tt <= c[c.length - 1][0] + 1e-9; tt += 1) a.push([X(tt), Y(RD.sat(m.ref, tt, kind))]);
      a.push([X(c[c.length - 1][0]), Y(c[c.length - 1][1])]);
      line(g, a, { stroke: col, 'stroke-width': 2.4, 'stroke-dasharray': dash || null });
      c.forEach(function (r) { g.appendChild(V.el('circle', { cx: X(r[0]), cy: Y(r[1]), r: 2.2, fill: col })); });
    };
    if (m.glide) { path('bubble', COL.liq); path('dew', COL.suc, '7 4'); } else path('dew', '#e2e8f0');
    // legend (top, inside the plot)
    var lg = V.el('g');
    g.appendChild(lg);
    var lgx = ml + 10, lgy = mt + 14;
    var key = function (col, dash, label, x, y0) {
      y0 = y0 || lgy;
      lg.appendChild(V.el('line', { x1: x, y1: y0, x2: x + 22, y2: y0, stroke: col, 'stroke-width': 2.4, 'stroke-dasharray': dash || null }));
      V.text(lg, x + 27, y0 + 4, label, { size: 11, fill: '#e6f0ff', anchor: 'start', dir: 'ltr' });
    };
    var nm = m.info.name + (m.info.note ? ' (' + m.info.note + ')' : '');
    V.text(lg, W - mr - 8, lgy + 4, nm, { size: 13, fill: '#fde68a', weight: 800, anchor: 'end' });
    if (m.glide) {
      key(COL.liq, null, t('viz.rf.bubble'), lgx);
      key(COL.suc, '7 4', t('viz.rf.dew'), narrow ? lgx : lgx + 150, narrow ? lgy + 16 : lgy);
    } else key('#e2e8f0', null, t('viz.rf.satLine'), lgx);
    // operating points
    var mark = function (pt, col, label, sub, dy) {
      var x = X(pt.t), y = Y(pt.abs);
      g.appendChild(V.el('line', { x1: x, y1: y, x2: x, y2: H - mb, stroke: col, 'stroke-width': 1, 'stroke-dasharray': '4 3' }));
      g.appendChild(V.el('line', { x1: ml, y1: y, x2: x, y2: y, stroke: col, 'stroke-width': 1, 'stroke-dasharray': '4 3' }));
      g.appendChild(V.el('circle', { cx: x, cy: y, r: 6, fill: '#0b1726', stroke: col, 'stroke-width': 2.5 }));
      var right = x < (ml + W - mr) / 2;
      mtag(g, right ? x + 12 : x - 12, y + dy, [label, sub], col === COL.dis ? 'hot2' : 'cold', right ? 'start' : 'end', W, H - mb, narrow ? 1 : 1.15);
    };
    if (m.lp) mark(m.lp, COL.suc, 'LP ' + V.num(m.lp.abs, 2) + ' bar abs', V.num(m.lp.g, 2) + ' bar g @ ' + deg(m.lp.t), 22);
    // HP label above its point unless the point is near the top (legend row), then below
    if (m.hp) mark(m.hp, COL.dis, 'HP ' + V.num(m.hp.abs, 2) + ' bar abs', V.num(m.hp.g, 2) + ' bar g @ ' + deg(m.hp.t), Y(m.hp.abs) < mt + 70 ? 28 : -24);
    if (m.lp && m.hp) {
      var xr = W - mr - (narrow ? 34 : 44);
      g.appendChild(V.el('line', { x1: xr, y1: Y(m.lp.abs), x2: xr, y2: Y(m.hp.abs), stroke: '#fbbf24', 'stroke-width': 1.6, 'marker-start': 'url(#rf-ar-y)', 'marker-end': 'url(#rf-ar-y)' }));
      var ym = (Y(m.lp.abs) + Y(m.hp.abs)) / 2;
      mtag(g, xr - 6, ym, ['HP/LP ' + V.num(m.ratio, 2)], 'warn', 'end', W, H, narrow ? 1 : 1.15);
    }
    var msg = [];
    if (m.T0 === null && m.Tk === null) msg.push(t('viz.rf.needT'));
    if (m.lpOut) msg.push(t('viz.rf.outT0', { r: rangeTxt(m.ref, 'dew') }));
    if (m.hpOut) msg.push(t('viz.rf.outTk', { r: rangeTxt(m.ref, 'bubble') }));
    msg.forEach(function (s, i) { V.text(g, (ml + W - mr) / 2, mt + 40 + i * 18, s, { size: 12, fill: '#fbbf24', dir: 'auto', weight: 700 }); });
    var defs = V.el('defs', null, [V.el('marker', { id: 'rf-ar-y', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, [V.el('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#fbbf24' })])]);
    svg.insertBefore(defs, svg.firstChild);
  }
  function rangeTxt(ref, kind) {
    var r = UA.calc.refdata.range(ref, kind);
    return r ? iso(V.num(r[0], 1) + ' … ' + V.num(r[1], 1) + ' °C') : '';
  }

  /* ---------- panel ---------- */
  function create(t) {
    var RD = UA.calc.refdata;
    var state = { view: UA.storage.get('viz.refrig.view', 'circuit'), pick: UA.storage.get('viz.refrig.ref', ''), m: null, input: null, res: null };
    if (['circuit', 'pt', 'sel'].indexOf(state.view) < 0) state.view = 'circuit';
    if (state.pick && !RD.find(state.pick)) state.pick = '';
    var cards = UA.h('div', { class: 'viz-cards-wrap rf-cards' });
    var stage = UA.h('div', { class: 'viz-stage rf-stage' });
    var below = UA.h('div', { class: 'rf-below' });
    var svg = V.svg(720, 440, 'viz-refrig');
    stage.appendChild(svg);
    // refrigerant picker: '' follows the refrigerant field of section 1
    var autoOpt = UA.h('option', { value: '' }, t('viz.rf.auto'));
    var picker = UA.h('select', { id: 'rf-viz-ref', class: 'viz-tool rf-pick', 'aria-label': t('viz.rf.pickLabel'), title: t('viz.rf.pickLabel'),
      onchange: function (e) { state.pick = e.target.value; UA.storage.set('viz.refrig.ref', state.pick); rebuild(); } },
      autoOpt, RD.list.map(function (k) { return UA.h('option', { value: k, selected: k === state.pick }, k + (RD.info(k).note ? ' · ' + RD.info(k).note : '')); }),
      RD.leftOut.map(function (k) { return UA.h('option', { value: '', disabled: true }, k + ' — ' + t('viz.rf.noDataShort')); }));
    var redraw = V.throttle(function () { drawNow(); });
    function size() {
      var cw = svg.getBoundingClientRect().width || stage.getBoundingClientRect().width || 640;
      return cw < 520;
    }
    function drawNow() {
      V.clear(svg);
      var m = state.m || model({}, {}, state.pick);
      stage.style.display = state.view === 'sel' ? 'none' : '';
      if (state.view === 'sel') return;
      var narrow = size();   // measured after the stage is shown again
      if (state.view === 'pt') {
        var W = narrow ? 380 : 720, H = narrow ? 420 : 430;
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
        if (!m.ref) {
          V.grid(svg, W, H, 20);
          var msg = m.refUnknown ? t('viz.rf.noData', { r: m.refText }) : t('viz.rf.pickFirst');
          // a phone drawing is narrow: break the message before its bracket so it is not cut at the edges
          var cut = narrow ? msg.indexOf(' (') : -1;
          if (cut > 0) { V.text(svg, W / 2, H / 2 - 30, msg.slice(0, cut), { size: 13, fill: '#fbbf24', dir: 'auto', weight: 700 }); V.text(svg, W / 2, H / 2 - 10, msg.slice(cut + 1), { size: 12, fill: '#fbbf24', dir: 'auto', weight: 700 }); }
          else V.text(svg, W / 2, H / 2 - 10, msg, { size: narrow ? 12 : 14, fill: '#fbbf24', dir: 'auto', weight: 700 });
          V.text(svg, W / 2, H / 2 + 14, t('viz.rf.tempsOnly'), { size: 12, fill: V.C.mute, dir: 'auto' });
          svg.setAttribute('aria-label', t('viz.rf.ptAria', { r: m.refText || '—' }));
          return;
        }
        svg.setAttribute('aria-label', t('viz.rf.ptAria', { r: m.ref }));
        drawPT(svg, m, W, H, t);
        return;
      }
      var L = narrow ? NARROW : WIDE;
      svg.setAttribute('viewBox', '0 0 ' + L.W + ' ' + L.H);
      svg.setAttribute('aria-label', t('viz.rf.aria', { r: m.ref || m.refText || '—', t0: deg(m.T0), tk: deg(m.Tk) }));
      drawCircuit(svg, m, L, t);
    }
    var p = V.panel({
      title: t('viz.rf.title'),
      tabs: [['circuit', t('viz.rf.tCircuit')], ['pt', t('viz.rf.tPT')], ['sel', t('viz.rf.tSel')]],
      tab: state.view,
      onTab: function (id) { state.view = id; UA.storage.set('viz.refrig.view', id); fillBelow(); drawNow(); },
      tools: [UA.h('label', { class: 'rf-pick-wrap' }, UA.h('span', { class: 'rf-pick-lab' }, t('viz.rf.pickShort')), picker)],
      foot: t('viz.rf.foot')
    });
    p.node.classList.add('rf-panel');
    p.body.appendChild(cards);
    p.body.appendChild(stage);
    p.body.appendChild(below);

    function card(label, value, unit, sub, tone, missing) {
      return { label: label, value: value, unit: unit, sub: sub, tone: tone, missing: missing };
    }
    function fillCards() {
      var m = state.m;
      var list = [
        card(t('viz.rf.cT'), m.T0 !== null ? V.num(m.T0, 1) : '—', '°C', m.Tk !== null ? 'Tk ' + V.num(m.Tk, 1) + ' °C' : (m.T0 === null ? t('viz.rf.whyT') : t('viz.rf.missTk')), 'cold'),
        card(t('viz.rf.cQ'), m.Q0 !== null ? V.num(m.Q0, 2) : '—', 'kW', m.Q0 !== null ? V.num(m.kcal, 0) + ' kcal/h' : t('viz.rf.missQ'), 'ok'),
        card(t('viz.rf.cP'), m.P !== null ? V.num(m.P, 2) : '—', 'kW', fin(m.copC) ? 'COPc ' + V.num(m.copC, 2) + ' · COPh ' + V.num(m.copH, 2) : (m.P === null ? t('viz.rf.missP') : t('viz.rf.missCop')), 'hot'),
        card(t('viz.rf.cR'), fin(m.ratio) ? V.num(m.ratio, 2) : '—', '', fin(m.ratio) ? 'LP ' + V.num(m.lp.g, 1) + ' · HP ' + V.num(m.hp.g, 1) + ' bar g' : whyNoP(m), 'warn')
      ];
      cards.innerHTML = '';
      var node = V.cards(list);
      Array.prototype.forEach.call(node.children, function (c, i) { if (list[i].value === '—') c.classList.add('is-missing'); });
      cards.appendChild(node);
    }
    function whyNoP(m) {
      if (!m.ref) return m.refUnknown ? t('viz.rf.whyUnknown', { r: m.refText }) : t('viz.rf.whyPick');
      if (m.T0 === null || m.Tk === null) return t('viz.rf.whyT');
      if (m.lpOut || m.hpOut) return t('viz.rf.whyRange');
      return '—';
    }
    function legendItem(col, dash, label) {
      return UA.h('span', { class: 'rf-key' }, UA.h('i', { class: 'rf-swatch' + (dash ? ' is-dash' : ''), style: 'background:' + col + ';color:' + col }), label);
    }
    function fillBelow() {
      var m = state.m;
      below.innerHTML = '';
      if (!m) return;
      var notes = [];
      if (state.view === 'circuit') {
        below.appendChild(UA.h('div', { class: 'rf-legend' },
          legendItem(COL.dis, false, t('viz.rf.lDis')), legendItem(COL.liq, false, t('viz.rf.lLiq')),
          legendItem(COL.two, true, t('viz.rf.lTwo')), legendItem(COL.suc, false, t('viz.rf.lSuc'))));
        below.appendChild(UA.h('ol', { class: 'rf-parts' }, ['comp', 'cond', 'rec', 'fd', 'sg', 'sol', 'txv', 'evap'].map(function (k) { return UA.h('li', null, t('viz.rf.p.' + k)); })));
      }
      if (state.view === 'pt' && m.ref) below.appendChild(dataTable(m));
      if (state.view === 'sel') below.appendChild(selBars(m));
      if (state.view !== 'sel') {
        if (m.T0src || m.Tksrc) notes.push({ text: t('viz.rf.nSrc', { t0: m.T0src ? t('viz.rf.src.' + m.T0src) : '—', tk: m.Tksrc ? t('viz.rf.src.' + m.Tksrc) : '—' }), tone: 'cold' });
        else notes.push({ text: t('viz.rf.needT'), tone: 'warn' });
        if (m.ref && m.glide) notes.push({ text: t('viz.rf.nGlide'), tone: 'cold' });
        if (m.hpDewAlt) notes.push({ text: t('viz.rf.nDesignTk', { tk: UA.fmt(m.Tk, 1), b: UA.fmt(m.hp.abs, 2), d: UA.fmt(m.hpDewAlt.abs, 2), dg: UA.fmt(m.hpDewAlt.g, 2), r: m.hpDewAlt.ratio !== null ? UA.fmt(m.hpDewAlt.ratio, 2) : '—' }), tone: 'warn' });
        if (m.ref && m.ref === 'R744') notes.push({ text: t('viz.rf.n744'), tone: 'warn' });
        if (!m.ref) notes.push({ text: m.refUnknown ? t('viz.rf.noData', { r: m.refText }) + ' ' + t('viz.rf.tempsOnly') : t('viz.rf.pickFirst') + ' ' + t('viz.rf.tempsOnly'), tone: 'warn' });
        if (m.lpOut) notes.push({ text: t('viz.rf.outT0', { r: rangeTxt(m.ref, 'dew') }), tone: 'warn' });
        if (m.hpOut) notes.push({ text: t('viz.rf.outTk', { r: rangeTxt(m.ref, 'bubble') }), tone: 'warn' });
        if (m.auditWarn.indexOf('refrig.warn.negSh') >= 0) notes.push({ text: t('viz.rf.nNegSh'), tone: 'hot' });
        if (m.auditWarn.indexOf('refrig.warn.negSc') >= 0) notes.push({ text: t('viz.rf.nNegSc'), tone: 'hot' });
        notes.push({ text: t('viz.rf.nLeft', { list: RD.leftOut.join(', ') }), tone: 'cold' });
        var nn = V.notes(t('viz.rf.notes'), notes);
        if (nn) below.appendChild(nn);
      }
    }
    function dataTable(m) {
      var r = [RD.range(m.ref, 'bubble'), RD.range(m.ref, 'dew')];
      var t0 = Math.ceil(Math.min(r[0][0], r[1][0]) / 10) * 10, t1 = Math.floor(Math.max(r[0][1], r[1][1]) / 10) * 10;
      var head = m.glide ? [t('viz.rf.colT'), t('viz.rf.bubble') + ' bar abs', 'bar g', t('viz.rf.dew') + ' bar abs', 'bar g'] : [t('viz.rf.colT'), 'bar abs', 'bar g'];
      var rows = [];
      for (var tc = t0; tc <= t1; tc += 10) {
        var b = RD.sat(m.ref, tc, 'bubble'), d = RD.sat(m.ref, tc, 'dew');
        var c = [V.num(tc, 0)];
        if (m.glide) c.push(V.num(b, 2), V.num(RD.gauge(b), 2), V.num(d, 2), V.num(RD.gauge(d), 2));
        else c.push(V.num(d, 3), V.num(RD.gauge(d), 3));
        rows.push(c);
      }
      if (m.info.tc) rows.push([V.num(m.info.tc, 2) + ' (Tc)', V.num(RD.sat(m.ref, m.info.tc), 3), V.num(RD.gauge(RD.sat(m.ref, m.info.tc)), 3)]);
      var src = m.info.src;
      return UA.h('div', { class: 'rf-data' },
        UA.h('h3', { class: 'viz-sub' }, t('viz.rf.dataTitle', { r: m.info.name })),
        UA.h('div', { class: 'rf-table-wrap' }, UA.h('table', { class: 'rf-table mono' },
          UA.h('thead', null, UA.h('tr', null, head.map(function (h) { return UA.h('th', { scope: 'col' }, h); }))),
          UA.h('tbody', null, rows.map(function (c) { return UA.h('tr', null, c.map(function (v, i) { return UA.h(i ? 'td' : 'th', i ? null : { scope: 'row' }, v); })); })))),
        UA.h('p', { class: 'rf-src' }, t('viz.rf.source') + ' ',
          UA.h('a', { href: src.url, target: '_blank', rel: 'noopener', 'data-selftest-skip': true }, src.title),
          '. ' + t('viz.rf.srcNote')));
    }
    function selBars(m) {
      var box = UA.h('div', { class: 'rf-sel' });
      if (!m.sel || !m.sel.rows.length) {
        box.appendChild(UA.h('p', { class: 'viz-empty note' }, t(m.sel ? 'viz.rf.selNone' : 'viz.rf.selNeed')));
        return box;
      }
      var scale = Math.max(m.sel.maxCover * 1.25, 1.5);
      m.sel.rows.forEach(function (r) { scale = Math.max(scale, r.cover * 1.05); });
      var mk = function (v, cls) { return UA.h('i', { class: 'rf-mark ' + cls, style: 'inset-inline-start:' + (v / scale * 100).toFixed(1) + '%' }); };
      box.appendChild(UA.h('h3', { class: 'viz-sub' }, t('viz.rf.selTitle', { q: iso(V.num(m.Q0, 2) + ' kW'), max: iso(V.num(m.sel.maxCover * 100, 0) + ' %') })));
      if (m.sel.best) box.appendChild(UA.h('p', { class: 'rf-best' }, t('viz.rf.best', { m: iso(m.sel.best.brand + ' ' + m.sel.best.model), c: iso(V.num(m.sel.best.cover * 100, 0) + ' %'), p: iso(V.num(m.sel.best.P, 2) + ' kW') })));
      m.sel.rows.forEach(function (r) {
        var tone = r.status === 'ok' ? 'ok' : 'warn';
        box.appendChild(UA.h('div', { class: 'rf-cov' },
          UA.h('div', { class: 'viz-bar-row' },
            UA.h('span', { class: 'viz-bar-label' }, UA.h('bdi', null, r.brand + ' ' + r.model), ' · ', t('viz.rf.st.' + r.status)),
            UA.h('span', { class: 'viz-bar-val mono' }, V.num(r.cover * 100, 0) + ' %')),
          UA.h('div', { class: 'rf-track' }, UA.h('div', { class: 'rf-fill tone-' + tone, style: 'width:' + Math.min(100, r.cover / scale * 100).toFixed(1) + '%' }), mk(1, 'm100'), mk(m.sel.maxCover, 'mmax')),
          UA.h('div', { class: 'viz-bar-detail note mono' }, 'Q ' + V.num(r.Q, 2) + ' kW · P ' + V.num(r.P, 2) + ' kW · Vb ' + V.num(r.Vb, 1) + ' m³/h')));
      });
      box.appendChild(UA.h('p', { class: 'rf-scale note' }, t('viz.rf.selKey', { max: iso(V.num(m.sel.maxCover * 100, 0) + ' %') })));
      if (fin(m.Vb)) box.appendChild(UA.h('p', { class: 'rf-scale note' }, t('viz.rf.vb', { v: iso(V.num(m.Vb, 2) + ' m³/h') })));
      return box;
    }
    function rebuild() {
      if (!state.input) return;
      state.m = model(state.input, state.res, state.pick);
      autoOpt.textContent = state.input.refrigerant ? t('viz.rf.autoFrom', { r: state.input.refrigerant }) : t('viz.rf.auto');
      fillCards();
      fillBelow();
      redraw();
    }
    function update(input, res) {
      state.input = input; state.res = res;
      rebuild();
    }
    function onResize() { if (!p.node.isConnected) { window.removeEventListener('resize', onResize); return; } redraw(); }
    window.addEventListener('resize', onResize);
    return { node: p.node, update: update, redrawNow: drawNow, state: state };
  }

  UA.viz.refrig = { compute: compute, model: model, create: create, layouts: { wide: WIDE, narrow: NARROW } };
})();

(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    'viz.rf.title': 'دائرة التبريد والضغوط', 'viz.rf.tCircuit': 'مخطط الدائرة', 'viz.rf.tPT': 'الضغوط (P–T)', 'viz.rf.tSel': 'اختيار الضاغط',
    'viz.rf.foot': 'الرسم يتحدث وأنت تكتب، من نفس حسابات الجداول. الضغوط من جداول تشبع منشورة (المصدر تحت منحنى P–T)؛ ضغط المانومتر = المطلق − 1.013 bar.',
    'viz.rf.pickShort': 'الفريون', 'viz.rf.pickLabel': 'الفريون المستخدم لحساب الضغوط', 'viz.rf.auto': 'من القسم 1', 'viz.rf.autoFrom': 'من القسم 1: {r}',
    'viz.rf.noDataShort': 'بدون بيانات موثقة', 'viz.rf.dewS': 'ندى', 'viz.rf.bubS': 'فقاعة',
    'viz.rf.high': 'جانب الضغط العالي', 'viz.rf.low': 'جانب الضغط المنخفض', 'viz.rf.outShort': 'خارج الجدول',
    'viz.rf.aria': 'مخطط دائرة تبريد، الفريون {r}، التبخير {t0}، التكثيف {tk}', 'viz.rf.ptAria': 'منحنى ضغط التشبع مع الحرارة للفريون {r}',
    'viz.rf.cT': 'التبخير T0 / التكثيف Tk', 'viz.rf.cQ': 'السعة Q₀', 'viz.rf.cP': 'قدرة الضاغط / COP', 'viz.rf.cR': 'نسبة الانضغاط HP/LP',
    'viz.rf.missTk': 'ناقص: Tk (القسم 3 أو 4)', 'viz.rf.missQ': 'ناقص: Q0 في القسم 1', 'viz.rf.missP': 'ناقص: P_elec أو موديل من الكتالوج',
    'viz.rf.missCop': 'لحساب COP اكتب T0 وTk التصميمية في القسم 3',
    'viz.rf.whyPick': 'اختر الفريون', 'viz.rf.whyUnknown': '{r}: بدون جدول ضغط', 'viz.rf.whyT': 'ناقص: T0 وTk', 'viz.rf.whyRange': 'الحرارة خارج الجدول',
    'viz.rf.axT': 'حرارة التشبع (°C)', 'viz.rf.axP': 'الضغط bar abs (لوغاريتمي)', 'viz.rf.bubble': 'فقاعة (سائل)', 'viz.rf.dew': 'ندى (بخار)', 'viz.rf.satLine': 'خط التشبع',
    'viz.rf.needT': 'أدخل T0 وTk (القسم 4 من المانومتر، أو القسم 3 قيم التصميم) لعرض نقاط التشغيل.',
    'viz.rf.outT0': 'T0 خارج مدى الجدول ({r}): لا يُحسب LP.', 'viz.rf.outTk': 'Tk خارج مدى الجدول ({r}): لا يُحسب HP.',
    'viz.rf.noData': '{r}: لا يوجد جدول ضغط موثق من مصدرين في التطبيق.', 'viz.rf.pickFirst': 'اختر الفريون من القائمة أعلى اللوحة (أو اكتبه في القسم 1).',
    'viz.rf.tempsOnly': 'الرسم يعرض درجات الحرارة فقط.',
    'viz.rf.lDis': 'خط الطرد (غاز ساخن)', 'viz.rf.lLiq': 'خط السائل', 'viz.rf.lTwo': 'بعد صمام التمدد (سائل + بخار)', 'viz.rf.lSuc': 'خط السحب (بخار بارد)',
    'viz.rf.p.comp': 'الضاغط', 'viz.rf.p.cond': 'المكثف ومروحته', 'viz.rf.p.rec': 'خزان السائل', 'viz.rf.p.fd': 'المجفف (فلتر دراير)', 'viz.rf.p.sg': 'زجاجة البيان',
    'viz.rf.p.sol': 'صمام الملف اللولبي (سولونويد)', 'viz.rf.p.txv': 'صمام التمدد وبصيلته على خط السحب', 'viz.rf.p.evap': 'المبخر ومروحته',
    'viz.rf.notes': 'ملاحظات هندسية', 'viz.rf.nSrc': 'مصدر T0: {t0}. مصدر Tk: {tk}.', 'viz.rf.src.audit': 'التدقيق الميداني (القسم 4)', 'viz.rf.src.design': 'قيم التصميم (القسم 3)', 'viz.rf.nDesignTk': 'Tk هنا من قيم التصميم: HP المعروض = ضغط الفقاعة عند {tk} °C ({b} bar abs). لو Tk عندك درجة ندى (زي أغلب كتالوجات الضواغط)، يبقى HP = {d} bar abs ({dg} bar g) ونسبة الانضغاط {r}.',
    'viz.rf.nGlide': 'خليط بانزلاق حراري: LP = ضغط الندى عند T0 و HP = ضغط الفقاعة عند Tk. التسخين الزائد يُقاس من حرارة الندى والتبريد الزائد من حرارة الفقاعة.',
    'viz.rf.n744': 'R744: الجدول ينتهي عند النقطة الحرجة 30.98 °C. فوقها الدائرة فوق-حرجة (عبر الحرجة) ولا يوجد ضغط تكثيف.',
    'viz.rf.nNegSh': 'التسخين الزائد سالب: خطر دخول سائل للضاغط.', 'viz.rf.nNegSc': 'التبريد الزائد سالب: فقاعات غاز قبل صمام التمدد (راجع زجاجة البيان).',
    'viz.rf.nLeft': 'غير مضمّن: {list} — لم يتم التحقق من جداوله من مصدرين منشورين.',
    'viz.rf.colT': 'T °C', 'viz.rf.dataTitle': 'ضغط التشبع {r} كل \u206610 K\u2069', 'viz.rf.source': 'المصدر:', 'viz.rf.srcNote': 'القيم بين صفوف الجدول بالاستيفاء (ln P مع 1/T). تم التحقق من مصدر ثانٍ (docs/refdata-sources.md).',
    'viz.rf.selNeed': 'لعرض التغطية: أدخل Q0 وكتالوج CSV في القسم 1.', 'viz.rf.selNone': 'لا توجد موديلات تطابق الفلتر.',
    'viz.rf.selTitle': 'تغطية الحمل Q0 = {q} (المقبول من 100 % إلى {max})', 'viz.rf.best': 'الأنسب: {m} — تغطية {c}، قدرة {p}',
    'viz.rf.st.ok': 'مقبول', 'viz.rf.st.under': 'أقل من الحمل', 'viz.rf.st.over': 'أكبر من اللازم',
    'viz.rf.selKey': 'الخط الأبيض = 100 %، الخط الأصفر = الحد الأقصى المقبول {max}. أخضر مقبول، كهرماني أقل أو أكبر.',
    'viz.rf.vb': 'الحجم المسوح المطلوب Vb = {v}'
  });
  UA.addStrings('en', {
    'viz.rf.title': 'Refrigeration circuit and pressures', 'viz.rf.tCircuit': 'Circuit', 'viz.rf.tPT': 'Pressures (P–T)', 'viz.rf.tSel': 'Compressor selection',
    'viz.rf.foot': 'The drawing follows what you type, from the same calculations as the tables. Pressures come from published saturation tables (source under the P–T chart); gauge = absolute − 1.013 bar.',
    'viz.rf.pickShort': 'Refrigerant', 'viz.rf.pickLabel': 'Refrigerant used for the pressures', 'viz.rf.auto': 'From section 1', 'viz.rf.autoFrom': 'From section 1: {r}',
    'viz.rf.noDataShort': 'no verified data', 'viz.rf.dewS': 'dew', 'viz.rf.bubS': 'bubble',
    'viz.rf.high': 'HIGH SIDE', 'viz.rf.low': 'LOW SIDE', 'viz.rf.outShort': 'outside table',
    'viz.rf.aria': 'Refrigeration circuit, refrigerant {r}, evaporating {t0}, condensing {tk}', 'viz.rf.ptAria': 'Saturation pressure-temperature curve of {r}',
    'viz.rf.cT': 'Evaporating T0 / condensing Tk', 'viz.rf.cQ': 'Capacity Q₀', 'viz.rf.cP': 'Compressor power / COP', 'viz.rf.cR': 'Compression ratio HP/LP',
    'viz.rf.missTk': 'missing: Tk (section 3 or 4)', 'viz.rf.missQ': 'missing: Q0 in section 1', 'viz.rf.missP': 'missing: P_elec or a catalog model',
    'viz.rf.missCop': 'COP needs the design T0 and Tk in section 3',
    'viz.rf.whyPick': 'pick the refrigerant', 'viz.rf.whyUnknown': '{r}: no pressure table', 'viz.rf.whyT': 'missing: T0 and Tk', 'viz.rf.whyRange': 'temperature outside the table',
    'viz.rf.axT': 'Saturation temperature (°C)', 'viz.rf.axP': 'Pressure, bar abs (log)', 'viz.rf.bubble': 'bubble (liquid)', 'viz.rf.dew': 'dew (vapour)', 'viz.rf.satLine': 'saturation line',
    'viz.rf.needT': 'Enter T0 and Tk (section 4 from the gauges, or section 3 design values) to see the operating points.',
    'viz.rf.outT0': 'T0 is outside the table ({r}): no LP.', 'viz.rf.outTk': 'Tk is outside the table ({r}): no HP.',
    'viz.rf.noData': '{r}: no pressure table verified from two sources in this app.', 'viz.rf.pickFirst': 'Pick the refrigerant above the drawing (or type it in section 1).',
    'viz.rf.tempsOnly': 'The drawing shows temperatures only.',
    'viz.rf.lDis': 'Discharge line (hot gas)', 'viz.rf.lLiq': 'Liquid line', 'viz.rf.lTwo': 'After the expansion valve (liquid + vapour)', 'viz.rf.lSuc': 'Suction line (cold vapour)',
    'viz.rf.p.comp': 'Compressor', 'viz.rf.p.cond': 'Condenser and fan', 'viz.rf.p.rec': 'Liquid receiver', 'viz.rf.p.fd': 'Filter drier', 'viz.rf.p.sg': 'Sight glass',
    'viz.rf.p.sol': 'Solenoid valve', 'viz.rf.p.txv': 'Expansion valve and its bulb on the suction line', 'viz.rf.p.evap': 'Evaporator and fan',
    'viz.rf.notes': 'Engineering notes', 'viz.rf.nSrc': 'T0 from: {t0}. Tk from: {tk}.', 'viz.rf.src.audit': 'field audit (section 4)', 'viz.rf.src.design': 'design values (section 3)', 'viz.rf.nDesignTk': 'Tk comes from the design values: the HP shown is the bubble pressure at {tk} °C ({b} bar abs). If your Tk is a dew temperature (as in most compressor catalogs), HP = {d} bar abs ({dg} bar g) and the ratio is {r}.',
    'viz.rf.nGlide': 'Blend with temperature glide: LP = dew pressure at T0 and HP = bubble pressure at Tk. Superheat is measured from the dew temperature, subcooling from the bubble temperature.',
    'viz.rf.n744': 'R744: the table ends at the critical point, 30.98 °C. Above it the cycle is transcritical and has no condensing pressure.',
    'viz.rf.nNegSh': 'Negative superheat: risk of liquid reaching the compressor.', 'viz.rf.nNegSc': 'Negative subcooling: flash gas before the expansion valve (check the sight glass).',
    'viz.rf.nLeft': 'Not included: {list} — its tables could not be verified from two published sources.',
    'viz.rf.colT': 'T °C', 'viz.rf.dataTitle': '{r} saturation pressure every 10 K', 'viz.rf.source': 'Source:', 'viz.rf.srcNote': 'Values between table rows are interpolated (ln P against 1/T). Checked against a second source (docs/refdata-sources.md).',
    'viz.rf.selNeed': 'To see coverage: enter Q0 and a CSV catalog in section 1.', 'viz.rf.selNone': 'No model matches the filters.',
    'viz.rf.selTitle': 'Coverage of Q0 = {q} (accepted 100 % to {max})', 'viz.rf.best': 'Best fit: {m} — coverage {c}, power {p}',
    'viz.rf.st.ok': 'accepted', 'viz.rf.st.under': 'below load', 'viz.rf.st.over': 'oversized',
    'viz.rf.selKey': 'White line = 100 %, yellow line = accepted maximum {max}. Green accepted, amber under or over.',
    'viz.rf.vb': 'Required swept volume Vb = {v}'
  });
})();
