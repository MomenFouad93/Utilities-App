'use strict';
// Drafting geometry and typed input (SPEC 8.2, v1.4). Hand-worked values.
const test = require('node:test');
const assert = require('node:assert/strict');
const UA = require('./load-engine.js')(['js/core/ua.js', 'js/core/strings.js', 'js/cad/symbols.js', 'js/cad/editor.js', 'js/cad/draft.js']);
const D = UA.cad.draft, Mo = UA.cad.model;
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);
const eq = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
const pt = (p, x, y, tol) => { close(p.x, x, tol); close(p.y, y, tol); };

test('typed input forms are recognised', () => {
  eq(D.parseInput('3000'), { kind: 'num', v: 3000 });
  eq(D.parseInput('3000<45'), { kind: 'polar', d: 3000, a: 45 });
  eq(D.parseInput('@1000,500'), { kind: 'rel', dx: 1000, dy: 500 });
  eq(D.parseInput('@-200,0'), { kind: 'rel', dx: -200, dy: 0 });
  eq(D.parseInput('1000,500'), { kind: 'abs', x: 1000, y: 500 });
  eq(D.parseInput('d600'), { kind: 'diam', v: 600 });
  assert.equal(D.parseInput('pl').cmd, 'pline');
  assert.equal(D.parseInput('').kind, 'enter');
  assert.equal(D.parseInput('3000<<').kind, 'bad');
});

test('Arabic digits, separators and Arabic keyboard letters are accepted', () => {
  eq(D.parseInput('٣٠٠٠'), { kind: 'num', v: 3000 });
  eq(D.parseInput('@١٠٠٠،٥٠٠'), { kind: 'rel', dx: 1000, dy: 500 });
  eq(D.parseInput('٢٫٥'), { kind: 'num', v: 2.5 });
  assert.equal(D.parseInput('م').cmd, 'line');        // key L on an Arabic layout
  assert.equal(D.parseInput('حم').cmd, 'pline');      // P L
  assert.equal(D.parseInput('ؤ').cmd, 'circle');      // C
});

test('angles and Y are as in AutoCAD: counter-clockwise, Y up', () => {
  const o = { x: 0, y: 0 };
  // 90 degrees points up on screen, which is -y in the y-down model
  pt(D.resolvePoint(D.parseInput('1000<90'), o, null, false), 0, -1000, 1e-9);
  pt(D.resolvePoint(D.parseInput('1000<0'), o, null, false), 1000, 0, 1e-9);
  pt(D.resolvePoint(D.parseInput('@0,1000'), o, null, false), 0, -1000);
  pt(D.resolvePoint(D.parseInput('500,250'), null, null, false), 500, -250);
  close(D.userAngle(o, { x: 0, y: -10 }), 90);
  close(D.userAngle(o, { x: -10, y: 0 }), 180);
  const m = D.measure(o, { x: 3000, y: -4000 });
  close(m.dist, 5000); close(m.dx, 3000); close(m.dy, 4000); close(m.angle, 53.1301023542, 1e-6);
});

test('direct distance follows the cursor, and Ortho snaps it to an axis', () => {
  const base = { x: 100, y: 100 }, cursor = { x: 400, y: 140 };
  const free = D.resolvePoint(D.parseInput('1000'), base, cursor, false);
  close(Math.hypot(free.x - 100, free.y - 100), 1000);
  pt(D.resolvePoint(D.parseInput('1000'), base, cursor, true), 1100, 100);
  pt(D.orthoPoint(base, { x: 120, y: 900 }), 100, 900);
  assert.equal(D.resolvePoint(D.parseInput('1000'), null, cursor, false), null);
});

test('arc through three points: centre, radius and sweep direction', () => {
  // quarter circle radius 1000 centred at the origin, through (1000,0), (707,-707), (0,-1000) in the model
  const a = D.arcFrom3({ x: 1000, y: 0 }, { x: 707.1068, y: -707.1068 }, { x: 0, y: -1000 });
  close(a.cx, 0, 1e-3); close(a.cy, 0, 1e-3); close(a.r, 1000, 1e-3);
  close(Mo.arcSweep(a.a1, a.a2), 90, 1e-3);
  // the same points in reverse order give the same arc
  const b = D.arcFrom3({ x: 0, y: -1000 }, { x: 707.1068, y: -707.1068 }, { x: 1000, y: 0 });
  close(Mo.arcSweep(b.a1, b.a2), 90, 1e-3);
  // the long way round when the middle point is on the other side
  const c = D.arcFrom3({ x: 1000, y: 0 }, { x: -1000, y: 0 }, { x: 0, y: -1000 });
  close(Mo.arcSweep(c.a1, c.a2), 270, 1e-3);
  assert.equal(D.arcFrom3({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }), null);
});

test('polygon and freehand simplification', () => {
  const p = D.polygonPts({ x: 0, y: 0 }, { x: 1000, y: 0 }, 6);
  assert.equal(p.length, 6);
  p.forEach(q => close(Math.hypot(q[0], q[1]), 1000, 1e-9));
  const pts = []; for (let i = 0; i <= 100; i++) pts.push([i * 10, (i % 2) * 0.5]);
  const s = D.simplify(pts, 2);
  assert.equal(s.length, 2);
});

