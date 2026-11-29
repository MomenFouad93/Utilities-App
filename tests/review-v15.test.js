'use strict';
// Regression tests for the independent review of v1.5 (geometry, model and DXF findings).
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')();
const M = UA.cad.model, D = UA.cad.draft, X = UA.cad.dxf;
const close = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const sortPts = (pts) => pts.map(p => p.map(v => Math.round(v * 1000) / 1000)).map(String).sort();

function blockDoc() {
  let d = M.createDoc();
  // an L-shaped, asymmetric block: a long arm along +x and a short arm along -y (up on screen)
  d = M.addEntity(d, { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 1000, y2: 0 }).doc;
  d = M.addEntity(d, { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 0, y2: -400 }).doc;
  return D.makeBlock(d, 'ELL', { x: 0, y: 0 }, d.entities.map(e => e.id)).doc;
}
function primPts(doc, e) { return M.primitives(doc, e).filter(p => p.k === 'poly').flatMap(p => p.pts); }

test('mirror of a block insert flips it (asymmetric block about the X axis)', () => {
  const d = blockDoc(), ins = d.entities[0];
  const op = D.transformOp('mirror', { x: 0, y: 0 }, { x: 1000, y: 0 });
  const m = D.transformEntity(ins, op.T, op.info);
  assert.equal(m.flip, true);
  const pts = primPts(d, m);
  assert.ok(pts.some(p => Math.abs(p[1] - 400) < 1e-6), 'short arm now points down: ' + JSON.stringify(pts));
  // exploding the mirrored insert gives the same geometry as drawing it
  const d2 = M.addEntity(d, m).doc, e2 = d2.entities[d2.entities.length - 1];
  const ex = D.explodeAny(d2, e2).flatMap(l => [[l.x1, l.y1], [l.x2, l.y2]]);
  assert.deepEqual(sortPts(ex), sortPts(primPts(d2, e2)));
  // mirrored twice = original
  const back = D.transformEntity(m, op.T, op.info);
  assert.ok(!back.flip);
});

test('mirrored, rotated insert survives a DXF round trip', () => {
  let d = blockDoc();
  const ins = d.entities[0];
  const op = D.transformOp('mirror', { x: 0, y: 0 }, { x: 500, y: 500 });
  d = M.addEntity(d, Object.assign(D.transformEntity(ins, op.T, op.info), { x: 3000, y: -2000, scale: 2 })).doc;
  const orig = d.entities[1];
  const imp = X.importDxf(X.exportDxf(d), { scale: 50 });
  const m = X.mergeImport(M.createDoc(), imp);
  const back = m.doc.entities.find(e => e.type === 'insert' && Math.abs(e.x - 3000) < 1e-6);
  assert.deepEqual(sortPts(primPts(m.doc, back)), sortPts(primPts(d, orig)));
});

test('DXF import: extrusion (0,0,-1) mirrors circles and arcs; paper space is skipped; partial ellipse through 0', () => {
  const dxf = ['0', 'SECTION', '2', 'ENTITIES',
    '0', 'CIRCLE', '8', '0', '10', '100', '20', '50', '40', '10', '210', '0', '220', '0', '230', '-1',
    '0', 'ARC', '8', '0', '10', '0', '20', '0', '40', '10', '50', '0', '51', '90', '230', '-1',
    '0', 'LINE', '8', '0', '67', '1', '10', '0', '20', '0', '11', '5', '21', '5',
    '0', 'ELLIPSE', '8', '0', '10', '0', '20', '0', '11', '100', '21', '0', '40', '0.5', '41', '5.5', '42', '0.5',
    '0', 'ENDSEC', '0', 'EOF'].join('\n');
  const imp = X.importDxf(dxf, { scale: 50 });
  const c = imp.entities.find(e => e.type === 'circle');
  close(c.cx, -100); close(c.cy, -50);
  const a = imp.entities.find(e => e.type === 'arc');
  // OCS arc 0..90 mirrored is the world arc 90..180 (Y up), i.e. model a1 = 180, a2 = 270
  close(a.a1, 180); close(a.a2, 270);
  assert.equal(imp.entities.filter(e => e.type === 'line').length, 0);
  assert.equal(imp.report.paper, 1);
  const el = imp.entities.find(e => e.type === 'pline');
  // runs from 5.5 rad to 0.5 + 2pi: it passes through parameter 0 at (100, 0)
  assert.ok(el.pts.some(p => Math.abs(p[0] - 100) < 1 && Math.abs(p[1]) < 1), 'passes (100,0)');
  assert.ok(el.pts.every(p => p[0] > 0), 'stays on the +x side');
});

