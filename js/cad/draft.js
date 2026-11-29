/* Utilities App - drafting geometry and command input (pure functions, no DOM). Model unit: mm.
 * Namespace: UA.cad.draft. Uses UA.cad.model (js/cad/editor.js) for curve sampling and hit testing.
 * SPEC 8.2 [v1.4].
 *
 * Coordinates. The model is y-down (screen-like). The user works as in AutoCAD: Y up, angles in degrees,
 * counter-clockwise from +X. Conversion happens only here, at the input and readout boundary:
 *   user (X, Y) = model (x, -y);  user angle = atan2(-(dy), dx).
 *
 * Typed input (parseInput):
 *   3000          number: direct distance along the cursor direction, or a radius / angle / factor
 *   3000<45       polar, relative to the base point (or the origin when there is none)
 *   @1000,500     relative to the base point
 *   1000,500      absolute
 *   d600          diameter (circle)
 *   L, PL, C ...  command aliases (ALIASES); C and U also mean Close and Undo inside line and polyline
 *   Arabic-Indic digits, the Arabic comma and decimal sign, and letters typed on an Arabic keyboard
 *   layout are accepted (the key under L types "م").
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.cad = UA.cad || {};
  var M = function () { return UA.cad.model; };
  var EPS = 1e-9;

  var ALIASES = {
    L: 'line', LINE: 'line', PL: 'pline', PLINE: 'pline', REC: 'rect', RECTANG: 'rect', RECTANGLE: 'rect',
    C: 'circle', CIRCLE: 'circle', A: 'arc', ARC: 'arc', SPL: 'spline', SPLINE: 'spline', CURVE: 'spline',
    POL: 'polygon', POLYGON: 'polygon', SK: 'sketch', SKETCH: 'sketch', W: 'wall', WALL: 'wall',
    ROOM: 'room', DIM: 'dim', DLI: 'dim', T: 'text', DT: 'text', TEXT: 'text', DOOR: 'door', WIN: 'window',
    M: 'move', MOVE: 'move', CO: 'copy', CP: 'copy', COPY: 'copy', RO: 'rotate', ROTATE: 'rotate',
    MI: 'mirror', MIRROR: 'mirror', SC: 'scale', SCALE: 'scale', O: 'offset', OFFSET: 'offset',
    TR: 'trim', TRIM: 'trim', X: 'explode', EXPLODE: 'explode', E: 'erase', ERASE: 'erase', DEL: 'erase',
    DI: 'measure', DIST: 'measure', MEA: 'measure', MEASURE: 'measure', P: 'pan', PAN: 'pan',
    Z: 'fit', ZE: 'fit', ZOOM: 'fit', U: 'undo', UNDO: 'undo', REDO: 'redo', SEL: 'select', SELECT: 'select'
  };

  // Standard Arabic (101) keyboard: the Latin key under each Arabic letter.
  var AR_KEYS = {
    'ض': 'Q', 'ص': 'W', 'ث': 'E', 'ق': 'R', 'ف': 'T', 'غ': 'Y', 'ع': 'U', 'ه': 'I', 'خ': 'O', 'ح': 'P',
    'ش': 'A', 'س': 'S', 'ي': 'D', 'ب': 'F', 'ل': 'G', 'ا': 'H', 'ت': 'J', 'ن': 'K', 'م': 'L',
    'ئ': 'Z', 'ء': 'X', 'ؤ': 'C', 'ر': 'V', 'ى': 'N', 'ة': 'M', 'ك': ';', 'ﻻ': 'B', 'لا': 'B'
  };

  function fin(v) { return typeof v === 'number' && isFinite(v); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function round(v, d) { var p = Math.pow(10, d || 0); return Math.round(v * p) / p; }
  function deg(r) { return r * 180 / Math.PI; }
  function rad(d) { return d * Math.PI / 180; }
  function norm360(a) { return ((a % 360) + 360) % 360; }
  function dist(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }

  /* ---------- user <-> model ---------- */
  function toUser(p) { return { x: p.x, y: -p.y }; }
  function fromUser(x, y) { return { x: x, y: -y }; }
  function userAngle(a, b) { return norm360(deg(Math.atan2(-(b.y - a.y), b.x - a.x))); }
  function polarPoint(base, d, userDeg) {
    var r = rad(userDeg);
    return { x: base.x + d * Math.cos(r), y: base.y - d * Math.sin(r) };
  }
  // Ortho: keep the larger of the two components from the base point.
  function orthoPoint(base, p) {
    if (!base) return p;
    return Math.abs(p.x - base.x) >= Math.abs(p.y - base.y) ? { x: p.x, y: base.y } : { x: base.x, y: p.y };
  }
  function measure(a, b) {
    return { dist: dist(a, b), dx: b.x - a.x, dy: -(b.y - a.y), angle: userAngle(a, b) };
  }

  /* ---------- typed input ---------- */
  function normaliseText(raw) {
    var s = String(raw == null ? '' : raw);
    s = s.replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
      .replace(/٫/g, '.').replace(/[،٬]/g, ',').replace(/[−–]/g, '-');
    s = s.replace(/لا/g, 'B');
    s = s.split('').map(function (c) { return AR_KEYS[c] || c; }).join('');
    return s.replace(/\s+/g, '').toUpperCase();
  }

  var NUM = '([-+]?(?:\\d+\\.?\\d*|\\.\\d+))';
  var RE_REL = new RegExp('^@' + NUM + ',' + NUM + '$');
  var RE_POLAR = new RegExp('^(@?)' + NUM + '<' + NUM + '$');
  var RE_ABS = new RegExp('^' + NUM + ',' + NUM + '$');
  var RE_NUM = new RegExp('^' + NUM + '$');
  var RE_DIAM = new RegExp('^D' + NUM + '$');

  function parseInput(raw) {
    var s = normaliseText(raw);
    var m;
    if (s === '') return { kind: 'enter' };
    if ((m = RE_REL.exec(s))) return { kind: 'rel', dx: Number(m[1]), dy: Number(m[2]) };
    if ((m = RE_POLAR.exec(s))) return { kind: 'polar', d: Number(m[2]), a: Number(m[3]) };
    if ((m = RE_ABS.exec(s))) return { kind: 'abs', x: Number(m[1]), y: Number(m[2]) };
    if ((m = RE_NUM.exec(s))) return { kind: 'num', v: Number(m[1]) };
    if ((m = RE_DIAM.exec(s))) return { kind: 'diam', v: Number(m[1]) };
    if (/^[A-Z]+$/.test(s)) return { kind: 'word', w: s, cmd: ALIASES[s] || null };
    return { kind: 'bad', text: String(raw) };
  }

  // A parsed input turned into a model point. base: point the input is relative to (may be null).
  // cursor: current model cursor (for direct distance entry). ortho: constrain direct distance.
  function resolvePoint(parsed, base, cursor, ortho) {
    if (!parsed) return null;
    if (parsed.kind === 'abs') return fromUser(parsed.x, parsed.y);
    if (parsed.kind === 'rel') {
      if (!base) return null;
      return { x: base.x + parsed.dx, y: base.y - parsed.dy };
    }
    if (parsed.kind === 'polar') return polarPoint(base || { x: 0, y: 0 }, parsed.d, parsed.a);
    if (parsed.kind === 'num') {
      if (!base) return null;
      var target = cursor && dist(base, cursor) > EPS ? cursor : { x: base.x + 1, y: base.y };
      if (ortho) target = orthoPoint(base, target);
      var L = dist(base, target);
      if (L < EPS) target = { x: base.x + 1, y: base.y }, L = 1;
      return { x: base.x + (target.x - base.x) / L * parsed.v, y: base.y + (target.y - base.y) / L * parsed.v };
    }
    return null;
  }

  /* ---------- construction ---------- */
  // Arc through three points. Returns {cx, cy, r, a1, a2} in model angles (sweep a1 -> a2 increasing),
  // or null when the points are collinear.
  function arcFrom3(p1, p2, p3) {
    var ax = p1.x, ay = p1.y, bx = p2.x, by = p2.y, cx = p3.x, cy = p3.y;
    var d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    if (Math.abs(d) < EPS) return null;
    var a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
    var ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
    var uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
    var r = Math.hypot(ax - ux, ay - uy);
    var t1 = norm360(deg(Math.atan2(ay - uy, ax - ux)));
    var t2 = norm360(deg(Math.atan2(by - uy, bx - ux)));
    var t3 = norm360(deg(Math.atan2(cy - uy, cx - ux)));
    var sweep13 = norm360(t3 - t1), sweep12 = norm360(t2 - t1);
    if (sweep12 <= sweep13) return { cx: ux, cy: uy, r: r, a1: t1, a2: t3 };
    return { cx: ux, cy: uy, r: r, a1: t3, a2: t1 };
  }

  // Regular polygon, inscribed, with one vertex at the given point.
  function polygonPts(center, vertex, sides) {
    var n = Math.max(3, Math.min(64, Math.round(sides || 6)));
    var r = dist(center, vertex);
    var a0 = Math.atan2(vertex.y - center.y, vertex.x - center.x);
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = a0 + 2 * Math.PI * i / n;
      pts.push([center.x + r * Math.cos(a), center.y + r * Math.sin(a)]);
    }
    return pts;
  }

  // Ramer-Douglas-Peucker simplification for freehand sketches. pts: [[x,y]...]
  function simplify(pts, tol) {
    if (pts.length < 3) return pts.slice();
    var keep = new Array(pts.length);
    keep[0] = keep[pts.length - 1] = true;
    (function rdp(a, b) {
      var dmax = 0, idx = -1;
      for (var i = a + 1; i < b; i++) {
        var dd = M().distToSeg(pts[i][0], pts[i][1], pts[a][0], pts[a][1], pts[b][0], pts[b][1]);
        if (dd > dmax) { dmax = dd; idx = i; }
      }
      if (dmax > tol && idx > 0) { keep[idx] = true; rdp(a, idx); rdp(idx, b); }
    })(0, pts.length - 1);
    return pts.filter(function (q, i) { return keep[i]; });
  }

  /* ---------- transforms (move, copy, rotate, mirror, scale) ---------- */
  // T: model point -> model point. info: {kind:'move'|'rotate'|'mirror'|'scale', deg (user CCW), axisDeg (model), k}
  function rotateFn(base, userDeg) {
    var c = Math.cos(rad(userDeg)), s = Math.sin(rad(userDeg));
    return function (p) {
      var dx = p.x - base.x, dy = p.y - base.y;
      return { x: base.x + dx * c + dy * s, y: base.y - dx * s + dy * c };
    };
  }
  function mirrorFn(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    return function (p) {
      var t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2;
      var fx = a.x + t * dx, fy = a.y + t * dy;
      return { x: 2 * fx - p.x, y: 2 * fy - p.y };
    };
  }
  function scaleFn(base, k) {
    return function (p) { return { x: base.x + (p.x - base.x) * k, y: base.y + (p.y - base.y) * k }; };
  }
  function moveFn(dx, dy) { return function (p) { return { x: p.x + dx, y: p.y + dy }; }; }

  function axisAligned(pts) {
    var xs = {}, ys = {};
    pts.forEach(function (q) { xs[round(q[0], 6)] = true; ys[round(q[1], 6)] = true; });
    return Object.keys(xs).length <= 2 && Object.keys(ys).length <= 2;
  }

  // Returns a new entity (without id) or null when the entity cannot take this transform.
  function transformEntity(e, T, info) {
    var n = clone(e);
    delete n.id;
    var P = function (x, y) { var q = T({ x: x, y: y }); return [q.x, q.y]; };
    var k = info.kind === 'scale' ? info.k : 1;
    if (e.type === 'line' || e.type === 'wall' || e.type === 'dim') {
      var a = P(e.x1, e.y1), b = P(e.x2, e.y2);
      n.x1 = a[0]; n.y1 = a[1]; n.x2 = b[0]; n.y2 = b[1];
    } else if (e.type === 'rect') {
      var c = [P(e.x, e.y), P(e.x + e.w, e.y), P(e.x + e.w, e.y + e.h), P(e.x, e.y + e.h)];
      if (axisAligned(c)) {
        var xs = c.map(function (q) { return q[0]; }), ys = c.map(function (q) { return q[1]; });
        n.x = Math.min.apply(null, xs); n.y = Math.min.apply(null, ys);
        n.w = Math.max.apply(null, xs) - n.x; n.h = Math.max.apply(null, ys) - n.y;
      } else {
        n = { type: 'pline', layer: e.layer, pts: c, closed: true };
      }
    } else if (e.type === 'circle') {
      var cc = P(e.cx, e.cy); n.cx = cc[0]; n.cy = cc[1]; n.r = e.r * Math.abs(k);
    } else if (e.type === 'arc') {
      var ac = P(e.cx, e.cy); n.cx = ac[0]; n.cy = ac[1]; n.r = e.r * Math.abs(k);
      if (info.kind === 'rotate') { n.a1 = norm360(e.a1 - info.deg); n.a2 = norm360(e.a2 - info.deg); }
      else if (info.kind === 'mirror') { n.a1 = norm360(2 * info.axisDeg - e.a2); n.a2 = norm360(2 * info.axisDeg - e.a1); }
    } else if (e.type === 'pline' || e.type === 'spline') {
      n.pts = e.pts.map(function (q) { return P(q[0], q[1]); });
    } else if (e.type === 'text') {
      var tp = P(e.x, e.y); n.x = tp[0]; n.y = tp[1];
    } else if (e.type === 'sym') {
      var sp = P(e.x, e.y); n.x = sp[0]; n.y = sp[1];
      // Symbols keep their size. Rotation follows the transform; a mirror turns them but cannot flip them.
      if (info.kind === 'rotate') n.rot = norm360((e.rot || 0) - info.deg);
      else if (info.kind === 'mirror') n.rot = norm360(2 * info.axisDeg - (e.rot || 0));
    } else {
      return null;
    }
    return n;
  }

  function transformOp(kind, a, b, value) {
    if (kind === 'move' || kind === 'copy') return { T: moveFn(b.x - a.x, b.y - a.y), info: { kind: 'move' } };
    if (kind === 'rotate') return { T: rotateFn(a, value), info: { kind: 'rotate', deg: value } };
    if (kind === 'mirror') return { T: mirrorFn(a, b), info: { kind: 'mirror', axisDeg: deg(Math.atan2(b.y - a.y, b.x - a.x)) } };
    if (kind === 'scale') return { T: scaleFn(a, value), info: { kind: 'scale', k: value } };
    return null;
  }

  /* ---------- offset ---------- */
  function lineIntersect(p1, p2, p3, p4) {
    var d = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
    if (Math.abs(d) < EPS) return null;
    var t = ((p1[0] - p3[0]) * (p3[1] - p4[1]) - (p1[1] - p3[1]) * (p3[0] - p4[0])) / d;
    return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])];
  }
  function side(a, b, p) { return Math.sign((b[0] - a[0]) * (p.y - a[1]) - (b[1] - a[1]) * (p.x - a[0])) || 1; }
  function shiftSeg(a, b, d) {
    var L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    var nx = -(b[1] - a[1]) / L * d, ny = (b[0] - a[0]) / L * d;
    return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]];
  }
  function offsetPolyline(pts, closed, d) {
    var segs = [];
    var n = pts.length;
    var count = closed ? n : n - 1;
    for (var i = 0; i < count; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < EPS) continue;
      segs.push(shiftSeg(a, b, d));
    }
    if (!segs.length) return null;
    var out = [];
    for (var j = 0; j < segs.length; j++) {
      if (!closed && j === 0) { out.push(segs[0][0]); continue; }
      var prev = segs[(j - 1 + segs.length) % segs.length], cur = segs[j];
      out.push(lineIntersect(prev[0], prev[1], cur[0], cur[1]) || cur[0]);
    }
    if (!closed) out.push(segs[segs.length - 1][1]);
    return out;
  }
  function nearestSegIndex(pts, closed, p) {
    var best = 0, bd = Infinity, n = pts.length, count = closed ? n : n - 1;
    for (var i = 0; i < count; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      var dd = M().distToSeg(p.x, p.y, a[0], a[1], b[0], b[1]);
      if (dd < bd) { bd = dd; best = i; }
    }
    return best;
  }
  // Offset entity e by distance d towards the side of point p. Returns {ent} or {err: key}.
  function offsetEntity(e, d, p) {
    if (!(d > 0)) return { err: 'cad.err.offsetDist' };
    var n = clone(e); delete n.id;
    if (e.type === 'line' || e.type === 'wall') {
      var sg = side([e.x1, e.y1], [e.x2, e.y2], p);
      var s = shiftSeg([e.x1, e.y1], [e.x2, e.y2], d * sg);
      n.x1 = s[0][0]; n.y1 = s[0][1]; n.x2 = s[1][0]; n.y2 = s[1][1];
      return { ent: n };
    }
    if (e.type === 'circle' || e.type === 'arc') {
      var out = Math.hypot(p.x - e.cx, p.y - e.cy) > e.r;
      var r = out ? e.r + d : e.r - d;
      if (!(r > 0)) return { err: 'cad.err.offsetTooBig' };
      n.r = r;
      return { ent: n };
    }
    if (e.type === 'rect') {
      var inside = p.x > e.x && p.x < e.x + e.w && p.y > e.y && p.y < e.y + e.h;
      var g = inside ? -d : d;
      if (e.w + 2 * g <= 0 || e.h + 2 * g <= 0) return { err: 'cad.err.offsetTooBig' };
      n.x = e.x - g; n.y = e.y - g; n.w = e.w + 2 * g; n.h = e.h + 2 * g;
      return { ent: n };
    }
    if (e.type === 'pline') {
      var i = nearestSegIndex(e.pts, !!e.closed, p);
      var a = e.pts[i], b = e.pts[(i + 1) % e.pts.length];
      var pts = offsetPolyline(e.pts, !!e.closed, d * side(a, b, p));
      if (!pts) return { err: 'cad.err.offsetType' };
      n.pts = pts;
      return { ent: n };
    }
    return { err: 'cad.err.offsetType' };
  }

  /* ---------- explode ---------- */
  function explodeEntity(e) {
    var path = null;
    if (e.type === 'rect' || e.type === 'pline') path = M().pathOf(e);
    if (!path) return null;
    var lines = [], pts = path.pts, n = pts.length;
    var count = path.closed ? n : n - 1;
    for (var i = 0; i < count; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < EPS) continue;
      lines.push({ type: 'line', layer: e.layer, x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
    }
    return lines;
  }

  /* ---------- intersections and trim ---------- */
  // Segment parameters t (0..1 on segment a-b) where it meets segment c-d.
  function segSegT(a, b, c, d) {
    var r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
    var den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < EPS) return null;
    var t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
    var u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    if (u < -1e-9 || u > 1 + 1e-9) return null;
    return t;
  }
  // Parameters t on segment a-b where it meets the circle (cx, cy, r); arc limits checked by caller.
  function segCircleT(a, b, cx, cy, r) {
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var fx = a[0] - cx, fy = a[1] - cy;
    var A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r;
    var disc = B * B - 4 * A * C;
    if (A < EPS || disc < 0) return [];
    var sq = Math.sqrt(disc);
    return [(-B - sq) / (2 * A), (-B + sq) / (2 * A)];
  }
  function onArc(e, x, y) {
    if (e.type !== 'arc') return true;
    var a = norm360(deg(Math.atan2(y - e.cy, x - e.cx)));
    return norm360(a - e.a1) <= M().arcSweep(e.a1, e.a2) + 1e-6;
  }
  // Cutting segments of an entity (walls cut at both faces).
  function cutSegments(doc, e) {
    if (e.type === 'wall') {
      var prim = M().primitives(doc, e)[0];
      if (!prim) return [];
      var q = prim.pts;
      return [[q[0], q[1]], [q[3], q[2]]];
    }
    if (e.type === 'dim' || e.type === 'text' || e.type === 'sym' || e.type === 'circle' || e.type === 'arc') return [];
    var path = M().pathOf(e);
    if (!path) return [];
    var segs = [], pts = path.pts, n = pts.length;
    for (var i = 0; i + 1 < n; i++) segs.push([pts[i], pts[i + 1]]);
    if (path.closed && n > 2) segs.push([pts[n - 1], pts[0]]);
    return segs;
  }
  // Trim the part of line `e` that contains point p, between its nearest intersections with the other
  // visible entities. Returns {lines:[...new line entities]} or {err: key}. Lines only (explode others first).
  function trimLine(doc, e, p) {
    if (e.type !== 'line') return { err: 'cad.err.trimType' };
    var a = [e.x1, e.y1], b = [e.x2, e.y2];
    var L2 = (b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]);
    if (L2 < EPS) return { err: 'cad.err.trimType' };
    var tc = ((p.x - a[0]) * (b[0] - a[0]) + (p.y - a[1]) * (b[1] - a[1])) / L2;
    var ts = [];
    doc.entities.forEach(function (o) {
      if (o.id === e.id || !M().isSelectable(doc, o, { includeLocked: true })) return;
      cutSegments(doc, o).forEach(function (sg) {
        var t = segSegT(a, b, sg[0], sg[1]);
        if (t !== null) ts.push(t);
      });
      if (o.type === 'circle' || o.type === 'arc') {
        segCircleT(a, b, o.cx, o.cy, o.r).forEach(function (t) {
          if (onArc(o, a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))) ts.push(t);
        });
      }
    });
    ts = ts.filter(function (t) { return t > 1e-6 && t < 1 - 1e-6; });
    var lo = null, hi = null;
    ts.forEach(function (t) {
      if (t < tc && (lo === null || t > lo)) lo = t;
      if (t > tc && (hi === null || t < hi)) hi = t;
    });
    if (lo === null && hi === null) return { err: 'cad.err.trimNone' };
    var P = function (t) { return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; };
    var out = [];
    var base = clone(e); delete base.id;
    if (lo !== null) { var q = P(lo); out.push(Object.assign({}, base, { x1: a[0], y1: a[1], x2: q[0], y2: q[1] })); }
    if (hi !== null) { var r = P(hi); out.push(Object.assign({}, base, { x1: r[0], y1: r[1], x2: b[0], y2: b[1] })); }
    return { lines: out };
  }

  /* ---------- object snap ---------- */
  function snapCandidates(e) {
    var out = [];
    function add(x, y, kind) { out.push({ x: x, y: y, kind: kind }); }
    function segs(pts, closed) {
      pts.forEach(function (q) { add(q[0], q[1], 'end'); });
      var n = pts.length, count = closed ? n : n - 1;
      for (var i = 0; i < count; i++) {
        var a = pts[i], b = pts[(i + 1) % n];
        add((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 'mid');
      }
    }
    if (e.type === 'line' || e.type === 'dim' || e.type === 'wall') segs([[e.x1, e.y1], [e.x2, e.y2]], false);
    else if (e.type === 'rect' || e.type === 'pline') { var p = M().pathOf(e); segs(p.pts, p.closed); }
    else if (e.type === 'spline') e.pts.forEach(function (q) { add(q[0], q[1], 'end'); });
    else if (e.type === 'circle') {
      add(e.cx, e.cy, 'center');
      [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (u) { add(e.cx + u[0] * e.r, e.cy + u[1] * e.r, 'quad'); });
    } else if (e.type === 'arc') {
      add(e.cx, e.cy, 'center');
      var s = M().arcSweep(e.a1, e.a2);
      [e.a1, e.a1 + s].forEach(function (a) { add(e.cx + e.r * Math.cos(rad(a)), e.cy + e.r * Math.sin(rad(a)), 'end'); });
      var am = e.a1 + s / 2;
      add(e.cx + e.r * Math.cos(rad(am)), e.cy + e.r * Math.sin(rad(am)), 'mid');
    } else if (e.type === 'text' || e.type === 'sym') add(e.x, e.y, 'ins');
    return out;
  }
  var SNAP_RANK = { end: 0, int: 0, center: 1, quad: 1, mid: 2, ins: 2 };

  // Nearest snap point to p within tol (model mm): endpoint, midpoint, center, quadrant, insertion or
  // intersection of line-like entities near p. Returns {x, y, kind} or null.
  function findSnap(doc, p, tol, skipId) {
    var near = doc.entities.filter(function (e) {
      if (e.id === skipId || !M().isSelectable(doc, e, { includeLocked: true })) return false;
      var b = M().entityBounds(doc, e);
      return b && p.x >= b.minX - tol && p.x <= b.maxX + tol && p.y >= b.minY - tol && p.y <= b.maxY + tol;
    });
    var cands = [];
    near.forEach(function (e) { cands = cands.concat(snapCandidates(e)); });
    // intersections among nearby line-like geometry
    var segList = [];
    near.forEach(function (e) {
      var path = e.type === 'wall' ? { pts: [[e.x1, e.y1], [e.x2, e.y2]], closed: false } : M().pathOf(e);
      if (!path || e.type === 'dim') return;
      var pts = path.pts, n = pts.length;
      for (var i = 0; i + 1 < n; i++) segList.push({ id: e.id, a: pts[i], b: pts[i + 1] });
      if (path.closed && n > 2) segList.push({ id: e.id, a: pts[n - 1], b: pts[0] });
    });
    segList = segList.filter(function (s) { return M().distToSeg(p.x, p.y, s.a[0], s.a[1], s.b[0], s.b[1]) <= tol * 2; });
    for (var i = 0; i < segList.length && i < 200; i++) {
      for (var j = i + 1; j < segList.length && j < 200; j++) {
        if (segList[i].id === segList[j].id) continue;
        var t = segSegT(segList[i].a, segList[i].b, segList[j].a, segList[j].b);
        if (t === null || t < -1e-9 || t > 1 + 1e-9) continue;
        var A = segList[i].a, B = segList[i].b;
        cands.push({ x: A[0] + t * (B[0] - A[0]), y: A[1] + t * (B[1] - A[1]), kind: 'int' });
      }
    }
    var best = null, bestScore = Infinity;
    cands.forEach(function (c) {
      var d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d > tol) return;
      var score = d + SNAP_RANK[c.kind] * tol * 0.15;
      if (score < bestScore) { bestScore = score; best = c; }
    });
    return best;
  }

  /* ---------- selection window ---------- */
  // window (crossing=false): entity fully inside; crossing: bounds overlap the box.
  function entitiesInBox(doc, a, b, crossing) {
    var x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
    return doc.entities.filter(function (e) {
      if (!M().isSelectable(doc, e)) return false;
      var bb = M().entityBounds(doc, e);
      if (!bb) return false;
      if (crossing) {
        if (bb.maxX < x1 || bb.minX > x2 || bb.maxY < y1 || bb.minY > y2) return false;
        if (bb.minX >= x1 && bb.maxX <= x2 && bb.minY >= y1 && bb.maxY <= y2) return true;
        // the box must touch the geometry, not only its bounds
        var path = M().pathOf(e);
        if (!path) return true;
        var pts = path.pts, n = pts.length;
        var box = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
        var inBox = function (q) { return q[0] >= x1 && q[0] <= x2 && q[1] >= y1 && q[1] <= y2; };
        for (var i = 0; i < n; i++) if (inBox(pts[i])) return true;
        var count = path.closed ? n : n - 1;
        for (var s = 0; s < count; s++) {
          var A = pts[s], B = pts[(s + 1) % n];
          for (var k = 0; k < 4; k++) {
            var t = segSegT(A, B, box[k], box[(k + 1) % 4]);
            if (t !== null && t >= 0 && t <= 1) return true;
          }
        }
        return false;
      }
      return bb.minX >= x1 && bb.maxX <= x2 && bb.minY >= y1 && bb.maxY <= y2;
    }).map(function (e) { return e.id; });
  }

  /* ---------- properties for the selection panel ---------- */
  function polyLength(pts, closed) {
    var L = 0, n = pts.length;
    for (var i = 0; i + 1 < n; i++) L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if (closed && n > 2) L += Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]);
    return L;
  }
  function polyArea(pts) {
    var s = 0, n = pts.length;
    for (var i = 0; i < n; i++) { var a = pts[i], b = pts[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  }
  // [{key, value, unit}] with keys cad.prop.* (lengths in mm, areas in m², angles in degrees).
  function properties(e) {
    var out = [];
    function add(key, value, unit, digits) { out.push({ key: key, value: value, unit: unit, digits: digits }); }
    if (e.type === 'line' || e.type === 'wall' || e.type === 'dim') {
      var m = measure({ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 });
      add('cad.prop.length', m.dist, 'mm', 0);
      add('cad.prop.angle', m.angle, '°', 1);
      add('cad.prop.dx', m.dx, 'mm', 0);
      add('cad.prop.dy', m.dy, 'mm', 0);
    } else if (e.type === 'rect') {
      add('cad.prop.width', e.w, 'mm', 0); add('cad.prop.height', e.h, 'mm', 0);
      add('cad.prop.perimeter', 2 * (e.w + e.h), 'mm', 0); add('cad.prop.area', e.w * e.h / 1e6, 'm²', 3);
    } else if (e.type === 'circle') {
      add('cad.prop.radius', e.r, 'mm', 1); add('cad.prop.diameter', 2 * e.r, 'mm', 1);
      add('cad.prop.circumference', 2 * Math.PI * e.r, 'mm', 0); add('cad.prop.area', Math.PI * e.r * e.r / 1e6, 'm²', 3);
    } else if (e.type === 'arc') {
      var sw = M().arcSweep(e.a1, e.a2);
      add('cad.prop.radius', e.r, 'mm', 1); add('cad.prop.sweep', sw, '°', 1);
      add('cad.prop.length', Math.PI * e.r * sw / 180, 'mm', 0);
    } else if (e.type === 'pline' || e.type === 'spline') {
      var path = M().pathOf(e);
      add('cad.prop.vertices', e.pts.length, '', 0);
      add('cad.prop.length', polyLength(path.pts, path.closed || (e.type === 'spline' && e.closed)), 'mm', 0);
      if (e.closed) add('cad.prop.area', polyArea(path.pts) / 1e6, 'm²', 3);
    }
    return out;
  }

  UA.cad.draft = {
    ALIASES: ALIASES,
    normaliseText: normaliseText,
    parseInput: parseInput,
    resolvePoint: resolvePoint,
    toUser: toUser,
    fromUser: fromUser,
    userAngle: userAngle,
    polarPoint: polarPoint,
    orthoPoint: orthoPoint,
    measure: measure,
    arcFrom3: arcFrom3,
    polygonPts: polygonPts,
    simplify: simplify,
    transformOp: transformOp,
    transformEntity: transformEntity,
    offsetEntity: offsetEntity,
    explodeEntity: explodeEntity,
    trimLine: trimLine,
    findSnap: findSnap,
    entitiesInBox: entitiesInBox,
    properties: properties,
    polyLength: polyLength,
    polyArea: polyArea
  };
})();
