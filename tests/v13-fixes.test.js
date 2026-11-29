'use strict';
// Regression tests for the v1.3 review fixes (docs/requirements-review.md, must-fix items).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const load = require('./load-engine.js');
const ROOT = path.join(__dirname, '..');
const src = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('module order: Home (order 0) sorts first, a missing order sorts last', () => {
  const UA = load(['js/core/ua.js']);
  const noop = () => {};
  UA.registerModule({ id: 'b', order: 10, mount: noop });
  UA.registerModule({ id: 'z', mount: noop });
  UA.registerModule({ id: 'home', order: 0, mount: noop });
  assert.equal(UA.modules.map(m => m.id).join(','), 'home,b,z');
});

function exampleA() {
  const UA = load(['js/core/ua.js', 'js/core/strings.js', 'js/calc/psychro.js', 'js/calc/loads.js', 'js/examples/coldroom.js']);
  const ex = UA.getExamples('coldroom').find(e => e.id === 'A');
  return { UA, data: JSON.parse(JSON.stringify(ex.data)) };
}

test('warm-side condensation warning fires when the outside face is below the outdoor dew point', () => {
  const { UA, data } = exampleA();
  const humid = Object.assign({}, data, { tOut: 35, rhOut: 98 });
  const r = UA.calc.loads.coldroom(humid);
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some(w => w.key === 'coldroom.warn.joint'), 'expected coldroom.warn.joint at 98 % RH outside');
});

test('warm-side condensation warning stays quiet in dry outdoor air', () => {
  const { UA, data } = exampleA();
  const dry = Object.assign({}, data, { tOut: 35, rhOut: 40 });
  const r = UA.calc.loads.coldroom(dry);
  assert.ok(!r.warnings.some(w => w.key === 'coldroom.warn.joint'));
});

test('qualification basis keys exist in what each section stores', () => {
  const q = src('js/modules/qualification.js');
  const block = q.slice(q.indexOf('var BASIS_LABELS'), q.indexOf('UA.qualBasis'));
  const sections = ['coldroom', 'hvac', 'electrical', 'bms', 'refrig'];
  for (const sec of sections) {
    const m = block.match(new RegExp(sec + ':\\s*\\[(.*)\\]', 'm'));
    assert.ok(m, 'basis row for ' + sec);
    const keys = [...m[1].matchAll(/\['(\w+)'/g)].map(x => x[1]);
    assert.ok(keys.length > 0);
    const mod = src('js/modules/' + sec + '.js');
    for (const k of keys) {
      assert.ok(new RegExp('\\b' + k + ':').test(mod), sec + ' stores ' + k);
    }
  }
});

test('cold room stores the electrical items the load schedule imports', () => {
  const c = src('js/modules/coldroom.js');
  for (const k of ['fans_kW', 'lights_kW', 'defrost_kW']) assert.ok(c.includes(k + ':'), k);
  const e = src('js/modules/electrical.js');
  for (const k of ['cv.fans_kW', 'cv.lights_kW', 'cv.defrost_kW', 'rv.P_kW']) assert.ok(e.includes(k), k);
});

test('refrigeration publishes last.refrig for other sections', () => {
  const r = src('js/modules/refrig.js');
  assert.ok(r.includes("UA.storage.set('last.refrig'"));
});

test('Arabic and English dictionaries have the same keys for every new module string', () => {
  const UA = load(['js/core/ua.js', 'js/core/strings.js', 'js/calc/psychro.js', 'js/calc/refrig.js', 'js/calc/takeoff.js']);
  // Modules need the DOM only at mount, so their string tables can be loaded here.
  const vm = require('vm');
  for (const rel of ['js/modules/refrig.js', 'js/modules/coldroom.js', 'js/modules/electrical.js', 'js/modules/bms.js', 'js/modules/qualification.js']) {
    // each module file only registers strings and a module at load time
    try { vm.runInNewContext(src(rel), { window: { UA }, console }); } catch (e) { /* DOM-only code paths */ }
  }
  const keysOf = (lang) => { UA.lang = lang; return UA._dictKeys(lang); };
  const ar = Object.fromEntries(keysOf('ar').map(k => [k, 1])), en = Object.fromEntries(keysOf('en').map(k => [k, 1]));
  const missingEn = Object.keys(ar).filter(k => !(k in en));
  const missingAr = Object.keys(en).filter(k => !(k in ar));
  assert.deepEqual(missingEn, [], 'keys missing in English');
  assert.deepEqual(missingAr, [], 'keys missing in Arabic');
});

test('QA D16: results have no thousands separator and units read the same everywhere', () => {
  const UA = load(['js/core/ua.js']);
  assert.equal(UA.fmt(5964.2, 1), '5964.2');
  assert.equal(UA.num(UA.fmt(12345.6, 1)), 12345.6);
  assert.equal(UA.unit('m3/h'), 'm³/h');
  assert.equal(UA.unit('W/m2K'), 'W/m²K');
  assert.equal(UA.unit('degC'), '°C');
  assert.equal(UA.unit('kg/m3'), 'kg/m³');
});

test('QA D11: BMS says "must be a valid number" for text input, and explains a diverging dt', () => {
  const UA = load();
  const ex = { V: 50, C_th: 60, UA: 0.6, T_out: 32, Q_gain: 6, T_init: 28, T_sp_c: 22, T_sp_h: 20, band_T: 0.5, t_alarm: 300,
    Kp_c: 3, Ki_c: 0.02, Q_cool_max: 10, Kp_h: 3, Ki_h: 0.02, Q_heat_max: 5, RH_init: 50, RH_sp: 50, band_RH: 5, RH_out: 40,
    Vdot_vent: 0, P: 101325, Kd: 0.0005, mdot_dehum_max: 0.002, mdot_hum_max: 0.002, dt: 1, duration: 3 * 3600 };
  const r = UA.calc.bms.simulate(Object.assign({}, ex, { V: NaN }));
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(e => e.key === 'bms.err.num' && e.vars.sym === 'V'));
  const d = UA.calc.bms.simulate(Object.assign({}, ex, { dt: 1000 }));
  assert.equal(d.ok, false);
  assert.equal(d.errors[0].key, 'bms.err.dtUnstable');
  assert.equal(d.errors[0].vars.limit, '33.3');
});

