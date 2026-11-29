/* Electrical calc: load schedule, transformer, voltage drop, PF correction.
 * Owner: calc-power. Implements docs/SPEC.md section 4. Pure functions, no DOM.
 * Result and error shapes follow docs/CONTRACT.md section 3.
 * Step labels and warning/error keys are message keys; the UI translates them with UA.t(key, vars).
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.calc = UA.calc || {};

  // SPEC 4.2 (v1.1): rating list. ASSUMPTION: a common list, not a cited standard.
  var RATINGS_KVA = [50, 100, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500];
  var SQRT3 = Math.sqrt(3);

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function fail(errors) { return { ok: false, errors: errors }; }
  function err(key, vars) { return { key: key, vars: vars || {} }; }
  function step(label, vars, formula, value, unit) {
    return { label: label, vars: vars || {}, formula: formula, value: value, unit: unit };
  }
  // For 0 < PF <= 1: sin(acos PF) and tan(acos PF)
  function sinPhi(pf) { return Math.sqrt(1 - pf * pf); }
  function tanPhi(pf) { return Math.sqrt(1 - pf * pf) / pf; }
  function validPF(pf) { return isNum(pf) && pf > 0 && pf <= 1; }

  /* SPEC 4.1. items: [{name, kW_out, eta, PF, DF, qty}]. opts.pfLimit default 0.9 (warning only). */
  function loadSchedule(items, opts) {
    var pfLimit = opts && isNum(opts.pfLimit) ? opts.pfLimit : 0.9;
    if (!Array.isArray(items) || items.length === 0) return fail([err('electrical.err.noItems')]);

    var errors = [], rows = [], steps = [], warnings = [];
    var P_total = 0, Q_total = 0;

    items.forEach(function (it, i) {
      var row = i + 1;
      var src = it || {};
      var name = String(src.name === undefined || src.name === null ? '' : src.name).trim() || ('#' + row);
      var kW = src.kW_out, eta = src.eta, PF = src.PF, DF = src.DF, qty = src.qty;
      var good = true;
      if (!isNum(kW) || kW < 0) { errors.push(err('electrical.err.kw', { row: row })); good = false; }
      if (!isNum(eta) || eta <= 0 || eta > 1) { errors.push(err('electrical.err.eta', { row: row })); good = false; }
      if (!validPF(PF)) { errors.push(err('electrical.err.pf', { row: row })); good = false; }
      if (!isNum(DF) || DF < 0) { errors.push(err('electrical.err.df', { row: row })); good = false; }
      if (!isNum(qty) || qty < 0 || Math.floor(qty) !== qty) { errors.push(err('electrical.err.qty', { row: row })); good = false; }
      if (!good) return;

      var P_in = kW * qty / eta;            // P_in,i = kW_out · qty / η
      var P_dem = P_in * DF;                // P_dem,i = P_in,i · DF
      var Q_dem = P_dem * tanPhi(PF);       // Q_dem,i = P_dem,i · tan(acos PF)
      steps.push(step('electrical.s.pin', { name: name }, 'P_in = kW_out · qty / η', P_in, 'kW'));
      steps.push(step('electrical.s.pdem', { name: name }, 'P_dem = P_in · DF', P_dem, 'kW'));
      steps.push(step('electrical.s.qdem', { name: name }, 'Q_dem = P_dem · tan(acos PF)', Q_dem, 'kvar'));
      rows.push({ name: name, kW_out: kW, eta: eta, PF: PF, DF: DF, qty: qty, P_in: P_in, P_dem: P_dem, Q_dem: Q_dem });
      P_total += P_dem;
      Q_total += Q_dem;
    });
    if (errors.length) return fail(errors);

    var S_total = Math.sqrt(P_total * P_total + Q_total * Q_total);
    if (!(S_total > 0)) return fail([err('electrical.err.zeroLoad')]);
    var PF_total = P_total / S_total;

    steps.push(step('electrical.s.ptot', {}, 'P_total = Σ P_dem', P_total, 'kW'));
    steps.push(step('electrical.s.qtot', {}, 'Q_total = Σ Q_dem', Q_total, 'kvar'));
    steps.push(step('electrical.s.stot', {}, 'S_total = sqrt(P_total² + Q_total²)', S_total, 'kVA'));
    steps.push(step('electrical.s.pftot', {}, 'PF_total = P_total / S_total', PF_total, ''));

    if (PF_total < pfLimit) {
      warnings.push({ key: 'electrical.warn.pfLow', vars: { pf: PF_total.toFixed(3), limit: pfLimit.toFixed(2) } });
    }

    return {
      ok: true, value: S_total, unit: 'kVA',
      P_total: P_total, Q_total: Q_total, S_total: S_total, PF_total: PF_total,
      rows: rows, steps: steps, warnings: warnings
    };
  }

  /* SPEC 4.2. S_total_kVA: total apparent power. opts: {LF default 0.8, V_LL default 400}. */
  function transformer(S_total_kVA, opts) {
    var o = opts || {};
    var S = S_total_kVA;
    var LF = o.LF === undefined ? 0.8 : o.LF;
    var V = o.V_LL === undefined ? 400 : o.V_LL;
    var errors = [];
    if (!isNum(S) || S <= 0) errors.push(err('electrical.err.bad', { sym: 'S_total' }));
    if (!isNum(LF) || LF <= 0 || LF > 1) errors.push(err('electrical.err.bad', { sym: 'LF' }));
    if (!isNum(V) || V <= 0) errors.push(err('electrical.err.bad', { sym: 'V_LL' }));
    if (errors.length) return fail(errors);

    var S_req = S / LF;                                   // S_req = S_total / LF
    var maxRating = RATINGS_KVA[RATINGS_KVA.length - 1];
    if (S_req > maxRating) {
      return fail([err('electrical.err.tooLarge', { req: S_req.toFixed(1), max: maxRating })]);
    }
    var rating = maxRating;
    for (var i = 0; i < RATINGS_KVA.length; i++) {        // smallest standard rating >= S_req
      if (RATINGS_KVA[i] >= S_req) { rating = RATINGS_KVA[i]; break; }
    }
    var loading = S / rating * 100;                        // actual loading, %
    var I_load = S * 1000 / (SQRT3 * V);                   // load current, A
    var I_rated = rating * 1000 / (SQRT3 * V);             // rated full-load current, A

    var steps = [
      step('electrical.s.sreq', {}, 'S_req = S_total / LF', S_req, 'kVA'),
      step('electrical.s.rating', {}, 'rating = smallest standard value >= S_req', rating, 'kVA'),
      step('electrical.s.loading', {}, 'loading = S_total / rating · 100', loading, '%'),
      step('electrical.s.iload', {}, 'I_load = S_total · 1000 / (√3 · V_LL)', I_load, 'A'),
      step('electrical.s.irated', {}, 'I_rated = rating · 1000 / (√3 · V_LL)', I_rated, 'A')
    ];
    return {
      ok: true, value: rating, unit: 'kVA',
      S_req: S_req, rating: rating, loading_pct: loading,
      I_load_A: I_load, I_rated_A: I_rated, V_LL: V, LF: LF,
      steps: steps, warnings: []
    };
  }

  /* SPEC 4.3. opts: {I_A, L_m, R_ohm_km, X_ohm_km, PF, V_LL, limit_pct default 3}. */
  function voltageDrop(opts) {
    var o = opts || {};
    var I = o.I_A, L = o.L_m, R = o.R_ohm_km, X = o.X_ohm_km, PF = o.PF, V = o.V_LL;
    var limit = o.limit_pct === undefined ? 3 : o.limit_pct;
    var errors = [];
    if (!isNum(I) || I < 0) errors.push(err('electrical.err.bad', { sym: 'I' }));
    if (!isNum(L) || L < 0) errors.push(err('electrical.err.bad', { sym: 'L' }));
    if (!isNum(R) || R < 0) errors.push(err('electrical.err.bad', { sym: 'R' }));
    if (!isNum(X) || X < 0) errors.push(err('electrical.err.bad', { sym: 'X' }));
    if (!validPF(PF)) errors.push(err('electrical.err.bad', { sym: 'PF' }));
    if (!isNum(V) || V <= 0) errors.push(err('electrical.err.bad', { sym: 'V_LL' }));
    if (!isNum(limit) || limit <= 0) errors.push(err('electrical.err.bad', { sym: 'limit' }));
    if (errors.length) return fail(errors);

    var cosP = PF, sinP = sinPhi(PF);
    var km = L / 1000;
    var dV = SQRT3 * I * km * (R * cosP + X * sinP);      // ΔV in V
    var pct = dV / V * 100;                               // ΔV %
    var warnings = pct > limit ? [{ key: 'electrical.warn.vdrop', vars: { limit: limit } }] : [];

    var steps = [
      step('electrical.s.cosphi', {}, 'cos φ = PF', cosP, ''),
      step('electrical.s.sinphi', {}, 'sin φ = sqrt(1 − PF²)', sinP, ''),
      step('electrical.s.dv', {}, 'ΔV = √3 · I · (L/1000) · (R·cos φ + X·sin φ)', dV, 'V'),
      step('electrical.s.dvpct', {}, 'ΔV% = ΔV / V_LL · 100', pct, '%')
    ];
    return {
      ok: true, value: dV, unit: 'V',
      dV_V: dV, dV_pct: pct, limit_pct: limit, pass: pct <= limit,
      steps: steps, warnings: warnings
    };
  }

  /* SPEC 4.4. opts: {P_kW, PF1, PF2 default 0.95, V_LL optional}. Q_c is clamped to 0 when PF1
   * already meets PF2. If V_LL is given, I_after_A (current after correction, S_after in VA) is returned
   * for the separate corrected-PF voltage-drop case. */
  function pfCorrection(opts) {
    var o = opts || {};
    var P = o.P_kW, PF1 = o.PF1, PF2 = o.PF2 === undefined ? 0.95 : o.PF2;
    var errors = [];
    if (!isNum(P) || P < 0) errors.push(err('electrical.err.bad', { sym: 'P_total' }));
    if (!validPF(PF1)) errors.push(err('electrical.err.bad', { sym: 'PF1' }));
    if (!validPF(PF2)) errors.push(err('electrical.err.bad', { sym: 'PF2' }));
    var hasV = o.V_LL !== undefined;
    if (hasV && (!isNum(o.V_LL) || o.V_LL <= 0)) errors.push(err('electrical.err.bad', { sym: 'V_LL' }));
    if (errors.length) return fail(errors);

    var tan1 = tanPhi(PF1), tan2 = tanPhi(PF2);
    var Q_before = P * tan1;
    var Q_c_raw = P * (tan1 - tan2);                       // Q_c = P · (tan φ1 − tan φ2)
    var Q_c = Q_c_raw > 0 ? Q_c_raw : 0;
    var Q_after = Q_before - Q_c;
    var S_after = Math.sqrt(P * P + Q_after * Q_after);
    var warnings = Q_c_raw > 0 ? [] : [{ key: 'electrical.warn.pfOk', vars: {} }];

    var steps = [
      step('electrical.s.qbefore', {}, 'Q_before = P · tan φ1', Q_before, 'kvar'),
      step('electrical.s.qc', {}, 'Q_c = P · (tan φ1 − tan φ2)', Q_c, 'kvar'),
      step('electrical.s.qafter', {}, 'Q_after = Q_before − Q_c', Q_after, 'kvar'),
      step('electrical.s.safter', {}, 'S_after = sqrt(P² + Q_after²)', S_after, 'kVA')
    ];
    var I_after = null;
    if (hasV) {
      I_after = S_after * 1000 / (SQRT3 * o.V_LL);   // SPEC 4.2 current, S in VA
      steps.push(step('electrical.s.iafter', {}, 'I_after = S_after · 1000 / (√3 · V_LL)', I_after, 'A'));
    }
    return {
      ok: true, value: Q_c, unit: 'kvar',
      Q_c: Q_c, Q_before: Q_before, Q_after: Q_after, S_after: S_after, PF2: PF2, I_after_A: I_after,
      steps: steps, warnings: warnings
    };
  }

  UA.calc.electrical = {
    RATINGS_KVA: RATINGS_KVA.slice(),
    loadSchedule: loadSchedule,
    transformer: transformer,
    voltageDrop: voltageDrop,
    pfCorrection: pfCorrection
  };
})();
