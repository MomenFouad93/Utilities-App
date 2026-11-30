/* Refrigeration sizing and selection (SPEC section 6, v1.2). Owner: calc-thermal.
 * Attaches to UA.calc.refrig. Pure functions, no DOM.
 *
 * Refrigerant properties are INPUTS. This engine has no built-in refrigerant tables (the saturation-pressure
 * table used only by the drawing lives in js/calc/refdata.js, sources in docs/refdata-sources.md): the engineer
 * reads q (refrigerating effect) and v_s (suction specific volume) from the tables for the chosen
 * refrigerant and evaporating temperature, and enters them.
 *
 * Catalog data is INPUT too. The engine never ships manufacturer data. A catalog is a CSV the user
 * imports (see parseCatalog). Coverage and cross-reference are computed against that catalog only.
 *
 * Return shape: {ok, value, unit, steps[{label, formula, value, unit}], warnings[{key, vars}]}
 * or {ok:false, errors[{key, vars}]}. Labels and keys are i18n keys.
 *
 * swept(input)        input: Q0 kW, q kJ/kg, vs m3/kg, etaV fraction (0..1)
 *                     Vb = (Q0/q) * vs / etaV * 3600   [m3/h]
 * coil(input)         input: Q kW, K W/m2K, dT K (mean temperature difference),
 *                     dTair K (air temperature change), vol m3 (room volume, optional)
 *                     A = Q*1000/(K*dT);  Vdot = Q*3600/(rho*cp*dTair);  ACH = Vdot/vol
 * condenserHeat(Q0, P)  Qk = Q0 + P   [kW]
 * audit(input)        input: T0, Tk (saturation, degC, from gauges), Ts (suction line), Tl (liquid line),
 *                     optional shMin, shMax, scMin, scMax (K targets; null = no check)
 * parseCatalog(text)  CSV: brand,model,type,refrigerant,voltage,Q_kW,P_kW,A,Vb_m3h
 * select(catalog, req) req: Q0 kW, maxCover (fraction, default 1.2), optional refrigerant, voltage, brand
 * crossRef(catalog, Vb, tol)  entries whose Vb is within tol (fraction) of Vb, nearest first
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.calc = UA.calc || {};
  var refrig = {};

  // Air properties for sizing air flow. Estimates for air near 20 degC, 1 atm. Stated in SPEC 6.
  var AIR_RHO = 1.2;     // kg/m3
  var AIR_CP = 1.006;    // kJ/kg·K

  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function bad(field, key) { return { key: key || 'refrig.err.num', vars: { field: field } }; }
  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function round(x, d) { var p = Math.pow(10, d); return Math.round(x * p) / p; }

  function swept(v) {
    var errors = [];
    ['Q0', 'q', 'vs', 'etaV'].forEach(function (k) {
      if (!isNum(v[k]) || v[k] <= 0) errors.push(bad(k));
    });
    if (!errors.length && v.etaV > 1) errors.push(bad('etaV', 'refrig.err.eta'));
    if (errors.length) return { ok: false, errors: errors };

    var mdot = v.Q0 / v.q;             // kg/s
    var Vs = mdot * v.vs;              // theoretical m3/s
    var Vb = Vs / v.etaV * 3600;       // actual swept volume m3/h
    return {
      ok: true, value: Vb, unit: 'm3/h',
      steps: [
        { label: 'refrig.s.mdot', formula: 'ṁ = Q0 / q', value: mdot, unit: 'kg/s', digits: 5 },
        { label: 'refrig.s.vs', formula: 'V̇_theor = ṁ · v_s', value: Vs * 3600, unit: 'm3/h', digits: 3 },
        { label: 'refrig.s.vb', formula: 'Vb = V̇_theor / η_v', value: Vb, unit: 'm3/h', digits: 3 }
      ],
      warnings: []
    };
  }

  function coil(v) {
    var errors = [];
    ['Q', 'K', 'dT', 'dTair'].forEach(function (k) {
      if (!isNum(v[k]) || v[k] <= 0) errors.push(bad(k));
    });
    if (v.vol !== null && v.vol !== undefined && (!isNum(v.vol) || v.vol <= 0)) errors.push(bad('vol'));
    if (errors.length) return { ok: false, errors: errors };

    // Air density: entered (e.g. from the psychrometric engine at the coil air temperature) or the 20 °C default.
    var rhoGiven = isNum(v.rho) && v.rho > 0;
    var rho = rhoGiven ? v.rho : AIR_RHO;
    var A = v.Q * 1000 / (v.K * v.dT);                   // m2
    var Vdot = v.Q * 3600 / (rho * AIR_CP * v.dTair);    // m3/h
    var hasVol = isNum(v.vol) && v.vol > 0;
    var ach = hasVol ? Vdot / v.vol : null;
    var steps = [
      { label: 'refrig.s.area', formula: 'A = Q · 1000 / (K · ΔT_m)', value: A, unit: 'm2', digits: 2 },
      { label: 'refrig.s.rho', formula: rhoGiven ? 'ρ = ρ(T_air) from psychrometrics' : 'ρ = 1.2 (air at 20 °C, default)', value: rho, unit: 'kg/m3', digits: 3 },
      { label: 'refrig.s.airflow', formula: 'V̇_air = Q · 3600 / (ρ · cp · ΔT_air)', value: Vdot, unit: 'm3/h', digits: 0 }
    ];
    if (hasVol) steps.push({ label: 'refrig.s.ach', formula: 'ACH = V̇_air / V_room', value: ach, unit: '1/h', digits: 1 });
    return {
      ok: true, value: A, unit: 'm2',
      airflow: Vdot, ach: ach, rho: rho,
      steps: steps,
      warnings: [{ key: 'refrig.warn.coilModel', vars: {} }].concat(rhoGiven ? [] : [{ key: 'refrig.warn.rhoDefault', vars: {} }])
    };
  }

  function condenserHeat(Q0, P) {
    if (!isNum(Q0) || Q0 <= 0 || !isNum(P) || P < 0) {
      return { ok: false, errors: [bad(!isNum(Q0) || Q0 <= 0 ? 'Q0' : 'P')] };
    }
    var Qk = Q0 + P;
    return {
      ok: true, value: Qk, unit: 'kW',
      steps: [{ label: 'refrig.s.qk', formula: 'Qk = Q0 + P_elec', value: Qk, unit: 'kW', digits: 3 }],
      warnings: []
    };
  }

  function audit(v) {
    var errors = [];
    ['T0', 'Tk', 'Ts', 'Tl'].forEach(function (k) { if (!isNum(v[k])) errors.push(bad(k, 'refrig.err.temp')); });
    if (isNum(v.shMin) && isNum(v.shMax) && v.shMin > v.shMax) errors.push({ key: 'refrig.err.range', vars: { field: 'shMin', field2: 'shMax' } });
    if (isNum(v.scMin) && isNum(v.scMax) && v.scMin > v.scMax) errors.push({ key: 'refrig.err.range', vars: { field: 'scMin', field2: 'scMax' } });
    if (errors.length) return { ok: false, errors: errors };

    var sh = v.Ts - v.T0;      // superheat K
    var sc = v.Tk - v.Tl;      // subcooling K
    var lift = v.Tk - v.T0;    // condensing-evaporating difference K
    var warnings = [];
    if (sh < 0) warnings.push({ key: 'refrig.warn.negSh', vars: { sh: round(sh, 1) } });
    if (sc < 0) warnings.push({ key: 'refrig.warn.negSc', vars: { sc: round(sc, 1) } });
    if (isNum(v.shMin) && isNum(v.shMax) && sh >= 0 && (sh < v.shMin || sh > v.shMax)) {
      warnings.push({ key: 'refrig.warn.sh', vars: { sh: round(sh, 1), min: v.shMin, max: v.shMax } });
    }
    if (isNum(v.scMin) && isNum(v.scMax) && sc >= 0 && (sc < v.scMin || sc > v.scMax)) {
      warnings.push({ key: 'refrig.warn.sc', vars: { sc: round(sc, 1), min: v.scMin, max: v.scMax } });
    }
    return {
      ok: true, value: sh, unit: 'K',
      superheat: sh, subcooling: sc, lift: lift,
      steps: [
        { label: 'refrig.s.sh', formula: 'SH = T_suction − T0', value: sh, unit: 'K', digits: 1 },
        { label: 'refrig.s.sc', formula: 'SC = Tk − T_liquid', value: sc, unit: 'K', digits: 1 },
        { label: 'refrig.s.lift', formula: 'ΔT_lift = Tk − T0', value: lift, unit: 'K', digits: 1 }
      ],
      warnings: warnings
    };
  }

  // Heat pump / COP check (SPEC 6.9 v1.3). Q0 kW (cooling or source side), P kW electrical input,
  // T0 and Tk saturation temperatures in °C. Carnot limits use kelvin.
  //   Qh = Q0 + P;  COP_c = Q0/P;  COP_h = Qh/P = COP_c + 1
  //   COP_c,Carnot = T0K/(TkK − T0K);  COP_h,Carnot = TkK/(TkK − T0K);  share = COP/COP_Carnot
  function heatPump(v) {
    var errors = [];
    if (!isNum(v.Q0) || v.Q0 <= 0) errors.push(bad('Q0'));
    if (!isNum(v.P) || v.P <= 0) errors.push(bad('P'));
    if (!isNum(v.T0)) errors.push(bad('T0', 'refrig.err.temp'));
    if (!isNum(v.Tk)) errors.push(bad('Tk', 'refrig.err.temp'));
    if (!errors.length && v.Tk <= v.T0) errors.push({ key: 'refrig.err.lift', vars: {} });
    if (errors.length) return { ok: false, errors: errors };
    var T0K = v.T0 + 273.15, TkK = v.Tk + 273.15, lift = TkK - T0K;
    var Qh = v.Q0 + v.P;
    var copC = v.Q0 / v.P, copH = Qh / v.P;
    var carC = T0K / lift, carH = TkK / lift;
    var shareH = copH / carH;
    var warnings = [];
    if (shareH > 1) warnings.push({ key: 'refrig.warn.aboveCarnot', vars: {} });
    else if (shareH > 0.75) warnings.push({ key: 'refrig.warn.highCarnot', vars: { share: round(shareH * 100, 0) } });
    var hours = isNum(v.hours) && v.hours > 0 && v.hours <= 24 ? v.hours : null;
    var steps = [
      { label: 'refrig.s.qh', formula: 'Qh = Q0 + P', value: Qh, unit: 'kW', digits: 2 },
      { label: 'refrig.s.copc', formula: 'COP_c = Q0 / P', value: copC, unit: '', digits: 2 },
      { label: 'refrig.s.coph', formula: 'COP_h = Qh / P = COP_c + 1', value: copH, unit: '', digits: 2 },
      { label: 'refrig.s.carh', formula: 'COP_h,Carnot = Tk / (Tk − T0)   [K]', value: carH, unit: '', digits: 2 },
      { label: 'refrig.s.share', formula: 'η_Carnot = COP_h / COP_h,Carnot', value: shareH * 100, unit: '%', digits: 1 }
    ];
    var eDay = null;
    if (hours !== null) {
      eDay = v.P * hours;
      steps.push({ label: 'refrig.s.eday', formula: 'E_day = P · t_run', value: eDay, unit: 'kWh/day', digits: 1 });
    }
    return {
      ok: true, value: Qh, unit: 'kW',
      Qh: Qh, copC: copC, copH: copH, carnotC: carC, carnotH: carH, shareH: shareH, eDay: eDay,
      steps: steps, warnings: warnings
    };
  }

  // CSV import. Header row required. Returns rows, and per-line errors (line numbers are 1-based).
  var COLS = ['brand', 'model', 'type', 'refrigerant', 'voltage', 'Q_kW', 'P_kW', 'A', 'Vb_m3h'];
  var NUMCOLS = ['Q_kW', 'P_kW', 'A', 'Vb_m3h'];
  function parseCatalog(text) {
    var lines = String(text || '').split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
    if (lines.length < 2) return { ok: false, rows: [], errors: [{ line: 1, key: 'refrig.err.catalogEmpty' }] };
    var head = lines[0].split(',').map(function (h) { return h.trim(); });
    var missing = COLS.filter(function (c) { return head.indexOf(c) < 0; });
    if (missing.length) return { ok: false, rows: [], errors: [{ line: 1, key: 'refrig.err.catalogCols', vars: { cols: missing.join(', ') } }] };
    var rows = [], errors = [];
    for (var i = 1; i < lines.length; i++) {
      var cells = lines[i].split(',').map(function (c) { return c.trim(); });
      var row = {}, lineBad = false;
      COLS.forEach(function (c) { row[c] = cells[head.indexOf(c)] !== undefined ? cells[head.indexOf(c)] : ''; });
      NUMCOLS.forEach(function (c) {
        var n = UA.num(row[c]);
        if (!isNum(n) || n <= 0) { lineBad = true; errors.push({ line: i + 1, key: 'refrig.err.catalogNum', vars: { field: c } }); }
        else row[c] = n;
      });
      if (!row.model) { lineBad = true; errors.push({ line: i + 1, key: 'refrig.err.catalogModel' }); }
      if (!lineBad) rows.push(row);
    }
    return { ok: errors.length === 0, rows: rows, errors: errors };
  }

  // Coverage = catalog capacity / required capacity, at the catalog's rating basis (state it on the page).
  // status: 'under' (< 100 %), 'ok' (100 % to maxCover), 'over' (> maxCover).
  function select(catalog, req) {
    if (!isNum(req.Q0) || req.Q0 <= 0) return { ok: false, errors: [bad('Q0')] };
    if (isNum(req.maxCover) && req.maxCover < 1) return { ok: false, errors: [{ key: 'refrig.err.maxCover', vars: { field: 'maxCover' } }] };
    var maxCover = isNum(req.maxCover) ? req.maxCover : 1.2;
    var list = (catalog || []).filter(function (r) {
      if (req.refrigerant && norm(r.refrigerant) !== norm(req.refrigerant)) return false;
      if (req.voltage && norm(r.voltage) !== norm(req.voltage)) return false;
      if (req.brand && norm(r.brand) !== norm(req.brand)) return false;
      return true;
    }).map(function (r) {
      var cover = r.Q_kW / req.Q0;
      var status = cover < 1 ? 'under' : (cover <= maxCover ? 'ok' : 'over');
      return Object.assign({}, r, { cover: cover, status: status });
    });
    var rank = { ok: 0, over: 1, under: 2 };
    list.sort(function (a, b) {
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return a.P_kW - b.P_kW;   // among acceptable models, lowest power first
    });
    var best = list.filter(function (r) { return r.status === 'ok'; })[0] || null;
    var warnings = [];
    if (!best) warnings.push({ key: 'refrig.warn.noFit', vars: { max: Math.round(maxCover * 100) } });
    warnings.push({ key: 'refrig.warn.ratingBasis', vars: {} });
    return { ok: true, rows: list, best: best, warnings: warnings };
  }

  function crossRef(catalog, Vb, tol) {
    if (!isNum(Vb) || Vb <= 0) return { ok: false, errors: [bad('Vb')] };
    var t = isNum(tol) ? tol : 0.05;
    var rows = (catalog || []).map(function (r) {
      return Object.assign({}, r, { dev: (r.Vb_m3h - Vb) / Vb });
    }).filter(function (r) { return Math.abs(r.dev) <= t; });
    rows.sort(function (a, b) { return Math.abs(a.dev) - Math.abs(b.dev); });
    return { ok: true, rows: rows };
  }

  refrig.swept = swept;
  refrig.coil = coil;
  refrig.condenserHeat = condenserHeat;
  refrig.audit = audit;
  refrig.heatPump = heatPump;
  refrig.parseCatalog = parseCatalog;
  refrig.select = select;
  refrig.crossRef = crossRef;
  refrig.AIR_RHO = AIR_RHO;
  refrig.AIR_CP = AIR_CP;
  UA.calc.refrig = refrig;
})();
