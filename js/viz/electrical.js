/* Utilities App - electrical pictures (v1.6): IEC-style single-line diagram (supply, transformer, main breaker,
 * LV busbar, one feeder per schedule row), load bars with a transformer loading gauge, and the power triangle
 * before and after PF correction. Namespace: UA.viz.electrical. SPEC 9.
 * model(input, res) is pure (tested in Node). res = {ls, tr, vd, pfc}: the very objects the module's tables are
 * built from (UA.calc.electrical loadSchedule / transformer / voltageDrop / pfCorrection); any part may be null or
 * not ok. The engine has no breaker ratings, cable sizes, MV voltage or phase split, so none are drawn.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var V = UA.viz;
  var SQ3 = Math.sqrt(3);

  function fin(x) { return typeof x === 'number' && isFinite(x); }
  function okRes(r) { return r && r.ok ? r : null; }

  /* ---------- load category (for the symbol and the colour) ---------- */
  var CATS = ['motor', 'refrig', 'light', 'heat', 'socket', 'other'];
  var CAT_COL = { motor: '#38bdf8', refrig: '#2dd4bf', light: '#fbbf24', heat: '#fb923c', socket: '#4ade80', other: '#9fb7d3', cap: '#c084fc' };
  var SRC_CAT = { 'link:comp': 'refrig', 'link:fans': 'motor', 'link:lights': 'light', 'link:defrost': 'heat' };
  var RULES = [
    ['refrig', /heat ?pumps?|مضخ\S* حرار/i],
    ['motor', /pump|\bfans?\b|blower|ahu\b|air compressor|ضاغط (ال)?هواء|مروح|مراوح|مضخ|طلمب|منفاخ/i],
    ['light', /light|\blamps?\b|lumin|\bleds?\b|إنار|انار|إضاء|اضاء|لمبة|لمبات|كشاف|نجف/i],
    ['heat', /heat|defrost|boiler|oven|kettle|steril|سخان|تسخين|إذاب|اذاب|غلاي|فرن|تعقيم/i],
    ['socket', /socket|outlet|receptacle|\bplugs?\b|بريز|مقبس|مأخذ|مخارج/i],
    ['refrig', /compressor|chiller|condens|refrig|freez|ضاغط|كمبروسر|تشيلر|مكثف|فريزر|تبريد/i],
    ['motor', /motor|drive|vfd|conveyor|mixer|agitat|crane|\blift\b|elevator|محرك|موتور|سير|خلاط|ونش|مصعد/i]
  ];
  function classify(src, name) {
    if (src && SRC_CAT[src]) return SRC_CAT[src];
    var s = String(name || '');
    for (var i = 0; i < RULES.length; i++) if (RULES[i][1].test(s)) return RULES[i][0];
    return 'other';   // a generic load arrow, never a guessed motor
  }

  // What the pictures show; every number is an engine number or a plain sum/ratio of engine numbers.
  function model(input, res) {
    input = input || {}; res = res || {};
    var ls = okRes(res.ls), tr = okRes(res.tr), vd = okRes(res.vd), pfc = okRes(res.pfc);
    var Vll = fin(input.V_LL) && input.V_LL > 0 ? input.V_LL : (tr ? tr.V_LL : NaN);
    var m = { ok: !!ls, V_LL: Vll, hasTr: !!tr, hasVd: !!vd, hasPfc: !!pfc, feeders: [], cats: [], nRows: (input.items || []).length };
    if (!ls) return m;
    var items = input.items || [];
    var connected = 0;
    m.P = ls.P_total; m.Q = ls.Q_total; m.S = ls.S_total; m.PF = ls.PF_total;
    m.feeders = ls.rows.map(function (r, i) {
      var it = items[i] || {};
      connected += r.P_in;
      return {
        n: i + 1, name: r.name, cat: classify(it.src, r.name), qty: r.qty, kW_out: r.kW_out, eta: r.eta, PF: r.PF, DF: r.DF,
        P_in: r.P_in, P_dem: r.P_dem, Q_dem: r.Q_dem, S_dem: Math.sqrt(r.P_dem * r.P_dem + r.Q_dem * r.Q_dem),
        // the same full-load current as the schedule's I column: I = P_in / (√3 · V · PF)
        I: Vll > 0 ? r.P_in / r.PF * 1000 / (SQ3 * Vll) : NaN,
        share: m.P > 0 ? r.P_dem / m.P : 0
      };
    });
    m.connected = connected;
    m.diversity = connected > 0 ? m.P / connected : NaN;
    CATS.forEach(function (k) {
      var list = m.feeders.filter(function (f) { return f.cat === k; });
      if (!list.length) return;
      var pin = 0, pdem = 0;
      list.forEach(function (f) { pin += f.P_in; pdem += f.P_dem; });
      m.cats.push({ key: k, n: list.length, P_in: pin, P_dem: pdem, share: m.P > 0 ? pdem / m.P : 0, feeders: list });
    });
    if (tr) {
      m.rating = tr.rating; m.loading = tr.loading_pct; m.S_req = tr.S_req; m.I_load = tr.I_load_A; m.I_rated = tr.I_rated_A; m.LF = tr.LF;
      m.band = m.loading <= m.LF * 100 + 1e-9 ? 'ok' : m.loading <= 100 ? 'warn' : 'hot';
    }
    if (vd) { m.dV_V = vd.dV_V; m.dV_pct = vd.dV_pct; m.vdPass = vd.pass; m.vdLimit = vd.limit_pct; m.L_m = input.L_m; }
    if (pfc) { m.Q_c = pfc.Q_c; m.Q_after = pfc.Q_after; m.S_after = pfc.S_after; m.PF2 = pfc.PF2; m.PF_after = pfc.S_after > 0 ? m.P / pfc.S_after : NaN; }
    return m;
  }

  /* ---------- drawing helpers ---------- */
  var C = V.C;
  var BG = '#0b1726';
  function ln(g, x1, y1, x2, y2, col, w, extra) {
    return g.appendChild(V.el('line', Object.assign({ x1: x1, y1: y1, x2: x2, y2: y2, stroke: col, 'stroke-width': w || 1.6, 'stroke-linecap': 'round' }, extra || {})));
  }
  function isAr(s) { return /[؀-ۿ]/.test(String(s)); }
  // a label tag with any colour; numbers and Latin only (sized by character count, drawn LTR)
  function ctag(g, x, y, text, col, o) {
    o = o || {};
    var fs = o.size || 11, w = Math.max(22, String(text).length * fs * 0.6 + 10), h = fs + 8;
    var ax = o.anchor === 'start' ? x : o.anchor === 'end' ? x - w : x - w / 2;
    if (o.minX !== undefined) ax = Math.max(o.minX, ax);
    if (o.maxX !== undefined) ax = Math.min(o.maxX - w, ax);
    var n = V.el('g', { class: 'viz-tag' }, [
      V.el('rect', { x: ax, y: y - h / 2, width: w, height: h, rx: 4, fill: 'rgba(8,18,32,0.92)', stroke: col || C.grid2, 'stroke-width': 1 }),
      V.el('text', { x: ax + w / 2, y: y + fs * 0.36, 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 700, fill: col || C.text, direction: 'ltr' }, [String(text)])
    ]);
    g.appendChild(n);
    return n;
  }
  // free text; Arabic text gets rtl so the letters join and run the right way
  function txt(g, x, y, s, o) {
    o = o || {};
    var ar = isAr(s);
    var a = o.anchor || 'middle';
    if (ar && a !== 'middle') a = a === 'start' ? 'end' : 'start';   // with direction rtl, start/end swap sides
    return V.text(g, x, y, s, { size: o.size || 11, fill: o.fill || C.mute, anchor: a, weight: o.weight || 400, dir: ar ? 'rtl' : 'ltr' });
  }
  // split a name into at most `lines` lines of about `max` characters, with an ellipsis when cut
  function wrap(s, max, lines) {
    var words = String(s).split(/\s+/).filter(Boolean), out = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (w.length > max) w = w.slice(0, max - 1) + '…';
      if (!cur) cur = w;
      else if ((cur + ' ' + w).length <= max) cur += ' ' + w;
      else { out.push(cur); cur = w; }
      if (out.length === lines) break;
    }
    if (out.length < lines && cur) out.push(cur);
    var used = out.join(' ').length;
    if (used < String(s).trim().length - 1 && out.length) {
      var last = out[out.length - 1];
      if (last.slice(-1) !== '…') out[out.length - 1] = (last.length >= max ? last.slice(0, max - 1) : last) + '…';
    }
    return out;
  }

  // IEC circuit breaker in a vertical line: fixed contact with a cross at y0, open blade down to y1
  function breaker(g, x, y0, y1, col) {
    var s = 4.5;
    ln(g, x - s, y0 - s, x + s, y0 + s, col, 1.6); ln(g, x - s, y0 + s, x + s, y0 - s, col, 1.6);
    ln(g, x, y1, x - (y1 - y0) * 0.42, y0 + 2, col, 2);
  }
  // load symbols, centred at (x, y)
  function loadSym(g, x, y, cat, col) {
    var r = 15;
    if (cat === 'motor' || cat === 'refrig') {
      if (cat === 'refrig') g.appendChild(V.el('rect', { x: x - r - 5, y: y - r - 5, width: 2 * r + 10, height: 2 * r + 10, rx: 4, fill: 'none', stroke: col, 'stroke-width': 1.2, 'stroke-dasharray': '3 2' }));
      g.appendChild(V.el('circle', { cx: x, cy: y, r: r, fill: BG, stroke: col, 'stroke-width': 2 }));
      V.text(g, x, y + 2, 'M', { size: 13, fill: col, weight: 800 });
      V.text(g, x, y + 11, '3~', { size: 9.5, fill: col, weight: 700 });
    } else if (cat === 'light') {
      g.appendChild(V.el('circle', { cx: x, cy: y, r: r - 2, fill: BG, stroke: col, 'stroke-width': 2 }));
      var d = (r - 2) * 0.7;
      ln(g, x - d, y - d, x + d, y + d, col, 1.8); ln(g, x - d, y + d, x + d, y - d, col, 1.8);
    } else if (cat === 'heat') {
      g.appendChild(V.el('rect', { x: x - 11, y: y - r, width: 22, height: 2 * r, rx: 2, fill: BG, stroke: col, 'stroke-width': 2 }));
      var pts = [];
      for (var i = 0; i <= 6; i++) pts.push((x + (i % 2 ? 5 : -5)) + ',' + (y - r + 4 + i * (2 * r - 8) / 6));
      g.appendChild(V.el('polyline', { points: pts.join(' '), fill: 'none', stroke: col, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
    } else if (cat === 'socket') {
      ln(g, x, y - r, x, y - 3, col, 1.8);
      g.appendChild(V.el('path', { d: 'M' + (x - 13) + ' ' + (y - 3) + ' A13 13 0 0 0 ' + (x + 13) + ' ' + (y - 3), fill: BG, stroke: col, 'stroke-width': 2 }));
      ln(g, x - 13, y - 3, x + 13, y - 3, col, 1.8);
    } else if (cat === 'cap') {
      ln(g, x, y - r, x, y - 4, col, 1.8);
      ln(g, x - 13, y - 4, x + 13, y - 4, col, 2.6); ln(g, x - 13, y + 4, x + 13, y + 4, col, 2.6);
      ln(g, x, y + 4, x, y + 12, col, 1.8);
      ln(g, x - 8, y + 12, x + 8, y + 12, col, 1.6); ln(g, x - 5, y + 15, x + 5, y + 15, col, 1.4); ln(g, x - 2, y + 18, x + 2, y + 18, col, 1.2);
    } else {   // general load: arrow head
      ln(g, x, y - r, x, y + 2, col, 1.8);
      g.appendChild(V.el('path', { d: 'M' + (x - 9) + ' ' + (y - 2) + ' L' + (x + 9) + ' ' + (y - 2) + ' L' + x + ' ' + (y + 13) + ' z', fill: col, stroke: col, 'stroke-width': 1 }));
    }
  }

  /* ---------- single-line diagram ---------- */
  var TOP = 206, SEC_H = 204;
  function sldLayout(m, VW) {
    var pad = 12, riser = 14, colW = VW < 480 ? 88 : 100;
    var list = m.feeders.slice();
    if (m.hasPfc && m.Q_c > 0) list.push({ cap: true, cat: 'cap' });
    var nCol = Math.max(2, Math.floor((VW - 2 * pad - riser) / colW));
    nCol = Math.min(nCol, Math.max(2, list.length));
    var nSec = Math.max(1, Math.ceil(list.length / nCol));
    return { pad: pad, riser: riser, colW: colW, nCol: nCol, nSec: nSec, list: list, H: TOP + nSec * SEC_H - 14 };
  }
  function drawSLD(svg, m, VW, t) {
    var L = sldLayout(m, VW), H = L.H;
    svg.setAttribute('viewBox', '0 0 ' + VW + ' ' + H);
    V.grid(svg, VW, H, 20);
    var g = V.el('g', { class: 'viz-el-sld' });
    svg.appendChild(g);
    var cx = Math.round(VW / 2), lineCol = C.line, ext = VW - L.pad;
    var trCol = m.hasTr ? C[m.band] : C.steel;

    // supply (network infeed)
    g.appendChild(V.el('rect', { x: cx - 11, y: 8, width: 22, height: 18, fill: BG, stroke: lineCol, 'stroke-width': 1.6 }));
    ln(g, cx - 11, 8, cx + 11, 26, lineCol, 1.2); ln(g, cx - 11, 26, cx + 11, 8, lineCol, 1.2);
    txt(g, cx - 18, 21, t('viz.el.mv'), { anchor: 'end', size: 11, fill: C.mute });
    ln(g, cx, 26, cx, 44, lineCol, 2);
    // transformer: two windings
    g.appendChild(V.el('circle', { cx: cx, cy: 59, r: 16, fill: 'none', stroke: C.cold, 'stroke-width': 2 }));
    g.appendChild(V.el('circle', { cx: cx, cy: 81, r: 16, fill: 'none', stroke: trCol, 'stroke-width': 2 }));
    txt(g, cx - 24, 56, t('viz.el.tr'), { anchor: 'end', size: 12, fill: C.text, weight: 700 });
    if (m.hasTr) {
      ctag(g, cx - 24, 76, 'I_rated ' + V.num(m.I_rated, 0) + ' A', C.mute, { anchor: 'end', size: 10.5, minX: 4 });
      ctag(g, cx + 26, 50, V.num(m.rating, 0) + ' kVA', C.ok, { anchor: 'start', size: 12, maxX: ext });
      ctag(g, cx + 26, 72, 'MV / ' + V.num(m.V_LL, 0) + ' V', C.text, { anchor: 'start', size: 10.5, maxX: ext });
      ctag(g, cx + 26, 93, V.num(m.loading, 1) + ' % · LF ' + V.num(m.LF * 100, 0) + ' %', trCol, { anchor: 'start', size: 10.5, maxX: ext });
    } else {
      ctag(g, cx + 26, 70, '— kVA', C.hot, { anchor: 'start', size: 12, maxX: ext });
    }
    // incoming cable
    ln(g, cx, 97, cx, 146, lineCol, 2.4);
    if (m.hasVd && fin(m.L_m)) {
      ctag(g, cx - 10, 122, 'L ' + V.num(m.L_m, 0) + ' m · ΔV ' + V.num(m.dV_pct, 2) + ' %', m.vdPass ? C.ok : C.hot, { anchor: 'end', size: 10.5, minX: 4 });
    }
    // main breaker
    breaker(g, cx, 150, 174, lineCol);
    ln(g, cx, 174, cx, TOP, lineCol, 2.4);
    txt(g, cx + 14, 158, t('viz.el.main'), { anchor: 'start', size: 11, fill: C.text, weight: 700 });
    if (m.hasTr) ctag(g, cx + 14, 177, 'I_load ' + V.num(m.I_load, 1) + ' A', C.cold, { anchor: 'start', size: 10.5, maxX: ext });

    // busbar sections
    var xL = L.pad + L.riser, xR = xL + L.nCol * L.colW;
    var busCol = '#f2c14e';
    for (var s = 0; s < L.nSec; s++) {
      var by = TOP + s * SEC_H;
      var n = Math.min(L.nCol, L.list.length - s * L.nCol);
      var xEnd = s === 0 ? Math.max(xR, cx + 20) : xL + Math.max(1, n) * L.colW;
      g.appendChild(V.el('line', { x1: s === 0 ? xL - 4 : L.pad + 2, y1: by, x2: xEnd, y2: by, stroke: busCol, 'stroke-width': 5, 'stroke-linecap': 'round' }));
      if (s === 0) {
        g.appendChild(V.el('circle', { cx: cx, cy: by, r: 4, fill: busCol }));
        txt(g, xL, by - 9, (m.ok ? 'LV ' + V.num(m.V_LL, 0) + ' V 3~' : 'LV'), { anchor: 'start', size: 10.5, fill: busCol, weight: 700 });
      }
      for (var j = 0; j < n; j++) feeder(g, L.list[s * L.nCol + j], xL + (j + 0.5) * L.colW, by, L.colW, t, m);
    }
    if (L.nSec > 1) {   // riser joining the sections on the left
      var x0 = L.pad + 2;
      g.appendChild(V.el('line', { x1: x0, y1: TOP, x2: x0, y2: TOP + (L.nSec - 1) * SEC_H, stroke: busCol, 'stroke-width': 5, 'stroke-linecap': 'round' }));
      g.appendChild(V.el('line', { x1: x0, y1: TOP, x2: xL, y2: TOP, stroke: busCol, 'stroke-width': 5, 'stroke-linecap': 'round' }));
    }
    if (!m.ok) txt(g, VW / 2, TOP + 70, t('viz.el.needRows'), { size: 13, fill: C.mute });
    return H;
  }
  function feeder(g, f, x, by, colW, t, m) {
    var col = CAT_COL[f.cat] || C.steel;
    var fg = V.el('g', { class: 'viz-el-feeder' });
    g.appendChild(fg);
    fg.appendChild(V.el('title', null, [f.cap ? t('viz.el.cat.cap') : 'F' + f.n + ' · ' + f.name]));
    fg.appendChild(V.el('circle', { cx: x, cy: by, r: 3.2, fill: '#f2c14e' }));
    ln(fg, x, by, x, by + 14, C.line, 1.8);
    breaker(fg, x, by + 18, by + 38, C.line);
    ln(fg, x, by + 38, x, by + 86, col, 2.2);
    V.text(fg, x + 8, by + 26, f.cap ? 'QC' : 'F' + f.n, { size: 10, fill: C.mute, anchor: 'start', weight: 700 });
    var half = colW / 2 - 3;
    if (f.cap) {
      ctag(fg, x, by + 62, V.num(m.Q_c, 1) + ' kvar', col, { size: 10.5, minX: x - half, maxX: x + half });
      loadSym(fg, x, by + 101, 'cap', col);
      ctag(fg, x, by + 136, 'PF → ' + V.num(m.PF2, 2), col, { size: 10.5, minX: x - half, maxX: x + half });
      txt(fg, x, by + 156, t('viz.el.cat.cap'), { size: 10.5, fill: C.text });
      return;
    }
    ctag(fg, x, by + 62, V.num(f.I, 1) + ' A', col, { size: 10.5, minX: x - half, maxX: x + half });
    loadSym(fg, x, by + 101, f.cat, col);
    ctag(fg, x, by + 136, V.num(f.P_in, 2) + ' kW', C.text, { size: 10.5, minX: x - half, maxX: x + half });
    var name = f.name + (f.qty > 1 ? ' ×' + f.qty : '');
    var max = Math.max(8, Math.floor((colW - 4) / (10.5 * (isAr(name) ? 0.5 : 0.56))));
    wrap(name, max, 2).forEach(function (s, i) { txt(fg, x, by + 156 + i * 13, s, { size: 10.5, fill: C.text }); });
  }

  /* ---------- loads: transformer gauge and connected / demand / rating comparison ---------- */
  function polar(cx, cy, r, pct, max) { var a = Math.PI * (1 - Math.max(0, Math.min(max, pct)) / max); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; }
  function arc(cx, cy, r, p0, p1, max) {
    var a = polar(cx, cy, r, p0, max), b = polar(cx, cy, r, p1, max);
    return 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + ' A' + r + ' ' + r + ' 0 0 1 ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
  }
  function gauge(g, cx, cy, r, m, t) {
    var MAX = 125, lf = m.hasTr ? m.LF * 100 : 80;
    [[0, lf, C.ok], [lf, 100, C.warn], [100, MAX, C.hot2]].forEach(function (b) {
      if (b[1] > b[0]) g.appendChild(V.el('path', { d: arc(cx, cy, r, b[0], b[1], MAX), fill: 'none', stroke: b[2], 'stroke-width': 14, 'stroke-opacity': 0.85 }));
    });
    [0, 25, 50, 75, 100, 125].forEach(function (p) {
      var a = polar(cx, cy, r - 12, p, MAX), b = polar(cx, cy, r - 20, p, MAX), c = polar(cx, cy, r + 17, p, MAX);
      ln(g, a[0], a[1], b[0], b[1], C.mute, 1.2);
      V.text(g, c[0], c[1] + 4, String(p), { size: 10, fill: C.mute });
    });
    // target loading LF
    var l0 = polar(cx, cy, r - 9, lf, MAX), l1 = polar(cx, cy, r + 9, lf, MAX);
    ln(g, l0[0], l0[1], l1[0], l1[1], '#ffffff', 2.4);
    if (m.hasTr) {
      var tip = polar(cx, cy, r - 18, m.loading, MAX), col = C[m.band];
      ln(g, cx, cy, tip[0], tip[1], col, 3.2);
      g.appendChild(V.el('circle', { cx: cx, cy: cy, r: 6, fill: col }));
      V.text(g, cx, cy + 30, V.num(m.loading, 1) + ' %', { size: 22, fill: col, weight: 800 });
      V.text(g, cx, cy + 48, V.num(m.S, 2) + ' / ' + V.num(m.rating, 0) + ' kVA', { size: 12, fill: C.text, weight: 700 });
    } else V.text(g, cx, cy + 30, '—', { size: 22, fill: C.mute, weight: 800 });
    txt(g, cx, cy + 66, t('viz.el.gauge'), { size: 11, fill: C.mute });
  }
  function compare(g, x0, y0, w, m, t) {
    var rows = [
      ['conn', m.connected, 'kW', C.steel], ['dem', m.P, 'kW', C.cold], ['demS', m.S, 'kVA', C.cold2],
      ['sreq', m.S_req, 'kVA', C.warn], ['rating', m.rating, 'kVA', C.ok]
    ].filter(function (r) { return fin(r[1]); });
    var max = 0;
    rows.forEach(function (r) { max = Math.max(max, r[1]); });
    txt(g, x0, y0, t('viz.el.cmpTitle'), { anchor: 'start', size: 12, fill: C.text, weight: 700 });
    rows.forEach(function (r, i) {
      var y = y0 + 18 + i * 34, bw = max > 0 ? Math.max(2, (w - 4) * r[1] / max) : 2;
      txt(g, x0, y + 4, t('viz.el.cmp.' + r[0]), { anchor: 'start', size: 11, fill: C.mute });
      V.text(g, x0 + w, y + 4, V.num(r[1], r[0] === 'rating' ? 0 : 2) + ' ' + r[2], { anchor: 'end', size: 11, fill: C.text, weight: 700 });
      g.appendChild(V.el('rect', { x: x0, y: y + 9, width: w, height: 9, rx: 4, fill: '#13263d' }));
      g.appendChild(V.el('rect', { x: x0, y: y + 9, width: bw, height: 9, rx: 4, fill: r[3] }));
    });
    return y0 + 18 + rows.length * 34;
  }
  function drawLoads(svg, m, VW, t) {
    var wide = VW >= 560, H;
    if (wide) {
      H = 236;
      svg.setAttribute('viewBox', '0 0 ' + VW + ' ' + H);
      V.grid(svg, VW, H, 20);
      var g = V.el('g'); svg.appendChild(g);
      gauge(g, 150, 140, 100, m, t);
      compare(g, 300, 28, VW - 320, m, t);
    } else {
      H = 440;
      svg.setAttribute('viewBox', '0 0 ' + VW + ' ' + H);
      V.grid(svg, VW, H, 20);
      var g2 = V.el('g'); svg.appendChild(g2);
      gauge(g2, VW / 2, 150, Math.min(110, VW / 2 - 40), m, t);
      compare(g2, 18, 258, VW - 36, m, t);
    }
  }

  /* ---------- power triangle before and after PF correction ---------- */
  function drawPQ(svg, m, VW, t) {
    var corr = m.hasPfc && m.Q_c > 0;
    // value list on top, the triangle below it: no label ever sits on a line
    var tags = [['P', 'P ' + V.num(m.P, 2) + ' kW', C.cold], ['Q', 'Q ' + V.num(m.Q, 2) + ' kvar', C.hot],
      ['S', 'S ' + V.num(m.S, 2) + ' kVA · PF ' + V.num(m.PF, 3), C.text]];
    if (corr) {
      tags.push(['Qc', 'Q_c ' + V.num(m.Q_c, 2) + ' kvar', '#c084fc']);
      tags.push(['S2', 'S′ ' + V.num(m.S_after, 2) + ' kVA · PF ' + V.num(m.PF2, 2), C.ok]);
    }
    var perRow = VW >= 560 ? 2 : 1, rows = Math.ceil(tags.length / perRow);
    var yTop = 46 + rows * 24, triH = Math.round(Math.max(150, Math.min(230, VW * 0.36)));
    var H = yTop + triH + 30;
    svg.setAttribute('viewBox', '0 0 ' + VW + ' ' + H);
    V.grid(svg, VW, H, 20);
    var g = V.el('g'); svg.appendChild(g);
    txt(g, 16, 22, t('viz.el.pqTitle'), { anchor: 'start', size: 12, fill: C.text, weight: 700 });
    tags.forEach(function (q, i) {
      var cx = 16 + (i % perRow) * ((VW - 32) / perRow), cy = 44 + Math.floor(i / perRow) * 24;
      ctag(g, cx, cy, q[1], q[2], { anchor: 'start', size: 11 });
    });
    var x0 = 40, yb = yTop + triH, maxW = VW - x0 - 60, maxH = triH - 10;
    var k = Math.min(maxW / Math.max(1e-6, m.P), maxH / Math.max(1e-6, m.Q));
    var xP = x0 + m.P * k, yQ = yb - m.Q * k;
    ln(g, x0, yb, xP, yb, C.cold, 3);
    ln(g, xP, yb, xP, yQ, C.hot, 3);
    ln(g, x0, yb, xP, yQ, C.text, 2.4);
    V.text(g, (x0 + xP) / 2, yb + 18, 'P', { size: 13, fill: C.cold, weight: 800 });
    V.text(g, xP + 10, (yb + yQ) / 2 + 4, 'Q', { size: 13, fill: C.hot, weight: 800, anchor: 'start' });
    var ang = Math.atan2(yb - yQ, xP - x0);
    var sx = x0 + (xP - x0) * 0.42, sy = yb - (yb - yQ) * 0.42;
    V.text(g, sx - 10 * Math.sin(ang), sy - 10 * Math.cos(ang) - 2, 'S', { size: 13, fill: C.text, weight: 800 });
    g.appendChild(V.el('path', { d: 'M' + (x0 + 34) + ' ' + yb + ' A34 34 0 0 0 ' + (x0 + 34 * Math.cos(ang)).toFixed(1) + ' ' + (yb - 34 * Math.sin(ang)).toFixed(1), fill: 'none', stroke: C.mute, 'stroke-width': 1.4 }));
    V.text(g, x0 + 42, yb - 6, 'φ', { size: 13, fill: C.mute, anchor: 'start', weight: 700 });
    if (corr) {
      var yA = yb - m.Q_after * k;
      ln(g, x0, yb, xP, yA, C.ok, 2.2, { 'stroke-dasharray': '7 5' });
      g.appendChild(V.el('line', { x1: xP + 30, y1: yQ, x2: xP + 30, y2: yA, stroke: '#c084fc', 'stroke-width': 3 }));
      V.text(g, xP + 36, (yQ + yA) / 2 + 4, 'Q_c', { size: 11, fill: '#c084fc', weight: 800, anchor: 'start' });
      var ax = x0 + (xP - x0) * 0.72, ay = yb - (yb - yA) * 0.72, a2 = Math.atan2(yb - yA, xP - x0);
      V.text(g, ax + 10 * Math.sin(a2), ay + 10 * Math.cos(a2) + 10, 'S′', { size: 13, fill: C.ok, weight: 800 });
    }
  }

  /* ---------- node in the page ---------- */
  var VIEWS = ['sld', 'loads', 'pq'];
  function create(t) {
    var view = UA.storage.get('viz.electrical.view', 'sld');
    var state = { view: VIEWS.indexOf(view) >= 0 ? view : 'sld', m: null };
    var cards = UA.h('div', { class: 'viz-cards-wrap' });
    var stage = UA.h('div', { class: 'viz-stage is-plan viz-el-stage' });
    var below = UA.h('div', { class: 'viz-el-below' });
    var svg = V.svg(640, 400, 'viz-electrical');
    stage.appendChild(svg);
    var redraw = V.throttle(function () { drawNow(); });
    function drawNow() {
      V.clear(svg);
      below.innerHTML = '';
      var cw = svg.getBoundingClientRect().width || stage.clientWidth || 640;
      var VW = Math.round(Math.max(340, Math.min(900, cw)));
      var m = state.m || model({}, null);
      if (state.view === 'sld') {
        drawSLD(svg, m, VW, t);
        svg.setAttribute('aria-label', t('viz.el.aria.sld', { n: m.feeders.length }));
        if (m.ok) below.appendChild(legend(m, t));
        return;
      }
      if (!m.ok) {
        svg.setAttribute('viewBox', '0 0 ' + VW + ' 200');
        V.grid(svg, VW, 200, 20);
        txt(svg, VW / 2, 104, t('viz.el.needRows'), { size: 13, fill: C.mute });
        return;
      }
      if (state.view === 'loads') {
        drawLoads(svg, m, VW, t);
        svg.setAttribute('aria-label', t('viz.el.aria.loads'));
        below.appendChild(V.bars(t('viz.el.barsTitle'), m.cats.map(function (c) {
          return { label: t('viz.el.cat.' + c.key) + ' (' + c.n + ')', value: c.P_dem, unit: 'kW', share: c.share, tone: TONE[c.key],
            detail: c.feeders.map(function (f) { return 'F' + f.n + ' ' + f.name + ': ' + V.num(f.P_dem, 2) + ' kW'; }).join(' · ') };
        })));
        var nn = V.notes(t('viz.el.notes'), notes(m, t));
        if (nn) below.appendChild(nn);
      } else {
        drawPQ(svg, m, VW, t);
        svg.setAttribute('aria-label', t('viz.el.aria.pq'));
        below.appendChild(UA.h('p', { class: 'viz-foot' }, t('viz.el.pqNote')));
      }
    }
    var p = V.panel({
      title: t('viz.el.title'),
      tabs: [['sld', t('viz.el.tab.sld')], ['loads', t('viz.el.tab.loads')], ['pq', t('viz.el.tab.pq')]],
      tab: state.view,
      onTab: function (id) { state.view = id; UA.storage.set('viz.electrical.view', id); drawNow(); },
      foot: t('viz.el.foot')
    });
    p.node.classList.add('viz-el');
    p.body.appendChild(cards);
    p.body.appendChild(stage);
    p.body.appendChild(below);
    function update(input, res) {
      var m = state.m = model(input, res);
      cards.innerHTML = '';
      cards.appendChild(V.cards([
        { label: t('viz.el.c.conn'), value: m.ok ? V.num(m.connected, 2) : '—', unit: 'kW', sub: m.ok ? t('viz.el.c.loads', { n: m.feeders.length }) : t('viz.el.needRows'), tone: 'cold' },
        { label: t('viz.el.c.dem'), value: m.ok ? V.num(m.P, 2) : '—', unit: 'kW', sub: m.ok ? V.num(m.S, 2) + ' kVA' : '', tone: 'cold' },
        { label: t('viz.el.c.i'), value: m.hasTr ? V.num(m.I_load, 1) : '—', unit: 'A', sub: fin(m.V_LL) ? V.num(m.V_LL, 0) + ' V 3~' : '', tone: 'hot' },
        { label: t('viz.el.c.tr'), value: m.hasTr ? V.num(m.rating, 0) : '—', unit: 'kVA', sub: m.hasTr ? UA.h('span', null, t('viz.el.c.loading') + ' ', UA.h('bdi', { dir: 'ltr' }, V.num(m.loading, 1) + ' %')) : '', tone: m.hasTr ? m.band : 'warn' }
      ]));
      redraw();
    }
    return { node: p.node, update: update, redrawNow: drawNow, state: state };
  }
  var TONE = { motor: 'cold', refrig: 'cold', light: 'warn', heat: 'hot', socket: 'ok', other: 'cold' };
  function legend(m, t) {
    var keys = m.cats.map(function (c) { return c.key; });
    if (m.hasPfc && m.Q_c > 0) keys.push('cap');
    return UA.h('div', { class: 'viz-el-legend' }, keys.map(function (k) {
      return UA.h('span', { class: 'viz-el-chip' }, UA.h('i', { style: 'background:' + CAT_COL[k] }), t('viz.el.cat.' + k));
    }), UA.h('span', { class: 'viz-el-chip viz-el-chip-note' }, t('viz.el.legendNote')));
  }
  function notes(m, t) {
    var list = [];
    if (fin(m.diversity)) list.push({ text: t('viz.el.n.div', { d: V.num(m.diversity, 2), c: V.num(m.connected, 2), p: V.num(m.P, 2) }), tone: 'cold' });
    if (m.hasTr && m.band !== 'ok') list.push({ text: t('viz.el.n.load', { p: V.num(m.loading, 1) }), tone: 'warn' });
    if (m.hasVd && !m.vdPass) list.push({ text: t('viz.el.n.vd', { p: V.num(m.dV_pct, 2), l: V.num(m.vdLimit, 0) }), tone: 'hot' });
    if (m.hasPfc && m.Q_c > 0) list.push({ text: t('viz.el.n.pfc', { q: V.num(m.Q_c, 2), pf: V.num(m.PF, 3), pf2: V.num(m.PF2, 2) }), tone: 'cold' });
    return list;
  }

  UA.viz.electrical = { model: model, create: create, classify: classify, sldLayout: sldLayout, wrap: wrap };
})();

(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    'viz.el.title': 'المخطط أحادي الخط والأحمال — يتحدث مع الجدول',
    'viz.el.tab.sld': 'مخطط أحادي الخط', 'viz.el.tab.loads': 'الأحمال', 'viz.el.tab.pq': 'مثلث القدرة',
    'viz.el.foot': 'الرسم يتحدث وأنت تكتب، من نفس حسابات الجداول. رموز الأحمال تُختار من اسم الحمل. لا يحسب هذا الإصدار مقاسات القواطع أو الكابلات أو توزيع الأوجه.',
    'viz.el.needRows': 'أكمل جدول الأحمال بقيم صحيحة لرسم المخطط',
    'viz.el.mv': 'شبكة الجهد المتوسط', 'viz.el.tr': 'المحول', 'viz.el.main': 'القاطع الرئيسي',
    'viz.el.aria.sld': 'مخطط أحادي الخط: محول، قاطع رئيسي، قضبان توزيع و{n} مغذٍ', 'viz.el.aria.loads': 'تحميل المحول ومقارنة الأحمال', 'viz.el.aria.pq': 'مثلث القدرة قبل وبعد التصحيح',
    'viz.el.c.conn': 'الحمل المتصل', 'viz.el.c.loads': '{n} حمل', 'viz.el.c.dem': 'الحمل المطلوب', 'viz.el.c.i': 'تيار التصميم', 'viz.el.c.tr': 'المحول المقترح',
    'viz.el.c.loading': 'تحميل',
    'viz.el.cat.motor': 'محرك', 'viz.el.cat.refrig': 'ضاغط تبريد', 'viz.el.cat.light': 'إنارة', 'viz.el.cat.heat': 'سخان', 'viz.el.cat.socket': 'مخارج كهرباء',
    'viz.el.cat.other': 'حمل عام', 'viz.el.cat.cap': 'مكثفات تصحيح',
    'viz.el.legendNote': 'على كل مغذٍ: تيار الحمل الكامل (A) وقدرة الدخل P_in (kW)',
    'viz.el.gauge': 'نسبة تحميل المحول (العلامة البيضاء = LF)',
    'viz.el.cmpTitle': 'المتصل والمطلوب وحجم المحول',
    'viz.el.cmp.conn': 'المتصل Σ P_in', 'viz.el.cmp.dem': 'المطلوب P_total', 'viz.el.cmp.demS': 'الظاهري S_total', 'viz.el.cmp.sreq': 'المطلوب للمحول S_req', 'viz.el.cmp.rating': 'حجم المحول',
    'viz.el.barsTitle': 'الحمل المطلوب حسب النوع (نسبة من P_total)',
    'viz.el.notes': 'ملاحظات هندسية',
    'viz.el.n.div': 'نسبة المطلوب إلى المتصل {d}: المطلوب {p} kW من متصل {c} kW بعد معاملات الطلب.',
    'viz.el.n.load': 'تحميل المحول {p} % أعلى من نسبة التحميل المستهدفة.',
    'viz.el.n.vd': 'هبوط الجهد في كابل التغذية {p} % أعلى من فحص الحد {l} %.',
    'viz.el.n.pfc': 'مكثفات {q} kvar ترفع معامل القدرة من {pf} إلى {pf2}.',
    'viz.el.pqTitle': 'مثلث القدرة: P و Q و S',
    'viz.el.pqNote': 'الخط المتقطع الأخضر بعد تصحيح معامل القدرة؛ الخط البنفسجي هو قدرة المكثفات Q_c.'
  });
  UA.addStrings('en', {
    'viz.el.title': 'Single-line diagram and loads — follows the schedule',
    'viz.el.tab.sld': 'Single-line', 'viz.el.tab.loads': 'Loads', 'viz.el.tab.pq': 'Power triangle',
    'viz.el.foot': 'The drawing follows what you type, from the same calculations as the tables. Load symbols are picked from the load name. This version does not size breakers or cables or split loads by phase.',
    'viz.el.needRows': 'Complete the load schedule with valid values to draw the diagram',
    'viz.el.mv': 'MV network', 'viz.el.tr': 'Transformer', 'viz.el.main': 'Main breaker',
    'viz.el.aria.sld': 'Single-line diagram: transformer, main breaker, busbar and {n} feeders', 'viz.el.aria.loads': 'Transformer loading and load comparison', 'viz.el.aria.pq': 'Power triangle before and after correction',
    'viz.el.c.conn': 'Connected load', 'viz.el.c.loads': '{n} loads', 'viz.el.c.dem': 'Demand load', 'viz.el.c.i': 'Design current', 'viz.el.c.tr': 'Transformer size',
    'viz.el.c.loading': 'loading',
    'viz.el.cat.motor': 'Motor', 'viz.el.cat.refrig': 'Refrigeration compressor', 'viz.el.cat.light': 'Lighting', 'viz.el.cat.heat': 'Heater', 'viz.el.cat.socket': 'Sockets',
    'viz.el.cat.other': 'General load', 'viz.el.cat.cap': 'PF capacitors',
    'viz.el.legendNote': 'On each feeder: full-load current (A) and input power P_in (kW)',
    'viz.el.gauge': 'Transformer loading (white mark = LF)',
    'viz.el.cmpTitle': 'Connected, demand and transformer size',
    'viz.el.cmp.conn': 'Connected Σ P_in', 'viz.el.cmp.dem': 'Demand P_total', 'viz.el.cmp.demS': 'Apparent S_total', 'viz.el.cmp.sreq': 'Required S_req', 'viz.el.cmp.rating': 'Transformer rating',
    'viz.el.barsTitle': 'Demand load by type (share of P_total)',
    'viz.el.notes': 'Engineering notes',
    'viz.el.n.div': 'Demand / connected ratio {d}: {p} kW demand from {c} kW connected after the demand factors.',
    'viz.el.n.load': 'Transformer loading {p} % is above the target loading.',
    'viz.el.n.vd': 'Feeder cable voltage drop {p} % is above the {l} % limit check.',
    'viz.el.n.pfc': 'A {q} kvar capacitor bank raises PF from {pf} to {pf2}.',
    'viz.el.pqTitle': 'Power triangle: P, Q and S',
    'viz.el.pqNote': 'Dashed green: after power factor correction; the purple line is the capacitor bank Q_c.'
  });
})();
