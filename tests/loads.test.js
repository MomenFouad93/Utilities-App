'use strict';
// Load checks (SPEC v1.1): invariants and SPEC examples A, B, C. Owner: calc-thermal.
// Inputs below are copied from SPEC 2.7, 3.1 and 3.2. Outputs are checked by invariants, not hardcoded.
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')();
const loads = UA.calc.loads;

const EX_A = {
  roomLength: 10, roomWidth: 10, roomHeight: 3, panelThicknessMm: 100, coreK: 0.023,
  hIn: 8.7, hOut: 23, doorWidth: 1.2, doorHeight: 2.1, uFloor: 0.2219,
  tOut: 25, tRoof: 25, tGround: 20, tRoom: -20, rhOut: 50, rhRoom: 85, nDay: 2,
  mDay: 1000, tIn: 5, tFp: -1.0, cpAbove: 3.6, cpBelow: 1.8, latentHeat: 250, tHours: 24,
  nFan: 2, pFan: 0.75, dutyFan: 1, pLight: 5, nPeople: 2, qPeople: 0.3, tPeopleH: 2,
  eDefrost: 0, tDefrostH: 0, sf: 0.10, tRun: 16
  // no copEst: COP_est has no default (SPEC v1.1), so P_elec is not computed for Example A
};

const EX_B = {
  tOut: 40, rhOut: 35, tIn: 24, rhIn: 50,
  wallU: 0.45, wallArea: 60, roofU: 0.35, roofArea: 100, roofDeltaT: 10,
  glazeU: 2.8, glazeArea: 20, solarGain: 3.0,
  oaFlow: 0.2, people: 10, peopleSensible: 0.07, peopleLatent: 0.05,
  lightWm2: 12, floorArea: 100, equipmentKw: 1.5, sf: 0.10, dTs: 10,
  roomHeight: 3.0
};

const EX_C = { roomVolume: 50, supplyFlow: 0.5 };

const withOverrides = (base, patch) => Object.assign({}, base, patch);

// Every numeric top-level result must be finite.
function assertFiniteNumbers(r) {
  Object.keys(r).forEach((k) => {
    if (typeof r[k] === 'number') assert.ok(Number.isFinite(r[k]), `${k} is not finite: ${r[k]}`);
  });
}

function assertStepsWellFormed(steps) {
  assert.ok(Array.isArray(steps) && steps.length > 0);
  steps.forEach((s) => {
    assert.equal(typeof s.label, 'string');
    assert.equal(typeof s.formula, 'string');
    if (typeof s.value === 'number') assert.ok(Number.isFinite(s.value), `step ${s.label} not finite`);
  });
}

const hasWarning = (r, key) => r.warnings.some((w) => w.key === key);

test('panel U decreases as thickness grows', () => {
  const u100 = loads.puU(100, 0.023, 8.7, 23);
  const u150 = loads.puU(150, 0.023, 8.7, 23);
  const u200 = loads.puU(200, 0.023, 8.7, 23);
  assert.ok(u100 > u150 && u150 > u200 && u200 > 0);
});

test('panel U follows 1 / (1/h_in + t/k + 1/h_out) and matches SPEC 2.7 (0.2219)', () => {
  const u = loads.puU(100, 0.023, 8.7, 23);
  assert.ok(Math.abs(u - 1 / (1 / 8.7 + 0.1 / 0.023 + 1 / 23)) < 1e-12);
  assert.ok(Math.abs(u - 0.2219) < 0.0001, `U=${u}`);
});

test('Example A (cold room) runs and gives finite positive Q0', () => {
  const r = loads.coldroom(EX_A);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.ok(r.value > 0 && Number.isFinite(r.value));
  assert.ok(r.Q0 > 0 && r.qTrans > 0 && r.qInf > 0 && r.qProd > 0);
  assertFiniteNumbers(r);
  assertStepsWellFormed(r.steps);
  assert.ok(Array.isArray(r.warnings));
});

test('Example A has no P_elec (COP_est not entered) and warns that it is missing', () => {
  const r = loads.coldroom(EX_A);
  assert.equal(r.pElec, null);
  assert.ok(hasWarning(r, 'coldroom.warn.copMissing'));
  assert.ok(!r.steps.some((s) => s.label === 'coldroom.step.pelec'));
});