test('rotate 90° counter-clockwise, mirror, scale and move', () => {
  const line = { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 1000, y2: 0 };
  const rot = D.transformOp('rotate', { x: 0, y: 0 }, null, 90);
  const r = D.transformEntity(line, rot.T, rot.info);
  close(r.x2, 0, 1e-9); close(r.y2, -1000, 1e-9);                     // now points up
  const mir = D.transformOp('mirror', { x: 0, y: 0 }, { x: 0, y: 1000 });  // vertical axis
  const m = D.transformEntity(line, mir.T, mir.info);
  close(m.x2, -1000, 1e-9);
  const sc = D.transformOp('scale', { x: 0, y: 0 }, null, 2);
  const circ = D.transformEntity({ type: 'circle', layer: 'draft', cx: 100, cy: 0, r: 50 }, sc.T, sc.info);
  close(circ.cx, 200); close(circ.r, 100);
  const mv = D.transformOp('move', { x: 0, y: 0 }, { x: 10, y: 20 });
  const pl = D.transformEntity({ type: 'pline', layer: 'draft', pts: [[0, 0], [5, 5]] }, mv.T, mv.info);
  eq(pl.pts, [[10, 20], [15, 25]]);
});

test('a rectangle stays a rectangle at 90° and becomes a polyline at 30°', () => {
  const rect = { type: 'rect', layer: 'walls', x: 0, y: 0, w: 4000, h: 2000 };
  const r90 = D.transformOp('rotate', { x: 0, y: 0 }, null, 90);
  const a = D.transformEntity(rect, r90.T, r90.info);
  assert.equal(a.type, 'rect'); close(a.w, 2000, 1e-6); close(a.h, 4000, 1e-6);
  const r30 = D.transformOp('rotate', { x: 0, y: 0 }, null, 30);
  const b = D.transformEntity(rect, r30.T, r30.info);
  assert.equal(b.type, 'pline'); assert.equal(b.closed, true); assert.equal(b.pts.length, 4);
});

test('arc angles follow rotate and mirror', () => {
  const arc = { type: 'arc', layer: 'draft', cx: 0, cy: 0, r: 100, a1: 0, a2: 90 };
  const rot = D.transformOp('rotate', { x: 0, y: 0 }, null, 90);
  const r = D.transformEntity(arc, rot.T, rot.info);
  close(r.a1, 270); close(r.a2, 0); close(Mo.arcSweep(r.a1, r.a2), 90);
  const mir = D.transformOp('mirror', { x: 0, y: 0 }, { x: 100, y: 0 });   // horizontal axis
  const m = D.transformEntity(arc, mir.T, mir.info);
  close(Mo.arcSweep(m.a1, m.a2), 90);
  close(m.a1, 270); close(m.a2, 0);
});

test('offset: line, circle inside and outside, rectangle, polyline corner', () => {
  const line = { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 1000, y2: 0 };
  const up = D.offsetEntity(line, 200, { x: 500, y: -50 }).ent;
  close(up.y1, -200); close(up.y2, -200);
  const down = D.offsetEntity(line, 200, { x: 500, y: 50 }).ent;
  close(down.y1, 200);
  const c = { type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 500 };
  close(D.offsetEntity(c, 100, { x: 1000, y: 0 }).ent.r, 600);
  close(D.offsetEntity(c, 100, { x: 10, y: 0 }).ent.r, 400);
  assert.equal(D.offsetEntity(c, 600, { x: 10, y: 0 }).err, 'cad.err.offsetTooBig');
  const rect = { type: 'rect', layer: 'draft', x: 0, y: 0, w: 1000, h: 500 };
  const big = D.offsetEntity(rect, 100, { x: -50, y: -50 }).ent;
  eq([big.x, big.y, big.w, big.h], [-100, -100, 1200, 700]);
  const L = { type: 'pline', layer: 'draft', pts: [[0, 0], [1000, 0], [1000, 1000]], closed: false };
  const o = D.offsetEntity(L, 100, { x: 500, y: 50 }).ent;   // inside the corner
  eq(o.pts.map(q => q.map(v => Math.round(v))), [[0, 100], [900, 100], [900, 1000]]);
});

test('explode: rectangle to 4 lines, open polyline to n-1 lines', () => {
  assert.equal(D.explodeEntity({ type: 'rect', layer: 'walls', x: 0, y: 0, w: 10, h: 5 }).length, 4);
  assert.equal(D.explodeEntity({ type: 'pline', layer: 'draft', pts: [[0, 0], [1, 0], [1, 1]] }).length, 2);
  assert.equal(D.explodeEntity({ type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 1 }), null);
});

function doc(ents) {
  let d = Mo.createDoc();
  ents.forEach(e => { d = Mo.addEntity(d, e).doc; });
  return d;
}

