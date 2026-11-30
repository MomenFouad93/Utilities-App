'use strict';
// Refrigerant saturation data (js/calc/refdata.js) checked against a SECOND, independent published source per
// refrigerant (never the table the data was copied from). Sources: docs/refdata-sources.md. Accessed 2026-11-30.
//
// Tolerance policy (set after a first comparison run showed how far published tables differ; stated in the doc):
//   pure fluids (NIST data)  : 1.0 % of absolute pressure
//   blends                   : 1.5 % (publishers use different mixture models; tables differ most at the ends of
//                              the range, up to 1.2 % for R404A at −40 °C and 1.5 % for R507A at 60 °C)
//   plus half of the last printed digit of the second source (e.g. 0.005 bar for "1.57").
// R407C: the DuPont Suva 407C table differs from Arkema by 1.1–1.9 %; the A-Gas chart agrees with Arkema within
// 0.8 % and is the test source here. DuPont is recorded as the outlier in docs/refdata-sources.md.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-engine.js');
const UA = load(['js/core/ua.js', 'js/calc/refdata.js']);
const R = UA.calc.refdata;
const PSI = 0.0689475729, ATM = 1.01325;
const F = f => (f - 32) / 1.8;
const psig = p => p * PSI + ATM, psia = p => p * PSI, kPa = p => p / 100;

function halfDigit(printed) {
  const s = String(printed), i = s.indexOf('.');
  return 0.5 * Math.pow(10, -(i < 0 ? 0 : s.length - i - 1));
}
// rows: [tC, printedValue, toBarAbs, kind]; printed is the number as written in the source
function check(ref, rel, rows) {
  assert.ok(rows.length >= 3, ref + ': at least 3 second-source points');
  rows.forEach(([t, printed, conv, kind]) => {
    const want = conv(Number(printed)), got = R.sat(ref, t, kind);
    assert.ok(got !== null, `${ref} ${kind} at ${t.toFixed(2)} °C is inside the table`);
    const tol = rel * want + conv(Number(printed) + halfDigit(printed)) - want;
    assert.ok(Math.abs(got - want) <= tol, `${ref} ${kind || ''} at ${t.toFixed(2)} °C: table ${got.toFixed(4)} bar, second source ${want.toFixed(4)} bar (tol ${tol.toFixed(4)})`);
  });
}

test('R134a vs Chemours Freon 134a SI thermodynamic properties (kPa abs)', () => {
  check('R134a', 0.01, [[-40, '51.14', kPa], [-20, '132.67', kPa], [0, '292.93', kPa], [20, '572.25', kPa], [40, '1017.61', kPa], [60, '1682.76', kPa]]);
});
test('R290 vs Gas Servei R-290 technical data sheet (bar abs)', () => {
  check('R290', 0.01, [[-40, '1.11', x => x], [-20, '2.44', x => x], [0, '4.75', x => x], [20, '8.37', x => x], [30, '10.79', x => x], [40, '13.70', x => x], [50, '17.13', x => x]]);
});
test('R600a vs Gas Servei R-600a ficha técnica (bar abs)', () => {
  check('R600a', 0.01, [[-10, '1.08', x => x], [0, '1.57', x => x], [10, '2.21', x => x], [20, '3.02', x => x], [30, '4.05', x => x], [40, '5.31', x => x], [50, '6.85', x => x]]);
});
test('R717 vs The Engineering ToolBox, Ammonia - NH3 - Thermodynamic Properties (bar)', () => {
  check('R717', 0.01, [[-40, '0.7177', x => x], [-20, '1.902', x => x], [0, '4.295', x => x], [20, '8.570', x => x], [40, '15.54', x => x], [50, '20.33', x => x]]);
});
test('R744 vs Carrier Transicold R-744 Temperature-Pressure Chart (bar g)', () => {
  check('R744', 0.01, [[-40, '9.05', x => x + ATM], [-20, '18.70', x => x + ATM], [0, '33.85', x => x + ATM], [10, '44.02', x => x + ATM], [20, '56.29', x => x + ATM], [30, '71.14', x => x + ATM]]);
});
test('R404A vs Arkema Forane 404A pressure-temperature chart (psig, liquid = bubble, vapor = dew)', () => {
  const rows = [[-40, '4.9', '4.3'], [-4, '29.8', '28.8'], [32, '73.8', '72.4'], [50, '105.3', '103.6'], [68, '144.4', '142.6'], [104, '250.6', '248.5']];
  check('R404A', 0.015, rows.map(r => [F(r[0]), r[1], psig, 'bubble']).concat(rows.map(r => [F(r[0]), r[2], psig, 'dew'])));
});
test('R407C vs A-Gas R407C Technical Information, pressure-temp chart (psig, liquid = bubble, vapor = dew)', () => {
  // the chart lists °C converted from whole °F (5 °F = −15 °C); the °F values are used for the exact temperature
  const rows = [[5, '34.7', '23.6'], [15, '45.6', '32.8'], [30, '65.2', '49.6'], [50, '98.3', '78.7'], [70, '141', '117'], [105, '243', '211'], [125, '321', '286'], [140, '389', '353']];
  check('R407C', 0.015, rows.map(r => [F(r[0]), r[1], psig, 'bubble']).concat(rows.map(r => [F(r[0]), r[2], psig, 'dew'])));
});
test('R410A vs Arkema Forane 410A thermodynamic properties SI (kPa, liquid / vapor)', () => {
  const rows = [[-40, '175.5', '174.9'], [-20, '400.7', '399.3'], [0, '800.7', '798.1'], [20, '1447.6', '1443.0'], [40, '2425.6', '2418.7'], [50, '3070.6', '3062.8']];
  check('R410A', 0.015, rows.map(r => [r[0], r[1], kPa, 'bubble']).concat(rows.map(r => [r[0], r[2], kPa, 'dew'])));
});
test('R507A vs A-Gas R507 Technical Information, pressure-temp chart (psig)', () => {
  check('R507A', 0.015, [[-40, '5.5'], [-20, '17.8'], [0, '35.2'], [20, '58.8'], [50, '109'], [70, '154'], [100, '244'], [140, '419']].map(r => [F(r[0]), r[1], psig, 'dew']));
});
test('R448A dew vs Arkema Forane 448A technical data sheet, vapor pressure (psia)', () => {
  check('R448A', 0.015, [[50, '103.7'], [70, '145.0'], [105, '246.0'], [115, '282.8'], [130, '346.0']].map(r => [F(r[0]), r[1], psia, 'dew']));
});
test('R448A bubble and dew vs Hudson Technologies R-448A pressure temperature chart (psig, liquid / vapor)', () => {
  // only the rows the text extraction read in a clean order (−20, 0, 20 °F); the higher rows were not used
  const rows = [[-20, '17.0', '9.8'], [0, '34.2', '24.3'], [20, '57.8', '44.6']];
  check('R448A', 0.015, rows.map(r => [F(r[0]), r[1], psig, 'bubble']).concat(rows.map(r => [F(r[0]), r[2], psig, 'dew'])));
});
test('R449A vs Hudson Technologies R-449A pressure temperature chart (psig, liquid / vapor)', () => {
  const rows = [[-40, '4.8', '0.0'], [-20, '16.7', '9.8'], [0, '33.8', '24.1'], [20, '57.1', '44.3']];
  check('R449A', 0.015, rows.map(r => [F(r[0]), r[1], psig, 'bubble']).concat(rows.map(r => [F(r[0]), r[2], psig, 'dew'])));
});

