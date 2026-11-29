'use strict';
// Editing operations v1.5 (docs/drawing-acceptance.md section 3 and 4). Hand-worked values.
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')(['js/core/ua.js', 'js/core/strings.js', 'js/cad/symbols.js', 'js/cad/editor.js', 'js/cad/draft.js']);
const M = UA.cad.model, D = UA.cad.draft;
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const J = (x) => JSON.parse(JSON.stringify(x));
function doc(ents) { let d = M.createDoc(); ents.forEach(e => { const r = M.addEntity(d, e); assert.equal(r.errors.length, 0, JSON.stringify(r.errors)); d = r.doc; }); return d; }
const L = (x1, y1, x2, y2) => ({ type: 'line', layer: 'draft', x1, y1, x2, y2 });

test('trim a circle between two lines leaves the far arc', () => {
  const d = doc([{ type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 1000 }, L(-2000, 0, 2000, 0)]);
  const r = D.trimEntity(d, d.entities[0], { x: 0, y: -1000 });        // click the top half (model y up = -y)
  assert.equal(r.ents.length, 1); assert.equal(r.ents[0].type, 'arc');
  close(M.arcSweep(r.ents[0].a1, r.ents[0].a2), 180, 1e-6);
  close(r.ents[0].a1, 0, 1e-6); close(r.ents[0].a2, 180, 1e-6);     // the remaining half is the bottom (model +y)
});

test('trim an arc and an open polyline segment', () => {
  const d = doc([{ type: 'arc', layer: 'draft', cx: 0, cy: 0, r: 1000, a1: 0, a2: 180 }, L(0, -2000, 0, 2000)]);
  const r = D.trimEntity(d, d.entities[0], { x: 707, y: 707 });
  assert.equal(r.ents.length, 1); close(r.ents[0].a1, 90, 1e-6); close(r.ents[0].a2, 180, 1e-6);
  const p = doc([{ type: 'pline', layer: 'draft', pts: [[0, 0], [2000, 0], [2000, 2000]] }, L(1000, -500, 1000, 500)]);
  const t = D.trimEntity(p, p.entities[0], { x: 500, y: 0 });
  assert.equal(t.ents.length, 1); assert.equal(JSON.stringify(t.ents[0].pts.map(q => q.map(Math.round))), JSON.stringify([[1000, 0], [2000, 0], [2000, 2000]]));
});

test('trim a rectangle side between two crossing lines opens it into a polyline', () => {
  const d = doc([{ type: 'rect', layer: 'draft', x: 0, y: 0, w: 3000, h: 1000 }, L(1000, -500, 1000, 500), L(2000, -500, 2000, 500)]);
  const r = D.trimEntity(d, d.entities[0], { x: 1500, y: 0 });
  assert.equal(r.ents.length, 1); assert.equal(r.ents[0].type, 'pline'); assert.equal(r.ents[0].closed, false);
  const pts = r.ents[0].pts.map(q => q.map(Math.round));
  assert.equal(JSON.stringify(pts[0]), JSON.stringify([2000, 0])); assert.equal(JSON.stringify(pts[pts.length - 1]), JSON.stringify([1000, 0]));
});

test('extend a line and an arc to the nearest boundary', () => {
  const d = doc([L(0, 0, 1000, 0), L(3000, -500, 3000, 500), L(5000, -500, 5000, 500)]);
  const r = D.extendEntity(d, d.entities[0], { x: 900, y: 0 });
  close(r.ent.x2, 3000); close(r.ent.x1, 0);
  assert.equal(D.extendEntity(doc([L(0, 0, 1, 0)]), doc([L(0, 0, 1, 0)]).entities[0], { x: 1, y: 0 }).err, 'cad.err.extendNone');
  const a = doc([{ type: 'arc', layer: 'draft', cx: 0, cy: 0, r: 1000, a1: 0, a2: 45 }, L(0, 0, 0, 2000)]);
  const ra = D.extendEntity(a, a.entities[0], { x: 700, y: 700 });
  close(ra.ent.a2, 90, 1e-6);
});

