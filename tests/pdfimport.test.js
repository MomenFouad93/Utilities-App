'use strict';
// PDF import: operator list and text items to drawing objects (pure parts of js/cad/pdfimport.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')();
const P = UA.cad.pdfimp, M = UA.cad.model;
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const OPS = { save: 10, restore: 11, transform: 12, moveTo: 13, lineTo: 14, curveTo: 15, curveTo2: 16, curveTo3: 17, closePath: 18, rectangle: 19,
  stroke: 20, closeStroke: 21, fill: 22, eoFill: 23, fillStroke: 24, eoFillStroke: 25, closeFillStroke: 26, closeEOFillStroke: 27, endPath: 28,
  setStrokeRGBColor: 58, setFillRGBColor: 59, constructPath: 91, paintFormXObjectBegin: 74, paintFormXObjectEnd: 75, paintImageXObject: 85 };
const VT = [1, 0, 0, -1, 0, 842];          // A4 portrait page: PDF y up -> page y down
const k = P.PT_MM * 50;                     // drawn at 1:50

test('a stroked line, a rectangle and a curve become line, closed polyline and polyline at real size', () => {
  const fn = [OPS.constructPath, OPS.stroke, OPS.constructPath, OPS.stroke, OPS.constructPath, OPS.stroke];
  const args = [
    [[OPS.moveTo, OPS.lineTo], [0, 842, 72, 842]], [],          // 1 inch along the top edge
    [[OPS.rectangle], [72, 72, 144, 72]], [],
    [[OPS.moveTo, OPS.curveTo], [0, 0, 0, 36, 36, 72, 72, 72]], []
  ];
  const r = P.opsToEntities(fn, args, OPS, VT, k, 'PDF');
  const [ln, rc, cv] = r.ents;
  assert.equal(ln.type, 'line'); close(ln.x2 - ln.x1, 25.4 * 50); close(ln.y1, 0);
  assert.equal(rc.type, 'pline'); assert.equal(rc.closed, true); assert.equal(rc.pts.length, 4);
  close(Math.abs(rc.pts[1][0] - rc.pts[0][0]), 2 * 25.4 * 50);
  assert.equal(cv.type, 'pline'); assert.equal(cv.pts.length, 9);
  close(cv.pts[8][0], 25.4 * 50); close(cv.pts[8][1], (842 - 72) * k, 1e-6);
});

test('transforms, save/restore and form XObjects position the paths; endPath (clip) draws nothing', () => {
  const fn = [OPS.save, OPS.transform, OPS.constructPath, OPS.stroke, OPS.restore, OPS.paintFormXObjectBegin, OPS.constructPath, OPS.stroke,
    OPS.paintFormXObjectEnd, OPS.constructPath, OPS.endPath];
  const args = [[], [2, 0, 0, 2, 100, 100], [[OPS.moveTo, OPS.lineTo], [0, 0, 10, 0]], [], [], [[1, 0, 0, 1, 300, 0], null],
    [[OPS.moveTo, OPS.lineTo], [0, 0, 0, 10]], [], [], [[OPS.rectangle], [0, 0, 500, 500]], []];
  const r = P.opsToEntities(fn, args, OPS, [1, 0, 0, 1, 0, 0], 1, 'PDF');
  assert.equal(r.ents.length, 2);
  close(r.ents[0].x1, 100); close(r.ents[0].x2, 120);
  close(r.ents[1].x1, 300); close(r.ents[1].y2, 10);
});

test('fills become solid hatches, colours other than black are kept, images are counted', () => {
  const fn = [OPS.setFillRGBColor, OPS.constructPath, OPS.fill, OPS.setStrokeRGBColor, OPS.constructPath, OPS.stroke, OPS.paintImageXObject];
  const args = [[255, 0, 0], [[OPS.moveTo, OPS.lineTo, OPS.lineTo, OPS.closePath], [0, 0, 10, 0, 0, 10]], [], [0, 0, 0], [[OPS.moveTo, OPS.lineTo], [0, 0, 5, 5]], [], ['img1', 10, 10]];
  const r = P.opsToEntities(fn, args, OPS, [1, 0, 0, 1, 0, 0], 1, 'PDF');
  assert.equal(r.ents[0].type, 'hatch'); assert.equal(r.ents[0].pattern, 'SOLID'); assert.equal(r.ents[0].color, '#ff0000');
  assert.equal(r.ents[1].color, undefined);
  assert.equal(r.stats.images, 1);
  // all objects are valid drawing objects
  let d = M.createDoc(); d = M.addLayer(d, 'PDF', {}).doc;
  r.ents.forEach(e => { const x = M.addEntity(d, e); assert.equal(x.errors.length, 0); d = x.doc; });
});

test('text items keep their place and size (12 pt = 4.23 mm on paper)', () => {
  const t = P.textToEntities([{ str: 'AHU-01 ', transform: [12, 0, 0, 12, 72, 770], height: 12 }, { str: '  ', transform: [12, 0, 0, 12, 0, 0] }], VT, k, 'PDF');
  assert.equal(t.length, 1); assert.equal(t[0].text, 'AHU-01');
  close(t[0].h, 12 * 25.4 / 72); close(t[0].x, 72 * k); close(t[0].y, 72 * k);
});

test('a cap stops very large pages', () => {
  const fn = [], args = [];
  for (let i = 0; i < 50; i++) { fn.push(OPS.constructPath, OPS.stroke); args.push([[OPS.moveTo, OPS.lineTo], [0, i, 10, i]], []); }
  const r = P.opsToEntities(fn, args, OPS, [1, 0, 0, 1, 0, 0], 1, 'PDF', 20);
  assert.equal(r.ents.length, 20); assert.equal(r.stats.capped, true);
});

test('white fills and strokes (page background, masks) are left out', () => {
  const fn = [OPS.setFillRGBColor, OPS.constructPath, OPS.fill, OPS.setStrokeRGBColor, OPS.constructPath, OPS.stroke];
  const args = [[255, 255, 255], [[OPS.rectangle], [0, 0, 595, 842]], [], [255, 255, 255], [[OPS.moveTo, OPS.lineTo], [0, 0, 5, 5]], []];
  const r = P.opsToEntities(fn, args, OPS, [1, 0, 0, 1, 0, 0], 1, 'PDF');
  assert.equal(r.ents.length, 0);
});

test('a dashed stroke comes in as a dashed line', () => {
  const OPS2 = Object.assign({ setDash: 6 }, OPS);
  const r = P.opsToEntities([OPS2.setDash, OPS2.constructPath, OPS2.stroke], [[[6, 3], 0], [[OPS.moveTo, OPS.lineTo], [0, 0, 50, 0]], []], OPS2, [1, 0, 0, 1, 0, 0], 1, 'PDF');
  assert.equal(r.ents[0].linetype, 'DASHED');
});
