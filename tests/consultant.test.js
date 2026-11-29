'use strict';
// Phase 2 consultant tests: engine outputs compared with tests/fixtures/expected.json.
// Each fixture entry is checked against its own tolerance_abs.
// Run: node --test tests/consultant.test.js
// Input values are the SPEC v1.1 example values (same as js/examples/*.js, which are not loaded here).

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const UA = require('./load-engine.js')();
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'expected.json'), 'utf8'));
const covered = new Set();

// Registers one test per fixture entry. actualFn is evaluated inside the test, so an engine
// exception fails only that test.
function expectFx(group, key, actualFn) {
  const e = FX[group] && FX[group][key];
  if (!e) throw new Error('no fixture entry ' + group + '.' + key);
  covered.add(group + '.' + key);
  test(group + '.' + key, () => {
    const actual = actualFn();
    const name = group + '.' + key;
    assert.ok(typeof actual === 'number' && Number.isFinite(actual),
      name + ': engine returned ' + actual + ' (expected ' + e.value + ')');
    const diff = Math.abs(actual - e.value);
    assert.ok(diff <= e.tolerance_abs,
      name + ': engine ' + actual + ', fixture ' + e.value + ', |diff| ' + diff + ' > tol ' + e.tolerance_abs);
  });
}

// Lazy memo: engine calls run inside tests, not at load time.
function lazy(fn) {
  let done = false, v;
  return function () { if (!done) { v = fn(); done = true; } return v; };
}

const psy = () => UA.calc.psychro;
const loads = () => UA.calc.loads;

/* ---------- 1. psychrometrics ---------- */
expectFx('psychro', 'p_ws_water_0C', () => psy().pws(0));
expectFx('psychro', 'p_ws_water_20C', () => psy().pws(20));
expectFx('psychro', 'p_ws_ice_m20C', () => psy().pws(-20));
expectFx('psychro', 'W_20C_50pct', () => psy().state(20, 50).value.W);
expectFx('psychro', 'h_20C_50pct', () => psy().state(20, 50).value.h);
expectFx('psychro', 'rho_20C_50pct', () => psy().state(20, 50).value.rho);
expectFx('psychro', 'dewpoint_20C_50pct', () => psy().state(20, 50).value.Tdp);

/* ---------- 2. Example A: cold room ---------- */
const COLD_A = {
  roomLength: 10, roomWidth: 10, roomHeight: 3, panelThicknessMm: 100,
  coreK: 0.023, hIn: 8.7, hOut: 23, doorWidth: 1.2, doorHeight: 2.1,
  uFloor: 0.2219, tOut: 25, tRoof: 25, tGround: 20, tRoom: -20,
  rhOut: 50, rhRoom: 85, nDay: 2, mDay: 1000, tIn: 5, tFp: -1,
  cpAbove: 3.6, cpBelow: 1.8, latentHeat: 250, tHours: 24,
  nFan: 2, pFan: 0.75, dutyFan: 1, pLight: 5, nPeople: 2, qPeople: 0.3,
  tPeopleH: 2, eDefrost: 0, tDefrostH: 0, sf: 0.1, tRun: 16
};
const A = lazy(() => loads().coldroom(COLD_A));