test('DXF export keeps objects on a layer that is off, and fills an L-shaped solid hatch with triangles', () => {
  let d = M.createDoc();
  d = M.addEntity(d, { type: 'line', layer: 'walls', x1: 0, y1: 0, x2: 1000, y2: 0 }).doc;
  d = M.setLayer(d, 'walls', { visible: false });
  d = M.addEntity(d, { type: 'hatch', layer: 'draft', pattern: 'SOLID', pts: [[0, 0], [2000, 0], [2000, 1000], [1000, 1000], [1000, 2000], [0, 2000]] }).doc;
  const s = X.exportDxf(d);
  assert.ok(/\r\nLINE\r\n8\r\nWALLS/.test(s));
  assert.equal((s.match(/\r\nSOLID\r\n/g) || []).length, 4);
});

test('hatch ANSI31 is "/" (rises to the right on screen)', () => {
  const d = M.addEntity(M.createDoc(), { type: 'hatch', layer: 'draft', pattern: 'ANSI31', pts: [[0, 0], [5000, 0], [5000, 5000], [0, 5000]] }).doc;
  const p = M.primitives(d, d.entities[0]).find(q => q.k === 'poly' && q.pts.length === 2);
  const [a, b] = p.pts[0][0] < p.pts[1][0] ? p.pts : [p.pts[1], p.pts[0]];
  assert.ok(b[1] < a[1], 'model y decreases to the right: ' + JSON.stringify(p.pts));
});

test('a block used only inside another block counts as used', () => {
  let d = M.createDoc();
  d = M.addEntity(d, { type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 100 }).doc;
  d = D.makeBlock(d, 'INNER', { x: 0, y: 0 }, [d.entities[0].id]).doc;
  d = D.makeBlock(d, 'OUTER', { x: 0, y: 0 }, [d.entities[0].id]).doc;
  const u = D.blockUsage(d);
  assert.equal(u.INNER, 1); assert.equal(u.OUTER, 1);
});

test('layer names: no case-only duplicates', () => {
  let d = M.addLayer(M.createDoc(), 'Pumps', {}).doc;
  assert.equal(M.addLayer(d, 'PUMPS', {}).error, 'cad.err.layerExists');
  d = M.setLayer(d, 'draft', { name: 'Sketch' });
  assert.equal(M.addLayer(d, 'sketch', {}).error, 'cad.err.layerExists');
});

test('opening a file checks the objects inside blocks', () => {
  const d = blockDoc();
  d.blocks.ELL.entities.push({ type: 'circle', layer: 'draft', cx: 0, cy: 0, r: -5 });
  assert.equal(M.deserialize(JSON.stringify(d)).ok, false);
});

test('rotating a rectangle off the axis keeps its colour, linetype, lineweight and group; explode keeps overrides', () => {
  const r = { type: 'rect', layer: 'draft', x: 0, y: 0, w: 100, h: 50, color: '#ff0000', linetype: 'DASHED', lw: 0.5, group: 'G1' };
  const op = D.transformOp('rotate', { x: 0, y: 0 }, null, 30);
  const p = D.transformEntity(r, op.T, op.info);
  assert.equal(p.type, 'pline'); assert.equal(p.color, '#ff0000'); assert.equal(p.linetype, 'DASHED'); assert.equal(p.lw, 0.5); assert.equal(p.group, 'G1');
  D.explodeAny(M.createDoc(), r).forEach(l => { assert.equal(l.color, '#ff0000'); assert.equal(l.lw, 0.5); });
  const el = D.explodeAny(M.createDoc(), { type: 'ellipse', layer: 'draft', cx: 0, cy: 0, rx: 10, ry: 5, rot: 0, linetype: 'HIDDEN' });
  assert.equal(el[0].linetype, 'HIDDEN');
});

