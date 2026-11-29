'use strict';
// Drawing model v1.5: layer table, styles, blocks, groups, new entity types (docs/drawing-acceptance.md 2, 4, 5, 6).
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')(['js/core/ua.js', 'js/core/strings.js', 'js/cad/symbols.js', 'js/cad/editor.js', 'js/cad/draft.js']);
const M = UA.cad.model;
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
function docWith(ents, setup) {
  let d = M.createDoc();
  if (setup) d = setup(d);
  ents.forEach(e => { const r = M.addEntity(d, e); assert.deepEqual(JSON.parse(JSON.stringify(r.errors)), [], JSON.stringify(e)); d = r.doc; });
  return d;
}

// one sample of every type, used to check that every function handles every type
function samples(d) {
  return [
    { type: 'wall', x1: 0, y1: 0, x2: 1000, y2: 0 }, { type: 'line', x1: 0, y1: 0, x2: 1000, y2: 500 },
    { type: 'rect', x: 0, y: 0, w: 100, h: 50 }, { type: 'dim', x1: 0, y1: 0, x2: 1000, y2: 0 },
    { type: 'text', x: 0, y: 0, text: 'A\nB' }, { type: 'sym', sym: 'pump', x: 0, y: 0 },
    { type: 'circle', cx: 0, cy: 0, r: 100 }, { type: 'arc', cx: 0, cy: 0, r: 100, a1: 0, a2: 90 },
    { type: 'pline', pts: [[0, 0], [100, 0], [100, 100]] }, { type: 'spline', pts: [[0, 0], [50, 40], [100, 0]] },
    { type: 'ellipse', cx: 0, cy: 0, rx: 200, ry: 100, rot: 30 },
    { type: 'hatch', pts: [[0, 0], [1000, 0], [1000, 1000], [0, 1000]], pattern: 'ANSI31', scale: 1, angle: 0 },
    { type: 'insert', block: 'B1', x: 500, y: 500, scale: 2, rot: 90 },
    { type: 'dimlin', x1: 0, y1: 0, x2: 3000, y2: 200, px: 0, py: -500, dir: 'h' },
    { type: 'dimang', cx: 0, cy: 0, x1: 1000, y1: 0, x2: 0, y2: -1000, r: 600 },
    { type: 'dimrad', cx: 0, cy: 0, r: 500, ang: 45, dia: false },
    { type: 'leader', pts: [[0, 0], [500, -500], [900, -500]], text: 'Valve V-101' }
  ];
}
function withBlock(d) {
  d = M.cloneDoc(d);
  d.blocks.B1 = { base: [0, 0], entities: [{ type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 100, y2: 0 }, { type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 20 }] };
  return d;
}

test('every entity type validates, draws, has bounds, is hit, moves, snaps and round-trips', () => {
  const d = docWith(samples(), withBlock);
  assert.equal(d.entities.length, M.TYPES.length, 'one sample per type');
  const D = UA.cad.draft;
  for (const e of d.entities) {
    const prims = M.primitives(d, e);
    assert.ok(prims.length > 0, 'primitives for ' + e.type);
    assert.ok(M.entityBounds(d, e), 'bounds for ' + e.type);
    const moved = M.moveEntities(d, [e.id], 10, 0);
    assert.notEqual(JSON.stringify(M.findEntity(moved, e.id)), JSON.stringify(e), 'move changes ' + e.type);
    assert.ok(Array.isArray(D.snapCandidatesOf(d, e)), 'snap for ' + e.type);
    const op = D.transformOp('rotate', { x: 0, y: 0 }, null, 30);
    assert.ok(D.transformEntity(e, op.T, op.info, d), 'rotate for ' + e.type);
  }
  const back = M.deserialize(M.serialize(d));
  assert.equal(back.ok, true, JSON.stringify(back.errors));
  assert.equal(back.doc.entities.length, d.entities.length);
  assert.ok(back.doc.blocks.B1);
  const svg = M.sheetToSvg(M.buildSheet(d, {}));
  assert.ok(svg.length > 1000);
});

test('layers: add, style, rename, delete rules, and entities on a custom layer', () => {
  let d = M.createDoc();
  const r = M.addLayer(d, 'CHWS - chilled water supply', { color: '#1565c0', linetype: 'DASHED', lw: 0.5 });
  assert.equal(r.error, null);
  d = r.doc;
  const id = r.id;
  assert.equal(d.layers[id].linetype, 'DASHED');
  assert.equal(M.addLayer(d, 'CHWS - chilled water supply').error, 'cad.err.layerExists');
  const a = M.addEntity(d, { type: 'line', layer: id, x1: 0, y1: 0, x2: 100, y2: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(a.errors)), []);
  d = a.doc;
  const st = M.styleOf(d, d.entities[0]);
  assert.equal(st.color, '#1565c0'); assert.equal(st.lw, 0.5); assert.ok(Array.isArray(st.dash));
  assert.equal(M.deleteLayer(d, id).error, 'cad.err.layerUsed');
  assert.equal(M.deleteLayer(d, 'walls').error, 'cad.err.layerBuiltIn');
  d = M.setLayer(d, id, { name: 'CHWS', color: '#ff0000' });
  assert.equal(d.layers[id].name, 'CHWS'); assert.equal(M.styleOf(d, d.entities[0]).color, '#ff0000');
  assert.equal(M.addEntity(d, { type: 'line', layer: 'nope', x1: 0, y1: 0, x2: 1, y2: 0 }).errors[0].key, 'cad.err.badLayer');
});

