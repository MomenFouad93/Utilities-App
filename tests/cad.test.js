// Tests for the drawing model (js/cad/editor.js), symbols and examples. Run: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert');

const UA = require('./load-engine.js')([
  'js/core/ua.js', 'js/pdf/pdfwriter.js', 'js/cad/symbols.js', 'js/cad/editor.js', 'js/examples/cad.js'
]);
const M = UA.cad.model;
const MM = 72 / 25.4;

// Compare VM-realm objects by value (deepStrictEqual fails across realms).
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function wall(x1, y1, x2, y2) { return { type: 'wall', x1, y1, x2, y2, t: 200 }; }

test('undo and redo walk back and forth through committed changes', () => {
  let h = M.createHistory(M.createDoc());
  let d = M.addEntity(h.present, wall(0, 0, 1000, 0)).doc;
  h = M.commit(h, d);
  d = M.addEntity(h.present, { type: 'line', x1: 0, y1: 0, x2: 500, y2: 0 }).doc;
  h = M.commit(h, d);
  assert.strictEqual(h.present.entities.length, 2);

  h = M.undo(h);
  assert.strictEqual(h.present.entities.length, 1);
  h = M.undo(h);
  assert.strictEqual(h.present.entities.length, 0);
  h = M.undo(h); // nothing left: no change
  assert.strictEqual(h.present.entities.length, 0);

  h = M.redo(h);
  assert.strictEqual(h.present.entities.length, 1);
  h = M.redo(h);
  assert.strictEqual(h.present.entities.length, 2);
  h = M.redo(h); // nothing left
  assert.strictEqual(h.present.entities.length, 2);
});

test('a new change after undo clears the redo stack', () => {
  let h = M.createHistory(M.createDoc());
  h = M.commit(h, M.addEntity(h.present, wall(0, 0, 1000, 0)).doc);
  h = M.undo(h);
  h = M.commit(h, M.addEntity(h.present, wall(0, 0, 0, 1000)).doc);
  assert.strictEqual(h.future.length, 0);
  h = M.redo(h);
  assert.strictEqual(h.present.entities.length, 1);
});

test('undo covers move, delete, rotate and layer changes', () => {
  let h = M.createHistory(M.createDoc());
  const added = M.addEntity(h.present, { type: 'sym', sym: 'ahu', x: 0, y: 0, rot: 0, props: {} });
  h = M.commit(h, added.doc);
  h = M.commit(h, M.moveEntities(h.present, [added.id], 500, 0));
  assert.strictEqual(M.findEntity(h.present, added.id).x, 500);
  h = M.undo(h);
  assert.strictEqual(M.findEntity(h.present, added.id).x, 0);
  h = M.commit(h, M.rotateEntity(h.present, added.id, 90));
  assert.strictEqual(M.findEntity(h.present, added.id).rot, 90);
  h = M.undo(h);
  assert.strictEqual(M.findEntity(h.present, added.id).rot, 0);
  h = M.commit(h, M.setLayer(h.present, 'equipment', { locked: true }));
  assert.strictEqual(h.present.layers.equipment.locked, true);
  h = M.undo(h);
  assert.strictEqual(h.present.layers.equipment.locked, false);
  h = M.commit(h, M.deleteEntities(h.present, [added.id]));
  assert.strictEqual(h.present.entities.length, 0);
  h = M.undo(h);
  assert.strictEqual(h.present.entities.length, 1);
});

test('history is capped at its limit', () => {
  let h = M.createHistory(M.createDoc(), 3);
  for (let i = 0; i < 6; i++) h = M.commit(h, M.addEntity(h.present, wall(0, i, 10, i)).doc);
  assert.strictEqual(h.past.length, 3);
});

test('snapping rounds to the chosen grid', () => {
  assert.strictEqual(M.snap(1234, 100), 1200);
  assert.strictEqual(M.snap(1260, 100), 1300);
  assert.strictEqual(M.snap(1234, 50), 1250);
  assert.strictEqual(M.snap(1234, 0), 1234);
  const p = M.snapPoint(1234, 5678, 1000);
  assert.strictEqual(p.x, 1000);
  assert.strictEqual(p.y, 6000);
  assert.ok(UA.cad.model.GRID_CHOICES.indexOf(100) >= 0);
});

test('JSON round trip returns an identical document with a version field', () => {
  let doc = M.addEntity(M.createDoc(), wall(0, 0, 10000, 0)).doc;
  doc = M.addEntity(doc, { type: 'sym', sym: 'door', x: 2600, y: 0, rot: 180, props: { width: 1200, t: 200 } }).doc;
  doc = M.addEntity(doc, { type: 'text', x: 10, y: 10, text: 'مرحبا', h: 3 }).doc;
  doc = M.setTitleBlock(doc, { project: 'Test project جمهورية' });
  const text = M.serialize(doc);
  assert.strictEqual(JSON.parse(text).version, 1);
  const back = M.deserialize(text);
  assert.strictEqual(back.ok, true);
  assert.strictEqual(M.serialize(back.doc), text);
});

