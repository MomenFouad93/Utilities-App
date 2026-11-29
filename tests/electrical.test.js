'use strict';
// Tests for js/calc/electrical.js against SPEC section 4, Example D.
// Expected values are recomputed by hand below with the formulas written in the comments.
// They are not copied from engine output.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')();
const EL = UA.calc.electrical;

function near(actual, expected, tol, what) {
  assert.ok(Number.isFinite(actual), what + ' is not a finite number: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tol,
    what + ': got ' + actual + ', expected ' + expected + ' (tol ' + tol + ')');
}
function keys(list) { return (list || []).map(function (x) { return x.key; }); }

// SPEC 4.5, Example D
const ITEMS = [
  { name: 'Cold room compressor', kW_out: 11.0, eta: 0.92, PF: 0.85, DF: 1.0, qty: 1 },
  { name: 'Cold room evaporator fans', kW_out: 0.75, eta: 0.85, PF: 0.80, DF: 1.0, qty: 2 },
  { name: 'AHU fan', kW_out: 7.5, eta: 0.92, PF: 0.85, DF: 0.8, qty: 1 },
  { name: 'Lighting', kW_out: 3.0, eta: 1.0, PF: 0.95, DF: 1.0, qty: 1 },
  { name: 'Heater (electric)', kW_out: 6.0, eta: 1.0, PF: 1.0, DF: 0.5, qty: 1 }
];
const V_LL = 400, LF = 0.8, R = 0.5, X = 0.08, L = 80, PF_TARGET = 0.95;

// Hand values
// tan(acos 0.85) = sqrt(1 - 0.85^2) / 0.85 = sqrt(0.2775) / 0.85 = 0.5267827 / 0.85 = 0.6197443
// tan(acos 0.80) = 0.6 / 0.8 = 0.75
// tan(acos 0.95) = sqrt(0.0975) / 0.95 = 0.3122499 / 0.95 = 0.3286841
// tan(acos 1.00) = 0
const H_PIN = [
  11.0 * 1 / 0.92,          // 11.956522
  0.75 * 2 / 0.85,          // 1.764706
  7.5 * 1 / 0.92,           // 8.152174
  3.0 * 1 / 1.0,            // 3.000000
  6.0 * 1 / 1.0             // 6.000000
];
const H_PDEM = [
  H_PIN[0] * 1.0,           // 11.956522
  H_PIN[1] * 1.0,           // 1.764706
  H_PIN[2] * 0.8,           // 6.521739
  H_PIN[3] * 1.0,           // 3.000000
  H_PIN[4] * 0.5            // 3.000000
];
const H_QDEM = [
  H_PDEM[0] * 0.6197443,    // 7.409986
  H_PDEM[1] * 0.75,         // 1.323529
  H_PDEM[2] * 0.6197443,    // 4.041811
  H_PDEM[3] * 0.3286841,    // 0.986052
  H_PDEM[4] * 0             // 0.000000
];
// P_total = 11.956522 + 1.764706 + 6.521739 + 3.0 + 3.0           = 26.242967 kW
// Q_total = 7.409986 + 1.323529 + 4.041811 + 0.986052 + 0        = 13.761378 kvar
// S_total = sqrt(26.242967^2 + 13.761378^2) = sqrt(878.06884)     = 29.632226 kVA
// PF_total = 26.242967 / 29.632226                                = 0.885622
const H_P = 26.242967, H_Q = 13.761378, H_S = 29.632226, H_PF = 0.885622;

test('Example D: per-item P_in, P_dem, Q_dem', function () {
  const r = EL.loadSchedule(ITEMS);
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 5);
  r.rows.forEach(function (row, i) {
    near(row.P_in, H_PIN[i], 1e-5, 'P_in item ' + (i + 1));
    near(row.P_dem, H_PDEM[i], 1e-5, 'P_dem item ' + (i + 1));
    near(row.Q_dem, H_QDEM[i], 1e-5, 'Q_dem item ' + (i + 1));
  });
});

test('Example D: totals P, Q, S, PF', function () {
  const r = EL.loadSchedule(ITEMS);
  assert.equal(r.ok, true);
  near(r.P_total, H_P, 1e-5, 'P_total');
  near(r.Q_total, H_Q, 1e-5, 'Q_total');
  near(r.S_total, H_S, 1e-5, 'S_total');
  near(r.PF_total, H_PF, 1e-5, 'PF_total');
  // PF_total is below 0.9, so the low-PF warning must fire
  assert.ok(keys(r.warnings).includes('electrical.warn.pfLow'));
});

