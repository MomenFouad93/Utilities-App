'use strict';
// DXF export and import (SPEC 8.3, acceptance 7.1 and 7.2).
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')();
const M = UA.cad.model, X = UA.cad.dxf, D = UA.cad.draft;
const close = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);

function sampleDoc() {
  let d = M.createDoc();
  d = M.addLayer(d, 'CHWS', { color: '#1565c0', linetype: 'DASHED' }).doc;
  const ents = [
    { type: 'line', layer: 'CHWS', x1: 0, y1: 0, x2: 3000, y2: 0 },
    { type: 'arc', layer: 'draft', cx: 0, cy: 0, r: 1000, a1: 270, a2: 0 },        // top-right quarter on screen
    { type: 'circle', layer: 'draft', cx: 5000, cy: -2000, r: 500, color: '#ff0000' },
    { type: 'pline', layer: 'draft', pts: [[0, 0], [1000, 0], [1000, -1000]], closed: true },
    { type: 'text', layer: 'text', x: 100, y: -200, text: 'AHU-01', h: 3 },
    { type: 'ellipse', layer: 'draft', cx: 8000, cy: 0, rx: 600, ry: 300, rot: 0 },
    { type: 'dimlin', x1: 0, y1: 0, x2: 3000, y2: 0, px: 0, py: 600, dir: 'h' },
    { type: 'hatch', layer: 'draft', pts: [[0, 2000], [2000, 2000], [2000, 3000], [0, 3000]], pattern: 'SOLID' }
  ];
  ents.forEach(e => { d = M.addEntity(d, e).doc; });
  d = D.makeBlock(d, 'VALVE', { x: 10000, y: 0 }, []).err ? d : d;
  d = M.addEntity(d, { type: 'line', layer: 'draft', x1: 10000, y1: 0, x2: 10500, y2: 0 }).doc;
  const mk = D.makeBlock(d, 'VALVE', { x: 10000, y: 0 }, [d.entities[d.entities.length - 1].id]);
  d = mk.doc;
  d = M.addEntity(d, { type: 'insert', block: 'VALVE', x: 12000, y: -1000, scale: 2, rot: 270 }).doc;
  return d;
}

test('export writes an R12 file with header, tables, blocks and entities', () => {
  const s = X.exportDxf(sampleDoc());
  assert.ok(s.includes('AC1009'));
  ['LTYPE', 'LAYER', 'BLOCK', 'ENDBLK', 'INSERT', 'LINE', 'ARC', 'CIRCLE', 'POLYLINE', 'TEXT', 'SOLID', 'EOF'].forEach(k => assert.ok(s.includes('\r\n' + k + '\r\n'), k));
  assert.ok(/\r\n2\r\nCHWS\r\n70\r\n0\r\n62\r\n\d+\r\n6\r\nDASHED/.test(s), 'layer CHWS with colour and linetype');
});

test('round trip keeps geometry, Y up, arc direction, layers, blocks and inserts', () => {
  const d = sampleDoc();
  const imp = X.importDxf(X.exportDxf(d), { scale: 50 });
  assert.equal(JSON.stringify(imp.report.unknown), '{}');
  const line = imp.entities.find(e => e.type === 'line' && e.layer === 'CHWS');
  close(line.x2, 3000); close(line.y1, 0);
  const arc = imp.entities.find(e => e.type === 'arc');
  close(arc.a1, 270); close(arc.a2, 0); close(arc.r, 1000);
  const circ = imp.entities.find(e => e.type === 'circle'); close(circ.cy, -2000); assert.ok(circ.color);
  assert.equal(imp.layers.CHWS.linetype, 'DASHED');
  assert.ok(imp.blocks.VALVE);
  const ins = imp.entities.find(e => e.type === 'insert' && Math.abs(e.scale - 2) < 1e-9); close(ins.rot, 270); close(ins.scale, 2); close(ins.y, -1000);
  const merged = X.mergeImport(M.createDoc(), imp);
  assert.equal(merged.errors, 0);
  assert.ok(merged.added >= 8);
});

test('import: LWPOLYLINE with a bulge becomes arc points; metres are converted to mm; unknown types are counted', () => {
  const dxf = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'LWPOLYLINE', '8', 'P', '90', '2', '70', '0', '10', '0', '20', '0', '42', '1', '10', '2', '20', '0',
    '0', 'LINE', '8', 'P', '10', '0', '20', '0', '11', '1', '21', '1',
    '0', '3DFACE', '8', 'P', '10', '0', '20', '0',
    '0', 'ENDSEC', '0', 'EOF'].join('\n');
  const imp = X.importDxf(dxf, { scale: 50 });
  assert.equal(imp.report.units, 'm');
  const pl = imp.entities.find(e => e.type === 'pline');
  // a bulge of 1 is a half circle of radius 1 m between (0,0) and (2,0): its middle point is 1 m from the chord
  const far = Math.max(...pl.pts.map(q => Math.abs(q[1])));
  close(far, 1000, 2);
  close(pl.pts[pl.pts.length - 1][0], 2000);
  const ln = imp.entities.find(e => e.type === 'line'); close(ln.x2, 1000); close(ln.y2, -1000);
  assert.equal(imp.report.unknown['3DFACE'], 1);
});

test('nearest ACI colour', () => {
  assert.equal(X.nearestAci('#ff0000'), 1); assert.equal(X.nearestAci('#0000ff'), 5); assert.equal(X.aciToHex(3), '#00ff00');
});

