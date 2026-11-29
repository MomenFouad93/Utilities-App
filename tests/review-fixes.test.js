'use strict';
// Regression tests for the Phase 2 consultant defects (docs/consultant-review.md, Phase 2).
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')();

test('UA.num rejects thousands-style input instead of reading it as a small number (defect 1)', () => {
  assert.ok(Number.isNaN(UA.num('1,000')));
  assert.ok(Number.isNaN(UA.num('12,345.6')));
  assert.ok(Number.isNaN(UA.num('-1,000')));
  assert.equal(UA.num('1,5'), 1.5);   // decimal comma still works
  assert.equal(UA.num('1000'), 1000);
  assert.equal(UA.num('0.25'), 0.25);
});

test('cold room warns when the door or floor U-value is a placeholder (defect 2)', () => {
  const loads = UA.calc.loads;
  const input = {
    roomLength: 10, roomWidth: 10, roomHeight: 3, panelThicknessMm: 100, coreK: 0.023,
    hIn: 8.7, hOut: 23, doorWidth: 1.2, doorHeight: 2.1, uFloor: 0.2219,
    tOut: 25, tRoof: 25, tGround: 20, tRoom: -20, rhOut: 50, rhRoom: 85, nDay: 2,
    mDay: 1000, tIn: 5, tFp: -1.0, cpAbove: 3.6, cpBelow: 1.8, latentHeat: 250, tHours: 24,
    nFan: 2, pFan: 0.75, dutyFan: 1, pLight: 5, nPeople: 2, qPeople: 0.3, tPeopleH: 2,
    eDefrost: 0, tDefrostH: 0, sf: 0.10, tRun: 16
  };
  const res = loads.coldroom(input);
  assert.equal(res.ok, true);
  assert.ok(res.warnings.some(w => w.key === 'coldroom.warn.uPlaceholder'), 'placeholder warning present');
});

test('UI text no longer claims every value shows its basis (defect 3)', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(__dirname + '/../js/modules/home.js', 'utf8');
  assert.ok(!/each one shows its basis/.test(src), 'old overclaim removed');
});