test('Example D: transformer rating 50 kVA, loading 59.26 %, currents', function () {
  const S = EL.loadSchedule(ITEMS).S_total;
  const tr = EL.transformer(S, { LF: LF, V_LL: V_LL });
  assert.equal(tr.ok, true);
  // S_req = 29.632226 / 0.80 = 37.040283 kVA. Smallest rating >= 37.04 in the list is 50 kVA.
  near(tr.S_req, 37.040283, 1e-4, 'S_req');
  assert.equal(tr.rating, 50);
  // loading = 29.632226 / 50 * 100 = 59.264452 %
  near(tr.loading_pct, 59.264452, 1e-4, 'loading %');
  // I_load = S_total * 1000 / (sqrt(3) * 400) = 29632.226 / 692.82032 = 42.7704 A
  near(tr.I_load_A, 42.7704, 1e-3, 'I_load');
  // I_rated = 50 * 1000 / (sqrt(3) * 400) = 50000 / 692.82032 = 72.1688 A
  near(tr.I_rated_A, 72.1688, 1e-3, 'I_rated');
});

test('transformer: S_req exactly on a rating picks that rating, just above picks the next one', function () {
  // 40 * 0.8 = 32 -> 50 kVA; 40.01 / 0.8 = 50.0125 -> 100 kVA
  assert.equal(EL.transformer(40, { LF: 0.8 }).rating, 50);
  assert.equal(EL.transformer(40.01, { LF: 0.8 }).rating, 100);
  // S_req above 2500 kVA is an error, not a NaN
  const big = EL.transformer(2100, { LF: 0.8 });
  assert.equal(big.ok, false);
  assert.ok(keys(big.errors).includes('electrical.err.tooLarge'));
});

test('Example D (SPEC 4.3 v1.1): voltage drop at load current, phi from PF_total', function () {
  const S = EL.loadSchedule(ITEMS).S_total;
  const tr = EL.transformer(S, { LF: LF, V_LL: V_LL });
  // I_load = S_total * 1000 / (sqrt(3) * 400) = 42.7704 A ; sqrt(3) * I_load = 29632.226 / 400 = 74.080566 A
  // cos phi = PF_total = 0.885622 ; sin phi = sqrt(1 - 0.885622^2) = sqrt(0.2156737) = 0.4644069
  // R cos + X sin = 0.5 * 0.885622 + 0.08 * 0.4644069 = 0.442811 + 0.0371526 = 0.4799636 (ohm/km)
  // dV = 74.080566 * (80 / 1000) * 0.4799636 = 2.844478 V
  // dV% = 2.844478 / 400 * 100 = 0.711120 %  -> pass the 3 % branch-limit check
  const vdL = EL.voltageDrop({ I_A: tr.I_load_A, L_m: L, R_ohm_km: R, X_ohm_km: X, PF: H_PF, V_LL: V_LL });
  assert.equal(vdL.ok, true);
  near(tr.I_load_A, 42.7704, 1e-3, 'I_load (input to dV)');
  near(vdL.dV_V, 2.844478, 1e-3, 'dV at load I');
  near(vdL.dV_pct, 0.711120, 1e-3, 'dV% at load I');
  assert.equal(vdL.pass, true);
  assert.equal(vdL.warnings.length, 0);
});

test('Example D (SPEC 4.3 v1.1): corrected-PF case is a separate voltage-drop result', function () {
  const pfc = EL.pfCorrection({ P_kW: H_P, PF1: H_PF, PF2: PF_TARGET, V_LL: V_LL });
  assert.equal(pfc.ok, true);
  // S_after = P / 0.95 = 26.242967 / 0.95 = 27.624176 kVA
  // I_after = 27624.176 / (sqrt(3) * 400) = 39.8721 A ; sqrt(3) * I_after = 69.060440 A
  // cos phi2 = 0.95 ; sin phi2 = sqrt(1 - 0.9025) = 0.3122499
  // R cos + X sin = 0.475 + 0.08 * 0.3122499 = 0.4999800
  // dV = 69.060440 * 0.08 * 0.4999800 = 2.762307 V ; dV% = 0.690577 %
  near(pfc.S_after, 27.624176, 1e-4, 'S_after');
  near(pfc.I_after_A, 39.8721, 1e-3, 'I_after');
  const vdC = EL.voltageDrop({ I_A: pfc.I_after_A, L_m: L, R_ohm_km: R, X_ohm_km: X, PF: PF_TARGET, V_LL: V_LL });
  near(vdC.dV_V, 2.762307, 1e-3, 'dV corrected-PF');
  near(vdC.dV_pct, 0.690577, 1e-3, 'dV% corrected-PF');
});

