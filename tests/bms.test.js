'use strict';
// Tests for js/calc/bms.js against SPEC section 5, Examples E and F.
// Analytic targets (from the energy balance, not engine output):
//   E: T_ss = T_out - (Q_cool_max - Q_gain) / UA = 32 - (10 - 6) / 0.6 = 25.3333 C
//   F: T_sp = 22.0 C with integral action; Q_cool_ss = Q_gain + UA * (T_out - T_sp) = 2 + 0.6 * 10 = 8.0 kW
const { test } = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')();

// Test-only fallback: used only if js/calc/psychro.js is not present. The temperature
// equation does not depend on psychro, so E and F results are the same either way.
if (!UA.calc.psychro) {
  const C = {
    C8: -5.8002206e3, C9: 1.3914993, C10: -4.8640239e-2, C11: 4.1764768e-5,
    C12: -1.4452093e-8, C13: 6.5459673,
    C1: -5.6745359e3, C2: 6.3925247, C3: -9.677843e-3, C4: 6.2215701e-7,
    C5: 2.0747825e-9, C6: -9.484024e-13, C7: 4.1635019
  };
  const pws = function (T) {
    const TK = T + 273.15;
    if (T >= 0) {
      return Math.exp(C.C8 / TK + C.C9 + C.C10 * TK + C.C11 * TK * TK + C.C12 * TK * TK * TK + C.C13 * Math.log(TK));
    }
    return Math.exp(C.C1 / TK + C.C2 + C.C3 * TK + C.C4 * TK * TK + C.C5 * TK * TK * TK +
      C.C6 * TK * TK * TK * TK + C.C7 * Math.log(TK));
  };
  UA.calc.psychro = {
    pws: pws,
    wFromRH: function (T, RH, P) { const pw = RH / 100 * pws(T); return 0.621945 * pw / (P - pw); },
    rhFromW: function (T, W, P) { const pw = W * P / (0.621945 + W); return 100 * pw / pws(T); },
    density: function (T, W, P) {
      const TK = T + 273.15, pw = W * P / (0.621945 + W);
      return (P - pw) / (287.042 * TK) + pw / (461.495 * TK);
    },
    enthalpy: function (T, W) { return 1.006 * T + W * (2501 + 1.86 * T); }
  };
}
const BMS = UA.calc.bms;

// SPEC 5.1, Example E
const EX_E = {
  V: 50, C_th: 60, UA: 0.6, T_out: 32, Q_gain: 6, T_init: 28,
  T_sp_c: 22, T_sp_h: 20, Kp_c: 3, Ki_c: 0.02, Q_cool_max: 10,
  Kp_h: 3, Ki_h: 0.02, Q_heat_max: 5, Vdot_vent: 0, dt: 1, duration: 3 * 3600
};
// SPEC 5.2, Example F: same as E but Q_gain = 2 kW and Q_cool_max = 20 kW
const EX_F = Object.assign({}, EX_E, { Q_gain: 2, Q_cool_max: 20 });
// SPEC 5.1b, Example E2: same as E, but Q_gain = 2, Q_cool_max = 20, Ki = 0 (P-only)
const EX_E2 = Object.assign({}, EX_E, { Q_gain: 2, Q_cool_max: 20, Ki_c: 0, Ki_h: 0 });

function near(actual, expected, tol, what) {
  assert.ok(Number.isFinite(actual), what + ' is not a finite number: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tol,
    what + ': got ' + actual + ', expected ' + expected + ' (tol ' + tol + ')');
}
function keys(list) { return (list || []).map(function (x) { return x.key; }); }

let runE = null, runF = null, timeE = 0;

test('Example E runs and returns a valid result', function () {
  const t0 = Date.now();
  runE = BMS.simulate(EX_E);
  timeE = Date.now() - t0;
  assert.equal(runE.ok, true, JSON.stringify(runE.errors));
  assert.ok(runE.trace.t.length <= 1000);
  assert.equal(runE.trace.t[0], 0);
  assert.equal(runE.trace.t[runE.trace.t.length - 1], 3 * 3600);
});

test('Example E: 3 h at dt = 1 s runs well under a second (loose check)', function () {
  assert.ok(runE && runE.ok, 'run E first');
  assert.ok(timeE < 1000, 'simulation took ' + timeE + ' ms');
});

test('Example E: saturates at the cap and settles at 25.33 C within 0.05 K', function () {
  const s = runE.summary;
  // T_ss = 32 - (10 - 6) / 0.6 = 25.3333 C
  near(s.T_final, 25.3333, 0.05, 'T final (E)');
  near(s.T_tail_mean, 25.3333, 0.05, 'T tail mean (E)');
  // the room never reaches 22 C
  assert.ok(s.minT > 22, 'minT ' + s.minT);
  // SPEC 5.1 v1.1: Q_cool = 10 kW from t = 0 (demand 18 kW clamped at the cap). Saturation check only.
  const tr = runE.trace;
  for (let i = 0; i < tr.t.length; i++) {
    near(tr.Qcool[i], 10, 1e-9, 'Q_cool at t=' + tr.t[i]);
  }
  near(s.Qcool_tail_mean, 10, 0.05, 'Q_cool tail mean (E)');
  assert.ok(s.satCool_s > 3 * 3600 * 0.9, 'time at cap ' + s.satCool_s);
  // out of band for the whole run, so alarms are raised
  assert.ok(s.alarm_events >= 1);
});

