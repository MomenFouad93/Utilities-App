'use strict';
// Psychrometric checks: SPEC section 1 reference points and invariants. Owner: calc-thermal.
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')();
const psy = UA.calc.psychro;

const within = (actual, expected, relTol) => Math.abs(actual - expected) <= Math.abs(expected) * relTol;

test('p_ws reference points (SPEC 1, ASHRAE tables, 0.5 %)', () => {
  assert.ok(within(psy.pws(0), 611.2, 0.005), `pws(0)=${psy.pws(0)}`);
  assert.ok(within(psy.pws(20), 2339, 0.005), `pws(20)=${psy.pws(20)}`);
  assert.ok(within(psy.pws(-20), 103.3, 0.005), `pws(-20)=${psy.pws(-20)}`);
});

test('p_ws is increasing with temperature across 0 degC', () => {
  let prev = psy.pws(-60);
  for (let t = -59; t <= 60; t++) {
    const cur = psy.pws(t);
    assert.ok(cur > prev, `pws not increasing at ${t} degC`);
    prev = cur;
  }
});

test('humidity ratio at 20 degC, 50 % RH (SPEC 1 check, 0.5 %)', () => {
  const W = psy.wFromRH(20, 50);
  assert.ok(within(W, 0.00726, 0.005), `W=${W}`);
});

test('density at 20 degC, 50 % RH (SPEC 1 check, 0.5 %)', () => {
  const W = psy.wFromRH(20, 50);
  assert.ok(within(psy.density(20, W), 1.20, 0.005));
});

test('enthalpy equals the SPEC formula h = 1.006 T + W (2501 + 1.86 T)', () => {
  const W = psy.wFromRH(20, 50);
  const expected = 1.006 * 20 + W * (2501 + 1.86 * 20);
  assert.ok(Math.abs(psy.enthalpy(20, W) - expected) < 1e-9);
});

// SPEC v1.1: h = 38.5 kJ/kg at 20 degC / 50 % RH (the v1.0 value 42.9 was wrong).
test('SPEC v1.1 check: h ~= 38.5 kJ/kg at 20 degC / 50 % RH (0.5 %)', () => {
  const W = psy.wFromRH(20, 50);
  assert.ok(within(psy.enthalpy(20, W), 38.5, 0.005), `h=${psy.enthalpy(20, W)}`);
});

test('dew point basis: "dew" above 0 degC, "frost" below (state output)', () => {
  assert.equal(psy.state(20, 50).value.basis, 'dew');
  assert.equal(psy.state(-20, 85).value.basis, 'frost');
});

test('RH basis: over water above 0 degC, over ice below (state output)', () => {
  assert.equal(psy.state(20, 50).value.rhBasis, 'water');
  assert.equal(psy.state(-20, 85).value.rhBasis, 'ice');
});

test('default pressure is 101325 Pa when omitted', () => {
  assert.equal(psy.wFromRH(20, 50), psy.wFromRH(20, 50, 101325));
  const W = psy.wFromRH(20, 50);
  assert.equal(psy.rhFromW(20, W), psy.rhFromW(20, W, 101325));
  assert.equal(psy.dewPoint(20, W), psy.dewPoint(20, W, 101325));
  assert.equal(psy.density(20, W), psy.density(20, W, 101325));
});

test('rhFromW inverts wFromRH', () => {
  for (const rh of [10, 35, 50, 85, 100]) {
    const back = psy.rhFromW(20, psy.wFromRH(20, rh));
    assert.ok(Math.abs(back - rh) < 1e-9, `RH ${rh} came back as ${back}`);
  }
});

test('dew point solves p_ws(Tdp) = p_w', () => {
  const W = psy.wFromRH(20, 50);
  const Td = psy.dewPoint(20, W);
  const pw = W * 101325 / (0.621945 + W);
  assert.ok(Td < 20 && Td > 0, `Td=${Td}`);
  assert.ok(Math.abs(psy.pws(Td) - pw) / pw < 1e-6);
});

test('dew point at 100 % RH equals the dry-bulb temperature', () => {
  const Td = psy.dewPoint(20, psy.wFromRH(20, 100));
  assert.ok(Math.abs(Td - 20) < 1e-4, `Td=${Td}`);
});

test('dew point below 0 degC is found for sub-zero cold room air', () => {
  const Td = psy.dewPoint(-20, psy.wFromRH(-20, 85));
  assert.ok(Number.isFinite(Td) && Td < -20, `Td=${Td}`);
});

test('dew point is NaN for zero humidity ratio', () => {
  assert.ok(Number.isNaN(psy.dewPoint(20, 0)));
});

test('state() returns value, steps and warnings for a valid point', () => {
  const r = psy.state(20, 50);
  assert.equal(r.ok, true);
  for (const k of ['W', 'Tdp', 'h', 'rho', 'pws']) {
    assert.ok(typeof r.value[k] === 'number', `value.${k} missing`);
  }
  assert.ok(within(r.value.W, 0.00726, 0.005));
  assert.equal(r.steps.length, 6);
  assert.ok(Array.isArray(r.warnings));
});

test('state() rejects out-of-range and non-numeric input with errors', () => {
  const bad = psy.state(200, 50);
  assert.equal(bad.ok, false);
  assert.ok(Array.isArray(bad.errors) && bad.errors[0].key === 'psychro.err.range');
  const nan = psy.state(NaN, 50);
  assert.equal(nan.ok, false);
  assert.equal(nan.errors[0].key, 'psychro.err.number');
  const rh = psy.state(20, 120);
  assert.equal(rh.ok, false);
});

test('state() at 0 % RH warns that no dew point exists', () => {
  const r = psy.state(20, 0);
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some((w) => w.key === 'psychro.warn.noDewPoint'));
});
