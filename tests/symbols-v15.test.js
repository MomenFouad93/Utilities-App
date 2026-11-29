// Tests for the v15 utilities symbol library (js/cad/symbols.js). Run: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert');

const UA = require('./load-engine.js')(['js/core/ua.js', 'js/cad/symbols.js']);
const S = UA.cad.symbols;
const fin = (n) => typeof n === 'number' && Number.isFinite(n);

const PIPING = ['gate_valve', 'globe_valve', 'check_valve', 'ball_valve', 'butterfly_valve', 'prv',
  'solenoid_valve', 'y_strainer', 'pressure_gauge', 'thermometer', 'flow_meter', 'level_transmitter', 'sight_glass'];
const EQUIPMENT = ['chiller', 'boiler', 'air_dryer', 'air_receiver', 'plate_hx', 'filter', 'pw_skid',
  'generator', 'ups', 'mcc', 'fire_extinguisher', 'fire_hose_cabinet', 'exhaust_fan', 'water_heater'];
const ORIGINAL = ['coldroom', 'ahu', 'fcu', 'pump', 'tank', 'drain', 'transformer', 'panel', 'cooling_tower',
  'compressor', 'evaporator', 'door', 'window', 'tree', 'shrub', 'lawn', 'paving', 'road'];

function checkPrims(id, prims) {
  assert.ok(Array.isArray(prims) && prims.length > 0, id + ': non-empty geometry');
  prims.forEach((p, i) => {
    const at = id + ' prim ' + i + ' (' + p.k + ')';
    if (p.k === 'poly') {
      assert.ok(Array.isArray(p.pts) && p.pts.length >= 2, at + ': points');
      p.pts.forEach(q => assert.ok(fin(q[0]) && fin(q[1]), at + ': finite point ' + q));
      if (p.mw !== undefined) assert.ok(fin(p.mw), at + ': mw');
    } else if (p.k === 'circle') {
      assert.ok(fin(p.cx) && fin(p.cy) && fin(p.r) && p.r > 0, at + ': finite circle');
    } else if (p.k === 'text') {
      assert.ok(fin(p.x) && fin(p.y) && fin(p.h), at + ': finite text');
      assert.ok(p.h >= 2 && p.h <= 3, at + ': paper text height 2..3 mm');
      assert.ok(typeof p.text === 'string' && p.text.length > 0, at + ': text');
    } else {
      assert.fail(at + ': unknown primitive kind');
    }
    if (p.dash) assert.ok(fin(p.dash[0]) && fin(p.dash[1]), at + ': dash');
  });
}

test('symbol ids are unique and get(id) returns each entry', () => {
  const ids = S.list.map(e => e.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'duplicate ids: ' + ids.join(','));
  S.list.forEach(e => assert.strictEqual(S.get(e.id), e, e.id));
  assert.strictEqual(S.get('no_such_symbol'), null);
});

test('every symbol has bilingual names and a positive footprint', () => {
  S.list.forEach(e => {
    assert.ok(typeof e.name.ar === 'string' && e.name.ar.trim(), e.id + ' ar name');
    assert.ok(typeof e.name.en === 'string' && e.name.en.trim(), e.id + ' en name');
    assert.ok(e.width > 0 && e.depth > 0, e.id + ' footprint');
  });
});

test('every symbol: default geometry is non-empty and all numbers are finite', () => {
  S.list.forEach(e => checkPrims(e.id, e.geometry(e.defaultProps)));
});

test('every symbol: toSvg returns a string without NaN', () => {
  S.list.forEach(e => {
    const svg = e.toSvg(e.defaultProps);
    assert.strictEqual(typeof svg, 'string', e.id);
    assert.ok(svg.length > 0, e.id + ' svg non-empty');
    assert.ok(svg.indexOf('NaN') < 0, e.id + ' svg has NaN');
    assert.ok(svg.indexOf('undefined') < 0, e.id + ' svg has undefined');
  });
});

