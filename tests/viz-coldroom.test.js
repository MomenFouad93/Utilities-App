'use strict';
// The cold room drawing reads the same numbers as the result tables (SPEC 9.1).
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-engine.js');
const UA = load(['js/core/ua.js', 'js/core/strings.js', 'js/calc/psychro.js', 'js/calc/loads.js', 'js/examples/coldroom.js', 'js/viz/kit.js', 'js/viz/coldroom.js']);
const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);

test('every cold room example: cards and load bars match the engine result', () => {
  const ex = UA.getExamples('coldroom');
  assert.ok(ex.length >= 1);
  ex.forEach(e => {
    const input = {};
    Object.keys(e.data).forEach(k => { input[k] = e.data[k] === null || e.data[k] === '' ? null : UA.num(e.data[k]); });
    const res = UA.calc.loads.coldroom(input);
    assert.ok(res.ok, e.id);
    const m = UA.viz.coldroom.model(input, res);
    assert.equal(m.ok, true);
    close(m.Q0, res.Q0);
    close(m.volume, input.roomLength * input.roomWidth * input.roomHeight);
    const sum = m.bars.reduce((a, b) => a + b.value, 0);
    close(sum, res.qSub, 1e-6);
    close(m.bars.reduce((a, b) => a + b.share, 0), 1, 1e-9);
    close(m.bars[0].value, res.qWall + res.qCeil + res.qFloor + res.qDoor, 1e-9);
  });
});

test('without a valid result the drawing still has the room geometry; without sizes it has none', () => {
  const m = UA.viz.coldroom.model({ roomLength: 4, roomWidth: 3, roomHeight: 2.5, panelThicknessMm: 120 }, null);
  assert.equal(m.geo, true); assert.equal(m.ok, false); close(m.volume, 30); assert.equal(m.tMm, 120);
  assert.equal(UA.viz.coldroom.model({ roomLength: NaN, roomWidth: 3, roomHeight: 2.5 }, null).geo, false);
});