test('merge: block name clash is renamed and its inserts follow; 3000 lines merge fast', () => {
  let d = M.createDoc();
  d = M.addEntity(d, { type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 10 }).doc;
  d = D.makeBlock(d, 'VALVE', { x: 0, y: 0 }, [d.entities[0].id]).doc;
  const imp = X.importDxf(X.exportDxf(sampleDoc()), { scale: 50 });
  const m = X.mergeImport(d, imp);
  assert.equal(m.renamedBlocks, 1);
  assert.ok(m.doc.blocks.VALVE_1);
  assert.ok(m.doc.entities.some(e => e.type === 'insert' && e.block === 'VALVE_1'));
  const lines = [];
  for (let i = 0; i < 3000; i++) lines.push('0', 'LINE', '8', 'P', '10', String(i), '20', '0', '11', String(i), '21', '100');
  const big = ['0', 'SECTION', '2', 'ENTITIES', ...lines, '0', 'ENDSEC', '0', 'EOF'].join('\n');
  const t0 = Date.now();
  const r = X.mergeImport(M.createDoc(), X.importDxf(big, { scale: 50 }));
  assert.equal(r.added, 3000);
  assert.ok(Date.now() - t0 < 1500, 'took ' + (Date.now() - t0) + ' ms');
});

test('Arabic text is written as \\U+ escapes (pure ASCII file) and comes back intact; Arabic layer names get valid R12 names', () => {
  let d = M.createDoc();
  d = M.addLayer(d, 'مياه مبردة', { color: '#1565c0' }).doc;
  const id = Object.keys(d.layers).find(k => d.layers[k].name === 'مياه مبردة');
  d = M.addEntity(d, { type: 'text', layer: id, x: 0, y: 0, text: 'غرفة الكمبروسر 1', h: 3 }).doc;
  const s = X.exportDxf(d);
  assert.ok(!/[^\x00-\x7f]/.test(s), 'file is ASCII');
  assert.ok(s.includes('$EXTMIN') && s.includes('$EXTMAX'));
  const back = X.importDxf(s, { scale: 50 });
  assert.equal(back.entities[0].text, 'غرفة الكمبروسر 1');
  assert.ok(Object.values(back.layers).some(l => l.name === 'LAYER_1'));
  assert.ok(/\r\n2\r\nLAYER_1\r\n/.test(s));
  assert.equal(back.entities[0].layer, Object.keys(back.layers).find(k => back.layers[k].name === 'LAYER_1'));
});

test('import: DIMENSION picture block, HATCH (polyline and edge paths), SPLINE by control points and by fit points', () => {
  const L = (...a) => a.join('\n');
  const dxf = L('0', 'SECTION', '2', 'BLOCKS',
    '0', 'BLOCK', '8', '0', '2', '*D1', '70', '1', '10', '0', '20', '0',
    '0', 'LINE', '8', '0', '10', '0', '20', '10', '11', '100', '21', '10',
    '0', 'TEXT', '8', '0', '10', '50', '20', '12', '40', '2.5', '1', '100',
    '0', 'ENDBLK', '8', '0',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'DIMENSION', '8', 'DIM', '2', '*D1', '10', '0', '20', '10', '70', '0',
    '0', 'HATCH', '8', 'H', '10', '0', '20', '0', '2', 'SOLID', '70', '1', '71', '0', '91', '1',
      '92', '2', '72', '0', '73', '1', '93', '4', '10', '0', '20', '0', '10', '100', '20', '0', '10', '100', '20', '50', '10', '0', '20', '50', '97', '0', '75', '0', '76', '1', '98', '0',
    '0', 'HATCH', '8', 'H', '10', '0', '20', '0', '2', 'ANSI31', '70', '0', '71', '0', '91', '1',
      '92', '1', '93', '3', '72', '1', '10', '0', '20', '0', '11', '100', '21', '0', '72', '1', '10', '100', '20', '0', '11', '0', '21', '100', '72', '1', '10', '0', '20', '100', '11', '0', '21', '0', '97', '0', '75', '0', '76', '1', '52', '0', '41', '1', '98', '0',
    '0', 'SPLINE', '8', 'S', '70', '8', '71', '3', '72', '8', '73', '4', '74', '0',
      '40', '0', '40', '0', '40', '0', '40', '0', '40', '1', '40', '1', '40', '1', '40', '1',
      '10', '0', '20', '0', '10', '0', '20', '100', '10', '100', '20', '100', '10', '100', '20', '0',
    '0', 'SPLINE', '8', 'S', '70', '8', '71', '3', '74', '3', '11', '0', '21', '0', '11', '50', '21', '40', '11', '100', '21', '0',
    '0', 'ENDSEC', '0', 'EOF');
  const imp = X.importDxf(dxf, { scale: 50 });
  assert.equal(JSON.stringify(imp.report.unknown), '{}');
  const dimParts = imp.entities.filter(e => e.layer === 'DIM');
  assert.ok(dimParts.some(e => e.type === 'line') && dimParts.some(e => e.type === 'text' && e.text === '100'), JSON.stringify(dimParts));
  const hs = imp.entities.filter(e => e.type === 'hatch');
  assert.equal(hs.length, 2);
  assert.equal(hs[0].pattern, 'SOLID'); assert.equal(hs[0].pts.length, 4);
  assert.equal(hs[1].pattern, 'ANSI31'); assert.equal(hs[1].pts.length, 3);
  const bs = imp.entities.find(e => e.type === 'pline' && e.layer === 'S');
  // a clamped cubic B-spline starts and ends at its end control points and its middle is at (50, 75) (Bezier)
  close(bs.pts[0][0], 0); close(bs.pts[0][1], 0); close(bs.pts[bs.pts.length - 1][0], 100, 1e-3);
  const mid = bs.pts[Math.floor(bs.pts.length / 2)];
  close(mid[0], 50, 0.5); close(mid[1], -75, 0.5);
  const fs = imp.entities.find(e => e.type === 'spline');
  assert.equal(fs.pts.length, 3); close(fs.pts[1][1], -40);
});
