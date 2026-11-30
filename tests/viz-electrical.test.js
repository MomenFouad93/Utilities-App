'use strict';
// The electrical drawing reads the same numbers as the result tables (SPEC 9).
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-engine.js');
const UA = load(['js/core/ua.js', 'js/core/strings.js', 'js/calc/electrical.js', 'js/examples/electrical.js', 'js/viz/kit.js', 'js/viz/electrical.js']);
const EL = UA.calc.electrical;
const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);

// the same engine calls as js/modules/electrical.js calcAndShow
function run(data) {
  const items = data.items.map(r => ({ name: r.name, kW_out: UA.num(r.kW_out), eta: UA.num(r.eta), PF: UA.num(r.PF), DF: UA.num(r.DF), qty: UA.num(r.qty), src: r.src || null }));
  const V = UA.num(data.V_LL), LF = UA.num(data.LF), R = UA.num(data.R_ohm_km), X = UA.num(data.X_ohm_km), L = UA.num(data.L_m), PFt = UA.num(data.PF_target);
  const ls = EL.loadSchedule(items, {});
  const tr = EL.transformer(ls.S_total, { LF, V_LL: V });
  const pfc = EL.pfCorrection({ P_kW: ls.P_total, PF1: ls.PF_total, PF2: PFt, V_LL: V });
  const vd = EL.voltageDrop({ I_A: tr.I_load_A, L_m: L, R_ohm_km: R, X_ohm_km: X, PF: ls.PF_total, V_LL: V });
  return { input: { items, V_LL: V, LF, L_m: L, PF_target: PFt }, res: { ls, tr, vd, pfc } };
}

test('every electrical example: cards, feeders, gauge and triangle match the engine result', () => {
  const ex = UA.getExamples('electrical');
  assert.ok(ex.length >= 1);
  ex.forEach(e => {
    const { input, res } = run(e.data);
    assert.ok(res.ls.ok && res.tr.ok && res.vd.ok && res.pfc.ok, e.id);
    const m = UA.viz.electrical.model(input, res);
    assert.equal(m.ok, true); assert.equal(m.hasTr, true);
    // cards
    close(m.connected, res.ls.rows.reduce((a, r) => a + r.P_in, 0));
    close(m.P, res.ls.P_total); close(m.S, res.ls.S_total); close(m.PF, res.ls.PF_total); close(m.Q, res.ls.Q_total);
    close(m.I_load, res.tr.I_load_A); close(m.rating, res.tr.rating); close(m.loading, res.tr.loading_pct);
    close(m.I_rated, res.tr.I_rated_A); close(m.S_req, res.tr.S_req);
    // single line: one feeder per row, same current as the schedule's I column
    assert.equal(m.feeders.length, res.ls.rows.length);
    m.feeders.forEach((f, i) => {
      const r = res.ls.rows[i];
      close(f.P_in, r.P_in); close(f.P_dem, r.P_dem);
      close(f.I, r.P_in / r.PF * 1000 / (Math.sqrt(3) * input.V_LL));
    });
    close(m.feeders.reduce((a, f) => a + f.share, 0), 1, 1e-9);
    // loads by category add up to the totals
    close(m.cats.reduce((a, c) => a + c.P_dem, 0), res.ls.P_total, 1e-9);
    close(m.cats.reduce((a, c) => a + c.P_in, 0), m.connected, 1e-9);
    // incoming cable and PF correction
    close(m.dV_pct, res.vd.dV_pct); assert.equal(m.vdPass, res.vd.pass);
    close(m.Q_c, res.pfc.Q_c); close(m.S_after, res.pfc.S_after); close(m.Q_after, res.pfc.Q_after);
    assert.ok(['ok', 'warn', 'hot'].includes(m.band));
  });
});

test('example D: load symbols are picked from the names', () => {
  const m = UA.viz.electrical.model(run(UA.getExamples('electrical')[0].data).input, run(UA.getExamples('electrical')[0].data).res);
  assert.deepEqual(JSON.parse(JSON.stringify(m.feeders.map(f => f.cat))), ['refrig', 'motor', 'motor', 'light', 'heat']);
  const c = UA.viz.electrical.classify;
  assert.equal(c('link:defrost', 'x'), 'heat');
  assert.equal(c(null, 'مراوح المبخر (غرفة التبريد)'), 'motor');
  assert.equal(c(null, 'ضاغط التبريد'), 'refrig');
  assert.equal(c(null, 'Air compressor 2'), 'motor');
  assert.equal(c(null, 'Line 4 packaging'), 'other');
  assert.equal(c(null, 'Boiler feed pump'), 'motor');
  assert.equal(c(null, 'مضخة تغذية الغلاية'), 'motor');
  assert.equal(c(null, 'Chilled water pump'), 'motor');
  assert.equal(c(null, 'Air-cooled chiller'), 'refrig');
  assert.equal(c(null, 'Heat pump 1'), 'refrig');
  assert.equal(c(null, 'Plug fan EC'), 'motor');
  assert.equal(c(null, 'Hose clamp press'), 'other');
  assert.equal(c(null, 'LED panels'), 'light');
  assert.equal(c(null, 'Boiler'), 'heat');
});

test('partial and empty states never throw and draw nothing invented', () => {
  const M = UA.viz.electrical.model;
  let m = M({}, null);
  assert.equal(m.ok, false); assert.equal(m.feeders.length, 0); assert.equal(m.hasTr, false);
  m = M({ items: [] }, { ls: EL.loadSchedule([], {}) });
  assert.equal(m.ok, false);
  // schedule fine, transformer too large: feeders drawn, transformer not
  const big = [{ name: 'Chiller', kW_out: 2500, eta: 0.95, PF: 0.9, DF: 1, qty: 1 }];
  const ls = EL.loadSchedule(big, {});
  const tr = EL.transformer(ls.S_total, { LF: 0.8, V_LL: 400 });
  assert.equal(tr.ok, false);
  m = M({ items: big, V_LL: 400 }, { ls, tr, vd: null, pfc: null });
  assert.equal(m.ok, true); assert.equal(m.hasTr, false); assert.equal(m.feeders.length, 1);
  assert.equal(m.rating, undefined);
  // many rows wrap into several busbar sections
  const many = Array.from({ length: 14 }, (_, i) => ({ name: 'Pump ' + (i + 1), kW_out: 5, eta: 0.9, PF: 0.85, DF: 1, qty: 1 }));
  const r2 = EL.loadSchedule(many, {});
  m = M({ items: many, V_LL: 400 }, { ls: r2 });
  const L = UA.viz.electrical.sldLayout(m, 390);
  assert.ok(L.nSec >= 4 && L.nCol >= 2 && L.nCol * L.nSec >= 14);
  assert.ok(UA.viz.electrical.sldLayout(m, 640).nSec < L.nSec);
  assert.deepEqual(JSON.parse(JSON.stringify(UA.viz.electrical.wrap('Cold room evaporator fans', 14, 2))), ['Cold room', 'evaporator…']);
});