test('entered COP_est gives P_elec = Q0 / COP and a placeholder warning', () => {
  const r = loads.coldroom(withOverrides(EX_A, { copEst: 2.5 }));
  assert.ok(Math.abs(r.pElec - r.Q0 / 2.5) < 1e-12);
  assert.ok(hasWarning(r, 'coldroom.warn.copPlaceholder'));
});

test('Example A product load uses the branch-1 freezing formula', () => {
  const r = loads.coldroom(EX_A);
  const qKg = 3.6 * (5 - -1) + 250 + 1.8 * (-1 - -20);
  assert.ok(Math.abs(r.qProd - 1000 * qKg / (24 * 3600)) < 1e-12);
});

test('branch 2 (T_in <= T_fp, T_room < T_fp) uses cp_below, no latent term', () => {
  const input = withOverrides(EX_A, { tIn: -5, tFp: -1, tRoom: -20, latentHeat: 9999 });
  const r = loads.coldroom(input);
  const expected = 1000 * (1.8 * (-5 - -20)) / (24 * 3600);
  assert.ok(Math.abs(r.qProd - expected) < 1e-12, `qProd=${r.qProd}`);
});

test('branch 3 (T_room >= T_fp) uses cp_above', () => {
  const input = withOverrides(EX_A, { tIn: 20, tFp: -1, tRoom: 4, latentHeat: 9999 });
  const r = loads.coldroom(input);
  const expected = 1000 * (3.6 * (20 - 4)) / (24 * 3600);
  assert.ok(Math.abs(r.qProd - expected) < 1e-12, `qProd=${r.qProd}`);
});

test('product colder than the room gives zero product load and a warning', () => {
  const r = loads.coldroom(withOverrides(EX_A, { tIn: -30, tRoom: -20, tFp: -1 }));
  assert.equal(r.qProd, 0);
  assert.ok(hasWarning(r, 'coldroom.warn.productColder'));
});

test('Q0 = Q_design * 24 / t_run', () => {
  const r = loads.coldroom(EX_A);
  assert.ok(Math.abs(r.Q0 - r.qDesign * 24 / 16) < 1e-12);
  const r12 = loads.coldroom(withOverrides(EX_A, { tRun: 12 }));
  assert.ok(Math.abs(r12.Q0 - r.qDesign * 24 / 12) < 1e-12);
});

test('Q_trans is linear in dT (all exterior temperatures move with T_room)', () => {
  const q = (dT) => loads.coldroom(withOverrides(EX_A, {
    tRoom: -20, tOut: -20 + dT, tRoof: -20 + dT, tGround: -20 + dT
  })).qTrans;
  const q10 = q(10);
  const q20 = q(20);
  assert.ok(Math.abs(q20 - 2 * q10) / q20 < 1e-9, `q10=${q10} q20=${q20}`);
});

test('the floor is always included: Q_floor = U_floor · A · (T_ground − T_room) / 1000', () => {
  const r = loads.coldroom(EX_A);
  assert.ok(Math.abs(r.qFloor - 0.2219 * 100 * (20 - -20) / 1000) < 1e-12);
  const noFloorU = loads.coldroom(withOverrides(EX_A, { uFloor: null }));
  assert.equal(noFloorU.uFloor, noFloorU.U);
});

test('door is a separate surface; walls plus door keep the gross area at equal U', () => {
  const r = loads.coldroom(withOverrides(EX_A, { uDoor: null, uFloor: null }));
  const gross = 2 * (10 + 10) * 3;
  const expected = r.U * gross * (25 - -20) / 1000;
  assert.ok(Math.abs((r.qWall + r.qDoor) - expected) < 1e-12);
  assert.ok(Math.abs(r.doorArea - 2.52) < 1e-12);
});

test('thicker insulation lowers Q0 (Example A, 100/150/200 mm)', () => {
  const q0 = [100, 150, 200].map((t) => loads.coldroom(withOverrides(EX_A, { panelThicknessMm: t })).Q0);
  assert.ok(q0[0] > q0[1] && q0[1] > q0[2]);
});

test('zero product load when no product is entered', () => {
  const r = loads.coldroom(withOverrides(EX_A, { mDay: 0 }));
  assert.equal(r.ok, true);
  assert.equal(r.qProd, 0);
  assert.ok(hasWarning(r, 'coldroom.warn.noProduct'));
});