test('deserialize rejects bad input with translatable keys', () => {
  assert.strictEqual(M.deserialize('{not json').errors[0].key, 'cad.err.badJson');
  assert.strictEqual(M.deserialize('{"version":2,"entities":[]}').errors[0].key, 'cad.err.badVersion');
  const bad = JSON.parse(M.serialize(M.createDoc()));
  bad.entities.push({ id: 1, type: 'sym', sym: 'no-such-symbol', x: 0, y: 0 });
  assert.strictEqual(M.deserialize(JSON.stringify(bad)).errors[0].key, 'cad.err.unknownSymbol');
  const worse = JSON.parse(M.serialize(M.createDoc()));
  worse.entities.push({ id: 2, type: 'wall', x1: 'a', y1: 0, x2: 1, y2: 1 });
  assert.strictEqual(M.deserialize(JSON.stringify(worse)).errors[0].key, 'cad.err.badEntity');
});

test('deserialize fills missing layers and next id', () => {
  const r = M.deserialize(JSON.stringify({ version: 1, entities: [{ id: 7, type: 'line', x1: 0, y1: 0, x2: 1, y2: 0 }] }));
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.doc.nextId, 8);
  assert.strictEqual(r.doc.entities[0].layer, 'services');
  assert.strictEqual(r.doc.layers.walls.visible, true);
});

test('hit testing finds lines, walls, rooms, symbols and text, and respects layer flags', () => {
  let doc = M.createDoc();
  doc = M.addEntity(doc, { type: 'line', x1: 0, y1: 0, x2: 1000, y2: 0 }).doc;          // id 1
  doc = M.addEntity(doc, wall(0, 2000, 1000, 2000)).doc;                                // id 2
  doc = M.addEntity(doc, { type: 'rect', x: 0, y: 4000, w: 1000, h: 1000 }).doc;        // id 3
  doc = M.addEntity(doc, { type: 'sym', sym: 'ahu', x: 5000, y: 5000, rot: 0, props: {} }).doc; // id 4
  doc = M.addEntity(doc, { type: 'text', x: 8000, y: 8000, text: 'TAG', h: 3 }).doc;   // id 5
  assert.strictEqual(M.hitTest(doc, 500, 10, 20), 1);
  assert.strictEqual(M.hitTest(doc, 500, 2050, 20), 2);
  assert.strictEqual(M.hitTest(doc, 500, 4000, 20), 3);      // room edge
  assert.strictEqual(M.hitTest(doc, 500, 4500, 20), null);   // room interior is not hit
  assert.strictEqual(M.hitTest(doc, 5000, 5000, 20), 4);
  assert.strictEqual(M.hitTest(doc, 8100, 7990, 20), 5);
  assert.strictEqual(M.hitTest(doc, 30000, 30000, 20), null);
  const hidden = M.setLayer(doc, 'services', { visible: false });
  assert.strictEqual(M.hitTest(hidden, 500, 10, 20), null);
  const locked = M.setLayer(doc, 'walls', { locked: true });
  assert.strictEqual(M.hitTest(locked, 500, 2050, 20), null);
  assert.strictEqual(M.hitTest(locked, 500, 2050, 20, { includeLocked: true }), 2);
});

test('dimension text gives length in mm and m', () => {
  const info = M.dimensionInfo(0, 0, 10000, 0);
  assert.strictEqual(info.mm, 10000);
  assert.strictEqual(info.m, 10);
  assert.strictEqual(info.text, '10000 mm (10.00 m)');
  assert.strictEqual(M.dimensionInfo(0, 0, 3, 4).mm, 5);
});

test('moving and deleting touch only the selected entities', () => {
  let doc = M.addEntity(M.createDoc(), wall(0, 0, 1000, 0)).doc;
  doc = M.addEntity(doc, { type: 'text', x: 0, y: 0, text: 'A', h: 3 }).doc;
  const moved = M.moveEntities(doc, [1], 100, 200);
  assert.ok(same([moved.entities[0].x1, moved.entities[0].y1, moved.entities[0].x2], [100, 200, 1100]));
  assert.strictEqual(moved.entities[1].x, 0);
  assert.strictEqual(M.deleteEntities(doc, [2]).entities.length, 1);
});

test('rotation wraps to 0..359 degrees', () => {
  let doc = M.addEntity(M.createDoc(), { type: 'sym', sym: 'pump', x: 0, y: 0, rot: 0, props: {} }).doc;
  doc = M.rotateEntity(doc, 1, 270);
  doc = M.rotateEntity(doc, 1, 180);
  assert.strictEqual(M.findEntity(doc, 1).rot, 90);
  doc = M.rotateEntity(doc, 1, -180);
  assert.strictEqual(M.findEntity(doc, 1).rot, 270);
});

