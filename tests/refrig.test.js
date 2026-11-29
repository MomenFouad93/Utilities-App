'use strict';
// Refrigeration sizing, catalog selection, audit and panel take-off (SPEC 6 and 2.8, v1.2).
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')(['js/core/ua.js', 'js/core/strings.js', 'js/calc/refrig.js', 'js/calc/takeoff.js']);
const R = UA.calc.refrig;
const T = UA.calc.takeoff;
const close = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);

test('swept volume: Vb = (Q0/q)·vs/η·3600 (hand value 20.4878 m3/h)', () => {
  const r = R.swept({ Q0: 10, q: 150, vs: 0.07, etaV: 0.82 });
  assert.equal(r.ok, true);
  close(r.value, 20.4878, 1e-3);
});

test('swept volume rejects zero efficiency and efficiency above 1', () => {
  assert.equal(R.swept({ Q0: 10, q: 150, vs: 0.07, etaV: 0 }).ok, false);
  const r = R.swept({ Q0: 10, q: 150, vs: 0.07, etaV: 1.2 });
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].key, 'refrig.err.eta');
});

test('coil area and air flow: A = 10000/(20·8) = 62.5 m2; V = 36000/(1.2·1.006·5) = 5964.2 m3/h', () => {
  const r = R.coil({ Q: 10, K: 20, dT: 8, dTair: 5, vol: 300 });
  assert.equal(r.ok, true);
  close(r.value, 62.5, 1e-9);
  close(r.airflow, 5964.2, 0.1);
  close(r.ach, 5964.2 / 300, 0.01);
});

test('coil without room volume returns no ACH', () => {
  const r = R.coil({ Q: 10, K: 20, dT: 8, dTair: 5, vol: null });
  assert.equal(r.ach, null);
});

test('condenser heat: Qk = Q0 + P', () => {
  assert.equal(R.condenserHeat(9.5, 2.5).value, 12);
});

test('audit: superheat, subcooling and warnings', () => {
  const ok = R.audit({ T0: -10, Tk: 40, Ts: -2, Tl: 36, shMin: 5, shMax: 15, scMin: 3, scMax: 8 });
  close(ok.superheat, 8, 1e-9);
  close(ok.subcooling, 4, 1e-9);
  assert.equal(ok.warnings.length, 0);

  const low = R.audit({ T0: -10, Tk: 40, Ts: -10, Tl: 30, shMin: 5, shMax: 15, scMin: 3, scMax: 8 });
  assert.ok(low.warnings.some(w => w.key === 'refrig.warn.sh'));
  assert.ok(low.warnings.some(w => w.key === 'refrig.warn.sc'));

  const neg = R.audit({ T0: -10, Tk: 40, Ts: -12, Tl: 41 });
  assert.ok(neg.warnings.some(w => w.key === 'refrig.warn.negSh'));
  assert.ok(neg.warnings.some(w => w.key === 'refrig.warn.negSc'));
});

test('audit without targets does not invent a range check', () => {
  const r = R.audit({ T0: -10, Tk: 40, Ts: -2, Tl: 36, shMin: null, shMax: null, scMin: null, scMax: null });
  assert.equal(r.warnings.filter(w => w.key.startsWith('refrig.warn.sh') || w.key.startsWith('refrig.warn.sc')).length, 0);
});

const CAT = [
  'brand,model,type,refrigerant,voltage,Q_kW,P_kW,A,Vb_m3h',
  'SampleA,SA-10,Scroll,R404A,400V 3Ph 50Hz,9.0,3.0,6.1,14.0',
  'SampleB,SB-07,Scroll,R404A,400V 3Ph 50Hz,7.2,2.4,4.7,11.0',
  'SampleC,SC-12,Semi-hermetic,R404A,400V 3Ph 50Hz,12.5,4.1,8.0,22.0',
  'SampleD,SD-05,Scroll,R134a,230V 1Ph 50Hz,5.0,1.8,3.9,8.0'
].join('\n');

test('catalog import parses rows and rejects bad lines with line numbers', () => {
  const ok = R.parseCatalog(CAT);
  assert.equal(ok.ok, true);
  assert.equal(ok.rows.length, 4);
  assert.equal(ok.rows[0].Q_kW, 9);

  const bad = R.parseCatalog(CAT + '\nSampleE,SE-01,Scroll,R404A,400V 3Ph 50Hz,abc,2,3,9');
  assert.equal(bad.ok, false);
  assert.equal(bad.errors[0].line, 6);
  assert.equal(bad.rows.length, 4);
});