test('transformer list includes 200, 315 and 500 kVA (SPEC 4.2 v1.1)', function () {
  // compare serialized: arrays from the VM realm fail deepStrictEqual on prototype
  assert.equal(JSON.stringify(EL.RATINGS_KVA.slice(0, 4)), JSON.stringify([50, 100, 160, 200]));
  assert.ok(EL.RATINGS_KVA.indexOf(315) >= 0 && EL.RATINGS_KVA.indexOf(500) >= 0);
  assert.equal(EL.transformer(200, { LF: 1 }).rating, 200);    // S_req = 200 -> 200 kVA
  assert.equal(EL.transformer(315, { LF: 1 }).rating, 315);    // S_req = 315 -> 315 kVA
  assert.equal(EL.transformer(330, { LF: 0.8 }).rating, 500);  // S_req = 412.5 -> 500 kVA
});

test('voltage drop above 3 % fails and warns', function () {
  const vd = EL.voltageDrop({ I_A: 100, L_m: 500, R_ohm_km: 0.5, X_ohm_km: 0.08, PF: 0.9, V_LL: 400 });
  assert.equal(vd.ok, true);
  assert.equal(vd.pass, false);
  assert.ok(keys(vd.warnings).includes('electrical.warn.vdrop'));
});

test('Example D: PF correction to 0.95', function () {
  // tan phi1 = Q_total / P_total = 13.761378 / 26.242967 = 0.524384 (equals sin/cos = 0.4644069 / 0.885622)
  // tan phi2 = 0.3286841 (PF 0.95)
  // Q_c = P * (tan phi1 - tan phi2) = 26.242967 * 0.195700 = 5.13573 kvar
  // Q_after = 13.761378 - 5.13573 = 8.62565 kvar
  const pfc = EL.pfCorrection({ P_kW: H_P, PF1: H_PF, PF2: PF_TARGET });
  assert.equal(pfc.ok, true);
  near(pfc.Q_c, 5.13573, 1e-3, 'Q_c');
  near(pfc.Q_after, 8.62565, 1e-3, 'Q_after');
});

test('PF correction is clamped to 0 when PF already meets the target', function () {
  const pfc = EL.pfCorrection({ P_kW: 10, PF1: 0.97, PF2: 0.95 });
  assert.equal(pfc.ok, true);
  assert.equal(pfc.Q_c, 0);
  assert.ok(keys(pfc.warnings).includes('electrical.warn.pfOk'));
});

test('input validation returns errors, never NaN', function () {
  const bad = [
    [{ name: 'x', kW_out: 1, eta: 0, PF: 0.8, DF: 1, qty: 1 }, 'electrical.err.eta'],
    [{ name: 'x', kW_out: 1, eta: 1.2, PF: 0.8, DF: 1, qty: 1 }, 'electrical.err.eta'],
    [{ name: 'x', kW_out: 1, eta: 0.9, PF: 0, DF: 1, qty: 1 }, 'electrical.err.pf'],
    [{ name: 'x', kW_out: 1, eta: 0.9, PF: 1.5, DF: 1, qty: 1 }, 'electrical.err.pf'],
    [{ name: 'x', kW_out: 1, eta: 0.9, PF: 0.8, DF: 1, qty: 1.5 }, 'electrical.err.qty'],
    [{ name: 'x', kW_out: 1, eta: 0.9, PF: 0.8, DF: 1, qty: -1 }, 'electrical.err.qty'],
    [{ name: 'x', kW_out: '', eta: 0.9, PF: 0.8, DF: 1, qty: 1 }, 'electrical.err.kw'],
    [{ name: 'x', kW_out: NaN, eta: 0.9, PF: 0.8, DF: 1, qty: 1 }, 'electrical.err.kw']
  ];
  bad.forEach(function (c) {
    const r = EL.loadSchedule([c[0]]);
    assert.equal(r.ok, false, 'expected error for ' + JSON.stringify(c[0]));
    assert.ok(keys(r.errors).includes(c[1]), 'expected ' + c[1] + ' got ' + JSON.stringify(r.errors));
    assert.equal(r.errors[0].vars.row, 1);
  });
  assert.ok(keys(EL.loadSchedule([]).errors).includes('electrical.err.noItems'));
  // all loads zero: PF is 0/0, so an error is returned
  const zero = EL.loadSchedule([{ name: 'x', kW_out: 0, eta: 1, PF: 0.8, DF: 1, qty: 1 }]);
  assert.equal(zero.ok, false);
  assert.ok(keys(zero.errors).includes('electrical.err.zeroLoad'));
  // transformer and voltage drop reject bad inputs
  assert.equal(EL.transformer(10, { LF: 0 }).ok, false);
  assert.equal(EL.voltageDrop({ I_A: 10, L_m: 10, R_ohm_km: 0.5, X_ohm_km: 0.1, PF: 0, V_LL: 400 }).ok, false);
  assert.equal(EL.pfCorrection({ P_kW: 10, PF1: 1.2, PF2: 0.95 }).ok, false);
});