test('exact perimeter of a circle and an ellipse', () => {
  close(D.perimeterOf({ type: 'circle', cx: 0, cy: 0, r: 1000 }), 2 * Math.PI * 1000, 1e-6);
  close(D.perimeterOf({ type: 'ellipse', cx: 0, cy: 0, rx: 1000, ry: 1000, rot: 0 }), 2 * Math.PI * 1000, 1e-6);
  close(D.perimeterOf({ type: 'rect', x: 0, y: 0, w: 3000, h: 1000 }), 8000, 1e-6);
});

test('stretch moves the centre of an angular dimension inside the window', () => {
  const e = { type: 'dimang', layer: 'dimensions', cx: 0, cy: 0, r: 100, x1: 100, y1: 0, x2: 0, y2: 100 };
  const s = D.stretchEntity(e, { a: { x: -10, y: -10 }, b: { x: 200, y: 200 } }, 50, 0);
  close(s.cx, 50); close(s.x1, 150);
});

test('a scaled block holding a symbol explodes at the drawn size', () => {
  let d = M.createDoc();
  d = M.addEntity(d, { type: 'sym', sym: 'pump', x: 0, y: 0, rot: 0, props: {}, layer: 'equipment' }).doc;
  d = D.makeBlock(d, 'P', { x: 0, y: 0 }, [d.entities[0].id]).doc;
  d = M.updateEntity(d, d.entities[0].id, { scale: 2 });
  const ins = d.entities[0];
  const b1 = M.entityBounds(d, ins);
  const ex = D.explodeAny(d, ins)[0];
  const b2 = M.entityBounds(d, ex);
  close(b2.maxX - b2.minX, b1.maxX - b1.minX, 1);
});

test('equipment list counts symbols inside blocks; room schedule finds named rooms on any layer', () => {
  const R = UA.cad.report;
  let d = M.createDoc();
  d = M.addEntity(d, { type: 'sym', sym: 'pump', x: 0, y: 0, rot: 0, props: {}, layer: 'equipment' }).doc;
  d = M.addEntity(d, { type: 'sym', sym: 'gate_valve', x: 500, y: 0, rot: 0, props: {}, layer: 'services' }).doc;
  d = D.makeBlock(d, 'PUMPSET', { x: 0, y: 0 }, d.entities.map(e => e.id)).doc;
  d = M.addEntity(d, { type: 'insert', block: 'PUMPSET', x: 5000, y: 0, scale: 1, rot: 0, layer: 'equipment' }).doc;
  const b = R.bom(d, 'en');
  assert.equal(b.find(r => r.code === 'BLOCK').count, 2);
  assert.equal(b.find(r => r.code === 'pump').count, 2);
  assert.equal(b.find(r => r.code === 'gate_valve').count, 2);
  d = M.addEntity(d, { type: 'rect', layer: 'draft', x: 0, y: 1000, w: 4000, h: 3000 }).doc;
  d = M.addEntity(d, { type: 'text', layer: 'text', x: 500, y: 2000, text: 'Compressor room' }).doc;
  d = M.addEntity(d, { type: 'rect', layer: 'draft', x: 9000, y: 9000, w: 100, h: 100 }).doc;   // no name, not a room
  const rooms = R.rooms(d);
  assert.equal(rooms.length, 1);
  assert.equal(rooms[0].name, 'Compressor room');
  close(rooms[0].area, 12);
});