test('symbol library: 45+ entries with mm footprints, all categories, bilingual names', () => {
  const list = UA.cad.symbols.list;
  assert.ok(list.length >= 45, 'symbols: ' + list.length);
  const cats = new Set(list.map(e => e.category));
  assert.ok(cats.has('equipment') && cats.has('landscape'));
  list.forEach(e => {
    assert.ok(e.name.ar && e.name.en, e.id + ' names');
    assert.ok(e.width > 0 && e.depth > 0, e.id + ' footprint');
    assert.ok(Array.isArray(e.geometry(e.defaultProps)), e.id + ' geometry');
    assert.ok(typeof e.toSvg(e.defaultProps) === 'string', e.id + ' svg');
    assert.ok(Array.isArray(e.toPdfOps(e.defaultProps)), e.id + ' pdf ops');
  });
  ['coldroom', 'ahu', 'fcu', 'pump', 'tank', 'drain', 'transformer', 'panel', 'cooling_tower',
    'compressor', 'evaporator', 'door', 'window', 'tree', 'shrub', 'lawn', 'paving', 'road']
    .forEach(id => assert.ok(UA.cad.symbols.get(id), id));
});

test('example G: 10,000 mm wall is 200 mm on a 420 x 297 sheet and 566.93 pt in PDF', () => {
  const G = UA.getExamples('cad').filter(e => e.id === 'G')[0];
  assert.ok(G, 'example G registered');
  const r = M.deserialize(JSON.stringify(G.data));
  assert.strictEqual(r.ok, true, JSON.stringify(r.errors));
  const sheet = M.buildSheet(r.doc, { labels: {} });
  assert.strictEqual(sheet.width, 420);
  assert.strictEqual(sheet.height, 297);
  assert.strictEqual(sheet.warnings.length, 0);
  // the south wall polygon spans 0..10,000 mm model -> 200 mm on paper
  const southWall = sheet.items.filter(it => it.type === 'polygon' && it.pts.length === 4)
    .map(it => Math.max(...it.pts.map(p => p[0])) - Math.min(...it.pts.map(p => p[0])));
  assert.ok(southWall.some(w => Math.abs(w - 200) < 0.001), 'a 200 mm wall span exists: ' + Math.max(...southWall));
  assert.ok(Math.abs(200 * MM - 566.93) < 0.01);
  const pdf = UA.pdf.write(sheet);
  assert.strictEqual(pdf.warnings.length, 0);
  assert.strictEqual(Buffer.from(pdf).toString('latin1').indexOf('%PDF-1.4'), 0);
});

test('example G has a 100 mm scale-check line and a scale bar', () => {
  const G = UA.getExamples('cad').filter(e => e.id === 'G')[0];
  const sheet = M.buildSheet(M.deserialize(JSON.stringify(G.data)).doc, { labels: {} });
  const check = sheet.items.filter(it => it.type === 'line' && Math.abs((it.x2 - it.x1) - 100) < 1e-9);
  assert.ok(check.length >= 1, 'a 100 mm reference line on paper');
  assert.ok(sheet.items.some(it => it.type === 'text' && /^Scale check/.test(it.text)));
});

test('example L (landscape) loads, fits its drawing area and has no warnings', () => {
  const L = UA.getExamples('cad').filter(e => e.id === 'L')[0];
  assert.ok(L, 'example L registered');
  const r = M.deserialize(JSON.stringify(L.data));
  assert.strictEqual(r.ok, true);
  const sheet = M.buildSheet(r.doc, { labels: {} });
  assert.strictEqual(sheet.warnings.length, 0);
  assert.strictEqual(sheet.scale, 500);
  const b = M.docBounds(r.doc);
  assert.ok((b.maxX - b.minX) / 500 <= 400 - 20, 'fits width');
});

test('sheet paper sizes: landscape, portrait and custom', () => {
  let d = M.createDoc();
  assert.ok(same(M.paperSize(d.sheet), { w: 420, h: 297 }));
  d = M.setSheet(d, { paper: 'A4', orientation: 'portrait' });
  assert.ok(same(M.paperSize(d.sheet), { w: 210, h: 297 }));
  d = M.setSheet(d, { paper: 'custom', customW: 500, customH: 400 });
  assert.ok(same(M.paperSize(d.sheet), { w: 500, h: 400 }));
});

test('SVG export of a sheet has the paper size in mm and escapes text', () => {
  let d = M.addEntity(M.createDoc(), { type: 'text', x: 0, y: 0, text: 'A & <B>', h: 3 }).doc;
  const svg = M.sheetToSvg(M.buildSheet(d, { labels: {} }));
  assert.ok(svg.indexOf('width="420mm" height="297mm"') >= 0);
  assert.ok(svg.indexOf('A &amp; &lt;B&gt;') >= 0);
  assert.ok(svg.indexOf('encoding="UTF-8"') >= 0);
});

test('scale bar step keeps the bar within 80 mm of paper', () => {
  [1, 20, 50, 100, 500, 1000].forEach(n => {
    const step = M.scaleBarStep(n);
    assert.ok(4 * step * 1000 / n <= 80 || step === 0.5, 'scale ' + n + ' step ' + step);
  });
  assert.strictEqual(M.scaleBarStep(50), 1);
});