expectFx('exampleA', 'U_panel', () => A().U);
expectFx('exampleA', 'A_walls_incl_door', () => A().wallArea + A().doorArea);
expectFx('exampleA', 'A_walls_net', () => A().wallArea);
expectFx('exampleA', 'A_door', () => A().doorArea);
expectFx('exampleA', 'Q_walls_net', () => A().qWall);
expectFx('exampleA', 'Q_door', () => A().qDoor);
expectFx('exampleA', 'Q_trans_walls', () => A().qWall + A().qDoor);
expectFx('exampleA', 'Q_trans_ceiling', () => A().qCeil);
expectFx('exampleA', 'U_floor_input', () => A().uFloor);
expectFx('exampleA', 'Q_trans_floor', () => A().qFloor);
expectFx('exampleA', 'Q_trans', () => A().qTrans);
// Engine does not return the room volume; recovered from V_dot = N_day V / 24
expectFx('exampleA', 'V_room', () => A().vDot * 24 / COLD_A.nDay);
expectFx('exampleA', 'V_dot_inf', () => A().vDot);
expectFx('exampleA', 'h_out_25C_50pct', () => psy().state(25, 50).value.h);
expectFx('exampleA', 'h_in_m20C_85pct', () => psy().state(-20, 85).value.h);
expectFx('exampleA', 'rho_in_m20C', () => A().rhoIn);
expectFx('exampleA', 'Q_inf', () => A().qInf);
expectFx('exampleA', 'q_product', () => A().qProdKg);
expectFx('exampleA', 'Q_prod', () => A().qProd);
expectFx('exampleA', 'Q_fan', () => A().qFan);
expectFx('exampleA', 'Q_light', () => A().qLight);
expectFx('exampleA', 'Q_ppl', () => A().qPpl);
expectFx('exampleA', 'Q_def', () => A().qDef);
expectFx('exampleA', 'Q_sub', () => A().qSub);
expectFx('exampleA', 'Q_design', () => A().qDesign);
expectFx('exampleA', 'Q0', () => A().Q0);
// Derived: envelope share of the sub-total (engine warns above 60 %)
expectFx('exampleA', 'Q_trans_share', () => A().qTrans / A().qSub);

test('exampleA: v1.1 structure (no P_elec without COP; no envelope warning; defrost warning present)', () => {
  const r = A();
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  assert.strictEqual(r.pElec, null, 'P_elec must be null when COP is blank');
  const keys = r.warnings.map(w => w.key);
  assert.ok(!keys.includes('coldroom.warn.envelope'), 'envelope warning should not fire at 33 %');
  assert.ok(keys.includes('coldroom.warn.noDefrost'), 'E_def = 0 must raise the no-defrost warning');
  assert.ok(keys.includes('coldroom.warn.copMissing'), 'blank COP must raise the copMissing warning');
});

/* ---------- 3. Example B: HVAC block load ---------- */
const HVAC_B = {
  tOut: 40, rhOut: 35, tIn: 24, rhIn: 50,
  wallU: 0.45, wallArea: 60, roofU: 0.35, roofArea: 100, roofDeltaT: 10,
  glazeU: 2.8, glazeArea: 20, solarGain: 3, oaFlow: 0.2,
  people: 10, peopleSensible: 0.07, peopleLatent: 0.05, lightWm2: 12,
  floorArea: 100, equipmentKw: 1.5, sf: 0.1, dTs: 10, roomHeight: 3
};
const B = lazy(() => loads().hvac(HVAC_B));

expectFx('exampleB', 'Q_env', () => B().qEnv);
expectFx('exampleB', 'rho_i_24C_50pct', () => psy().state(24, 50).value.rho);
expectFx('exampleB', 'h_i_24C_50pct', () => psy().state(24, 50).value.h);
expectFx('exampleB', 'h_o_40C_35pct', () => psy().state(40, 35).value.h);
expectFx('exampleB', 'Q_oa', () => B().qOa);
expectFx('exampleB', 'Q_oa_s', () => B().qOaS);
expectFx('exampleB', 'Q_oa_l', () => B().qOaL);
expectFx('exampleB', 'Q_int_s', () => B().qPeS + B().qLight + B().qEq);
expectFx('exampleB', 'Q_int_l', () => B().qPeL);
expectFx('exampleB', 'Q_solar', () => B().qSolar);
expectFx('exampleB', 'Q_room_s', () => B().Qroom);
expectFx('exampleB', 'Q_s', () => B().Qs);
// Derived: the SPEC 3.1 literal check reading without solar (not a reported output)
expectFx('exampleB', 'Q_s_without_solar_check', () => B().Qs - B().qSolar);
expectFx('exampleB', 'Q_coil_s', () => B().Qcoil_s);
expectFx('exampleB', 'Q_l', () => B().Ql);
expectFx('exampleB', 'Q_total', () => B().Qt);
expectFx('exampleB', 'SHR', () => B().shr);
expectFx('exampleB', 'Q_total_design', () => B().Qtotal);
expectFx('exampleB', 'V_sup', () => B().Vsup);
// Input echo: outdoor air flow is an input, not an output
expectFx('exampleB', 'V_dot_oa', () => HVAC_B.oaFlow);
expectFx('exampleB', 'V_room', () => B().roomVolume);
expectFx('exampleB', 'ACH', () => B().ach);

