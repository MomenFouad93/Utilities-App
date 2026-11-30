'use strict';
// The refrigeration drawing reads the same numbers as the result tables (SPEC 9): for every worked example, the
// numbers the pictures show equal the engine results (UA.calc.refrig) and the published pressure tables
// (UA.calc.refdata).
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-engine.js');
const UA = load(['js/core/ua.js', 'js/core/strings.js', 'js/calc/psychro.js', 'js/calc/refrig.js', 'js/calc/refdata.js',
  'js/examples/refrig.js', 'js/viz/kit.js', 'js/viz/refrig.js']);
const R = UA.calc.refrig, RD = UA.calc.refdata, VR = UA.viz.refrig;
const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const isNum = x => typeof x === 'number' && isFinite(x);
// the section's form defaults (js/modules/refrig.js defaults()) for the keys the engine reads
const DEFAULTS = { Q0: NaN, refrigerant: '', voltage: '', maxCover: 120, catalogText: '', q: NaN, vs: NaN, etaV: 82, crossTol: 5,
  coilK: NaN, coilDT: NaN, coilDTair: NaN, roomVol: NaN, Pelec: NaN, condK: NaN, condDT: NaN, condDTair: NaN, coilTair: NaN, condTair: NaN,
  hpT0: NaN, hpTk: NaN, hpHours: NaN, T0: NaN, Tk: NaN, Ts: NaN, Tl: NaN, shMin: NaN, shMax: NaN, scMin: NaN, scMax: NaN };

test('every refrigeration example: the drawing numbers equal the engine results', () => {
  const ex = UA.getExamples('refrig');
  assert.ok(ex.length >= 4);
  ex.forEach(e => {
    const st = Object.assign({}, DEFAULTS, JSON.parse(JSON.stringify(e.data)));
    const { input, res } = VR.compute(st);
    const m = VR.model(input, res, '');
    // capacity
    if (isNum(st.Q0)) { close(m.Q0, st.Q0); close(m.kcal, st.Q0 * 859.845, 1e-9); } else assert.equal(m.Q0, null);
    // selection: same call as runSelection
    const cat = st.catalogText ? R.parseCatalog(st.catalogText) : null;
    if (cat && cat.ok) {
      const sel = R.select(cat.rows, { Q0: st.Q0, maxCover: st.maxCover / 100, refrigerant: st.refrigerant || null, voltage: st.voltage || null });
      assert.equal(m.sel.rows.length, sel.rows.length, e.id);
      sel.rows.forEach((r, i) => { close(m.sel.rows[i].cover, r.cover); assert.equal(m.sel.rows[i].status, r.status); assert.equal(m.sel.rows[i].model, r.model); });
      if (sel.best) { assert.equal(m.sel.best.model, sel.best.model); close(m.P, sel.best.P_kW); }
      const sw = R.swept({ Q0: st.Q0, q: st.q, vs: st.vs, etaV: st.etaV / 100 });
      if (sw.ok) close(m.Vb, sw.value);
    } else assert.equal(m.sel, null);
    // audit: superheat and subcooling
    const au = R.audit({ T0: st.T0, Tk: st.Tk, Ts: st.Ts, Tl: st.Tl, shMin: st.shMin, shMax: st.shMax, scMin: st.scMin, scMax: st.scMax });
    if (au.ok) { close(m.sh, au.superheat); close(m.sc, au.subcooling); close(m.lift, au.lift); } else { assert.equal(m.sh, null); assert.equal(m.sc, null); }
    // power, condenser heat, heat pump COP
    const P = isNum(st.Pelec) ? st.Pelec : (m.sel && m.sel.best ? m.sel.best.P : NaN);
    const qk = R.condenserHeat(st.Q0, P);
    if (qk.ok) close(m.Qk, qk.value); else assert.equal(m.Qk, null);
    const hp = R.heatPump({ Q0: st.Q0, P: P, T0: st.hpT0, Tk: st.hpTk, hours: st.hpHours });
    if (hp.ok) { close(m.copC, hp.copC); close(m.copH, hp.copH); close(m.carnot, hp.shareH); close(m.lift, st.hpTk - st.hpT0); } else assert.equal(m.copC, null);
    // coils
    const ev = R.coil({ Q: st.Q0, K: st.coilK, dT: st.coilDT, dTair: st.coilDTair, vol: isNum(st.roomVol) ? st.roomVol : null, rho: isNum(st.coilTair) ? UA.calc.psychro.density(st.coilTair, 0) : null });
    if (ev.ok) close(m.evapA, ev.value); else assert.equal(m.evapA, null);
  });
});