test('QA D09: refrigeration rejects coverage below 100 % and a target minimum above its maximum', () => {
  const UA = load();
  const R = UA.calc.refrig;
  const cat = R.parseCatalog('brand,model,type,refrigerant,voltage,Q_kW,P_kW,A,Vb_m3h\nS,M1,Scroll,R404A,400V,9,3,6,14').rows;
  assert.equal(R.select(cat, { Q0: 8, maxCover: -0.05 }).errors[0].key, 'refrig.err.maxCover');
  const a = R.audit({ T0: -10, Tk: 40, Ts: -2, Tl: 36, shMin: 20, shMax: 15 });
  assert.equal(a.ok, false);
  assert.equal(a.errors[0].key, 'refrig.err.range');
});

test('QA D18: a room warmer than outside is flagged, and a colder product does not also claim "no product"', () => {
  const UA = load(['js/core/ua.js', 'js/core/strings.js', 'js/calc/psychro.js', 'js/calc/loads.js', 'js/examples/coldroom.js']);
  const d = JSON.parse(JSON.stringify(UA.getExamples('coldroom').find(e => e.id === 'A').data));
  const r = UA.calc.loads.coldroom(Object.assign({}, d, { tRoom: 30 }));
  assert.ok(r.warnings.some(w => w.key === 'coldroom.warn.roomWarmer'));
  assert.ok(!(r.warnings.some(w => w.key === 'coldroom.warn.productColder') && r.warnings.some(w => w.key === 'coldroom.warn.noProduct')));
});

test('QA N5: imported electrical rows carry a language-independent source tag', () => {
  const e = src('js/modules/electrical.js');
  for (const k of ['comp', 'fans', 'lights', 'defrost']) assert.ok(e.includes("src: 'link:" + k + "'"), k);
  assert.ok(e.includes('have[x.src]'));
  assert.ok(/src: r\.src \|\| null/.test(e), 'src is saved with the form');
});