test('Example E2 (SPEC 5.1b): P-only offset, T_ss = 24.22 C, steady Q_cool = 6.67 kW', function () {
  const r = BMS.simulate(EX_E2);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  // T_ss = (Q_gain + UA*T_out + Kp*T_sp) / (UA + Kp) = (2 + 19.2 + 66) / 3.6 = 24.2222 C
  near(r.summary.T_final, 24.2222, 0.05, 'T final (E2)');
  // Q_cool_ss = Kp * (T_ss - T_sp) = 3 * 2.2222 = 6.6667 kW
  near(r.summary.Qcool_tail_mean, 6.6667, 0.05, 'Q_cool steady (E2)');
});

test('stability warning: dt above 2*C_th/(Kp+UA) = 33.3 s is flagged, dt = 1 s is not', function () {
  const ok = BMS.simulate(EX_E);
  assert.equal(ok.ok, true);
  near(ok.summary.dt_limit_s, 33.333, 0.01, 'dt limit (E)');
  assert.ok(!keys(ok.warnings).includes('bms.warn.dt'));
  const big = BMS.simulate(Object.assign({}, EX_E, { dt: 40, duration: 4000 }));
  assert.equal(big.ok, true);
  assert.ok(keys(big.warnings).includes('bms.warn.dt'));
});

test('ventilation sensible term (SPEC 5 v1.1): P-only offset moves with m_vent * 1.006', function () {
  // With V_vent = 0.1 m3/s and rho ~ 1.19 kg/m3: m_vent = 0.119 kg/s, term = 0.1197 kW/K
  // T_ss = (Q_gain + (UA + 0.1197)*T_out + Kp*T_sp) / (UA + 0.1197 + Kp) = (2 + 0.7197*32 + 66) / 3.7197 = 24.47 C
  const r = BMS.simulate(Object.assign({}, EX_E2, { Vdot_vent: 0.1 }));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  near(r.summary.T_final, 24.47, 0.05, 'T final with ventilation (E2 variant)');
});

test('Example F: reaches 22.0 C within 0.05 K and steady Q_cool = 8.0 kW within 0.05 kW', function () {
  runF = BMS.simulate(EX_F);
  assert.equal(runF.ok, true, JSON.stringify(runF.errors));
  const s = runF.summary;
  near(s.T_final, 22.0, 0.05, 'T final (F)');
  near(s.T_tail_mean, 22.0, 0.05, 'T tail mean (F)');
  // Q_cool_ss = Q_gain + UA * (T_out - T_sp) = 2 + 0.6 * 10 = 8.0 kW
  near(s.Qcool_tail_mean, 8.0, 0.05, 'Q_cool steady (F)');
  assert.ok(s.t_band_s !== null && s.t_band_s < 3 * 3600, 'band reached at ' + s.t_band_s);
});

test('both runs keep W >= 0 in the trace and in the summary', function () {
  [runE, runF].forEach(function (r, idx) {
    assert.ok(r && r.ok, 'run ' + idx);
    r.trace.W.forEach(function (w) { assert.ok(w >= 0, 'W < 0 in run ' + idx + ': ' + w); });
    assert.ok(r.summary.minW >= 0, 'minW run ' + idx);
  });
});

test('controller output never exceeds its cap (trace and every-step maxima)', function () {
  assert.ok(runE.summary.Qcool_max <= 10 + 1e-9, 'E cool max ' + runE.summary.Qcool_max);
  assert.ok(runE.summary.Qheat_max <= 5 + 1e-9, 'E heat max ' + runE.summary.Qheat_max);
  assert.ok(runE.trace.Qcool.every(function (q) { return q >= 0 && q <= 10 + 1e-9; }));
  assert.ok(runE.trace.Qheat.every(function (q) { return q >= 0 && q <= 5 + 1e-9; }));
  assert.ok(runF.summary.Qcool_max <= 20 + 1e-9, 'F cool max ' + runF.summary.Qcool_max);
  assert.ok(runF.trace.Qcool.every(function (q) { return q >= 0 && q <= 20 + 1e-9; }));
  assert.ok(runF.trace.Qheat.every(function (q) { return q >= 0 && q <= 5 + 1e-9; }));
});

test('trace decimation keeps at most 1000 points and always the last point', function () {
  const n = runF.trace.t.length;
  assert.ok(n <= 1000, 'points ' + n);
  assert.equal(runF.trace.t[n - 1], 3 * 3600);
  ['T', 'RH', 'W', 'Qcool', 'Qheat', 'alarm'].forEach(function (k) {
    assert.equal(runF.trace[k].length, n, k + ' length');
  });
});

test('invalid parameters return errors, not results', function () {
  assert.equal(BMS.simulate(Object.assign({}, EX_E, { dt: 0 })).ok, false);
  assert.equal(BMS.simulate(Object.assign({}, EX_E, { duration: -5 })).ok, false);
  assert.equal(BMS.simulate(Object.assign({}, EX_E, { C_th: 0 })).ok, false);
  const order = BMS.simulate(Object.assign({}, EX_E, { T_sp_h: 24, T_sp_c: 22 }));
  assert.equal(order.ok, false);
  assert.ok(keys(order.errors).includes('bms.err.order'));
  const nan = BMS.simulate(Object.assign({}, EX_E, { T_init: NaN }));
  assert.equal(nan.ok, false);
  assert.ok(keys(nan.errors).includes('bms.err.num'));
  const tooMany = BMS.simulate(Object.assign({}, EX_E, { dt: 0.001 }));
  assert.equal(tooMany.ok, false);
  assert.ok(keys(tooMany.errors).includes('bms.err.steps'));
});
