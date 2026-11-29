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

  // colour, linetype and lineweight overrides travel to objects made from another one (explode, rotate a rectangle)
  function keepStyle(src, o) {
    ['color', 'linetype', 'lw'].forEach(function (k) { if (src[k] !== undefined && src[k] !== null && o[k] === undefined) o[k] = src[k]; });
    return o;
  }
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
        n = keepStyle(e, { type: 'pline', layer: e.layer, pts: c, closed: true });
        if (e.group) n.group = e.group;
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
      else if (info.kind === 'scale' && Math.abs(k) !== 1) {
        // scaling a symbol scales its size parameters (also when a scaled block is exploded)
        var def = UA.cad.symbols && UA.cad.symbols.get(e.sym);
        if (def) {
          n.props = Object.assign({}, e.props || {});
          Object.keys(def.defaults || {}).forEach(function (pk) {
            var v = n.props[pk] !== undefined ? n.props[pk] : def.defaults[pk];
            if (typeof v === 'number') n.props[pk] = v * Math.abs(k);
          });
        }
      }
    } else {
      return transformNew(e, n, P, info, k);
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
      lines.push(keepStyle(e, { type: 'line', layer: e.layer, x1: a[0], y1: a[1], x2: b[0], y2: b[1] }));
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
  var SNAP_RANK = { end: 0, int: 0, center: 1, quad: 1, mid: 2, ins: 2 , perp: 2, tan: 2, near: 6 };

  // Nearest snap point to p within tol (model mm): endpoint, midpoint, center, quadrant, insertion or
  // intersection of line-like entities near p. Returns {x, y, kind} or null.
  // nearNo: leave out the nearest-point snap (it would hide grid points beside every line while grid snap is on)
  function findSnap(doc, p, tol, skipId, base, nearNo) {
    var near = doc.entities.filter(function (e) {
      if (e.id === skipId || !M().isSelectable(doc, e, { includeLocked: true })) return false;
      var b = M().entityBounds(doc, e);
      return b && p.x >= b.minX - tol && p.x <= b.maxX + tol && p.y >= b.minY - tol && p.y <= b.maxY + tol;
    });
    var cands = [];
    near.forEach(function (e) { cands = cands.concat(snapCandidatesOf(doc, e)); });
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
    // perpendicular and tangent from the base point of the running command; nearest point on any object
    segList.forEach(function (sg) {
      var A = sg.a, B = sg.b, dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy;
      if (L2 < EPS) return;
      var tn = ((p.x - A[0]) * dx + (p.y - A[1]) * dy) / L2;
      if (!nearNo && tn >= 0 && tn <= 1) cands.push({ x: A[0] + tn * dx, y: A[1] + tn * dy, kind: 'near' });
      if (base) {
        var tp = ((base.x - A[0]) * dx + (base.y - A[1]) * dy) / L2;
        if (tp >= -1e-9 && tp <= 1 + 1e-9) cands.push({ x: A[0] + tp * dx, y: A[1] + tp * dy, kind: 'perp' });
      }
    });
    near.forEach(function (e) {
      if (e.type !== 'circle' && e.type !== 'arc') return;
      var cx = e.cx, cy = e.cy, r = e.r, dd = Math.hypot(p.x - cx, p.y - cy);
      if (!nearNo && Math.abs(dd - r) <= tol && dd > EPS) cands.push({ x: cx + (p.x - cx) / dd * r, y: cy + (p.y - cy) / dd * r, kind: 'near', arc: e });
      if (base) {
        var bd = Math.hypot(base.x - cx, base.y - cy);
        if (bd > r + EPS) {
          var a0 = Math.atan2(base.y - cy, base.x - cx), da = Math.acos(r / bd);
          [a0 + da, a0 - da].forEach(function (a) { cands.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), kind: 'tan', arc: e }); });
        }
        // perpendicular to a circle: the point on the circle in line with the centre
        if (bd > EPS) [1, -1].forEach(function (sg) { cands.push({ x: cx + sg * (base.x - cx) / bd * r, y: cy + sg * (base.y - cy) / bd * r, kind: 'perp', arc: e }); });
      }
    });
    cands = cands.filter(function (c) {
      if (!c.arc || c.arc.type !== 'arc') return true;
      var ang = Math.atan2(c.y - c.arc.cy, c.x - c.arc.cx) * 180 / Math.PI, sw = M().arcSweep(c.arc.a1, c.arc.a2);
      return norm360(ang - c.arc.a1) <= sw + 1e-6;
    });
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

  /* ====================== v1.5: full AutoCAD-style editing ====================== */
  function P2(q) { return { x: q[0], y: q[1] }; }
  function A2(p) { return [p.x, p.y]; }
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }

  // Snap points for any entity (doc needed for block inserts).
  function snapCandidatesOf(doc, e) {
    var out = snapCandidates(e);
    function add(x, y, kind) { out.push({ x: x, y: y, kind: kind }); }
    if (e.type === 'ellipse') {
      add(e.cx, e.cy, 'center');
      var p = M().ellipsePoints(e);
      [0, 18, 36, 54].forEach(function (i) { add(p[i][0], p[i][1], 'quad'); });
    } else if (e.type === 'leader') e.pts.forEach(function (q) { add(q[0], q[1], 'end'); });
    else if (e.type === 'dimlin' || e.type === 'dimang') { add(e.x1, e.y1, 'end'); add(e.x2, e.y2, 'end'); }
    else if (e.type === 'dimrad') add(e.cx, e.cy, 'center');
    else if (e.type === 'insert') {
      add(e.x, e.y, 'ins');
      M().primitives(doc, e).forEach(function (pr) {
        if (pr.k === 'poly' && pr.pts.length <= 8) pr.pts.forEach(function (q) { add(q[0], q[1], 'end'); });
        else if (pr.k === 'circle') add(pr.cx, pr.cy, 'center');
      });
    }
    return out;
  }

  // Transforms for the v1.5 types (called from transformEntity).
  function transformNew(e, n, P, info, k) {
    if (e.type === 'ellipse') {
      var c = P(e.cx, e.cy); n.cx = c[0]; n.cy = c[1]; n.rx = e.rx * Math.abs(k); n.ry = e.ry * Math.abs(k);
      if (info.kind === 'rotate') n.rot = norm360((e.rot || 0) - info.deg);
      else if (info.kind === 'mirror') n.rot = norm360(2 * info.axisDeg - (e.rot || 0));
      return n;
    }
    if (e.type === 'hatch' || e.type === 'leader') {
      n.pts = e.pts.map(function (q) { return P(q[0], q[1]); });
      if (e.type === 'hatch' && info.kind === 'rotate') n.angle = (e.angle || 0) + info.deg;
      if (e.type === 'hatch' && info.kind === 'mirror') n.angle = norm360(-2 * info.axisDeg - (e.angle || 0));
      return n;
    }
    if (e.type === 'insert') {
      var ip = P(e.x, e.y); n.x = ip[0]; n.y = ip[1];
      if (info.kind === 'rotate') n.rot = norm360((e.rot || 0) - info.deg);
      else if (info.kind === 'mirror') {
        // M(axis) R(rot) F = R(2 axis - rot) F F: the rotation reflects and the flip (local y) toggles
        n.rot = norm360(2 * info.axisDeg - (e.rot || 0));
        if (e.flip) delete n.flip; else n.flip = true;
      } else if (info.kind === 'scale') n.scale = (e.scale || 1) * Math.abs(k);
      return n;
    }
    if (e.type === 'dimlin' || e.type === 'dimang') {
      var a = P(e.x1, e.y1), b = P(e.x2, e.y2);
      n.x1 = a[0]; n.y1 = a[1]; n.x2 = b[0]; n.y2 = b[1];
      if (e.type === 'dimlin') {
        var pp = P(e.px, e.py); n.px = pp[0]; n.py = pp[1];
        if (info.kind === 'rotate' && Math.round(norm360(info.deg) / 90) % 2 === 1) n.dir = e.dir === 'v' ? 'h' : 'v';
      } else {
        var cc = P(e.cx, e.cy); n.cx = cc[0]; n.cy = cc[1]; n.r = e.r * Math.abs(k);
      }
      return n;
    }
    if (e.type === 'dimrad') {
      var rc = P(e.cx, e.cy); n.cx = rc[0]; n.cy = rc[1]; n.r = e.r * Math.abs(k);
      if (info.kind === 'rotate') n.ang = norm360((e.ang || 0) - info.deg);
      else if (info.kind === 'mirror') n.ang = norm360(2 * info.axisDeg - (e.ang || 0));
      return n;
    }
    return null;
  }

  /* ---------- explode (v1.5: also blocks, dimensions, hatches, ellipses) ---------- */
  function explodeAny(doc, e) {
    var simple = explodeEntity(e);
    if (simple) return simple;
    if (e.type === 'insert') {
      var def = doc.blocks && doc.blocks[e.block];
      if (!def) return null;
      var sc = e.scale || 1, b = def.base;
      var opS = transformOp('scale', { x: b[0], y: b[1] }, null, sc);
      var opF = e.flip ? transformOp('mirror', { x: b[0], y: b[1] }, { x: b[0] + 1, y: b[1] }) : null;
      var opR = transformOp('rotate', { x: b[0], y: b[1] }, null, -(e.rot || 0));   // model rot -> user degrees
      var opM = transformOp('move', { x: b[0], y: b[1] }, { x: e.x, y: e.y });
      var out = [];
      def.entities.forEach(function (ch) {
        var c1 = transformEntity(ch, opS.T, opS.info);
        if (c1 && opF) c1 = transformEntity(c1, opF.T, opF.info);
        var c2 = c1 && transformEntity(c1, opR.T, opR.info);
        var c3 = c2 && transformEntity(c2, opM.T, opM.info);
        if (c3) { if (!doc.layers[c3.layer]) c3.layer = e.layer; delete c3.group; out.push(c3); }
      });
      return out;
    }
    if (e.type === 'ellipse' || e.type === 'spline') {
      var path = M().pathOf(e);
      return [keepStyle(e, { type: 'pline', layer: e.layer, pts: path.pts, closed: !!path.closed || e.type === 'ellipse' })];
    }
    if (e.type === 'hatch' || e.type === 'dim' || e.type === 'dimlin' || e.type === 'dimang' || e.type === 'dimrad' || e.type === 'leader') {
      var res = [];
      M().primitives(doc, e).forEach(function (p) {
        if (p.k === 'poly') {
          for (var i = 0; i + 1 < p.pts.length; i++) res.push(keepStyle(e, { type: 'line', layer: e.layer, x1: p.pts[i][0], y1: p.pts[i][1], x2: p.pts[i + 1][0], y2: p.pts[i + 1][1] }));
          if (p.closed) { var z = p.pts.length - 1; res.push(keepStyle(e, { type: 'line', layer: e.layer, x1: p.pts[z][0], y1: p.pts[z][1], x2: p.pts[0][0], y2: p.pts[0][1] })); }
        } else if (p.k === 'text') res.push(keepStyle(e, { type: 'text', layer: e.layer, x: p.x, y: p.y, text: p.text, h: p.h }));
      });
      return res;
    }
    return null;
  }

  /* ---------- geometry of targets and cutters ---------- */
  function circleCircle(c1, c2) {
    var dx = c2.cx - c1.cx, dy = c2.cy - c1.cy, d = Math.hypot(dx, dy);
    if (d < EPS || d > c1.r + c2.r || d < Math.abs(c1.r - c2.r)) return [];
    var a = (c1.r * c1.r - c2.r * c2.r + d * d) / (2 * d), h2 = c1.r * c1.r - a * a;
    var h = h2 > 0 ? Math.sqrt(h2) : 0;
    var mx = c1.cx + a * dx / d, my = c1.cy + a * dy / d;
    return [[mx + h * dy / d, my - h * dx / d], [mx - h * dy / d, my + h * dx / d]];
  }
  // What other objects cut with: segments, plus exact circles and arcs.
  function cutters(doc, skipId) {
    var segs = [], circles = [];
    doc.entities.forEach(function (o) {
      if (o.id === skipId || !M().isSelectable(doc, o, { includeLocked: true })) return;
      if (o.type === 'circle' || o.type === 'arc') { circles.push(o); return; }
      if (o.type === 'ellipse' || o.type === 'spline' || o.type === 'leader') {
        var pth = M().pathOf(o), pp = pth.pts;
        for (var i = 0; i + 1 < pp.length; i++) segs.push([pp[i], pp[i + 1]]);
        if (pth.closed) segs.push([pp[pp.length - 1], pp[0]]);
        return;
      }
      cutSegments(doc, o).forEach(function (s) { segs.push(s); });
    });
    return { segs: segs, circles: circles };
  }
  // Intersection points of a segment a-b (t in [0,1]) with the cutters: returns t values.
  function segHits(a, b, cut, unbounded) {
    var ts = [];
    cut.segs.forEach(function (s) {
      var t = segSegT(a, b, s[0], s[1]);
      if (t !== null && (unbounded || (t >= -1e-9 && t <= 1 + 1e-9))) ts.push(t);
    });
    cut.circles.forEach(function (o) {
      segCircleT(a, b, o.cx, o.cy, o.r).forEach(function (t) {
        if (!unbounded && (t < -1e-9 || t > 1 + 1e-9)) return;
        if (onArc(o, a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))) ts.push(t);
      });
    });
    return ts;
  }
  // Intersection angles (model degrees) of the circle (cx,cy,r) with the cutters.
  function circleHits(cx, cy, r, cut) {
    var angs = [];
    var me = { cx: cx, cy: cy, r: r };
    cut.segs.forEach(function (s) {
      segCircleT(s[0], s[1], cx, cy, r).forEach(function (t) {
        if (t < -1e-9 || t > 1 + 1e-9) return;
        var q = lerp(s[0], s[1], t);
        angs.push(norm360(deg(Math.atan2(q[1] - cy, q[0] - cx))));
      });
    });
    cut.circles.forEach(function (o) {
      circleCircle(me, o).forEach(function (q) {
        if (onArc(o, q[0], q[1])) angs.push(norm360(deg(Math.atan2(q[1] - cy, q[0] - cx))));
      });
    });
    return angs;
  }

  // Polyline as a list of segments with cumulative length.
  function polyParam(pts, closed) {
    var segs = [], L = 0, n = pts.length, count = closed ? n : n - 1;
    for (var i = 0; i < count; i++) {
      var a = pts[i], b = pts[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segs.push({ a: a, b: b, s0: L, len: len }); L += len;
    }
    return { segs: segs, total: L };
  }
  function polyPointAt(pp, s) {
    for (var i = 0; i < pp.segs.length; i++) {
      var g = pp.segs[i];
      if (s <= g.s0 + g.len + 1e-9 || i === pp.segs.length - 1) return lerp(g.a, g.b, g.len ? Math.max(0, Math.min(1, (s - g.s0) / g.len)) : 0);
    }
    return pp.segs[0].a;
  }
  // Vertices of the polyline between arc-length positions s1 < s2.
  function polySlice(pp, s1, s2) {
    var out = [polyPointAt(pp, s1)];
    pp.segs.forEach(function (g) { if (g.s0 > s1 + 1e-9 && g.s0 < s2 - 1e-9) out.push(g.a); });
    out.push(polyPointAt(pp, s2));
    return out;
  }
  function polyProject(pp, p) {
    var best = 0, bd = Infinity;
    pp.segs.forEach(function (g) {
      var dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], L2 = dx * dx + dy * dy;
      var t = L2 ? Math.max(0, Math.min(1, ((p.x - g.a[0]) * dx + (p.y - g.a[1]) * dy) / L2)) : 0;
      var d = Math.hypot(p.x - (g.a[0] + t * dx), p.y - (g.a[1] + t * dy));
      if (d < bd) { bd = d; best = g.s0 + t * g.len; }
    });
    return best;
  }
  function polyHits(pp, cut) {
    var ss = [];
    pp.segs.forEach(function (g) { segHits(g.a, g.b, cut).forEach(function (t) { ss.push(g.s0 + t * g.len); }); });
    return ss;
  }
  function base(e) { var b = clone(e); delete b.id; return b; }

  /* ---------- trim (any line-like object, circle, arc) ---------- */
  // Removes the part of e that contains p, between its nearest crossings. Returns {ents} or {err}.
  function trimEntity(doc, e, p) {
    var cut = cutters(doc, e.id);
    return cutAt(e, p, function (pp) { return polyHits(pp, cut); }, function (cx, cy, r) { return circleHits(cx, cy, r, cut); });
  }
  // shared by trim and break: hitsPoly(pp) -> arc-length positions; hitsCircle(cx,cy,r) -> angles
  function cutAt(e, p, hitsPoly, hitsCircle, forced) {
    var b0 = base(e);
    if (e.type === 'line' || e.type === 'pline' || e.type === 'rect' || e.type === 'wall') {
      var path = e.type === 'line' || e.type === 'wall' ? { pts: [[e.x1, e.y1], [e.x2, e.y2]], closed: false } : M().pathOf(e);
      var pp = polyParam(path.pts, path.closed);
      if (pp.total < EPS) return { err: 'cad.err.trimType' };
      var sp = polyProject(pp, p);
      var ss = forced || hitsPoly(pp).filter(function (s) { return s > 1e-6 && s < pp.total - 1e-6; });
      var lo = null, hi = null;
      ss.forEach(function (s) { if (s < sp && (lo === null || s > lo)) lo = s; if (s > sp && (hi === null || s < hi)) hi = s; });
      var make = function (pts) {
        if (e.type === 'line' || e.type === 'wall') return Object.assign({}, b0, { x1: pts[0][0], y1: pts[0][1], x2: pts[pts.length - 1][0], y2: pts[pts.length - 1][1] });
        return { type: 'pline', layer: e.layer, pts: pts, closed: false, color: e.color, linetype: e.linetype, lw: e.lw };
      };
      if (path.closed) {
        if (ss.length < 2) return { err: 'cad.err.trimNone' };
        // closed: the kept part runs from hi round to lo
        if (lo === null) lo = Math.max.apply(null, ss);
        if (hi === null) hi = Math.min.apply(null, ss);
        var kept = hi < lo ? polySlice(pp, hi, lo) : polySlice(pp, hi, pp.total).concat(polySlice(pp, 0, lo).slice(1));
        return { ents: [clean(make(kept))] };
      }
      if (lo === null && hi === null) return { err: 'cad.err.trimNone' };
      var out = [];
      if (lo !== null) out.push(make(polySlice(pp, 0, lo)));
      if (hi !== null) out.push(make(polySlice(pp, hi, pp.total)));
      return { ents: out.map(clean) };
    }
    if (e.type === 'circle' || e.type === 'arc') {
      var full = e.type === 'circle';
      var a1 = full ? 0 : e.a1, sw = full ? 360 : M().arcSweep(e.a1, e.a2);
      var ap = norm360(deg(Math.atan2(p.y - e.cy, p.x - e.cx)));
      var rel = function (a) { return norm360(a - a1); };
      var rp = rel(ap);
      // a circle has no ends, so a crossing at 0 degrees counts; an arc's own ends do not
      var hs = (forced || hitsCircle(e.cx, e.cy, e.r)).map(rel).filter(function (r) { return full ? r < 360 - 1e-9 : (r > 1e-6 && r < sw - 1e-6); });
      if (full) {
        if (hs.length < 2) return { err: 'cad.err.trimNone' };
        var below = hs.filter(function (r) { return r < rp; }), above = hs.filter(function (r) { return r > rp; });
        var lo2 = below.length ? Math.max.apply(null, below) : Math.max.apply(null, hs);
        var hi2 = above.length ? Math.min.apply(null, above) : Math.min.apply(null, hs);
        return { ents: [{ type: 'arc', layer: e.layer, cx: e.cx, cy: e.cy, r: e.r, a1: norm360(a1 + hi2), a2: norm360(a1 + lo2), color: e.color, linetype: e.linetype, lw: e.lw }].map(clean) };
      }
      var lo3 = null, hi3 = null;
      hs.forEach(function (r) { if (r < rp && (lo3 === null || r > lo3)) lo3 = r; if (r > rp && (hi3 === null || r < hi3)) hi3 = r; });
      if (lo3 === null && hi3 === null) return { err: 'cad.err.trimNone' };
      var res = [];
      if (lo3 !== null) res.push(Object.assign({}, b0, { a1: e.a1, a2: norm360(a1 + lo3) }));
      if (hi3 !== null) res.push(Object.assign({}, b0, { a1: norm360(a1 + hi3), a2: e.a2 }));
      return { ents: res };
    }
    return { err: 'cad.err.trimType' };
  }
  function clean(o) { Object.keys(o).forEach(function (k) { if (o[k] === undefined) delete o[k]; }); return o; }
  // Compatibility with v1.4 callers and tests.
  function trimLine(doc, e, p) {
    if (e.type !== 'line') return { err: 'cad.err.trimType' };
    var r = trimEntity(doc, e, p);
    return r.err ? r : { lines: r.ents };
  }

  /* ---------- extend (line, open polyline end, arc end) to the nearest boundary ---------- */
  function extendEntity(doc, e, p) {
    var cut = cutters(doc, e.id);
    if (e.type === 'line' || e.type === 'pline') {
      var pts = e.type === 'line' ? [[e.x1, e.y1], [e.x2, e.y2]] : e.pts.map(function (q) { return [q[0], q[1]]; });
      if (e.type === 'pline' && e.closed) return { err: 'cad.err.extendType' };
      var n = pts.length;
      var atEnd = Math.hypot(p.x - pts[n - 1][0], p.y - pts[n - 1][1]) < Math.hypot(p.x - pts[0][0], p.y - pts[0][1]);
      var a = atEnd ? pts[n - 2] : pts[1], b = atEnd ? pts[n - 1] : pts[0];
      var best = null;
      segHits(a, b, cut, true).forEach(function (t) { if (t > 1 + 1e-6 && (best === null || t < best)) best = t; });
      if (best === null) return { err: 'cad.err.extendNone' };
      var q = lerp(a, b, best);
      if (atEnd) pts[n - 1] = q; else pts[0] = q;
      var n2 = base(e);
      if (e.type === 'line') { n2.x1 = pts[0][0]; n2.y1 = pts[0][1]; n2.x2 = pts[1][0]; n2.y2 = pts[1][1]; } else n2.pts = pts;
      return { ent: n2 };
    }
    if (e.type === 'arc') {
      var sw = M().arcSweep(e.a1, e.a2);
      var e1 = [e.cx + e.r * Math.cos(rad(e.a1)), e.cy + e.r * Math.sin(rad(e.a1))];
      var e2 = [e.cx + e.r * Math.cos(rad(e.a1 + sw)), e.cy + e.r * Math.sin(rad(e.a1 + sw))];
      var toEnd = Math.hypot(p.x - e2[0], p.y - e2[1]) < Math.hypot(p.x - e1[0], p.y - e1[1]);
      var angs = circleHits(e.cx, e.cy, e.r, cut);
      var bestA = null;
      angs.forEach(function (a) {
        var d = toEnd ? norm360(a - (e.a1 + sw)) : norm360(e.a1 - a);
        if (d > 1e-6 && d < 360 - sw && (bestA === null || d < bestA.d)) bestA = { a: a, d: d };
      });
      if (!bestA) return { err: 'cad.err.extendNone' };
      var n3 = base(e);
      if (toEnd) n3.a2 = norm360(bestA.a); else n3.a1 = norm360(bestA.a);
      return { ent: n3 };
    }
    return { err: 'cad.err.extendType' };
  }

  /* ---------- fillet and chamfer between two lines ---------- */
  // pA, pB: pick points on each line (the kept sides). r = 0 gives a sharp corner.
  function cornerOf(l1, l2, pA, pB) {
    var a1 = [l1.x1, l1.y1], a2 = [l1.x2, l1.y2], b1 = [l2.x1, l2.y1], b2 = [l2.x2, l2.y2];
    var I = lineIntersect(a1, a2, b1, b2);
    if (!I) return null;
    function kept(p1, p2, pick) {
      // the end of the line on the picked side of the corner stays; the direction from I towards it
      var dx = p2[0] - p1[0], dy = p2[1] - p1[1], L2 = dx * dx + dy * dy;
      var tI = ((I[0] - p1[0]) * dx + (I[1] - p1[1]) * dy) / L2, tp = ((pick.x - p1[0]) * dx + (pick.y - p1[1]) * dy) / L2;
      var far = tp >= tI ? p2 : p1;
      var L = Math.hypot(far[0] - I[0], far[1] - I[1]);
      if (L < EPS) { far = tp >= tI ? p1 : p2; L = Math.hypot(far[0] - I[0], far[1] - I[1]); }
      return { far: far, u: [(far[0] - I[0]) / L, (far[1] - I[1]) / L], len: L };
    }
    return { I: I, A: kept(a1, a2, pA), B: kept(b1, b2, pB) };
  }
  function filletLines(l1, l2, pA, pB, r) {
    if (l1.type !== 'line' || l2.type !== 'line') return { err: 'cad.err.filletType' };
    var c = cornerOf(l1, l2, pA, pB);
    if (!c) return { err: 'cad.err.parallel' };
    var la = base(l1), lb = base(l2);
    var set = function (L, far, end) { L.x1 = far[0]; L.y1 = far[1]; L.x2 = end[0]; L.y2 = end[1]; return L; };
    if (!(r > 0)) return { ents: [set(la, c.A.far, c.I), set(lb, c.B.far, c.I)] };
    var cos = c.A.u[0] * c.B.u[0] + c.A.u[1] * c.B.u[1], th = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (th < 1e-6 || Math.PI - th < 1e-6) return { err: 'cad.err.parallel' };
    var d = r / Math.tan(th / 2);
    if (d > c.A.len + 1e-6 || d > c.B.len + 1e-6) return { err: 'cad.err.filletBig' };
    var T1 = [c.I[0] + c.A.u[0] * d, c.I[1] + c.A.u[1] * d], T2 = [c.I[0] + c.B.u[0] * d, c.I[1] + c.B.u[1] * d];
    var bis = [c.A.u[0] + c.B.u[0], c.A.u[1] + c.B.u[1]], bl = Math.hypot(bis[0], bis[1]);
    var h = r / Math.sin(th / 2);
    var C = [c.I[0] + bis[0] / bl * h, c.I[1] + bis[1] / bl * h];
    var t1 = norm360(deg(Math.atan2(T1[1] - C[1], T1[0] - C[0]))), t2 = norm360(deg(Math.atan2(T2[1] - C[1], T2[0] - C[0])));
    var arc = norm360(t2 - t1) <= 180 ? { a1: t1, a2: t2 } : { a1: t2, a2: t1 };
    return { ents: [set(la, c.A.far, T1), set(lb, c.B.far, T2),
      clean({ type: 'arc', layer: l1.layer, cx: C[0], cy: C[1], r: r, a1: arc.a1, a2: arc.a2, color: l1.color, linetype: l1.linetype, lw: l1.lw })] };
  }
  function chamferLines(l1, l2, pA, pB, d1, d2) {
    if (l1.type !== 'line' || l2.type !== 'line') return { err: 'cad.err.filletType' };
    var c = cornerOf(l1, l2, pA, pB);
    if (!c) return { err: 'cad.err.parallel' };
    if (d1 > c.A.len + 1e-6 || d2 > c.B.len + 1e-6) return { err: 'cad.err.filletBig' };
    var C1 = [c.I[0] + c.A.u[0] * d1, c.I[1] + c.A.u[1] * d1], C2 = [c.I[0] + c.B.u[0] * d2, c.I[1] + c.B.u[1] * d2];
    var la = base(l1), lb = base(l2);
    la.x1 = c.A.far[0]; la.y1 = c.A.far[1]; la.x2 = C1[0]; la.y2 = C1[1];
    lb.x1 = c.B.far[0]; lb.y1 = c.B.far[1]; lb.x2 = C2[0]; lb.y2 = C2[1];
    return { ents: [la, lb, clean({ type: 'line', layer: l1.layer, x1: C1[0], y1: C1[1], x2: C2[0], y2: C2[1], color: l1.color, linetype: l1.linetype, lw: l1.lw })] };
  }

  /* ---------- break: remove the part between two points (or split at one point) ---------- */
  function breakEntity(e, p1, p2) {
    if (e.type === 'line' || e.type === 'pline' || e.type === 'rect') {
      var path = e.type === 'line' ? { pts: [[e.x1, e.y1], [e.x2, e.y2]], closed: false } : M().pathOf(e);
      var pp = polyParam(path.pts, path.closed);
      var s1 = polyProject(pp, p1), s2 = polyProject(pp, p2);
      if (s1 > s2) { var t = s1; s1 = s2; s2 = t; }
      if (path.closed && Math.abs(s2 - s1) < 1e-6) return { err: 'cad.err.breakClosed' };
      if (Math.abs(s2 - s1) < 1e-6) {
        // break at a point: two pieces that touch
        var mk = function (pts) {
          if (e.type === 'line') return Object.assign(base(e), { x1: pts[0][0], y1: pts[0][1], x2: pts[pts.length - 1][0], y2: pts[pts.length - 1][1] });
          return clean({ type: 'pline', layer: e.layer, pts: pts, closed: false, color: e.color, linetype: e.linetype, lw: e.lw });
        };
        if (s1 < 1e-6 || s1 > pp.total - 1e-6) return { err: 'cad.err.breakEnd' };
        return { ents: [mk(polySlice(pp, 0, s1)), mk(polySlice(pp, s1, pp.total))] };
      }
      var mid = polyPointAt(pp, (s1 + s2) / 2);
      return cutAt(e, P2(mid), null, null, [s1, s2]);
    }
    if (e.type === 'circle' || e.type === 'arc') {
      var a1 = norm360(deg(Math.atan2(p1.y - e.cy, p1.x - e.cx))), a2 = norm360(deg(Math.atan2(p2.y - e.cy, p2.x - e.cx)));
      if (e.type === 'circle') {
        if (Math.abs(a1 - a2) < 1e-6) return { err: 'cad.err.breakClosed' };
        // AutoCAD removes the part counter-clockwise on screen from the first to the second point
        return { ents: [clean({ type: 'arc', layer: e.layer, cx: e.cx, cy: e.cy, r: e.r, a1: a1, a2: a2, color: e.color, linetype: e.linetype, lw: e.lw })] };
      }
      var midA = rad(e.a1 + M().arcSweep(e.a1, e.a2) / 2);
      if (Math.abs(a1 - a2) < 1e-6) {
        return cutAt(e, { x: e.cx + e.r * Math.cos(midA), y: e.cy + e.r * Math.sin(midA) }, null, null, [a1, a1]);
      }
      var rel = function (a) { return norm360(a - e.a1); };
      var m = (rel(a1) + rel(a2)) / 2 + e.a1;
      return cutAt(e, { x: e.cx + e.r * Math.cos(rad(m)), y: e.cy + e.r * Math.sin(rad(m)) }, null, null, [a1, a2]);
    }
    return { err: 'cad.err.breakType' };
  }

  /* ---------- join touching lines, polylines and arcs into one polyline ---------- */
  function joinEntities(ents, tol) {
    tol = tol || 0.5;
    var chains = ents.map(function (e) {
      if (e.type === 'line') return { e: e, pts: [[e.x1, e.y1], [e.x2, e.y2]] };
      if ((e.type === 'pline' && !e.closed) || e.type === 'arc') return { e: e, pts: M().pathOf(e).pts.map(function (q) { return [q[0], q[1]]; }) };
      return null;
    }).filter(Boolean);
    if (chains.length < 2) return { err: 'cad.err.joinNone' };
    var near = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol; };
    var head = chains.shift(), path = head.pts, used = 1, progress = true, usedIds = [head.e.id];
    while (chains.length && progress) {
      progress = false;
      for (var i = 0; i < chains.length; i++) {
        var c = chains[i].pts, h = path[0], t = path[path.length - 1];
        if (near(t, c[0])) path = path.concat(c.slice(1));
        else if (near(t, c[c.length - 1])) path = path.concat(c.slice().reverse().slice(1));
        else if (near(h, c[c.length - 1])) path = c.concat(path.slice(1));
        else if (near(h, c[0])) path = c.slice().reverse().concat(path.slice(1));
        else continue;
        usedIds.push(chains[i].e.id); chains.splice(i, 1); used++; progress = true; break;
      }
    }
    if (used < 2) return { err: 'cad.err.joinNone' };
    var closed = path.length > 3 && near(path[0], path[path.length - 1]);
    if (closed) path = path.slice(0, -1);
    var first = ents[0];
    return { ent: clean({ type: 'pline', layer: first.layer, pts: path, closed: closed, color: first.color, linetype: first.linetype, lw: first.lw }), used: used, usedIds: usedIds, left: chains.length };
  }

  /* ---------- stretch: move the points inside a crossing window ---------- */
  function stretchEntity(e, box, dx, dy) {
    var x1 = Math.min(box.a.x, box.b.x), x2 = Math.max(box.a.x, box.b.x), y1 = Math.min(box.a.y, box.b.y), y2 = Math.max(box.a.y, box.b.y);
    var inB = function (x, y) { return x >= x1 && x <= x2 && y >= y1 && y <= y2; };
    var n = base(e), moved = false;
    var mv = function (kx, ky) { if (inB(n[kx], n[ky])) { n[kx] += dx; n[ky] += dy; moved = true; } };
    if (e.type === 'line' || e.type === 'wall' || e.type === 'dim' || e.type === 'dimlin' || e.type === 'dimang') {
      mv('x1', 'y1'); mv('x2', 'y2');
      if (e.type === 'dimlin' && inB(e.x1, e.y1) && inB(e.x2, e.y2)) { n.px += dx; n.py += dy; }
      if (e.type === 'dimang') mv('cx', 'cy');
    } else if (e.type === 'pline' || e.type === 'spline' || e.type === 'leader' || e.type === 'hatch') {
      n.pts = e.pts.map(function (q) { if (inB(q[0], q[1])) { moved = true; return [q[0] + dx, q[1] + dy]; } return [q[0], q[1]]; });
    } else if (e.type === 'rect') {
      var c = M().pathOf(e).pts.map(function (q) { if (inB(q[0], q[1])) { moved = true; return [q[0] + dx, q[1] + dy]; } return q; });
      if (!moved) return null;
      if (axisAligned(c)) {
        var xs = c.map(function (q) { return q[0]; }), ys = c.map(function (q) { return q[1]; });
        n.x = Math.min.apply(null, xs); n.y = Math.min.apply(null, ys); n.w = Math.max.apply(null, xs) - n.x; n.h = Math.max.apply(null, ys) - n.y;
      } else { n = keepStyle(e, { type: 'pline', layer: e.layer, pts: c, closed: true }); if (e.group) n.group = e.group; }
      return n;
    } else {
      var kp = e.type === 'circle' || e.type === 'arc' || e.type === 'ellipse' || e.type === 'dimrad' ? ['cx', 'cy'] : ['x', 'y'];
      mv(kp[0], kp[1]);
    }
    return moved ? n : null;
  }

  /* ---------- arrays ---------- */
  function arrayRect(e, rows, cols, dx, dy) {
    var out = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      if (!r && !c) continue;
      var op = transformOp('move', { x: 0, y: 0 }, { x: c * dx, y: -r * dy });   // rows go up (user Y)
      var t = transformEntity(e, op.T, op.info);
      if (t) out.push(t);
    }
    return out;
  }
  function arrayPolar(e, center, count, total, rotateItems) {
    var out = [], step = (Math.abs(total) >= 360 ? total / count : total / Math.max(1, count - 1));
    for (var i = 1; i < count; i++) {
      var op = transformOp('rotate', center, null, step * i);
      var t;
      if (rotateItems) t = transformEntity(e, op.T, op.info);
      else {
        var ref = M().entityBounds({ sheet: { scale: 50 }, layers: {}, blocks: {} }, e);
        var c0 = ref ? { x: (ref.minX + ref.maxX) / 2, y: (ref.minY + ref.maxY) / 2 } : center;
        var q = op.T(c0);
        var mv = transformOp('move', c0, q);
        t = transformEntity(e, mv.T, mv.info);
      }
      if (t) out.push(t);
    }
    return out;
  }

  /* ---------- hatch boundary from a closed object ---------- */
  function boundaryOf(e) {
    if (e.type === 'rect' || e.type === 'ellipse' || (e.type === 'pline' && e.closed) || e.type === 'hatch') return M().pathOf(e).pts;
    if (e.type === 'circle') return M().arcPoints(e.cx, e.cy, e.r, 0, 360).slice(0, -1);
    if (e.type === 'spline' && e.closed) return M().pathOf(e).pts;
    return null;
  }
  function areaOf(e) {
    if (e.type === 'circle') return Math.PI * e.r * e.r;
    if (e.type === 'ellipse') return Math.PI * e.rx * e.ry;
    var b = boundaryOf(e);
    return b ? polyArea(b) : null;
  }

  /* ---------- polar tracking ---------- */
  // Snap p onto the nearest multiple of inc (user degrees) from base when within tolDeg.
  function polarTrack(base, p, inc, tolDeg) {
    if (!base || !(inc > 0)) return null;
    var d = dist(base, p);
    if (d < EPS) return null;
    var a = userAngle(base, p), k = Math.round(a / inc) * inc;
    if (Math.abs(norm360(a - k + 180) - 180) > (tolDeg || 3)) return null;
    var q = polarPoint(base, d * Math.cos(rad(a - k)), k);
    return { x: q.x, y: q.y, angle: norm360(k) };
  }

  /* ---------- grips ---------- */
  function gripsOf(e) {
    var g = [];
    function add(x, y, key) { g.push({ x: x, y: y, key: key }); }
    if (e.type === 'line' || e.type === 'wall' || e.type === 'dim') { add(e.x1, e.y1, 'p1'); add(e.x2, e.y2, 'p2'); add((e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2, 'mid'); }
    else if (e.type === 'rect') { add(e.x, e.y, 'c0'); add(e.x + e.w, e.y, 'c1'); add(e.x + e.w, e.y + e.h, 'c2'); add(e.x, e.y + e.h, 'c3'); }
    else if (e.type === 'circle') { add(e.cx, e.cy, 'center'); add(e.cx + e.r, e.cy, 'rad'); add(e.cx, e.cy - e.r, 'rad'); add(e.cx - e.r, e.cy, 'rad'); add(e.cx, e.cy + e.r, 'rad'); }
    else if (e.type === 'arc') {
      var sw = M().arcSweep(e.a1, e.a2);
      add(e.cx, e.cy, 'center');
      add(e.cx + e.r * Math.cos(rad(e.a1)), e.cy + e.r * Math.sin(rad(e.a1)), 'a1');
      add(e.cx + e.r * Math.cos(rad(e.a1 + sw)), e.cy + e.r * Math.sin(rad(e.a1 + sw)), 'a2');
      add(e.cx + e.r * Math.cos(rad(e.a1 + sw / 2)), e.cy + e.r * Math.sin(rad(e.a1 + sw / 2)), 'rad');
    } else if (e.type === 'ellipse') {
      var ep = M().ellipsePoints(e);
      add(e.cx, e.cy, 'center'); add(ep[0][0], ep[0][1], 'rx'); add(ep[18][0], ep[18][1], 'ry');
    } else if (e.type === 'pline' || e.type === 'spline' || e.type === 'leader' || e.type === 'hatch') e.pts.forEach(function (q, i) { add(q[0], q[1], 'v' + i); });
    else if (e.type === 'dimlin') { add(e.x1, e.y1, 'p1'); add(e.x2, e.y2, 'p2'); add(e.px, e.py, 'pos'); }
    else if (e.type === 'dimang') { add(e.cx, e.cy, 'center'); add(e.x1, e.y1, 'p1'); add(e.x2, e.y2, 'p2'); }
    else if (e.type === 'dimrad') add(e.cx, e.cy, 'center');
    else if (e.type === 'text' || e.type === 'sym' || e.type === 'insert') add(e.x, e.y, 'ins');
    return g;
  }
  // The entity after dragging grip `key` from its place to point q.
  function applyGrip(e, key, q) {
    var n = base(e), g = gripsOf(e).filter(function (x) { return x.key === key; })[0];
    if (!g) return null;
    var dx = q.x - g.x, dy = q.y - g.y;
    if (key === 'p1') { n.x1 = q.x; n.y1 = q.y; }
    else if (key === 'p2') { n.x2 = q.x; n.y2 = q.y; }
    else if (key === 'mid' || key === 'center' || key === 'ins') {
      var op = transformOp('move', g, q);
      var moved = transformEntity(e, op.T, op.info);
      if (moved && e.id !== undefined) delete moved.id;
      return moved;
    } else if (key === 'pos') { n.px = q.x; n.py = q.y; }
    else if (/^c[0-3]$/.test(key)) {
      var i = Number(key[1]), c = M().pathOf(e).pts, opp = c[(i + 2) % 4];
      n.x = Math.min(opp[0], q.x); n.y = Math.min(opp[1], q.y); n.w = Math.abs(q.x - opp[0]); n.h = Math.abs(q.y - opp[1]);
      if (!(n.w > 0 && n.h > 0)) return null;
    } else if (key === 'rad') { n.r = Math.hypot(q.x - e.cx, q.y - e.cy); if (!(n.r > 0)) return null; }
    else if (key === 'a1' || key === 'a2') {
      var a = norm360(deg(Math.atan2(q.y - e.cy, q.x - e.cx)));
      if (key === 'a1') n.a1 = a; else n.a2 = a;
    } else if (key === 'rx' || key === 'ry') {
      var r = Math.hypot(q.x - e.cx, q.y - e.cy);
      if (!(r > 0)) return null;
      n[key] = r;
      if (key === 'rx') n.rot = deg(Math.atan2(q.y - e.cy, q.x - e.cx));
    } else if (/^v\d+$/.test(key)) {
      var vi = Number(key.slice(1));
      n.pts = e.pts.map(function (p, j) { return j === vi ? [q.x, q.y] : [p[0], p[1]]; });
    }
    void dx; void dy;
    return n;
  }

  /* ---------- blocks ---------- */
  function cleanBlockName(name) { return String(name || '').trim().replace(/[<>/\\\\":;?*|=`]/g, '_').slice(0, 60); }
  // New block from entities `ids` with base point; the originals are replaced by one insert. {doc, id} or {err}.
  function makeBlock(doc, name, basePt, ids) {
    var nm = cleanBlockName(name);
    if (!nm) return { err: 'cad.err.blockName' };
    if (doc.blocks && doc.blocks[nm]) return { err: 'cad.err.blockExists' };
    var set = {};
    ids.forEach(function (id) { set[String(id)] = true; });
    var picked = doc.entities.filter(function (e) { return set[String(e.id)]; });
    if (!picked.length) return { err: 'cad.nothingSelected' };
    var next = M().cloneDoc(doc);
    next.blocks = next.blocks || {};
    next.blocks[nm] = { base: [basePt.x, basePt.y], entities: picked.map(function (e) { var c = clone(e); delete c.id; delete c.group; return c; }) };
    next.entities = next.entities.filter(function (e) { return !set[String(e.id)]; });
    var r = M().addEntity(next, { type: 'insert', block: nm, x: basePt.x, y: basePt.y, scale: 1, rot: 0, layer: picked[0].layer });
    if (r.errors.length) return { err: r.errors[0].key };
    return { doc: r.doc, id: r.id, name: nm };
  }
  // Inserts per block: in the drawing and inside other blocks (a block used only inside another one is in use).
  function blockUsage(doc) {
    var used = {};
    function walk(ents) { ents.forEach(function (e) { if (e.type === 'insert') used[e.block] = (used[e.block] || 0) + 1; }); }
    walk(doc.entities);
    Object.keys(doc.blocks || {}).forEach(function (b) { walk(doc.blocks[b].entities); });
    return used;
  }
  // Exact perimeter (circle, ellipse by Ramanujan) or the boundary length; null when the object is not closed.
  function perimeterOf(e) {
    if (e.type === 'circle') return 2 * Math.PI * e.r;
    if (e.type === 'ellipse') { var a = e.rx, b = e.ry, h = Math.pow(a - b, 2) / Math.pow(a + b, 2); return Math.PI * (a + b) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h))); }
    var bd = boundaryOf(e);
    if (!bd) return null;
    var s2 = 0;
    for (var i = 0; i < bd.length; i++) { var j = (i + 1) % bd.length; s2 += Math.hypot(bd[j][0] - bd[i][0], bd[j][1] - bd[i][1]); }
    return s2;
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
    trimEntity: trimEntity,
    extendEntity: extendEntity,
    filletLines: filletLines,
    chamferLines: chamferLines,
    breakEntity: breakEntity,
    joinEntities: joinEntities,
    stretchEntity: stretchEntity,
    arrayRect: arrayRect,
    arrayPolar: arrayPolar,
    boundaryOf: boundaryOf,
    areaOf: areaOf,
    polarTrack: polarTrack,
    gripsOf: gripsOf,
    applyGrip: applyGrip,
    makeBlock: makeBlock,
    blockUsage: blockUsage,
    cleanBlockName: cleanBlockName,
    perimeterOf: perimeterOf,
    keepStyle: keepStyle,
    explodeAny: explodeAny,
    snapCandidatesOf: snapCandidatesOf,
    findSnap: findSnap,
    entitiesInBox: entitiesInBox,
    properties: properties,
    polyLength: polyLength,
    polyArea: polyArea
  };
})();
