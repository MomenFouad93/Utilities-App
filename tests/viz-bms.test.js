'use strict';
// The BMS drawing (plant schematic, replay, trends, cards) reads the same numbers as the simulation result (SPEC 9).
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-engine.js');
const UA = load(['js/core/ua.js', 'js/core/strings.js', 'js/calc/psychro.js', 'js/calc/bms.js', 'js/examples/bms.js',
  'js/viz/kit.js', 'js/viz/bms.js', 'js/viz/qualification.js', 'js/viz/home.js']);
const close = (a, b, tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);

test('every BMS example: the drawing at a time step equals the simulation arrays', () => {
  const ex = UA.getExamples('bms');
  assert.ok(ex.length >= 3);
  ex.forEach(e => {
    const p = UA.viz.bms.params(e.data);
    assert.equal(p.duration, e.data.duration_h * 3600, e.id + ' duration in seconds');
    const sim = UA.calc.bms.simulate(p);
    assert.ok(sim.ok, e.id);
    const tr = sim.trace, n = tr.t.length;
    const m = UA.viz.bms.model(p, sim, p);
    assert.equal(m.ok, true);
    assert.equal(m.n, n);
    close(m.tEnd, tr.t[n - 1]);
    const ks = [0, 1, Math.floor(n / 3), Math.floor(n / 2), n - 2, n - 1];
    ks.forEach(k => {
      const a = m.at(k);
      assert.equal(a.k, k);
      close(a.t, tr.t[k]);                       // time from the decimated trace, not k·dt
      close(a.T, tr.T[k]);
      close(a.RH, tr.RH[k]);
      close(a.Qcool, tr.Qcool[k]);
      close(a.Qheat, tr.Qheat[k]);
      assert.equal(a.alarm, tr.alarm[k] === 1);
      close(a.valve, tr.Qcool[k] / p.Q_cool_max * 100);
      close(a.heater, tr.Qheat[k] / p.Q_heat_max * 100);
      close(a.eCool, tr.T[k] - p.T_sp_c);
      close(a.eHeat, p.T_sp_h - tr.T[k]);
      close(a.qWall, p.UA * (p.T_out - tr.T[k]));
      assert.ok(a.valve >= 0 && a.valve <= 100 + 1e-9 && a.heater >= 0 && a.heater <= 100 + 1e-9);
    });
    // the last trace point is the final state of the run
    const last = m.at(n - 1), s = sim.summary;
    close(last.T, s.T_final);
    close(last.RH, s.RH_final);
    // cards come from the summary (computed over every step, not the decimated trace)
    close(m.cards.Tfinal, s.T_final);
    close(m.cards.RHfinal, s.RH_final);
    close(m.cards.E, s.energy_cool_kWh + s.energy_heat_kWh);
    assert.equal(m.cards.alarms, s.alarm_events);
    close(m.cards.alarmTime_h, s.alarm_time_s / 3600);
    // out-of-range slider positions are clamped
    assert.equal(m.at(-5).k, 0);
    assert.equal(m.at(n + 10).k, n - 1);
  });
});

test('stale run: percentages use the parameters the run used, setpoints follow the live form', () => {
  const e = UA.getExamples('bms').find(x => x.id === 'E');
  const pRun = UA.viz.bms.params(e.data);
  const sim = UA.calc.bms.simulate(pRun);
  const pLive = Object.assign({}, pRun, { Q_cool_max: 40, T_sp_c: 24 });
  const m = UA.viz.bms.model(pLive, sim, pRun);
  const k = Math.floor(sim.trace.t.length / 2);
  close(m.at(k).valve, sim.trace.Qcool[k] / pRun.Q_cool_max * 100);
  close(m.at(k).eCool, sim.trace.T[k] - pRun.T_sp_c);
  assert.equal(m.spC, 24);
  assert.equal(m.capC, 40);
});

test('without a run the drawing still has the setpoints and no time states', () => {
  const p = UA.viz.bms.params(UA.getExamples('bms')[0].data);
  const m = UA.viz.bms.model(p, null);
  assert.equal(m.ok, false);
  assert.equal(m.at(0), null);
  assert.equal(m.spC, p.T_sp_c);
  assert.equal(m.V, p.V);
  // a failed run is treated as no run
  assert.equal(UA.viz.bms.model(p, { ok: false, errors: [] }).ok, false);
});

test('room colour: green between setpoints, warmer hues above, cooler below', () => {
  const hue = c => Number(/hsl\((\d+)/.exec(c)[1]);
  assert.equal(hue(UA.viz.bms.tempColor(21, 20, 22)), 150);
  assert.ok(hue(UA.viz.bms.tempColor(24, 20, 22)) < 150);
  assert.ok(hue(UA.viz.bms.tempColor(30, 20, 22)) === 0);
  assert.ok(hue(UA.viz.bms.tempColor(18, 20, 22)) > 150);
});

test('viz strings for BMS, qualification and home exist in Arabic and English', () => {
  for (const prefix of ['viz.bms.', 'viz.q.', 'viz.home.']) {
    const ar = UA._dictKeys('ar').filter(k => k.startsWith(prefix));
    const en = UA._dictKeys('en').filter(k => k.startsWith(prefix));
    assert.ok(ar.length > 0, prefix + ' has strings');
    assert.deepEqual(ar.filter(k => !en.includes(k)), [], prefix + ' missing in English');
    assert.deepEqual(en.filter(k => !ar.includes(k)), [], prefix + ' missing in Arabic');
  }
});