test('object overrides beat ByLayer, and an old file with six layers still opens', () => {
  const d = docWith([{ type: 'line', x1: 0, y1: 0, x2: 1, y2: 0, layer: 'draft', color: '#00ff00', linetype: 'CENTER', lw: 0.7 }]);
  const st = M.styleOf(d, d.entities[0]);
  assert.equal(st.color, '#00ff00'); assert.equal(st.linetype, 'CENTER'); assert.equal(st.lw, 0.7);
  const old = { version: 1, layers: { walls: { visible: true, locked: false } }, entities: [{ type: 'line', x1: 0, y1: 0, x2: 1, y2: 0 }] };
  const r = M.deserialize(JSON.stringify(old));
  assert.equal(r.ok, true);
  assert.equal(r.doc.layers.walls.color, '#111111');
  assert.ok(r.doc.layers.draft);
});

test('linetypes reach the sheet as dash arrays, and lineweights as widths', () => {
  const d = docWith([{ type: 'line', x1: 0, y1: 0, x2: 1000, y2: 0, layer: 'draft', linetype: 'CENTER', lw: 0.5 }]);
  const items = M.buildSheet(d, {}).items.filter(it => it.type === 'polyline');
  const line = items[items.length - 1];
  assert.equal(JSON.stringify(line.dash), JSON.stringify([12, 2.5, 2.5, 2.5]));
  assert.equal(line.width, 0.5);
});

test('groups: one member expands to the whole group', () => {
  const d = docWith([{ type: 'line', x1: 0, y1: 0, x2: 1, y2: 0, group: 'G1' }, { type: 'line', x1: 0, y1: 5, x2: 1, y2: 5, group: 'G1' },
    { type: 'line', x1: 0, y1: 9, x2: 1, y2: 9 }]);
  assert.equal(JSON.stringify(M.expandSelection(d, [1]).sort()), JSON.stringify([1, 2]));
});

test('insert draws its block scaled and rotated about the base point', () => {
  const d = docWith([{ type: 'insert', block: 'B1', x: 1000, y: 0, scale: 2, rot: 90 }], withBlock);
  const prims = M.primitives(d, d.entities[0]);
  const line = prims.find(p => p.k === 'poly');
  close(line.pts[0][0], 1000); close(line.pts[1][0], 1000); close(line.pts[1][1], 200);   // 100 * 2, rotated 90 (model)
  const circ = prims.find(p => p.k === 'circle');
  close(circ.r, 40);
  assert.equal(M.addEntity(d, { type: 'insert', block: 'missing', x: 0, y: 0 }).errors[0].key, 'cad.err.unknownBlock');
});

test('a block that contains itself does not loop', () => {
  let d = M.createDoc();
  d = M.cloneDoc(d);
  d.blocks.R = { base: [0, 0], entities: [{ type: 'insert', layer: 'draft', block: 'R', x: 10, y: 0, scale: 1, rot: 0 }, { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 1, y2: 0 }] };
  d = M.addEntity(d, { type: 'insert', block: 'R', x: 0, y: 0 }).doc;
  const prims = M.primitives(d, d.entities[0]);
  assert.ok(prims.length > 0 && prims.length < 100);
});

test('hatch: ANSI31 lines stay inside the boundary; SOLID is a filled polygon; hit inside', () => {
  const d = docWith([{ type: 'hatch', pts: [[0, 0], [2000, 0], [2000, 1000], [0, 1000]], pattern: 'ANSI31', scale: 1, angle: 0 }]);
  const prims = M.primitives(d, d.entities[0]);
  assert.ok(prims.length > 5);
  prims.forEach(p => p.pts.forEach(q => { assert.ok(q[0] >= -1e-6 && q[0] <= 2000 + 1e-6 && q[1] >= -1e-6 && q[1] <= 1000 + 1e-6); }));
  assert.equal(M.hitTest(d, 1000, 500, 1), 1);
  const s = docWith([{ type: 'hatch', pts: [[0, 0], [10, 0], [10, 10]], pattern: 'SOLID' }]);
  assert.equal(M.primitives(s, s.entities[0])[0].fill, 'LAYER');
});

test('dimensions: linear value, angular degrees, radius and diameter text', () => {
  const d = docWith([
    { type: 'dimlin', x1: 0, y1: 0, x2: 3000, y2: 700, px: 0, py: -500, dir: 'h' },
    { type: 'dimlin', x1: 0, y1: 0, x2: 3000, y2: 700, px: -500, py: 0, dir: 'v' },
    { type: 'dimang', cx: 0, cy: 0, x1: 1000, y1: 0, x2: 0, y2: -1000, r: 600 },
    { type: 'dimrad', cx: 0, cy: 0, r: 500, ang: 0 }, { type: 'dimrad', cx: 0, cy: 0, r: 500, ang: 0, dia: true }
  ]);
  const txt = e => M.primitives(d, e).filter(p => p.k === 'text').map(p => p.text).join('|');
  assert.equal(txt(d.entities[0]), '3000'); assert.equal(txt(d.entities[1]), '700');
  assert.equal(txt(d.entities[2]), '90°'); assert.equal(txt(d.entities[3]), 'R500'); assert.equal(txt(d.entities[4]), 'Ø1000');
});

test('layer rename refuses an empty name or the name of another layer', () => {
  let d = M.createDoc();
  d = M.addLayer(d, 'CHWS', {}).doc;
  assert.equal(M.setLayer(d, 'draft', { name: 'chws' }), d);
  assert.equal(M.setLayer(d, 'draft', { name: '  ' }), d);
  assert.equal(M.setLayer(d, 'draft', { name: 'Sketch' }).layers.draft.name, 'Sketch');
});