test('exampleB: V_oa below V_sup, so no oaExceeds warning', () => {
  const keys = B().warnings.map(w => w.key);
  assert.ok(!keys.includes('hvac.warn.oaExceeds'));
  assert.ok(!keys.includes('hvac.warn.shr'), 'SHR 0.72 is inside the 0.5 to 0.95 band');
});

/* ---------- 4. Example C: cleanroom ACH and recovery ---------- */
const C = lazy(() => loads().cleanroom({ roomVolume: 50, supplyFlow: 0.5 }));
expectFx('exampleC', 'ACH', () => C().ach);
expectFx('exampleC', 't_rec_h', () => C().trecH);
expectFx('exampleC', 't_rec_min', () => C().trecMin);

/* ---------- 5. Example D: electrical ---------- */
const ITEMS_D = [
  { name: 'Cold room compressor', kW_out: 11.0, eta: 0.92, PF: 0.85, DF: 1.0, qty: 1 },
  { name: 'Cold room evaporator fans', kW_out: 0.75, eta: 0.85, PF: 0.80, DF: 1.0, qty: 2 },
  { name: 'AHU fan', kW_out: 7.5, eta: 0.92, PF: 0.85, DF: 0.8, qty: 1 },
  { name: 'Lighting', kW_out: 3.0, eta: 1.0, PF: 0.95, DF: 1.0, qty: 1 },
  { name: 'Heater (electric)', kW_out: 6.0, eta: 1.0, PF: 1.0, DF: 0.5, qty: 1 }
];
const E_ = UA.calc.electrical;
const ED = lazy(() => E_.loadSchedule(ITEMS_D));
const TD = lazy(() => E_.transformer(ED().S_total, { LF: 0.8, V_LL: 400 }));
const VD = lazy(() => E_.voltageDrop({ I_A: TD().I_load_A, L_m: 80, R_ohm_km: 0.5, X_ohm_km: 0.08, PF: ED().PF_total, V_LL: 400 }));
const CD = lazy(() => E_.pfCorrection({ P_kW: ED().P_total, PF1: ED().PF_total, PF2: 0.95, V_LL: 400 }));
const VDA = lazy(() => E_.voltageDrop({ I_A: CD().I_after_A, L_m: 80, R_ohm_km: 0.5, X_ohm_km: 0.08, PF: 0.95, V_LL: 400 }));

expectFx('exampleD', 'P_total', () => ED().P_total);
expectFx('exampleD', 'Q_total', () => ED().Q_total);
// Engine returns kVA; fixture is in VA (v1.1 requires VA for the current formula)
expectFx('exampleD', 'S_total', () => ED().S_total * 1000);
expectFx('exampleD', 'PF_total', () => ED().PF_total);
expectFx('exampleD', 'S_req', () => TD().S_req);
expectFx('exampleD', 'transformer_rating', () => TD().rating);
expectFx('exampleD', 'transformer_loading', () => TD().loading_pct / 100);
expectFx('exampleD', 'I_load', () => TD().I_load_A);
expectFx('exampleD', 'I_transformer_rated', () => TD().I_rated_A);
expectFx('exampleD', 'dV', () => VD().dV_V);
expectFx('exampleD', 'dV_pct', () => VD().dV_pct);
expectFx('exampleD', 'Q_c', () => CD().Q_c);
expectFx('exampleD', 'I_load_after_correction_alt', () => CD().I_after_A);
expectFx('exampleD', 'dV_pct_after_correction_alt', () => VDA().dV_pct);

