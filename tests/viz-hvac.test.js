'use strict';
// The HVAC drawings read the same numbers as the result tables (SPEC 9).
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-engine.js');
const UA = load(['js/core/ua.js', 'js/core/strings.js', 'js/calc/psychro.js', 'js/calc/loads.js', 'js/examples/hvac.js', 'js/viz/kit.js', 'js/viz/hvac.js']);
const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const numbers = d => { const o = {}; Object.keys(d).forEach(k => { o[k] = d[k] === null || d[k] === '' ? null : UA.num(d[k]); }); return o; };

test('every HVAC example: cards, bars, AHU and cleanroom numbers equal the engine result', () => {
  const ex = UA.getExamples('hvac');
  assert.ok(ex.some(e => e.tab === 'block') && ex.some(e => e.tab === 'clean'));
  ex.forEach(e => {
    const d = numbers(e.data);
    if (e.tab === 'block') {
      const res = UA.calc.loads.hvac(d);
      assert.ok(res.ok, e.id);
      const m = UA.viz.hvac.model(d, res, null, null);
      assert.equal(m.ok, true);
      close(m.Qtotal, res.Qtotal); close(m.Qt, res.Qt); close(m.Qs, res.Qs); close(m.Ql, res.Ql);
      close(m.shr, res.shr); close(m.Vsup, res.Vsup); close(m.ach, res.ach); close(m.Qroom, res.Qroom); close(m.Qcoil, res.Qcoil_s);
      close(m.TR, res.Qtotal / 3.51685);
      close(m.kwm2, res.Qtotal / d.floorArea);
      // bars: sensible parts sum to Qs, latent parts to Ql, all parts to Qt, shares to 1
      close(m.parts.reduce((a, p) => a + p.s, 0), res.Qs, 1e-9);
      close(m.parts.reduce((a, p) => a + p.l, 0), res.Ql, 1e-9);
      close(m.parts.reduce((a, p) => a + p.total, 0), res.Qt, 1e-9);
      close(m.parts.reduce((a, p) => a + p.share, 0), 1, 1e-9);
      const by = k => m.parts.find(p => p.key === k);
      close(by('oa').s, res.qOaS); close(by('oa').l, res.qOaL); close(by('people').l, res.qPeL);
      close(by('wall').total, res.qWall); close(by('roof').total, res.qRoof); close(by('glaze').total, res.qGlaze);
      close(by('solar').total, res.qSolar); close(by('light').total, res.qLight); close(by('equip').total, res.qEq);
      m.parts.forEach(p => { assert.ok(p.wS >= 0 && p.wS <= 1); assert.ok(p.wL >= 0 && p.wL <= 1); });
      // AHU tags: inputs and engine numbers as they are
      close(m.ahu.Vsup, res.Vsup); close(m.ahu.Voa, d.oaFlow); close(m.ahu.Ts, d.tIn - d.dTs);
      assert.equal(m.ahu.heating, false);
      // derived (≈) values: mixing between outdoor and room states, return = supply − outdoor
      const dd = m.ahu.derived;
      close(dd.Vra, res.Vsup - d.oaFlow);
      assert.ok(dd.Tmix > d.tIn && dd.Tmix < d.tOut);
      close(UA.calc.psychro.enthalpy(dd.Tmix, dd.Wmix), dd.hMix, 1e-9);
      close(dd.condKgH, res.Ql * 3600 / 2454);
    } else {
      const cIn = { roomVolume: d.cleanVolume, supplyFlow: d.supplyFlow };
      const cRes = UA.calc.loads.cleanroom(cIn);
      assert.ok(cRes.ok, e.id);
      const m = UA.viz.hvac.model({}, null, cIn, cRes);
      assert.equal(m.ok, false); assert.equal(m.cOk, true);
      close(m.clean.ach, cRes.ach); close(m.clean.trecMin, cRes.trecMin); close(m.clean.trecH, cRes.trecH);
      close(m.clean.V, d.cleanVolume); close(m.clean.Vsup, d.supplyFlow);
      close(m.clean.decay(cRes.trecMin), 0.01, 1e-12);      // the recovery curve reaches 1 % at t_rec
      close(m.clean.decay(0), 1);
    }
  });
});

test('heating case, oaFlow above supply and missing results do not break the model', () => {
  const d = numbers(UA.getExamples('hvac').find(e => e.tab === 'block').data);
  const h = Object.assign({}, d, { tOut: 5, rhOut: 60 });
  const res = UA.calc.loads.hvac(h);
  const m = UA.viz.hvac.model(h, res, null, null);
  assert.equal(m.ahu.heating, true);
  assert.ok(m.parts.find(p => p.key === 'wall').total < 0);
  m.parts.forEach(p => { assert.ok(Number.isFinite(p.share)); assert.ok(p.wS >= 0 && p.wS <= 1); });
  const big = Object.assign({}, d, { oaFlow: 5 });
  const mb = UA.viz.hvac.model(big, UA.calc.loads.hvac(big), null, null);
  assert.equal(mb.ahu.derived.Vra, undefined); assert.equal(mb.ahu.derived.Tmix, undefined);
  const m0 = UA.viz.hvac.model({}, null, {}, null);
  assert.equal(m0.ok, false); assert.equal(m0.cOk, false); assert.equal(m0.parts, undefined);
});