test('pressures on the drawing: LP = dew at T0, HP = bubble at Tk, gauge = abs − 1.01325, ratio = HP/LP', () => {
  const ex = UA.getExamples('refrig');
  ex.forEach(e => RD.list.forEach(ref => {
    const st = Object.assign({}, DEFAULTS, JSON.parse(JSON.stringify(e.data)));
    const { input, res } = VR.compute(st);
    const m = VR.model(input, res, ref);
    assert.equal(m.ref, ref);
    if (m.T0 === null) { assert.equal(m.lp, null); return; }
    const lp = RD.sat(ref, m.T0, 'dew'), hp = RD.sat(ref, m.Tk, 'bubble');
    if (lp === null) { assert.equal(m.lp, null); assert.equal(m.lpOut, true); } else { close(m.lp.abs, lp); close(m.lp.g, lp - 1.01325); }
    if (hp === null) { assert.equal(m.hp, null); assert.equal(m.hpOut, true); } else { close(m.hp.abs, hp); close(m.hp.g, hp - 1.01325); }
    if (lp !== null && hp !== null) close(m.ratio, hp / lp); else assert.equal(m.ratio, null);
  }));
  // R2 (audit at −10/40 °C) with R134a: values from the NIST table
  const r2 = UA.getExamples('refrig').find(x => x.id === 'R2');
  const c = VR.compute(Object.assign({}, DEFAULTS, r2.data));
  const m = VR.model(c.input, c.res, 'R134a');
  close(m.lp.abs, 2.0060); close(m.hp.abs, 10.166); close(m.ratio, 10.166 / 2.0060);
  assert.equal(m.T0src, 'audit');
  // R744 above its critical point: no condensing pressure
  assert.equal(VR.model(c.input, c.res, 'R744').hp, null);
  assert.equal(VR.model(c.input, c.res, 'R744').hpOut, true);
});

test('refrigerant choice: the section 1 field is used, unknown ones give temperatures only', () => {
  const r1 = UA.getExamples('refrig').find(x => x.id === 'R1');
  const c = VR.compute(Object.assign({}, DEFAULTS, r1.data));
  assert.equal(VR.model(c.input, c.res, '').ref, 'R404A');        // R1 filters the catalog on R404A
  const u = VR.model(Object.assign({}, c.input, { refrigerant: 'R22', T0: -10, Tk: 40 }), c.res, '');
  assert.equal(u.ref, null); assert.equal(u.refUnknown, true); assert.equal(u.lp, null); assert.equal(u.T0, -10);
  const none = VR.model({}, {}, '');
  assert.equal(none.ref, null); assert.equal(none.refUnknown, false); assert.equal(none.T0, null); assert.equal(none.sel, null);
});

test('every viz.rf string exists in Arabic and English', () => {
  const ar = UA._dictKeys('ar').filter(k => k.startsWith('viz.rf.')).sort();
  const en = UA._dictKeys('en').filter(k => k.startsWith('viz.rf.')).sort();
  assert.ok(ar.length > 50);
  assert.equal(JSON.stringify(ar), JSON.stringify(en));
});

test('blend with design Tk: dew reading is given beside the bubble HP; audit Tk and pure fluids get none', () => {
  const st = Object.assign({}, DEFAULTS, { refrigerant: 'R407C', hpT0: -10, hpTk: 40 });
  const { input, res } = VR.compute(st);
  const m = VR.model(input, res, 'R407C');
  assert.equal(m.Tksrc, 'design');
  close(m.hp.abs, RD.sat('R407C', 40, 'bubble'));
  close(m.hpDewAlt.abs, RD.sat('R407C', 40, 'dew'));
  assert.ok(m.hpDewAlt.abs < m.hp.abs);
  close(m.hpDewAlt.ratio, m.hpDewAlt.abs / m.lp.abs);
  const a = VR.compute(Object.assign({}, DEFAULTS, { refrigerant: 'R407C', T0: -10, Tk: 40 }));
  assert.equal(VR.model(a.input, a.res, 'R407C').hpDewAlt, null);
  const p = VR.compute(Object.assign({}, DEFAULTS, { refrigerant: 'R134a', hpT0: -10, hpTk: 40 }));
  assert.equal(VR.model(p.input, p.res, 'R134a').hpDewAlt, null);
});