test('trim cuts the clicked part of a line between its nearest crossings', () => {
  const d = doc([
    { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 1000, y2: 0 },
    { type: 'line', layer: 'draft', x1: 300, y1: -100, x2: 300, y2: 100 },
    { type: 'line', layer: 'draft', x1: 700, y1: -100, x2: 700, y2: 100 }
  ]);
  const target = d.entities[0];
  const mid = D.trimLine(d, target, { x: 500, y: 0 });
  assert.equal(mid.lines.length, 2);
  close(mid.lines[0].x2, 300); close(mid.lines[1].x1, 700);
  const end = D.trimLine(d, target, { x: 900, y: 0 });
  assert.equal(end.lines.length, 1); close(end.lines[0].x2, 700);
  const alone = doc([{ type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 10, y2: 0 }]);
  assert.equal(D.trimLine(alone, alone.entities[0], { x: 5, y: 0 }).err, 'cad.err.trimNone');
});

test('trim against a circle', () => {
  const d = doc([
    { type: 'line', layer: 'draft', x1: -1000, y1: 0, x2: 1000, y2: 0 },
    { type: 'circle', layer: 'draft', cx: 0, cy: 0, r: 500 }
  ]);
  const r = D.trimLine(d, d.entities[0], { x: 0, y: 0 });
  assert.equal(r.lines.length, 2);
  close(r.lines[0].x2, -500, 1e-6); close(r.lines[1].x1, 500, 1e-6);
});

test('object snap finds endpoint, midpoint, centre and intersection', () => {
  const d = doc([
    { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 1000, y2: 0 },
    { type: 'line', layer: 'draft', x1: 400, y1: -500, x2: 400, y2: 500 },
    { type: 'circle', layer: 'draft', cx: 3000, cy: 0, r: 200 }
  ]);
  let s = D.findSnap(d, { x: 990, y: 8 }, 30);
  assert.equal(s.kind, 'end'); close(s.x, 1000);
  s = D.findSnap(d, { x: 405, y: 5 }, 30);
  assert.equal(s.kind, 'int'); close(s.x, 400); close(s.y, 0);
  s = D.findSnap(d, { x: 505, y: 4 }, 30);
  assert.equal(s.kind, 'mid'); close(s.x, 500);
  s = D.findSnap(d, { x: 3010, y: 5 }, 30);
  assert.equal(s.kind, 'center');
  assert.equal(D.findSnap(d, { x: 2000, y: 2000 }, 30), null);
});

test('window selection takes whole objects; crossing also takes objects the box touches', () => {
  const d = doc([
    { type: 'line', layer: 'draft', x1: 0, y1: 0, x2: 100, y2: 0 },
    { type: 'line', layer: 'draft', x1: 0, y1: 50, x2: 1000, y2: 50 },
    { type: 'circle', layer: 'draft', cx: 5000, cy: 5000, r: 10 }
  ]);
  eq(D.entitiesInBox(d, { x: -10, y: -10 }, { x: 200, y: 100 }, false), [1]);
  eq(D.entitiesInBox(d, { x: -10, y: -10 }, { x: 200, y: 100 }, true), [1, 2]);
});

test('new entity types validate, draw, hit-test, move and survive a JSON round trip', () => {
  let d = doc([
    { type: 'circle', cx: 0, cy: 0, r: 100 },
    { type: 'arc', cx: 0, cy: 0, r: 200, a1: 0, a2: 90 },
    { type: 'pline', pts: [[0, 0], [100, 0], [100, 100]], closed: true },
    { type: 'spline', pts: [[0, 0], [100, 50], [200, 0], [300, 80]] }
  ]);
  assert.equal(d.entities.length, 4);
  d.entities.forEach(e => assert.equal(e.layer, 'draft'));
  assert.equal(Mo.hitTest(d, 0, 100, 3), 1);   // a point on the circle only
  assert.ok(Mo.primitives(d, d.entities[1])[0].pts.length > 10);
  const moved = Mo.moveEntities(d, [1, 3], 10, 0);
  close(moved.entities[0].cx, 10); eq(moved.entities[2].pts[1], [110, 0]);
  const back = Mo.deserialize(Mo.serialize(d));
  assert.equal(back.ok, true); assert.equal(back.doc.entities.length, 4);
  assert.equal(Mo.addEntity(d, { type: 'circle', cx: 0, cy: 0, r: 0 }).errors.length, 1);
  assert.equal(Mo.addEntity(d, { type: 'pline', pts: [[0, 0]] }).errors.length, 1);
  const sheet = Mo.buildSheet(d, {});
  assert.ok(sheet.items.some(it => it.type === 'circle'));
});

test('properties: rectangle area, circle area, polyline length', () => {
  const p = D.properties({ type: 'rect', x: 0, y: 0, w: 4000, h: 2500 });
  close(p.find(x => x.key === 'cad.prop.area').value, 10);
  const c = D.properties({ type: 'circle', cx: 0, cy: 0, r: 1000 });
  close(c.find(x => x.key === 'cad.prop.area').value, Math.PI);
  const l = D.properties({ type: 'pline', pts: [[0, 0], [3000, 0], [3000, 4000]], closed: true });
  close(l.find(x => x.key === 'cad.prop.length').value, 12000);
  close(l.find(x => x.key === 'cad.prop.area').value, 6);
});