test('catalog import reports missing columns instead of guessing', () => {
  const r = R.parseCatalog('brand,model\nX,Y');
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].key, 'refrig.err.catalogCols');
});

test('selection: coverage is catalog capacity / required, filtered by refrigerant and voltage', () => {
  const cat = R.parseCatalog(CAT).rows;
  const r = R.select(cat, { Q0: 8, refrigerant: 'R404A', voltage: '400V 3Ph 50Hz', maxCover: 1.2 });
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 3);                 // R134a row removed by filter
  close(r.rows.find(x => x.model === 'SA-10').cover, 9 / 8, 1e-9);
  // 7.2/8 = 0.9 is under, 9/8 = 1.125 is ok, 12.5/8 = 1.5625 is over
  assert.equal(r.rows.find(x => x.model === 'SB-07').status, 'under');
  assert.equal(r.rows.find(x => x.model === 'SA-10').status, 'ok');
  assert.equal(r.rows.find(x => x.model === 'SC-12').status, 'over');
  assert.equal(r.best.model, 'SA-10');
});

test('selection with no acceptable model warns and returns no best', () => {
  const cat = R.parseCatalog(CAT).rows;
  const r = R.select(cat, { Q0: 30, maxCover: 1.2 });
  assert.equal(r.best, null);
  assert.ok(r.warnings.some(w => w.key === 'refrig.warn.noFit'));
});

test('cross-reference by swept volume within tolerance, nearest first', () => {
  const cat = R.parseCatalog(CAT).rows;
  const r = R.crossRef(cat, 11.4, 0.05);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].model, 'SB-07');
});

test('panel take-off: 10 x 10 x 3 m room, 1.15 m panels, 1.2 x 2.1 m door', () => {
  const r = T.panels({ L: 10, W: 10, H: 3, pw: 1.15, doorW: 1.2, doorH: 2.1 });
  assert.equal(r.ok, true);
  assert.equal(r.counts.walls, 36);   // 4 walls × ceil(10 / 1.15) = 4 × 9
  assert.equal(r.counts.ceiling, 9);  // ceil(10 / 1.15)
  assert.equal(r.counts.floor, 9);
  close(r.uProfile, 38.8, 1e-9);      // 40 − 1.2
  close(r.junction, 40, 1e-9);
  close(r.doorArea, 2.52, 1e-9);
  close(r.value, 36 * 1.15 * 3 + 9 * 1.15 * 10 + 9 * 1.15 * 10, 1e-9);
});

test('panel take-off rejects a door wider than the perimeter', () => {
  const r = T.panels({ L: 2, W: 2, H: 3, pw: 1.15, doorW: 9, doorH: 2.1 });
  assert.equal(r.ok, false);
});

test('coil uses an entered air density and states the default otherwise', () => {
  const d = R.coil({ Q: 10, K: 20, dT: 8, dTair: 5, vol: null, rho: 1.39 });
  close(d.airflow, 36000 / (1.39 * 1.006 * 5), 1e-6);
  assert.ok(!d.warnings.some(w => w.key === 'refrig.warn.rhoDefault'));
  const n = R.coil({ Q: 10, K: 20, dT: 8, dTair: 5, vol: null });
  assert.ok(n.warnings.some(w => w.key === 'refrig.warn.rhoDefault'));
});

test('heat pump: Qh, COP and share of Carnot (R4 hand values)', () => {
  const r = R.heatPump({ Q0: 10, P: 3.5, T0: -10, Tk: 40, hours: 16 });
  assert.equal(r.ok, true);
  close(r.Qh, 13.5, 1e-9);
  close(r.copC, 10 / 3.5, 1e-9);
  close(r.copH, 13.5 / 3.5, 1e-9);
  close(r.carnotH, 313.15 / 50, 1e-9);
  close(r.shareH, (13.5 / 3.5) / (313.15 / 50), 1e-9);
  close(r.eDay, 56, 1e-9);
});

test('heat pump rejects Tk <= T0 and flags a COP above Carnot', () => {
  assert.equal(R.heatPump({ Q0: 10, P: 3.5, T0: 40, Tk: 40 }).ok, false);
  const r = R.heatPump({ Q0: 30, P: 1, T0: -10, Tk: 40 });
  assert.ok(r.warnings.some(w => w.key === 'refrig.warn.aboveCarnot'));
});

test('catalog filters ignore case and extra spaces', () => {
  const cat = R.parseCatalog(CAT).rows;
  const r = R.select(cat, { Q0: 8, refrigerant: 'r404a', voltage: '400V  3ph 50hz' });
  assert.equal(r.rows.length, 3);
});