test('fillet two perpendicular lines with radius 500, and a sharp corner with 0', () => {
  const l1 = L(0, 0, 2000, 0), l2 = L(3000, 1000, 3000, 3000);
  const r = D.filletLines(l1, l2, { x: 500, y: 0 }, { x: 3000, y: 2500 }, 500);
  assert.equal(r.ents.length, 3);
  close(r.ents[0].x2, 2500); close(r.ents[0].y2, 0);           // tangent point on line 1
  close(r.ents[1].x2, 3000); close(r.ents[1].y2, 500);         // tangent point on line 2
  const arc = r.ents[2]; close(arc.cx, 2500); close(arc.cy, 500); close(arc.r, 500); close(M.arcSweep(arc.a1, arc.a2), 90, 1e-6);
  const z = D.filletLines(l1, l2, { x: 500, y: 0 }, { x: 3000, y: 2500 }, 0);
  close(z.ents[0].x2, 3000); close(z.ents[1].y2, 0);
  assert.equal(D.filletLines(L(0, 0, 1, 0), L(0, 5, 1, 5), { x: 0, y: 0 }, { x: 0, y: 5 }, 1).err, 'cad.err.parallel');
});

test('chamfer 300 x 200', () => {
  const r = D.chamferLines(L(0, 0, 2000, 0), L(2000, 0, 2000, 2000), { x: 100, y: 0 }, { x: 2000, y: 1500 }, 300, 200);
  close(r.ents[0].x2, 1700); close(r.ents[1].y2, 200);
  close(r.ents[2].x1, 1700); close(r.ents[2].y2, 200);
});

test('break a line between two points, and at one point', () => {
  const two = D.breakEntity(L(0, 0, 3000, 0), { x: 1000, y: 0 }, { x: 2000, y: 0 });
  assert.equal(two.ents.length, 2); close(two.ents[0].x2, 1000); close(two.ents[1].x1, 2000);
  const one = D.breakEntity(L(0, 0, 3000, 0), { x: 1200, y: 0 }, { x: 1200, y: 0 });
  assert.equal(one.ents.length, 2); close(one.ents[0].x2, 1200); close(one.ents[1].x1, 1200);
  const c = D.breakEntity({ type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 100 }, { x: 100, y: 0 }, { x: 0, y: 100 });
  assert.equal(c.ents[0].type, 'arc');
});

test('join three touching lines into one polyline, closed when it meets itself', () => {
  const r = D.joinEntities([L(0, 0, 1000, 0), L(1000, 1000, 1000, 0), L(1000, 1000, 0, 1000)]);
  assert.equal(r.ent.type, 'pline'); assert.equal(r.ent.pts.length, 4); assert.equal(r.used, 3);
  const c = D.joinEntities([L(0, 0, 10, 0), L(10, 0, 10, 10), L(10, 10, 0, 0)]);
  assert.equal(c.ent.closed, true);
  assert.equal(D.joinEntities([L(0, 0, 1, 0), L(50, 50, 60, 60)]).err, 'cad.err.joinNone');
});

test('stretch moves only the points inside the window', () => {
  const box = { a: { x: 900, y: -100 }, b: { x: 1100, y: 1100 } };
  const r = D.stretchEntity({ type: 'rect', layer: 'draft', x: 0, y: 0, w: 1000, h: 1000 }, box, 500, 0);
  assert.equal(r.type, 'rect'); close(r.w, 1500); close(r.x, 0);
  const l = D.stretchEntity(L(0, 0, 1000, 0), box, 0, 300); close(l.y2, 300); close(l.y1, 0);
  assert.equal(D.stretchEntity(L(0, 0, 10, 0), box, 1, 1), null);
});