test('run time outside 12..20 h raises the runtime warning', () => {
  const r = loads.coldroom(withOverrides(EX_A, { tRun: 22 }));
  assert.ok(hasWarning(r, 'coldroom.warn.runtime'));
});

test('room below 0 degC raises the frost warning; zero defrost raises its warning', () => {
  const r = loads.coldroom(EX_A);
  assert.ok(hasWarning(r, 'coldroom.warn.frost'));
  assert.ok(hasWarning(r, 'coldroom.warn.noDefrost'));
  assert.ok(hasWarning(r, 'coldroom.warn.siteDesign'));
});

test('infiltration uses V_dot = N_day · V / 24 (m3/h)', () => {
  const r = loads.coldroom(EX_A);
  assert.ok(Math.abs(r.vDot - 2 * 300 / 24) < 1e-12);
});

test('coldroom rejects missing, non-numeric and out-of-range inputs', () => {
  const missing = loads.coldroom(withOverrides(EX_A, { roomLength: undefined }));
  assert.equal(missing.ok, false);
  assert.equal(missing.errors[0].key, 'coldroom.err.missing');

  const text = loads.coldroom(withOverrides(EX_A, { roomLength: '10' }));
  assert.equal(text.ok, false);
  assert.equal(text.errors[0].key, 'coldroom.err.number');

  const neg = loads.coldroom(withOverrides(EX_A, { panelThicknessMm: -5 }));
  assert.equal(neg.ok, false);
  assert.equal(neg.errors[0].key, 'coldroom.err.gt');

  // gross wall 120 m2; door 60 x 2.1 = 126 m2 is larger
  const bigDoor = loads.coldroom(withOverrides(EX_A, { doorWidth: 60 }));
  assert.equal(bigDoor.ok, false);
  assert.equal(bigDoor.errors[0].key, 'coldroom.err.doorArea');
});

test('Example B (HVAC block load) runs and gives finite positive results', () => {
  const r = loads.hvac(EX_B);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.ok(r.Qtotal > 0 && r.Vsup > 0);
  assert.ok(r.shr > 0 && r.shr <= 1);
  assertFiniteNumbers(r);
  assertStepsWellFormed(r.steps);
});

test('solar gain adds to the sensible total Q_s one for one', () => {
  const a = loads.hvac(EX_B);
  const b = loads.hvac(withOverrides(EX_B, { solarGain: 0 }));
  assert.ok(Math.abs((a.Qs - b.Qs) - 3.0) < 1e-9);
});

test('supply air is sized on room sensible gain only (Q_room_s), not on Q_s', () => {
  const r = loads.hvac(EX_B);
  assert.ok(Math.abs(r.Qroom - (r.qEnv + r.qSolar + (r.qPeS + r.qLight + r.qEq))) < 1e-9);
  assert.ok(Math.abs(r.Qcoil_s - (r.qOaS + r.Qroom)) < 1e-9);
  assert.ok(Math.abs(r.Vsup - r.Qroom * 1.1 / (r.rhoI * 1.006 * 10)) < 1e-12);
});

test('HVAC ACH equals 3600 * V_sup / V_room with V_room = 100 m2 x 3 m', () => {
  const r = loads.hvac(EX_B);
  assert.ok(Math.abs(r.roomVolume - 300) < 1e-12);
  assert.ok(Math.abs(r.ach - 3600 * r.Vsup / 300) < 1e-9);
});

test('HVAC ACH is null when room height is not given', () => {
  const r = loads.hvac(withOverrides(EX_B, { roomHeight: 0 }));
  assert.equal(r.ok, true);
  assert.equal(r.ach, null);
});

test('Example C (cleanroom ACH and recovery) matches the SPEC values', () => {
  const r = loads.cleanroom(EX_C);
  assert.equal(r.ok, true);
  assert.ok(Math.abs(r.ach - 36) < 1e-12);
  assert.ok(Math.abs(r.trecH - Math.log(100) / 36) < 1e-12);
  assert.ok(Math.abs(r.trecMin - 7.67) < 0.01, `trecMin=${r.trecMin}`);
  assertFiniteNumbers(r);
});

test('cleanroom rejects zero flow or volume', () => {
  const r = loads.cleanroom({ roomVolume: 50, supplyFlow: 0 });
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].key, 'hvac.err.gt');
});