test('every symbol: changing each numeric param changes the geometry', () => {
  S.list.forEach(e => {
    const base = JSON.stringify(e.geometry(e.defaultProps));
    e.params.forEach(prm => {
      const v = e.defaultProps[prm.key];
      if (typeof v !== 'number') return;
      const props = Object.assign({}, e.defaultProps, { [prm.key]: v * 1.5 });
      const g = e.geometry(props);
      checkPrims(e.id + '.' + prm.key, g);
      assert.ok(JSON.stringify(g) !== base, e.id + ': param ' + prm.key + ' does not change geometry');
    });
  });
});

test('every declared param has a numeric default and bilingual label', () => {
  S.list.forEach(e => e.params.forEach(prm => {
    assert.strictEqual(typeof e.defaultProps[prm.key], 'number', e.id + '.' + prm.key + ' default');
    assert.ok(prm.en && prm.ar, e.id + '.' + prm.key + ' labels');
  }));
});

test('v15 piping symbols exist on the services layer', () => {
  PIPING.forEach(id => {
    const e = S.get(id);
    assert.ok(e, id + ' exists');
    assert.strictEqual(e.category, 'piping', id + ' category');
    assert.strictEqual(e.layer, 'services', id + ' layer');
  });
});

test('v15 utilities equipment symbols exist on the equipment layer', () => {
  EQUIPMENT.forEach(id => {
    const e = S.get(id);
    assert.ok(e, id + ' exists');
    assert.strictEqual(e.category, 'equipment', id + ' category');
    assert.strictEqual(e.layer, 'equipment', id + ' layer');
  });
});

test('original symbols are still present', () => {
  ORIGINAL.forEach(id => assert.ok(S.get(id), id));
  assert.ok(S.list.length >= ORIGINAL.length + PIPING.length + EQUIPMENT.length);
});

test('distinguishing marks: ball filled, check one filled triangle + arrow, instruments carry tags', () => {
  const filled = id => S.get(id).geometry().filter(p => p.fill === 'LAYER');
  assert.ok(filled('ball_valve').some(p => p.k === 'circle'), 'ball valve filled circle');
  assert.strictEqual(filled('check_valve').filter(p => p.k === 'poly' && p.closed).length, 1, 'one filled triangle');
  assert.strictEqual(filled('gate_valve').length, 0, 'gate valve unfilled');
  assert.ok(S.get('globe_valve').geometry().some(p => p.k === 'circle' && p.fill !== 'LAYER'), 'globe circle');
  assert.ok(S.get('solenoid_valve').geometry().some(p => p.k === 'poly' && p.closed && p.pts.length === 4 &&
    Math.max(...p.pts.map(q => q[1])) < 0), 'solenoid square above the pipe');
  [['pressure_gauge', 'PI'], ['thermometer', 'TI'], ['flow_meter', 'FI'], ['level_transmitter', 'LI']].forEach(([id, tag]) => {
    const g = S.get(id).geometry();
    assert.ok(g.some(p => p.k === 'circle'), id + ' circle');
    assert.ok(g.some(p => p.k === 'text' && p.text === tag), id + ' tag ' + tag);
  });
  assert.ok(S.get('pw_skid').geometry().some(p => p.k === 'text' && p.text === 'PW'), 'PW label');
});

test('pdf ops for new symbols are finite', () => {
  PIPING.concat(EQUIPMENT).forEach(id => {
    const ops = S.get(id).toPdfOps(undefined, 1000, 2000);
    assert.ok(Array.isArray(ops) && ops.length > 0, id);
    ops.forEach(o => {
      if (o.pts) o.pts.forEach(q => assert.ok(fin(q[0]) && fin(q[1]), id + ' pdf pt'));
      if (o.type === 'circle') assert.ok(fin(o.cx) && fin(o.cy) && fin(o.r), id + ' pdf circle');
      if (o.type === 'text') assert.ok(fin(o.x) && fin(o.y), id + ' pdf text');
    });
  });
});