test('exampleD: low-PF warning fires (PF_total below 0.9)', () => {
  const keys = ED().warnings.map(w => w.key);
  assert.ok(keys.includes('electrical.warn.pfLow'));
});

/* ---------- 6. Examples E, E2, F: BMS ---------- */
const BMS_E = {
  V: 50, C_th: 60, UA: 0.6, T_out: 32, Q_gain: 6, T_init: 28,
  T_sp_c: 22, T_sp_h: 20, band_T: 0.5, t_alarm: 300,
  Kp_c: 3, Ki_c: 0.02, Q_cool_max: 10, Kp_h: 3, Ki_h: 0.02, Q_heat_max: 5,
  RH_init: 50, RH_sp: 50, band_RH: 5, RH_out: 40, Vdot_vent: 0,
  P: 101325, Kd: 0.0005, mdot_dehum_max: 0.002, mdot_hum_max: 0.002,
  dt: 1, duration: 10800
};
const BMS_E2 = Object.assign({}, BMS_E, { Q_gain: 2, Q_cool_max: 20, Ki_c: 0, Ki_h: 0 });
const BMS_F = Object.assign({}, BMS_E, { Q_gain: 2, Q_cool_max: 20 });

// Settle time: first step where |T - target| <= band. Trace is full resolution when N <= 999.
function firstEntry(sim, target, band) {
  const tr = sim.trace;
  for (let i = 0; i < tr.T.length; i++) {
    if (Math.abs(tr.T[i] - target) <= band) return tr.t[i];
  }
  return NaN;
}
const simE = lazy(() => UA.calc.bms.simulate(BMS_E));
const simE2 = lazy(() => UA.calc.bms.simulate(BMS_E2));
const simF = lazy(() => UA.calc.bms.simulate(BMS_F));
const simE_short = lazy(() => UA.calc.bms.simulate(Object.assign({}, BMS_E, { duration: 900 })));
const simE2_short = lazy(() => UA.calc.bms.simulate(Object.assign({}, BMS_E2, { duration: 300 })));
const simF_short = lazy(() => UA.calc.bms.simulate(Object.assign({}, BMS_F, { duration: 900 })));

expectFx('exampleE', 'T_ss', () => simE().summary.T_tail_mean);
expectFx('exampleE', 'T_at_3h', () => simE().summary.T_final);
expectFx('exampleE', 'Q_cool_first_step', () => simE().trace.Qcool[0]);
expectFx('exampleE', 'Q_cool_ss', () => simE().summary.Qcool_tail_mean);
expectFx('exampleE', 't_enter_band_s', () => firstEntry(simE_short(), FX.exampleE.T_ss.value, 0.05));

expectFx('exampleE2', 'T_ss', () => simE2().summary.T_tail_mean);
expectFx('exampleE2', 'Q_cool_ss', () => simE2().summary.Qcool_tail_mean);
expectFx('exampleE2', 't_enter_band_s', () => firstEntry(simE2_short(), FX.exampleE2.T_ss.value, 0.05));

expectFx('exampleF', 'T_ss', () => simF().summary.T_tail_mean);
expectFx('exampleF', 'Q_cool_ss', () => simF().summary.Qcool_tail_mean);
expectFx('exampleF', 't_enter_band_s', () => firstEntry(simF_short(), FX.exampleF.T_ss.value, 0.05));
expectFx('exampleF', 'Q_cool_first_step', () => simF().trace.Qcool[0]);

test('exampleE: saturated cooling, no integral wind-up (Qcool clamped at 10 kW throughout)', () => {
  assert.strictEqual(simE().summary.Qcool_max, 10);
  assert.ok(simE().summary.satCool_s > 0);
});

