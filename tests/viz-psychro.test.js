'use strict';
// The psychrometric chart is drawn from the same engine functions as the result table (SPEC 9).
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-engine.js');
const UA = load(['js/core/ua.js', 'js/core/strings.js', 'js/calc/psychro.js', 'js/examples/psychro.js', 'js/viz/kit.js', 'js/viz/psychro.js']);
const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const psy = UA.calc.psychro;

function at(curve, T) { const p = curve.find(q => Math.abs(q[0] - T) < 1e-9); assert.ok(p, 'sample at ' + T); return p[1]; }
function noNaN(m) {
  const all = [m.sat, ...m.rh.map(c => c.pts), ...m.hLines.map(l => l.pts), ...m.vLines.map(l => l.pts), m.zone.pts];
  all.forEach(pts => pts.forEach(p => { assert.ok(Number.isFinite(m.X(p[0])), 'x'); assert.ok(Number.isFinite(m.Y(p[1])), 'y'); }));
}

test('every psychro example: chart point and cards equal the engine result', () => {
  const ex = UA.getExamples('psychro');
  assert.ok(ex.length >= 1);
  ex.forEach(e => {
    const input = { dryBulb: UA.num(e.data.dryBulb), rh: UA.num(e.data.rh), pressure: UA.num(e.data.pressure) };
    const res = psy.state(input.dryBulb, input.rh, input.pressure);
    assert.ok(res.ok, e.id);
    ['chart', 'zoom'].forEach(view => {
      const m = UA.viz.psychro.model(input, res, { w: 640, h: 440, view });
      assert.equal(m.ok, true); assert.equal(m.inside, true);
      close(m.pt.Wg, res.value.W * 1000); close(m.pt.h, res.value.h); close(m.pt.Tdp, res.value.Tdp); close(m.pt.rho, res.value.rho);
      close(m.pt.v, (1 + res.value.W) / res.value.rho);
      // plotted coordinates come from the engine values
      close(m.screen.x, m.X(input.dryBulb)); close(m.screen.y, m.Y(res.value.W * 1000));
      close(m.dew.x, m.X(res.value.Tdp));
      // the saturation curve at the dew point has the point's W (dew line ends on the curve)
      close(psy.wFromRH(m.pt.Tdp, 100, input.pressure) * 1000, m.pt.Wg, 1e-5);
      // the enthalpy line through the point carries the point's enthalpy everywhere
      m.hThrough.forEach(p => close(psy.enthalpy(p[0], p[1] / 1000), res.value.h, 1e-9));
      noNaN(m);
    });
  });
});

test('RH and saturation curves are engine values at the entered pressure (101325 and 90000 Pa)', () => {
  [101325, 90000].forEach(P => {
    const res = psy.state(25, 50, P);
    const m = UA.viz.psychro.model({ dryBulb: 25, rh: 50, pressure: P }, res, { w: 640, h: 440 });
    assert.equal(m.P, P); assert.equal(m.pFallback, false);
    const rh50 = m.rh.find(c => c.rh === 50).pts;
    close(at(rh50, 25), psy.wFromRH(25, 50, P) * 1000, 1e-12);
    close(at(rh50, 25), res.value.W * 1000, 1e-12);       // W at 25 °C / 50 % equals the engine value
    close(at(m.sat, 20), psy.wFromRH(20, 100, P) * 1000, 1e-12);
    close(m.screen.y, m.Y(psy.wFromRH(25, 50, P) * 1000));
    // constant-enthalpy and specific-volume lines satisfy the engine functions
    m.hLines.forEach(l => l.pts.forEach(p => close(psy.enthalpy(p[0], p[1] / 1000), l.h, 1e-9)));
    m.vLines.forEach(l => l.pts.forEach(p => close((1 + p[1] / 1000) / psy.density(p[0], p[1] / 1000, P), l.v, 1e-6)));
    assert.ok(m.vLines.length > 0 && m.hLines.length > 0);
  });
  // lower pressure holds more water at the same T and RH
  const a = UA.viz.psychro.model({ dryBulb: 25, rh: 50, pressure: 101325 }, null).rh.find(c => c.rh === 50).pts;
  const b = UA.viz.psychro.model({ dryBulb: 25, rh: 50, pressure: 90000 }, null).rh.find(c => c.rh === 50).pts;
  assert.ok(at(b, 25) > at(a, 25));
});

test('degenerate inputs: no result, NaN, pressure out of range, frost and near-boiling do not throw or give NaN', () => {
  const m0 = UA.viz.psychro.model({ dryBulb: NaN, rh: NaN, pressure: 1 }, null);
  assert.equal(m0.ok, false); assert.equal(m0.pFallback, true); assert.equal(m0.P, 101325); noNaN(m0);
  const m1 = UA.viz.psychro.model({}, null, { w: 340, h: 323 }); noNaN(m1); assert.equal(m1.vLines.length, 0);
  const rf = psy.state(-5, 80, 101325);
  const mf = UA.viz.psychro.model({ dryBulb: -5, rh: 80, pressure: 101325 }, rf);
  assert.equal(mf.pt.basis, 'frost'); assert.equal(mf.inside, true); noNaN(mf);
  const r0 = psy.state(20, 0, 101325);
  const mz = UA.viz.psychro.model({ dryBulb: 20, rh: 0, pressure: 101325 }, r0);
  assert.equal(mz.dew, undefined); noNaN(mz);
  const rb = psy.state(99, 100, 60000);                    // vapour pressure above total pressure: engine W < 0
  const mb = UA.viz.psychro.model({ dryBulb: 99, rh: 100, pressure: 60000 }, rb);
  assert.equal(mb.inside, false); noNaN(mb);
});