test('rectangular and polar arrays', () => {
  const r = D.arrayRect({ type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 50 }, 2, 3, 1000, 500);
  assert.equal(r.length, 5);
  assert.ok(r.some(c => Math.abs(c.cx - 2000) < 1e-9 && Math.abs(c.cy + 500) < 1e-9));
  const p = D.arrayPolar({ type: 'circle', layer: 'draft', cx: 1000, cy: 0, r: 50 }, { x: 0, y: 0 }, 4, 360, true);
  assert.equal(p.length, 3);
  close(p[0].cx, 0, 1e-6); close(p[0].cy, -1000, 1e-6);       // 90 degrees counter-clockwise = up
});

test('grips: line end, rectangle corner, circle radius, polyline vertex', () => {
  const g = D.applyGrip(L(0, 0, 1000, 0), 'p2', { x: 1000, y: 500 }); close(g.y2, 500);
  const r = D.applyGrip({ type: 'rect', layer: 'draft', x: 0, y: 0, w: 100, h: 100 }, 'c2', { x: 300, y: 200 });
  assert.equal(JSON.stringify([r.x, r.y, r.w, r.h]), JSON.stringify([0, 0, 300, 200]));
  close(D.applyGrip({ type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 10 }, 'rad', { x: 0, y: 25 }).r, 25);
  const pl = D.applyGrip({ type: 'pline', layer: 'draft', pts: [[0, 0], [5, 5]] }, 'v1', { x: 9, y: 9 });
  assert.equal(JSON.stringify(pl.pts), JSON.stringify([[0, 0], [9, 9]]));
});

test('blocks: make from a selection, insert counts, explode back to world coordinates', () => {
  let d = doc([L(1000, 1000, 2000, 1000), { type: 'circle', layer: 'draft', cx: 1000, cy: 1000, r: 100 }]);
  const mk = D.makeBlock(d, 'PUMP-01', { x: 1000, y: 1000 }, [1, 2]);
  assert.equal(mk.name, 'PUMP-01'); d = mk.doc;
  assert.equal(d.entities.length, 1); assert.equal(d.entities[0].type, 'insert');
  assert.equal(D.makeBlock(d, 'PUMP-01', { x: 0, y: 0 }, [mk.id]).err, 'cad.err.blockExists');
  d = M.addEntity(d, { type: 'insert', block: 'PUMP-01', x: 5000, y: 0, scale: 2, rot: 0 }).doc;
  assert.equal(D.blockUsage(d)['PUMP-01'], 2);
  const parts = D.explodeAny(d, d.entities[1]);
  const line = parts.find(p => p.type === 'line');
  close(line.x1, 5000); close(line.x2, 7000);
  close(parts.find(p => p.type === 'circle').r, 200);
});

test('explode a rotated insert gives the same geometry that is drawn', () => {
  let d = doc([L(0, 0, 1000, 0)]);
  d = D.makeBlock(d, 'B', { x: 0, y: 0 }, [1]).doc;
  d = M.addEntity(d, { type: 'insert', block: 'B', x: 0, y: 0, scale: 1, rot: 90 }).doc;
  const drawn = M.primitives(d, d.entities[1])[0].pts;
  const line = D.explodeAny(d, d.entities[1])[0];
  close(line.x2, drawn[1][0], 1e-6); close(line.y2, drawn[1][1], 1e-6);
});

test('polar tracking, area of objects, hatch boundary', () => {
  const t = D.polarTrack({ x: 0, y: 0 }, { x: 1000, y: -30 }, 15);
  close(t.angle, 0); close(t.y, 0, 1e-9);
  const u = D.polarTrack({ x: 0, y: 0 }, { x: 710, y: -700 }, 45); close(u.angle, 45);
  assert.equal(D.polarTrack({ x: 0, y: 0 }, { x: 1000, y: -200 }, 45), null);
  close(D.areaOf({ type: 'circle', cx: 0, cy: 0, r: 1000 }), Math.PI * 1e6);
  close(D.areaOf({ type: 'rect', x: 0, y: 0, w: 4000, h: 2500 }), 1e7);
  assert.equal(D.boundaryOf(L(0, 0, 1, 1)), null);
});