test('every stored curve: pressure rises with temperature and ln P is smooth in 1/T (catches typing errors)', () => {
  const x = t => 1 / (t + 273.15);
  R.list.forEach(ref => ['bubble', 'dew'].forEach(kind => {
    const c = R.curve(ref, kind);
    assert.ok(c.length >= 8, ref + ' has a table');
    for (let i = 1; i < c.length; i++) assert.ok(c[i][0] > c[i - 1][0] && c[i][1] > c[i - 1][1], `${ref} ${kind} rises at row ${i}`);
    for (let i = 1; i < c.length - 1; i++) {
      const a = c[i - 1], b = c[i + 1];
      const pred = Math.exp(Math.log(a[1]) + (x(c[i][0]) - x(a[0])) / (x(b[0]) - x(a[0])) * (Math.log(b[1]) - Math.log(a[1])));
      assert.ok(Math.abs(pred / c[i][1] - 1) < 0.007, `${ref} ${kind} row ${i} (${c[i][0]} °C) is off the smooth curve by ${((pred / c[i][1] - 1) * 100).toFixed(2)} %`);
    }
  }));
});

test('blends: dew pressure is not above bubble pressure; pure fluids have one curve', () => {
  R.list.forEach(ref => {
    const info = R.info(ref);
    [-30, -10, 0, 20, 40].forEach(t => {
      const b = R.sat(ref, t, 'bubble'), d = R.sat(ref, t, 'dew');
      if (b === null || d === null) return;
      if (info.glide) assert.ok(d <= b + 1e-12, `${ref} dew ≤ bubble at ${t} °C`);
      else assert.equal(b, d);
    });
  });
});

test('interpolation, inverse, range and gauge', () => {
  assert.equal(R.sat('R134a', 0), 2.928);                       // a table row is returned as printed
  const p = R.sat('R404A', -12.3, 'dew');
  assert.ok(Math.abs(R.tsat('R404A', p, 'dew') + 12.3) < 1e-9);  // tsat inverts sat
  assert.equal(R.sat('R744', 40), null);                         // above the critical point: no saturation
  assert.equal(R.sat('R134a', -60), null);                       // outside the table: null, no extrapolation
  assert.equal(R.sat('R1234yf', 0), null);                       // left out: no data
  assert.equal(R.sat('RXYZ', 0), null);
  assert.ok(Math.abs(R.gauge(R.sat('R134a', 0)) - (2.928 - 1.01325)) < 1e-12);
  assert.equal(R.find('r-404a'), 'R404A'); assert.equal(R.find(' 134A '), 'R134a'); assert.equal(R.find('R507'), 'R507A');
  assert.equal(R.find(''), null); assert.equal(R.find('R22'), null);
  assert.equal(JSON.stringify(R.leftOut), '["R1234yf"]');
});