test('object snap: perpendicular and tangent from the base point, nearest on a line', () => {
  let d = M.createDoc();
  d = M.addEntity(d, { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 4000, y2: 0 }).doc;
  d = M.addEntity(d, { type: 'circle', layer: 'draft', cx: 10000, cy: 0, r: 1000 }).doc;
  const perp = D.findSnap(d, { x: 1510, y: 20 }, 60, undefined, { x: 1500, y: -3000 });
  assert.equal(perp.kind, 'perp'); close(perp.x, 1500); close(perp.y, 0);
  const near = D.findSnap(d, { x: 2710, y: 20 }, 60);
  assert.equal(near.kind, 'near'); close(near.x, 2710);
  // tangent from (10000 - 2000, 0): tangent points at angle +-60 degrees from the centre-to-base direction
  const tan = D.findSnap(d, { x: 9500, y: -866 }, 80, undefined, { x: 8000, y: 0 });
  assert.equal(tan.kind, 'tan'); close(tan.x, 9500, 1); close(tan.y, -866.03, 1);
});

test('service run lengths per layer', () => {
  let d = UA.cad.report.serviceLayers(M.createDoc()).doc;
  const id = Object.keys(d.layers).find(k => d.layers[k].name === 'CHWS');
  d = M.addEntity(d, { type: 'pline', layer: id, pts: [[0, 0], [3000, 0], [3000, 4000]], closed: false }).doc;
  d = M.addEntity(d, { type: 'line', layer: id, x1: 0, y1: 0, x2: 1000, y2: 0 }).doc;
  d = M.addEntity(d, { type: 'line', layer: 'walls', x1: 0, y1: 0, x2: 9000, y2: 0 }).doc;
  const r = UA.cad.report.runLengths(d);
  assert.equal(r.length, 1); assert.equal(r[0].layer, 'CHWS'); close(r[0].length, 8);
});

test('equipment tags: drawn under the symbol or block, listed in the equipment CSV, written to DXF', () => {
  let d = M.createDoc();
  d = M.addEntity(d, { type: 'sym', sym: 'pump', x: 0, y: 0, rot: 0, props: {}, layer: 'equipment', tag: 'P-101', note: '50 m3/h' }).doc;
  d = M.addEntity(d, { type: 'sym', sym: 'pump', x: 3000, y: 0, rot: 0, props: {}, layer: 'equipment', tag: 'P-102' }).doc;
  const t = M.primitives(d, d.entities[0]).find(p => p.k === 'text' && p.text === 'P-101');
  assert.ok(t && t.y > 0, 'tag below the symbol');
  const row = UA.cad.report.bom(d, 'en').find(r => r.code === 'pump');
  assert.equal(row.count, 2);
  assert.equal(JSON.stringify(row.tags), JSON.stringify(['P-101 (50 m3/h)', 'P-102']));
  d = D.makeBlock(d, 'SKID', { x: 0, y: 0 }, [d.entities[0].id]).doc;
  d = M.updateEntity(d, d.entities.find(e => e.type === 'insert').id, { tag: 'SK-01' });
  assert.ok(X.exportDxf(d).includes('\r\nSK-01\r\n'));
});

test('with grid snap on, the nearest-point snap does not hide grid points beside a line; flip, tag and note survive a reload', () => {
  let d = M.createDoc();
  d = M.addEntity(d, { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 4000, y2: 0 }).doc;
  assert.equal(D.findSnap(d, { x: 1300, y: 100 }, 173, undefined, null, true), null);
  assert.equal(D.findSnap(d, { x: 1300, y: 100 }, 173).kind, 'near');
  let e = M.addEntity(M.createDoc(), { type: 'sym', sym: 'pump', x: 0, y: 0, rot: 0, props: {}, layer: 'equipment', tag: 'P-1', note: 'n' }).doc;
  e = D.makeBlock(e, 'B', { x: 0, y: 0 }, [e.entities[0].id]).doc;
  e = M.updateEntity(e, e.entities[0].id, { tag: 'SK', note: 'x', flip: true });
  const r = M.deserialize(M.serialize(e));
  assert.ok(r.ok);
  assert.equal(r.doc.entities[0].flip, true); assert.equal(r.doc.entities[0].tag, 'SK'); assert.equal(r.doc.blocks.B.entities[0].tag, 'P-1');
});
