/* Utilities App - drawing model (pure functions, no DOM). Model unit: mm.
 * Namespace: UA.cad.model. DOM code lives only in js/modules/cad.js.
 *
 * Document: { version:1, units:'mm', grid, sheet:{paper, orientation, customW, customH, scale},
 *             titleBlock:{project, drawnBy, date, sheetNo, revision}, layers:{id:{visible, locked}},
 *             entities:[...], nextId }
 * Entities (mm):
 *   wall {x1,y1,x2,y2,t}          filled band of thickness t (default 200)
 *   line {x1,y1,x2,y2}            services / pipes, hairline on paper
 *   rect {x,y,w,h}                room outline
 *   dim  {x1,y1,x2,y2}            linear dimension, label in mm and m
 *   text {x,y,text,h}             h = text height on paper, mm
 *   sym  {sym,x,y,rot,props}      symbol from UA.cad.symbols (rot in degrees)
 *   circle {cx,cy,r}              [v1.4]
 *   arc  {cx,cy,r,a1,a2}          [v1.4] model angles in degrees (atan2 in the y-down model), swept from a1
 *                                 with increasing angle to a2
 *   pline {pts:[[x,y]..],closed}  [v1.4] polyline, rectangle at an angle, polygon, freehand sketch
 *   spline {pts:[[x,y]..],closed} [v1.4] smooth curve through the points (Catmull-Rom)
 * Every entity: {id, type, layer}. The file version stays 1: new types only add, so old files still load.
 *
 * Paper layout: buildSheet(doc, {labels}) returns one list of paper-mm items (origin top-left).
 * sheetToSvg() and UA.pdf.write() both consume that list, so the preview, SVG and PDF agree.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.cad = UA.cad || {};

  var VERSION = 1;
  var LAYERS = ['walls', 'equipment', 'services', 'dimensions', 'text', 'landscape', 'draft'];
  var LAYER_COLOUR = {
    walls: '#111111', equipment: '#1d4f7a', services: '#8a4b08',
    dimensions: '#0b6e69', text: '#111111', landscape: '#3f7d2e', draft: '#2b2b2b'
  };
  var TYPES = ['wall', 'line', 'rect', 'dim', 'text', 'sym', 'circle', 'arc', 'pline', 'spline'];
  var DEFAULT_LAYER = { wall: 'walls', line: 'services', rect: 'walls', dim: 'dimensions', text: 'text',
    circle: 'draft', arc: 'draft', pline: 'draft', spline: 'draft' };
  var POINT_KEYS = {
    wall: [['x1', 'y1'], ['x2', 'y2']], line: [['x1', 'y1'], ['x2', 'y2']],
    dim: [['x1', 'y1'], ['x2', 'y2']], rect: [['x', 'y']], text: [['x', 'y']], sym: [['x', 'y']],
    circle: [['cx', 'cy']], arc: [['cx', 'cy']]
  };
  var ARC_SEG_DEG = 5;      // arcs and circles drawn as polylines: one segment per 5 degrees
  var SPLINE_STEPS = 12;    // samples per spline span
  var GRID_CHOICES = [10, 50, 100, 200, 500, 1000];
  var PAPER = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
  var PAPER_IDS = ['A4', 'A3', 'A2', 'A1', 'A0', 'custom'];
  var WALL_T = 200;
  var TICK_PAPER = 2.5;     // dimension tick length on paper, mm (scaled by 1:n)
  var DIM_OFFSET_PAPER = 3.5; // dimension label offset from the line on paper, mm (scaled by 1:n)
  var TEXT_H = 3;          // default text height on paper, mm
  var FRAME_M = 10;        // sheet margin, paper mm
  var TB_W = 170, TB_H = 40; // title block, paper mm
  var SCALE_BAR_STEPS = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  var CHECK_LEN_MM = 100;  // the scale-check line is exactly 100 mm on paper

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function num(v, d) { var n = Number(v); return (v !== null && v !== '' && isFinite(n)) ? n : d; }
  function symbolsGet(id) { return UA.cad.symbols ? UA.cad.symbols.get(id) : null; }
  function fin(v) { return typeof v === 'number' && isFinite(v); }

  /* ---------- document ---------- */
  function createDoc(opts) {
    opts = opts || {};
    var layers = {};
    LAYERS.forEach(function (id) { layers[id] = { visible: true, locked: false }; });
    return {
      version: VERSION,
      units: 'mm',
      grid: GRID_CHOICES.indexOf(opts.grid) >= 0 ? opts.grid : 100,
      sheet: { paper: 'A3', orientation: 'landscape', customW: 420, customH: 297, scale: 50 },
      titleBlock: { project: '', drawnBy: '', date: '', sheetNo: '', revision: '' },
      layers: layers,
      entities: [],
      nextId: 1
    };
  }

  function cloneDoc(doc) { return clone(doc); }

  function paperSize(sheet) {
    if (sheet.paper === 'custom') return { w: num(sheet.customW, 297), h: num(sheet.customH, 210) };
    var base = PAPER[sheet.paper] || PAPER.A3;
    return sheet.orientation === 'portrait' ? { w: base[1], h: base[0] } : { w: base[0], h: base[1] };
  }

  function defaultLayer(e) {
    if (e.type === 'sym') { var s = symbolsGet(e.sym); return s ? s.layer : 'equipment'; }
    return DEFAULT_LAYER[e.type] || 'text';
  }

  // Validation of one entity. Returns an array of error objects (empty = valid).
  function entityErrors(e) {
    var errs = [];
    if (!e || typeof e !== 'object' || TYPES.indexOf(e.type) < 0) return [{ key: 'cad.err.badEntity', vars: { type: e && e.type } }];
    var keys = [];
    if (e.type === 'wall' || e.type === 'line' || e.type === 'dim') keys = ['x1', 'y1', 'x2', 'y2'];
    else if (e.type === 'rect') keys = ['x', 'y', 'w', 'h'];
    else if (e.type === 'circle') keys = ['cx', 'cy', 'r'];
    else if (e.type === 'arc') keys = ['cx', 'cy', 'r', 'a1', 'a2'];
    else if (e.type === 'pline' || e.type === 'spline') keys = [];
    else keys = ['x', 'y'];
    keys.forEach(function (k) { if (!fin(e[k])) errs.push({ key: 'cad.err.badEntity', vars: { type: e.type } }); });
    if ((e.type === 'circle' || e.type === 'arc') && fin(e.r) && e.r <= 0) errs.push({ key: 'cad.err.badEntity', vars: { type: e.type } });
    if (e.type === 'pline' || e.type === 'spline') {
      var okPts = Array.isArray(e.pts) && e.pts.length >= 2 && e.pts.every(function (q) {
        return Array.isArray(q) && q.length >= 2 && fin(q[0]) && fin(q[1]);
      });
      if (!okPts) errs.push({ key: 'cad.err.badEntity', vars: { type: e.type } });
    }
    if (e.layer !== undefined && LAYERS.indexOf(e.layer) < 0) errs.push({ key: 'cad.err.badLayer', vars: { layer: String(e.layer) } });
    if (e.type === 'text' && typeof e.text !== 'string') errs.push({ key: 'cad.err.badEntity', vars: { type: 'text' } });
    if (e.type === 'sym') {
      if (typeof e.sym !== 'string') errs.push({ key: 'cad.err.badEntity', vars: { type: 'sym' } });
      else if (UA.cad.symbols && !symbolsGet(e.sym)) errs.push({ key: 'cad.err.unknownSymbol', vars: { sym: e.sym } });
    }
    return errs;
  }

  function addEntity(doc, ent) {
    var errs = entityErrors(ent);
    if (errs.length) return { doc: doc, id: null, errors: errs };
    var next = clone(doc);
    var e = clone(ent);
    e.id = next.nextId;
    next.nextId += 1;
    e.layer = e.layer || defaultLayer(e);
    if (e.type === 'sym' && e.rot === undefined) e.rot = 0;
    next.entities.push(e);
    return { doc: next, id: e.id, errors: [] };
  }

  function findEntity(doc, id) {
    for (var i = 0; i < doc.entities.length; i++) if (doc.entities[i].id === id) return doc.entities[i];
    return null;
  }

  function idSet(ids) {
    var s = {};
    (ids || []).forEach(function (id) { s[String(id)] = true; });
    return s;
  }

  function moveEntities(doc, ids, dx, dy) {
    var next = clone(doc);
    var set = idSet(ids);
    next.entities.forEach(function (e) {
      if (!set[String(e.id)]) return;
      (POINT_KEYS[e.type] || []).forEach(function (pair) {
        e[pair[0]] = e[pair[0]] + dx;
        e[pair[1]] = e[pair[1]] + dy;
      });
      if (Array.isArray(e.pts)) e.pts = e.pts.map(function (q) { return [q[0] + dx, q[1] + dy]; });
    });
    return next;
  }

  /* ---------- curve sampling (shared with js/cad/draft.js) ---------- */
  // Sweep of an arc in degrees, 0 < sweep <= 360, from a1 increasing to a2.
  function arcSweep(a1, a2) {
    var s = ((a2 - a1) % 360 + 360) % 360;
    return s === 0 ? 360 : s;
  }
  function arcPoints(cx, cy, r, a1, a2) {
    var sweep = arcSweep(a1, a2);
    var n = Math.max(2, Math.ceil(sweep / ARC_SEG_DEG));
    var out = [];
    for (var i = 0; i <= n; i++) {
      var a = (a1 + sweep * i / n) * Math.PI / 180;
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return out;
  }
  // Catmull-Rom spline through the points (uniform), sampled into a polyline.
  function splinePoints(pts, closed) {
    var P = pts.slice();
    var nP = P.length;
    if (nP < 3) return P.map(function (q) { return [q[0], q[1]]; });
    function at(i) {
      if (closed) return P[((i % nP) + nP) % nP];
      return P[Math.max(0, Math.min(nP - 1, i))];
    }
    var spans = closed ? nP : nP - 1;
    var out = [];
    for (var s = 0; s < spans; s++) {
      var p0 = at(s - 1), p1 = at(s), p2 = at(s + 1), p3 = at(s + 2);
      for (var k = 0; k < SPLINE_STEPS; k++) {
        var t = k / SPLINE_STEPS, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(function (j) {
          return 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 +
            (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
        }));
      }
    }
    var last = closed ? P[0] : P[nP - 1];
    out.push([last[0], last[1]]);
    return out;
  }
  // The polyline that represents a line-like entity on screen and paper (null for non-linear types).
  function pathOf(e) {
    if (e.type === 'line' || e.type === 'dim' || e.type === 'wall') return { pts: [[e.x1, e.y1], [e.x2, e.y2]], closed: false };
    if (e.type === 'rect') return { pts: [[e.x, e.y], [e.x + e.w, e.y], [e.x + e.w, e.y + e.h], [e.x, e.y + e.h]], closed: true };
    if (e.type === 'pline') return { pts: e.pts.map(function (q) { return [q[0], q[1]]; }), closed: !!e.closed };
    if (e.type === 'spline') return { pts: splinePoints(e.pts, !!e.closed), closed: false };
    if (e.type === 'circle') return { pts: arcPoints(e.cx, e.cy, e.r, 0, 360), closed: false };
    if (e.type === 'arc') return { pts: arcPoints(e.cx, e.cy, e.r, e.a1, e.a2), closed: false };
    return null;
  }

  function deleteEntities(doc, ids) {
    var next = clone(doc);
    var set = idSet(ids);
    next.entities = next.entities.filter(function (e) { return !set[String(e.id)]; });
    return next;
  }

  function updateEntity(doc, id, patch) {
    var next = clone(doc);
    next.entities.forEach(function (e) {
      if (e.id !== id) return;
      Object.keys(patch || {}).forEach(function (k) {
        if (k === 'id' || k === 'type') return;
        if (k === 'props' && e.props && patch.props) {
          Object.keys(patch.props).forEach(function (p) { e.props[p] = patch.props[p]; });
        } else {
          e[k] = patch[k];
        }
      });
    });
    return next;
  }

  function rotateEntity(doc, id, deg) {
    var e = findEntity(doc, id);
    if (!e || e.type !== 'sym') return doc;
    return updateEntity(doc, id, { rot: ((num(e.rot, 0) + deg) % 360 + 360) % 360 });
  }

  function setLayer(doc, layerId, patch) {
    if (LAYERS.indexOf(layerId) < 0) return doc;
    var next = clone(doc);
    next.layers[layerId] = { visible: next.layers[layerId].visible, locked: next.layers[layerId].locked };
    Object.keys(patch || {}).forEach(function (k) { next.layers[layerId][k] = !!patch[k]; });
    return next;
  }

  function setSheet(doc, patch) {
    var next = clone(doc);
    Object.keys(patch || {}).forEach(function (k) { next.sheet[k] = patch[k]; });
    return next;
  }

  function setTitleBlock(doc, patch) {
    var next = clone(doc);
    Object.keys(patch || {}).forEach(function (k) { next.titleBlock[k] = String(patch[k]); });
    return next;
  }

  function setGrid(doc, grid) {
    if (GRID_CHOICES.indexOf(grid) < 0) return doc;
    var next = clone(doc);
    next.grid = grid;
    return next;
  }

  /* ---------- snapping and measuring ---------- */
  function snap(v, grid) {
    if (!grid || grid <= 0) return v;
    return Math.round(v / grid) * grid;
  }
  function snapPoint(x, y, grid) { return { x: snap(x, grid), y: snap(y, grid) }; }

  function segLen(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }

  // Length in mm and in m, with the label used on the drawing.
  function dimensionInfo(x1, y1, x2, y2) {
    var mm = segLen(x1, y1, x2, y2);
    var m = mm / 1000;
    return { mm: mm, m: m, text: Math.round(mm) + ' mm (' + m.toFixed(2) + ' m)' };
  }

  // Scale check: paper length of a model length at 1:n (mm and pt).
  function scaleCheck(modelMm, n) {
    var paperMm = modelMm / n;
    return { modelMm: modelMm, paperMm: paperMm, paperPt: paperMm * 72 / 25.4 };
  }

  function distToSeg(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var l2 = dx * dx + dy * dy;
    var t = l2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  /* ---------- geometry: entity -> primitives in model mm ----------
   * prim: {k:'poly', pts, closed, fill, stroke, w (paper mm), mw (model mm), dash (paper mm)}
   *       {k:'circle', cx, cy, r, fill, stroke, w, dash}
   *       {k:'text', x, y, text, h (paper mm), align}
   * fill/stroke: 'LAYER' or undefined = layer colour, null = none, '#hex'.
   */
  function rotPt(px, py, c, s, ox, oy) { return [ox + px * c - py * s, oy + px * s + py * c]; }

  function primitives(doc, ent) {
    var out = [];
    var t, L, nx, ny, dx, dy, ux, uy, p, q, i;
    var n = Math.max(1, num(doc.sheet.scale, 50));
    if (ent.type === 'wall') {
      L = segLen(ent.x1, ent.y1, ent.x2, ent.y2);
      if (L === 0) return out;
      t = num(ent.t, WALL_T);
      dx = (ent.x2 - ent.x1) / L; dy = (ent.y2 - ent.y1) / L;
      nx = -dy * t / 2; ny = dx * t / 2;
      out.push({ k: 'poly', closed: true, fill: 'LAYER', stroke: null, pts: [
        [ent.x1 + nx, ent.y1 + ny], [ent.x2 + nx, ent.y2 + ny], [ent.x2 - nx, ent.y2 - ny], [ent.x1 - nx, ent.y1 - ny]
      ] });
    } else if (ent.type === 'line') {
      out.push({ k: 'poly', closed: false, fill: null, w: 0.25, pts: [[ent.x1, ent.y1], [ent.x2, ent.y2]] });
    } else if (ent.type === 'rect') {
      out.push({ k: 'poly', closed: true, fill: null, w: 0.25, pts: [
        [ent.x, ent.y], [ent.x + ent.w, ent.y], [ent.x + ent.w, ent.y + ent.h], [ent.x, ent.y + ent.h]
      ] });
    } else if (ent.type === 'dim') {
      L = segLen(ent.x1, ent.y1, ent.x2, ent.y2);
      if (L === 0) return out;
      ux = (ent.x2 - ent.x1) / L; uy = (ent.y2 - ent.y1) / L;
      nx = -uy; ny = ux;
      out.push({ k: 'poly', closed: false, fill: null, w: 0.25, pts: [[ent.x1, ent.y1], [ent.x2, ent.y2]] });
      [[ent.x1, ent.y1], [ent.x2, ent.y2]].forEach(function (pt) {
        out.push({ k: 'poly', closed: false, fill: null, w: 0.35, pts: [
          [pt[0] - nx * TICK_PAPER * n / 2, pt[1] - ny * TICK_PAPER * n / 2], [pt[0] + nx * TICK_PAPER * n / 2, pt[1] + ny * TICK_PAPER * n / 2]
        ] });
      });
      var mx = (ent.x1 + ent.x2) / 2, my = (ent.y1 + ent.y2) / 2;
      out.push({ k: 'text', x: mx + nx * DIM_OFFSET_PAPER * n, y: my + ny * DIM_OFFSET_PAPER * n,
        text: dimensionInfo(ent.x1, ent.y1, ent.x2, ent.y2).text, h: TEXT_H, align: 'center' });
    } else if (ent.type === 'text') {
      out.push({ k: 'text', x: ent.x, y: ent.y, text: String(ent.text), h: num(ent.h, TEXT_H), align: 'left' });
    } else if (ent.type === 'circle') {
      out.push({ k: 'circle', cx: ent.cx, cy: ent.cy, r: ent.r, fill: null, w: 0.25 });
    } else if (ent.type === 'arc' || ent.type === 'pline' || ent.type === 'spline') {
      var path = pathOf(ent);
      out.push({ k: 'poly', closed: path.closed, fill: null, w: 0.25, pts: path.pts });
    } else if (ent.type === 'sym') {
      var geo = UA.cad.symbols ? UA.cad.symbols.primitives(ent.sym, ent.props) : [];
      var rad = num(ent.rot, 0) * Math.PI / 180;
      var c = Math.cos(rad), s = Math.sin(rad);
      var P = function (pt) { return rotPt(pt[0], pt[1], c, s, num(ent.x, 0), num(ent.y, 0)); };
      geo.forEach(function (g) {
        var o = { k: g.k, fill: g.fill, stroke: g.stroke, dash: g.dash, w: 0.25 };
        if (g.mw) o.mw = g.mw;
        if (g.k === 'poly') {
          o.closed = g.closed; o.pts = g.pts.map(P);
        } else if (g.k === 'circle') {
          p = P([g.cx, g.cy]); o.cx = p[0]; o.cy = p[1]; o.r = g.r;
        } else if (g.k === 'text') {
          p = P([g.x, g.y]); o.x = p[0]; o.y = p[1]; o.text = g.text; o.h = g.h; o.align = g.align;
        }
        out.push(o);
      });
    }
    return out;
  }

  function colourOf(layer) { return LAYER_COLOUR[layer] || '#111111'; }

  // Draw order: landscape first, then walls (bands and openings), equipment, services, dimensions, text.
  function drawRank(e) {
    var base = { landscape: 0, walls: 1, equipment: 2, services: 3, draft: 3, dimensions: 4, text: 5 }[e.layer];
    if (base === undefined) base = 5;
    return base * 10 + (e.type === 'sym' ? 1 : 0);
  }
  function drawOrder(doc) {
    return doc.entities
      .map(function (e, i) { return { e: e, i: i }; })
      .sort(function (a, b) { return (drawRank(a.e) - drawRank(b.e)) || (a.i - b.i); })
      .map(function (x) { return x.e; });
  }

  function primBounds(prims) {
    var b = null;
    function add(x, y) {
      if (!b) b = { minX: x, minY: y, maxX: x, maxY: y };
      else { b.minX = Math.min(b.minX, x); b.minY = Math.min(b.minY, y); b.maxX = Math.max(b.maxX, x); b.maxY = Math.max(b.maxY, y); }
    }
    prims.forEach(function (p) {
      if (p.k === 'poly') p.pts.forEach(function (q) { add(q[0], q[1]); });
      else if (p.k === 'circle') { add(p.cx - p.r, p.cy - p.r); add(p.cx + p.r, p.cy + p.r); }
      else if (p.k === 'text') add(p.x, p.y);
    });
    return b;
  }

  function entityBounds(doc, ent) { return primBounds(primitives(doc, ent)); }

  function docBounds(doc) {
    var all = null;
    doc.entities.forEach(function (e) {
      if (doc.layers[e.layer] && !doc.layers[e.layer].visible) return;
      var b = entityBounds(doc, e);
      if (!b) return;
      if (!all) all = b;
      else all = { minX: Math.min(all.minX, b.minX), minY: Math.min(all.minY, b.minY), maxX: Math.max(all.maxX, b.maxX), maxY: Math.max(all.maxY, b.maxY) };
    });
    return all;
  }

  /* ---------- hit testing (model mm, tol = tolerance in mm) ---------- */
  function isSelectable(doc, e, opts) {
    var L = doc.layers[e.layer];
    if (!L || !L.visible) return false;
    if (L.locked && !(opts && opts.includeLocked)) return false;
    return true;
  }

  function hitEntity(doc, e, x, y, tol) {
    var n = doc.sheet.scale || 50;
    var t;
    if (e.type === 'wall') {
      return distToSeg(x, y, e.x1, e.y1, e.x2, e.y2) <= num(e.t, WALL_T) / 2 + tol;
    }
    if (e.type === 'line' || e.type === 'dim') {
      return distToSeg(x, y, e.x1, e.y1, e.x2, e.y2) <= tol;
    }
    if (e.type === 'rect') {
      var c = [[e.x, e.y], [e.x + e.w, e.y], [e.x + e.w, e.y + e.h], [e.x, e.y + e.h]];
      for (var i = 0; i < 4; i++) {
        var a = c[i], b = c[(i + 1) % 4];
        if (distToSeg(x, y, a[0], a[1], b[0], b[1]) <= tol) return true;
      }
      return false;
    }
    if (e.type === 'circle') return Math.abs(Math.hypot(x - e.cx, y - e.cy) - e.r) <= tol;
    if (e.type === 'arc' || e.type === 'pline' || e.type === 'spline') {
      var path = pathOf(e);
      var pts = path.pts;
      for (var j = 0; j + 1 < pts.length; j++) {
        if (distToSeg(x, y, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= tol) return true;
      }
      if (path.closed && pts.length > 2) {
        var z = pts.length - 1;
        if (distToSeg(x, y, pts[z][0], pts[z][1], pts[0][0], pts[0][1]) <= tol) return true;
      }
      return false;
    }
    if (e.type === 'text') {
      t = num(e.h, TEXT_H) * n;
      var w = String(e.text || '').length * t * 0.6;
      return x >= e.x - tol && x <= e.x + w + tol && y >= e.y - t - tol && y <= e.y + tol;
    }
    if (e.type === 'sym') {
      var bb = entityBounds(doc, e);
      if (!bb) return Math.abs(x - e.x) <= tol && Math.abs(y - e.y) <= tol;
      return x >= bb.minX - tol && x <= bb.maxX + tol && y >= bb.minY - tol && y <= bb.maxY + tol;
    }
    return false;
  }

  function hitTest(doc, x, y, tol, opts) {
    var order = drawOrder(doc);
    tol = num(tol, 2);
    for (var i = order.length - 1; i >= 0; i--) {
      var e = order[i];
      if (!isSelectable(doc, e, opts)) continue;
      if (hitEntity(doc, e, x, y, tol)) return e.id;
    }
    return null;
  }

  /* ---------- JSON ---------- */
  function serialize(doc) { return JSON.stringify(doc, null, 2); }

  function normalise(d) {
    var layers = {};
    LAYERS.forEach(function (id) {
      var L = d.layers && d.layers[id];
      layers[id] = { visible: L ? L.visible !== false : true, locked: !!(L && L.locked) };
    });
    var doc = {
      version: VERSION,
      units: 'mm',
      grid: GRID_CHOICES.indexOf(d.grid) >= 0 ? d.grid : 100,
      sheet: {
        paper: PAPER_IDS.indexOf(d.sheet && d.sheet.paper) >= 0 ? d.sheet.paper : 'A3',
        orientation: d.sheet && d.sheet.orientation === 'portrait' ? 'portrait' : 'landscape',
        customW: num(d.sheet && d.sheet.customW, 420),
        customH: num(d.sheet && d.sheet.customH, 297),
        scale: Math.max(1, Math.round(num(d.sheet && d.sheet.scale, 50)))
      },
      titleBlock: {},
      layers: layers,
      entities: [],
      nextId: 1
    };
    ['project', 'drawnBy', 'date', 'sheetNo', 'revision'].forEach(function (k) {
      doc.titleBlock[k] = d.titleBlock && d.titleBlock[k] !== undefined ? String(d.titleBlock[k]) : '';
    });
    var maxId = 0;
    d.entities.forEach(function (e) {
      var copy = clone(e);
      if (!copy.layer) copy.layer = defaultLayer(copy);
      if (e.type === 'sym' && copy.rot === undefined) copy.rot = 0;
      if (copy.id > maxId) maxId = copy.id;
      doc.entities.push(copy);
    });
    doc.nextId = Math.max(maxId + 1, num(d.nextId, 1));
    return doc;
  }

  // Returns {ok:true, doc} or {ok:false, errors:[{key, vars}]}.
  function deserialize(text) {
    var data;
    try { data = JSON.parse(String(text)); }
    catch (e) { return { ok: false, errors: [{ key: 'cad.err.badJson', vars: {} }] }; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, errors: [{ key: 'cad.err.badJson', vars: {} }] };
    if (data.version !== VERSION) return { ok: false, errors: [{ key: 'cad.err.badVersion', vars: { version: String(data.version) } }] };
    if (!Array.isArray(data.entities)) return { ok: false, errors: [{ key: 'cad.err.badJson', vars: {} }] };
    var errors = [];
    data.entities.forEach(function (e) { errors = errors.concat(entityErrors(e)); });
    if (errors.length) return { ok: false, errors: errors };
    return { ok: true, doc: normalise(data), errors: [] };
  }

  /* ---------- undo / redo (pure history) ---------- */
  function createHistory(doc, limit) { return { present: doc, past: [], future: [], limit: limit || 100 }; }

  function commit(h, doc) {
    if (doc === h.present) return h;
    var past = h.past.concat([h.present]);
    if (past.length > h.limit) past = past.slice(past.length - h.limit);
    return { present: doc, past: past, future: [], limit: h.limit };
  }
  function undo(h) {
    if (!h.past.length) return h;
    return { present: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.present].concat(h.future), limit: h.limit };
  }
  function redo(h) {
    if (!h.future.length) return h;
    return { present: h.future[0], past: h.past.concat([h.present]), future: h.future.slice(1), limit: h.limit };
  }

  /* ---------- sheet layout (paper mm, origin top-left) ---------- */
  function fmtTemplate(s, vars) {
    var out = String(s);
    Object.keys(vars).forEach(function (k) { out = out.split('{' + k + '}').join(String(vars[k])); });
    return out;
  }

  function scaleBarStep(n) {
    var best = SCALE_BAR_STEPS[0];
    SCALE_BAR_STEPS.forEach(function (s) { if (4 * s * 1000 / n <= 80) best = s; });
    return best;
  }

  // labels: {project, drawnBy, date, sheetNo, revision, scale, paper, scaleCheck (template with
  // {model} and {ratio}), scaleBar (unit text, e.g. 'm'), paperName}. The module passes strings in the
  // language it wants (English for PDF).
  function buildSheet(doc, opts) {
    opts = opts || {};
    var L = opts.labels || {};
    var lab = function (k, en) { return L[k] !== undefined ? String(L[k]) : en; };
    var warnings = [];
    var n = Math.max(1, num(doc.sheet.scale, 50));
    var size = paperSize(doc.sheet);
    var W = size.w, H = size.h, M = FRAME_M;
    var items = [];
    var black = '#000000';
    var grey = '#555555';

    // frame and title block
    items.push({ type: 'rect', x: M, y: M, w: W - 2 * M, h: H - 2 * M, stroke: black, fill: null, width: 0.35 });
    var TBX = W - M - TB_W, TBY = H - M - TB_H;
    items.push({ type: 'rect', x: TBX, y: TBY, w: TB_W, h: TB_H, stroke: black, fill: null, width: 0.35 });
    [1, 2, 3, 4].forEach(function (r) {
      items.push({ type: 'line', x1: TBX, y1: TBY + 8 * r, x2: TBX + TB_W, y2: TBY + 8 * r, stroke: black, width: 0.25 });
    });
    items.push({ type: 'line', x1: TBX + 100, y1: TBY + 8, x2: TBX + 100, y2: TBY + 32, stroke: black, width: 0.25 });

    var tb = doc.titleBlock;
    var cell = function (x, y, label, value) {
      items.push({ type: 'text', x: x + 1.5, y: y + 3, text: label, size: 2, align: 'left', fill: grey });
      items.push({ type: 'text', x: x + 1.5, y: y + 7, text: String(value || ''), size: 3, align: 'left', fill: black });
    };
    cell(TBX, TBY, lab('project', 'Project'), tb.project);
    cell(TBX, TBY + 8, lab('drawnBy', 'Drawn by'), tb.drawnBy);
    cell(TBX + 100, TBY + 8, lab('date', 'Date'), tb.date);
    cell(TBX, TBY + 16, lab('sheetNo', 'Sheet'), tb.sheetNo);
    cell(TBX + 100, TBY + 16, lab('revision', 'Revision'), tb.revision);
    cell(TBX, TBY + 24, lab('scale', 'Scale'), '1:' + n);
    cell(TBX + 100, TBY + 24, lab('paper', 'Paper'), lab('paperName', 'Paper') + ' ' + W + ' x ' + H);

    // scale check: a real 100 mm line on paper, labelled with its model length
    var checkY = TBY + 36;
    var model = CHECK_LEN_MM * n;
    items.push({ type: 'line', x1: TBX + 3, y1: checkY, x2: TBX + 3 + CHECK_LEN_MM, y2: checkY, stroke: black, width: 0.35 });
    items.push({ type: 'line', x1: TBX + 3, y1: checkY - 1, x2: TBX + 3, y2: checkY + 1, stroke: black, width: 0.35 });
    items.push({ type: 'line', x1: TBX + 3 + CHECK_LEN_MM, y1: checkY - 1, x2: TBX + 3 + CHECK_LEN_MM, y2: checkY + 1, stroke: black, width: 0.35 });
    items.push({ type: 'text', x: TBX + 3 + CHECK_LEN_MM + 3, y: checkY + 1, align: 'left', size: 2.4, fill: black,
      text: fmtTemplate(lab('scaleCheck', 'Scale check: 100 mm on paper = {model} mm model at 1:{ratio}'), { model: model, ratio: n }) });

    // drawing area and placement
    var ax = M, ay = M, aw = W - 2 * M, ah = H - 2 * M - TB_H - 2;
    var b = docBounds(doc);
    var X0 = ax, Y0 = ay;
    if (b) {
      var cw = (b.maxX - b.minX) / n, ch = (b.maxY - b.minY) / n;
      X0 = ax + (aw - cw) / 2 - b.minX / n;
      Y0 = ay + (ah - ch) / 2 - b.minY / n;
      if (cw > aw || ch > ah) warnings.push({ key: 'cad.warn.contentExceeds', vars: { scale: n } });
    }
    var T = function (pt) { return [X0 + pt[0] / n, Y0 + pt[1] / n]; };

    // drawing content
    drawOrder(doc).forEach(function (e) {
      var lay = doc.layers[e.layer];
      if (lay && !lay.visible) return;
      var col = colourOf(e.layer);
      primitives(doc, e).forEach(function (p) {
        var stroke = p.stroke === undefined || p.stroke === 'LAYER' ? col : p.stroke;
        var fill = p.fill === 'LAYER' ? col : (p.fill || null);
        var width = p.mw ? p.mw / n : (p.w || 0.25);
        var dash = p.dash ? [p.dash[0], p.dash[1]] : null;
        if (p.k === 'poly') {
          items.push({ type: p.closed ? 'polygon' : 'polyline', pts: p.pts.map(T), closed: !!p.closed,
            stroke: stroke, fill: fill, width: width, dash: dash });
        } else if (p.k === 'circle') {
          var c = T([p.cx, p.cy]);
          items.push({ type: 'circle', cx: c[0], cy: c[1], r: p.r / n, stroke: stroke, fill: fill, width: width, dash: dash });
        } else if (p.k === 'text') {
          var q = T([p.x, p.y]);
          items.push({ type: 'text', x: q[0], y: q[1], text: p.text, size: p.h || TEXT_H,
            align: p.align || 'left', fill: stroke || '#111111' });
        }
      });
    });

    // scale bar: four alternating segments, each a whole number of metres at 1:n
    var step = scaleBarStep(n);
    var seg = step * 1000 / n;
    var bx = ax + 4, by = ay + ah - 6;
    var unit = lab('scaleBar', 'm');
    for (var i = 0; i < 4; i++) {
      items.push({ type: 'rect', x: bx + i * seg, y: by, w: seg, h: 1.6, stroke: black, width: 0.2,
        fill: i % 2 === 0 ? black : '#ffffff' });
      items.push({ type: 'text', x: bx + i * seg, y: by + 4, text: String(i * step), size: 2, align: 'center', fill: black });
    }
    items.push({ type: 'text', x: bx + 4 * seg, y: by + 4, text: String(4 * step) + ' ' + unit, size: 2, align: 'center', fill: black });
    if (4 * seg > aw) warnings.push({ key: 'cad.warn.scaleBarWide', vars: {} });

    return { width: W, height: H, title: 'Drawing 1:' + n, items: items, warnings: warnings, scale: n,
      paper: { w: W, h: H }, placement: { x0: X0, y0: Y0, bounds: b } };
  }

  function itemSvg(it) {
    var attrs = ' fill="' + (it.fill ? esc(it.fill) : 'none') + '"' +
      (it.stroke ? ' stroke="' + esc(it.stroke) + '" stroke-width="' + f(it.width || 0.25) + '"' : ' stroke="none"') +
      (it.dash ? ' stroke-dasharray="' + f(it.dash[0]) + ' ' + f(it.dash[1]) + '"' : '');
    if (it.type === 'line') return '<line x1="' + f(it.x1) + '" y1="' + f(it.y1) + '" x2="' + f(it.x2) + '" y2="' + f(it.y2) + '"' + attrs + '/>';
    if (it.type === 'polyline' || it.type === 'polygon') {
      var pts = it.pts.map(function (q) { return f(q[0]) + ',' + f(q[1]); }).join(' ');
      return (it.type === 'polygon' ? '<polygon' : '<polyline') + ' points="' + pts + '"' + attrs + '/>';
    }
    if (it.type === 'rect') return '<rect x="' + f(it.x) + '" y="' + f(it.y) + '" width="' + f(it.w) + '" height="' + f(it.h) + '"' + attrs + '/>';
    if (it.type === 'circle') return '<circle cx="' + f(it.cx) + '" cy="' + f(it.cy) + '" r="' + f(it.r) + '"' + attrs + '/>';
    if (it.type === 'text') {
      var anchor = it.align === 'center' ? 'middle' : it.align === 'right' ? 'end' : 'start';
      return '<text x="' + f(it.x) + '" y="' + f(it.y) + '" font-size="' + f(it.size) + '" text-anchor="' + anchor + '"' +
        ' fill="' + esc(it.fill || '#111111') + '">' + esc(it.text) + '</text>';
    }
    return '';
  }

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  function f(n) { return (Math.round(Number(n) * 1000) / 1000).toString(); }

  // SVG with the paper size in mm; labels may be Arabic (UTF-8).
  function sheetToSvg(sheet) {
    var W = sheet.width, H = sheet.height;
    var out = ['<?xml version="1.0" encoding="UTF-8"?>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + 'mm" height="' + H + 'mm" viewBox="0 0 ' + W + ' ' + H + '"' +
      ' font-family="Noto Sans Arabic, Segoe UI, Tahoma, Arial, sans-serif">',
      '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#ffffff"/>'];
    sheet.items.forEach(function (it) { out.push(itemSvg(it)); });
    out.push('</svg>');
    return out.join('\n');
  }

  UA.cad.model = {
    VERSION: VERSION,
    LAYERS: LAYERS,
    LAYER_COLOUR: LAYER_COLOUR,
    GRID_CHOICES: GRID_CHOICES,
    PAPER: PAPER,
    PAPER_IDS: PAPER_IDS,
    TYPES: TYPES,
    CHECK_LEN_MM: CHECK_LEN_MM,
    createDoc: createDoc,
    cloneDoc: cloneDoc,
    paperSize: paperSize,
    addEntity: addEntity,
    findEntity: findEntity,
    moveEntities: moveEntities,
    deleteEntities: deleteEntities,
    updateEntity: updateEntity,
    rotateEntity: rotateEntity,
    setLayer: setLayer,
    setSheet: setSheet,
    setTitleBlock: setTitleBlock,
    setGrid: setGrid,
    snap: snap,
    snapPoint: snapPoint,
    dimensionInfo: dimensionInfo,
    scaleCheck: scaleCheck,
    primitives: primitives,
    drawOrder: drawOrder,
    colourOf: colourOf,
    entityBounds: entityBounds,
    docBounds: docBounds,
    hitTest: hitTest,
    serialize: serialize,
    deserialize: deserialize,
    createHistory: createHistory,
    commit: commit,
    undo: undo,
    redo: redo,
    buildSheet: buildSheet,
    sheetToSvg: sheetToSvg,
    scaleBarStep: scaleBarStep,
    arcSweep: arcSweep,
    arcPoints: arcPoints,
    splinePoints: splinePoints,
    pathOf: pathOf,
    distToSeg: distToSeg,
    isSelectable: isSelectable,
    hitEntity: hitEntity,
    defaultLayer: defaultLayer
  };
})();