/* ---------- 7. Example G: CAD sheet and scale check (PDF writer output) ---------- */
function pdfText(sheetWmm, sheetHmm, items) {
  const bytes = UA.pdf.write({ width: sheetWmm, height: sheetHmm, title: 'test', items: items || [] });
  return Buffer.from(bytes).toString('latin1');
}
// Drawn length of a horizontal line of mm length on paper, read from the content stream (points)
function drawnLengthPt(mm) {
  const txt = pdfText(420, 297, [{ type: 'line', x1: 0, y1: 0, x2: mm, y2: 0 }]);
  const m = /([-\d.]+) ([-\d.]+) m\n([-\d.]+) ([-\d.]+) l/.exec(txt);
  assert.ok(m, 'no line operators found in content stream');
  return Number(m[3]) - Number(m[1]);
}
const G_MEDIA = lazy(() => {
  const txt = pdfText(420, 297);
  const m = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(txt);
  assert.ok(m, 'no MediaBox in output');
  return { w: Number(m[1]), h: Number(m[2]) };
});

expectFx('exampleG', 'sheet_width_mm', () => G_MEDIA().w / UA.pdf.PT_PER_MM);
expectFx('exampleG', 'sheet_height_mm', () => G_MEDIA().h / UA.pdf.PT_PER_MM);
expectFx('exampleG', 'sheet_width_pt', () => G_MEDIA().w);
expectFx('exampleG', 'sheet_height_pt', () => G_MEDIA().h);
// Derived arithmetic only: the scale-check length is built in js/cad/editor.js (DOM-bound, not loaded)
expectFx('exampleG', 'wall_10000mm_at_1to50_mm', () => 10000 / 50);
expectFx('exampleG', 'wall_10000mm_at_1to50_pt', () => drawnLengthPt(10000 / 50));
expectFx('exampleG', 'line_100mm_at_1to1_pt', () => drawnLengthPt(100));
expectFx('exampleG', 'line_100mm_at_1to50_pt', () => drawnLengthPt(100 / 50));

/* ---------- 8. Product load branches (SPEC 2.4 v1.1) ---------- */
function productCase(tIn, tRoom, tFp) {
  return lazy(() => loads().coldroom(Object.assign({}, COLD_A, {
    tIn: tIn, tRoom: tRoom, tFp: tFp, mDay: 1000, tHours: 24,
    cpAbove: 3.6, cpBelow: 1.8, latentHeat: 250
  })));
}
const PB2 = productCase(-5, -20, -1);   // branch 2: T_in <= T_fp, T_room < T_fp
const PB3 = productCase(10, 2, -1);     // branch 3: T_room >= T_fp
const PCL = productCase(-25, -20, -1);  // clamp: T_in < T_room

expectFx('productLoad', 'q_branch2', () => PB2().qProdKg);
expectFx('productLoad', 'Q_prod_branch2', () => PB2().qProd);
expectFx('productLoad', 'q_branch3', () => PB3().qProdKg);
expectFx('productLoad', 'Q_prod_branch3', () => PB3().qProd);
expectFx('productLoad', 'q_clamp_T_in_below_T_room', () => PCL().qProdKg);
expectFx('productLoad', 'Q_prod_clamp', () => PCL().qProd);

test('productLoad: branch labels and clamp warning', () => {
  assert.strictEqual(PB2().productCase, 'frozen');
  assert.strictEqual(PB3().productCase, 'chilled');
  assert.ok(PCL().warnings.map(w => w.key).includes('coldroom.warn.productColder'));
});

/* ---------- 9. Example E2 and F structural checks ---------- */
test('exampleE2 and exampleF: integral off in E2 (P-only), integral on in F', () => {
  assert.strictEqual(simE2().summary.Qcool_max < 20, true, 'E2 is not saturated');
  assert.ok(Math.abs(simF().summary.T_tail_mean - 22) < 0.05, 'F integral action drives T to T_sp');
});

/* ---------- coverage guard ---------- */
test('every fixture entry is covered by a test in this file', () => {
  const all = [];
  for (const g of Object.keys(FX)) for (const k of Object.keys(FX[g])) all.push(g + '.' + k);
  const missing = all.filter(x => !covered.has(x));
  assert.deepStrictEqual(missing, []);
});
