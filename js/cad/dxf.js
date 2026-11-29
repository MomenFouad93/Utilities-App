/* Utilities App - DXF export (R12 ASCII) and import. Pure functions, no DOM. Namespace: UA.cad.dxf.
 * SPEC 8.3 [v1.5]. Units: millimetres ($INSUNITS 4). The model is y-down; DXF is y-up, so y is negated both ways
 * and arc angles are mapped: model arc a1 -> a2 (increasing, y-down) = DXF arc from -a2 to -a1 (counter-clockwise).
 * Export: layers (colour as the nearest ACI, linetype), linetypes (paper mm, $LTSCALE = drawing scale), blocks and
 * inserts, lines, polylines (rectangles, ellipses and curves as polylines), circles, arcs, text; dimensions, leaders,
 * symbols and pattern hatches as lines and text; solid hatches as SOLID triangles (convex) or a boundary outline.
 * Import: LINE, LWPOLYLINE, POLYLINE/VERTEX (bulges become arc points), CIRCLE, ARC, ELLIPSE, TEXT, MTEXT, INSERT,
 * SOLID/TRACE (as solid hatches), BLOCK, LAYER table. Anything else is counted in the report.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.cad = UA.cad || {};
  var M = function () { return UA.cad.model; };

  /* ---------- AutoCAD colour index ---------- */
  var ACI = (function () {
    var t = [null, [255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255], [0, 0, 0], [128, 128, 128], [192, 192, 192]];
    var lv = [1, 0.8, 0.6, 0.5, 0.3];
    for (var i = 10; i < 250; i++) {
      var h = (Math.floor(i / 10) - 1) * 15, v = i % 10, b = lv[Math.floor(v / 2)], s = v % 2 ? 0.5 : 1;
      var f = function (n) { var k = (n + h / 60) % 6; return b * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))); };
      t[i] = [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
    }
    [51, 91, 132, 173, 214, 255].forEach(function (g, j) { t[250 + j] = [g, g, g]; });
    return t;
  })();
  function hexToRgb(h) { var n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbToHex(c) { return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join(''); }
  function nearestAci(hex) {
    var c = hexToRgb(hex), best = 7, bd = Infinity;
    for (var i = 1; i < 256; i++) {
      var q = ACI[i], d = (q[0] - c[0]) * (q[0] - c[0]) + (q[1] - c[1]) * (q[1] - c[1]) + (q[2] - c[2]) * (q[2] - c[2]);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function aciToHex(i) { i = Math.abs(i); return ACI[i] ? rgbToHex(ACI[i]) : '#000000'; }

  /* ---------- export ---------- */
  function f(n) { return String(Math.round(Number(n) * 10000) / 10000); }
  function norm360(a) { return ((a % 360) + 360) % 360; }
  // R12 names (layers, blocks) allow letters A-Z, digits, $, - and _ only; other characters become _ .
  // A name with no Latin letter or digit left (an Arabic name) gets a numbered fallback chosen by the caller.
  function dxfName(s) { return String(s).replace(/[^A-Za-z0-9$_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 31).toUpperCase(); }
  // R12 files are not Unicode: characters outside ASCII are written as \U+XXXX (AutoCAD's escape) and decoded on import.
  function enc(s) { return String(s).replace(/[^\x00-\x7e]/g, function (c) { return '\\U+' + ('000' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-4); }); }
  function dec(s) { return String(s).replace(/\\U\+([0-9A-Fa-f]{4})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); }); }

  function exportDxf(doc) {
    var out = [], n = Math.max(1, Number(doc.sheet && doc.sheet.scale) || 50);
    var lyrName = {}, usedN = {}, blkName = {};
    usedN['0'] = true;
    // a unique R12 name; a name with no Latin letter or digit (e.g. Arabic) becomes LAYER_1, BLOCK_1 ...
    function unique(base, prefix) {
      var stem = base && /[A-Z0-9]/.test(base) ? base : prefix + '_', v = stem === prefix + '_' ? stem + '1' : stem, k = 2;
      while (usedN[v]) v = (stem === prefix + '_' ? stem : stem + '_') + (k++);
      usedN[v] = true;
      return v;
    }
    M().layerIds(doc).forEach(function (id) {
      var L = doc.layers[id];
      lyrName[id] = unique(dxfName(L.name || id), 'LAYER');
    });
    Object.keys(doc.blocks || {}).forEach(function (b) { blkName[b] = unique(dxfName(b), 'BLOCK'); });
    function bName(b) { return blkName[b] || unique(dxfName(b), 'BLOCK'); }
    function g(code, val) { out.push(String(code)); out.push(String(val)); }
    function common(layer, e) {
      g(8, lyrName[layer] || dxfName(layer));
      if (e && e.linetype && e.linetype !== 'BYLAYER') g(6, e.linetype);
      if (e && e.color && e.color !== 'BYLAYER') g(62, nearestAci(e.color));
    }
    function line(layer, e, a, b) { g(0, 'LINE'); common(layer, e); g(10, f(a[0])); g(20, f(-a[1])); g(30, 0); g(11, f(b[0])); g(21, f(-b[1])); g(31, 0); }
    function poly(layer, e, pts, closed) {
      g(0, 'POLYLINE'); common(layer, e); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, closed ? 1 : 0);
      pts.forEach(function (q) { g(0, 'VERTEX'); g(8, lyrName[layer] || dxfName(layer)); g(10, f(q[0])); g(20, f(-q[1])); g(30, 0); });
      g(0, 'SEQEND'); g(8, lyrName[layer] || dxfName(layer));
    }
    function text(layer, e, x, y, s, h, align) {
      g(0, 'TEXT'); common(layer, e); g(10, f(x)); g(20, f(-y)); g(30, 0); g(40, f(h * n)); g(1, enc(s));
      if (align === 'center') { g(72, 1); g(11, f(x)); g(21, f(-y)); g(31, 0); }
    }
    function solidTri(layer, e, a, b, c) {
      g(0, 'SOLID'); common(layer, e);
      [[10, 20, a], [11, 21, b], [12, 22, c], [13, 23, c]].forEach(function (k) { g(k[0], f(k[2][0])); g(k[1], f(-k[2][1])); });
    }
    // triangles of a simple polygon (ear clipping), for filled non-convex hatches
    function earClip(pts0) {
      var pts = pts0.slice(), area = 0, tris = [];
      for (var i = 0; i < pts.length; i++) { var j = (i + 1) % pts.length; area += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
      if (area < 0) pts.reverse();
      var cross = function (a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); };
      var inside = function (p, a, b, c) { return cross(a, b, p) >= -1e-9 && cross(b, c, p) >= -1e-9 && cross(c, a, p) >= -1e-9; };
      var guard = 0;
      while (pts.length > 3 && guard++ < 10000) {
        var found = false;
        for (var k = 0; k < pts.length; k++) {
          var a = pts[(k + pts.length - 1) % pts.length], b = pts[k], c = pts[(k + 1) % pts.length];
          if (cross(a, b, c) <= 1e-9) continue;
          var ear = true;
          for (var m = 0; m < pts.length && ear; m++) { var q = pts[m]; if (q !== a && q !== b && q !== c && inside(q, a, b, c)) ear = false; }
          if (!ear) continue;
          tris.push([a, b, c]); pts.splice(k, 1); found = true; break;
        }
        if (!found) break;
      }
      if (pts.length === 3) tris.push([pts[0], pts[1], pts[2]]);
      return tris;
    }
    function isConvex(pts) {
      var sign = 0;
      for (var i = 0; i < pts.length; i++) {
        var a = pts[i], b = pts[(i + 1) % pts.length], c = pts[(i + 2) % pts.length];
        var z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (Math.abs(z) < 1e-9) continue;
        if (!sign) sign = Math.sign(z); else if (Math.sign(z) !== sign) return false;
      }
      return true;
    }
    function prims(layer, e, list) {
      list.forEach(function (p) {
        if (p.k === 'poly') {
          if (p.solid && p.pts.length >= 3) {
            if (isConvex(p.pts)) { for (var i = 1; i + 1 < p.pts.length; i++) solidTri(layer, e, p.pts[0], p.pts[i], p.pts[i + 1]); }
            else earClip(p.pts).forEach(function (t) { solidTri(layer, e, t[0], t[1], t[2]); });
            poly(layer, e, p.pts, true);
          } else if (p.pts.length === 2) line(layer, e, p.pts[0], p.pts[1]);
          else poly(layer, e, p.pts, !!p.closed);
        } else if (p.k === 'circle') {
          g(0, 'CIRCLE'); common(layer, e); g(10, f(p.cx)); g(20, f(-p.cy)); g(30, 0); g(40, f(p.r));
        } else if (p.k === 'text') text(layer, e, p.x, p.y, p.text, p.h || 3, p.align);
      });
    }
    function entity(e) {
      var lay = e.layer;
      if (e.type === 'line') line(lay, e, [e.x1, e.y1], [e.x2, e.y2]);
      else if (e.type === 'rect' || e.type === 'pline' || e.type === 'ellipse' || e.type === 'spline') {
        var path = M().pathOf(e); poly(lay, e, path.pts, path.closed || e.type === 'ellipse');
      } else if (e.type === 'circle') { g(0, 'CIRCLE'); common(lay, e); g(10, f(e.cx)); g(20, f(-e.cy)); g(30, 0); g(40, f(e.r)); }
      else if (e.type === 'arc') {
        var sw = M().arcSweep(e.a1, e.a2);
        g(0, 'ARC'); common(lay, e); g(10, f(e.cx)); g(20, f(-e.cy)); g(30, 0); g(40, f(e.r));
        g(50, f(norm360(-(e.a1 + sw)))); g(51, f(norm360(-e.a1)));
      } else if (e.type === 'text') {
        var h = Number(e.h) || 3;
        String(e.text).split('\n').forEach(function (ln, i) { text(lay, e, e.x, e.y + i * h * 1.45 * n, ln, h, 'left'); });
      } else if (e.type === 'insert') {
        g(0, 'INSERT'); common(lay, e); g(2, bName(e.block)); g(10, f(e.x)); g(20, f(-e.y)); g(30, 0);
        g(41, f(e.scale || 1)); g(42, f((e.flip ? -1 : 1) * (e.scale || 1))); g(50, f(norm360(-(e.rot || 0))));
        if (e.tag) { var tgs = M().primitives(doc, e).filter(function (q) { return q.tag; }), tg = tgs[tgs.length - 1]; if (tg) text(lay, e, tg.x, tg.y, tg.text, tg.h, 'center'); }
      } else prims(lay, e, M().primitives(doc, e));   // wall, dims, leader, hatch, symbols
    }

    g(0, 'SECTION'); g(2, 'HEADER');
    g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 4); g(9, '$LTSCALE'); g(40, n);
    var bb = M().docBounds(doc) || { minX: 0, minY: 0, maxX: 1000, maxY: 1000 };
    var pad = Math.max(100, 0.05 * Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY));
    g(9, '$EXTMIN'); g(10, f(bb.minX - pad)); g(20, f(-bb.maxY - pad)); g(30, 0);
    g(9, '$EXTMAX'); g(10, f(bb.maxX + pad)); g(20, f(-bb.minY + pad)); g(30, 0);
    g(9, '$LIMMIN'); g(10, f(bb.minX - pad)); g(20, f(-bb.maxY - pad));
    g(9, '$LIMMAX'); g(10, f(bb.maxX + pad)); g(20, f(-bb.minY + pad));
    g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES');
    var LT = M().LINETYPES;
    g(0, 'TABLE'); g(2, 'LTYPE'); g(70, Object.keys(LT).length);
    Object.keys(LT).forEach(function (name) {
      var pat = LT[name] || [];
      g(0, 'LTYPE'); g(2, name); g(70, 0); g(3, name.charAt(0) + name.slice(1).toLowerCase()); g(72, 65); g(73, pat.length);
      g(40, f(pat.reduce(function (s, v) { return s + v; }, 0)));
      pat.forEach(function (v, i) { g(49, f(i % 2 ? -v : v)); });
    });
    g(0, 'ENDTAB');
    var ids = M().layerIds(doc);
    g(0, 'TABLE'); g(2, 'LAYER'); g(70, ids.length + 1);
    g(0, 'LAYER'); g(2, '0'); g(70, 0); g(62, 7); g(6, 'CONTINUOUS');
    ids.forEach(function (id) {
      var L = doc.layers[id];
      if (lyrName[id] === '0') return;
      g(0, 'LAYER'); g(2, lyrName[id]); g(70, L.locked ? 4 : 0); g(62, (L.visible ? 1 : -1) * nearestAci(L.color)); g(6, L.linetype || 'CONTINUOUS');
    });
    g(0, 'ENDTAB');
    g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'BLOCKS');
    Object.keys(doc.blocks || {}).forEach(function (name) {
      var b = doc.blocks[name];
      g(0, 'BLOCK'); g(8, '0'); g(2, bName(name)); g(70, 0); g(10, f(b.base[0])); g(20, f(-b.base[1])); g(30, 0); g(3, bName(name));
      b.entities.forEach(function (ch) { entity(doc.layers[ch.layer] ? ch : Object.assign({}, ch, { layer: 'draft' })); });
      g(0, 'ENDBLK'); g(8, '0');
    });
    g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'ENTITIES');
    doc.entities.forEach(entity);   // objects on a layer that is off are kept; the layer is written as off
    g(0, 'ENDSEC');
    g(0, 'EOF');
    return out.join('\r\n') + '\r\n';
  }

  /* ---------- import ---------- */
  function pairs(text) {
    var lines = String(text).replace(/\r/g, '').split('\n'), out = [];
    for (var i = 0; i + 1 < lines.length; i += 2) out.push({ c: parseInt(lines[i].trim(), 10), v: dec(lines[i + 1].replace(/\s+$/, '')) });
    return out;
  }
  function bulgePoints(a, b, bulge) {
    // points of the arc from a to b (excluding a, including b); bulge = tan(sweep/4), positive = counter-clockwise (y up)
    var th = 4 * Math.atan(bulge), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (Math.abs(bulge) < 1e-9 || d < 1e-12) return [b];
    var r = d / (2 * Math.sin(Math.abs(th) / 2));
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, h = Math.sqrt(Math.max(0, r * r - d * d / 4));
    var ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d, s = (th > 0) === (Math.abs(th) < Math.PI) ? 1 : -1;
    var cx = mx - uy * h * s, cy = my + ux * h * s;
    var a0 = Math.atan2(a[1] - cy, a[0] - cx), steps = Math.max(2, Math.ceil(Math.abs(th) * 180 / Math.PI / 10)), out = [];
    for (var i = 1; i <= steps; i++) {
      var ang = a0 + th * i / steps;
      out.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
    }
    out[out.length - 1] = [b[0], b[1]];
    return out;
  }
  function stripMtext(s) {
    return String(s).replace(/\\P/g, '\n').replace(/\\[A-Za-z][^;\\]*;/g, '').replace(/[{}]/g, '').replace(/\\~/g, ' ');
  }

  // Returns {layers: {id: def}, blocks: {name: {base, entities}}, entities: [...], report}. Coordinates in mm.
  function importDxf(text, opts) {
    opts = opts || {};
    var n = Math.max(1, Number(opts.scale) || 50);
    var P = pairs(text);
    var report = { counts: {}, unknown: {}, units: 'mm', factor: 1, skipped: 0 };
    var layers = {}, blocks = {}, entities = [], anon = {};
    var insUnits = 4;
    for (var h = 0; h + 1 < P.length; h++) if (P[h].c === 9 && P[h].v === '$INSUNITS' && P[h + 1].c === 70) insUnits = parseInt(P[h + 1].v, 10);
    var factor = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 }[insUnits] || 1;
    report.factor = factor;
    report.units = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' }[insUnits] || 'mm';

    function layerId(name) {
      var nm = String(name || '0');
      var id = M().layerIdFrom(nm) || 'L0';
      if (M().LAYERS.indexOf(id.toLowerCase()) >= 0) id = id.toLowerCase();
      if (!layers[id]) layers[id] = M().layerDef(id, { name: nm, color: '#2b2b2b' });
      return id;
    }
    function count(t) { report.counts[t] = (report.counts[t] || 0) + 1; }

    // read entities from index i until a code 0 with one of the stop values; returns [list, index]
    function readEntities(i, stops) {
      var list = [];
      while (i < P.length && !(P[i].c === 0 && stops.indexOf(P[i].v) >= 0)) {
        if (P[i].c !== 0) { i++; continue; }
        var type = P[i].v, j = i + 1, d = { type: type, vx: [], bulge: [], flags: 0, raw: [] };
        while (j < P.length && P[j].c !== 0) {
          var c = P[j].c, v = P[j].v;
          if (type === 'HATCH' || type === 'SPLINE') d.raw.push(P[j]);
          if (c === 10) { d.x = Number(v); if (type === 'LWPOLYLINE') { d.vx.push([Number(v), 0]); d.bulge.push(0); } }
          else if (c === 20) { d.y = Number(v); if (type === 'LWPOLYLINE' && d.vx.length) d.vx[d.vx.length - 1][1] = Number(v); }
          else if (c === 42 && type === 'LWPOLYLINE' && d.bulge.length) d.bulge[d.bulge.length - 1] = Number(v);
          else if (c === 42) d.b42 = Number(v);
          else if (c === 11) d.x2 = Number(v); else if (c === 21) d.y2 = Number(v);
          else if (c === 12) d.x3 = Number(v); else if (c === 22) d.y3 = Number(v);
          else if (c === 13) d.x4 = Number(v); else if (c === 23) d.y4 = Number(v);
          else if (c === 40) d.r = Number(v); else if (c === 41) d.s41 = Number(v);
          else if (c === 50) d.a50 = Number(v); else if (c === 51) d.a51 = Number(v);
          else if (c === 1) d.text = v; else if (c === 3) d.text3 = (d.text3 || '') + v;
          else if (c === 2) d.name = v; else if (c === 8) d.layer = v; else if (c === 62) d.color = Number(v);
          else if (c === 6) d.ltype = v; else if (c === 70) d.flags = Number(v);
          else if (c === 67) d.paper = Number(v) === 1;
          else if (c === 230) d.ez = Number(v);
          else if (c === 43) d.s43 = Number(v);
          j++;
        }
        if (type === 'POLYLINE') {
          // VERTEX records follow until SEQEND
          var vx = [], bl = [];
          while (j < P.length && !(P[j].c === 0 && P[j].v === 'SEQEND')) {
            if (P[j].c === 0 && P[j].v === 'VERTEX') { vx.push([0, 0]); bl.push(0); }
            else if (P[j].c === 10 && vx.length) vx[vx.length - 1][0] = Number(P[j].v);
            else if (P[j].c === 20 && vx.length) vx[vx.length - 1][1] = Number(P[j].v);
            else if (P[j].c === 42 && vx.length) bl[bl.length - 1] = Number(P[j].v);
            else if (P[j].c === 0 && stops.indexOf(P[j].v) >= 0) break;
            j++;
          }
          if (j < P.length && P[j].v === 'SEQEND') { j++; while (j < P.length && P[j].c !== 0) j++; }
          d.vx = vx; d.bulge = bl;
        }
        list.push(d);
        i = j;
      }
      return [list, i];
    }

    function flat(list) { var out = []; list.forEach(function (x) { if (Array.isArray(x)) out = out.concat(x); else if (x) out.push(x); }); return out; }

    // HATCH: the first boundary path (outer) becomes a hatch; polyline paths with bulges, line and arc edges are read
    function hatchOf(d, base, X, Y) {
      var R = d.raw, i = 0, pts = [], pattern = 'ANSI31', solid = false, ang = 0, sc = 1;
      for (var k = 0; k < R.length; k++) {
        if (R[k].c === 2) pattern = String(R[k].v).toUpperCase();
        else if (R[k].c === 70) solid = Number(R[k].v) === 1;
        else if (R[k].c === 52) ang = Number(R[k].v);
        else if (R[k].c === 41) sc = Number(R[k].v);
      }
      while (i < R.length && R[i].c !== 92) i++;          // first path
      if (i >= R.length) { report.skipped++; return null; }
      var flag = Number(R[i].v); i++;
      var num = function (c) { while (i < R.length && R[i].c !== c) i++; return i < R.length ? Number(R[i++].v) : NaN; };
      if (flag & 2) {
        var hasB = num(72), nv = num(73) >= 0 ? num(93) : 0, vx = [];
        for (var a = 0; a < nv; a++) {
          var x = num(10), y = num(20), b2 = 0;
          if (hasB && i < R.length && R[i].c === 42) b2 = Number(R[i++].v);
          vx.push({ p: [x, y], b: b2 });
        }
        vx.forEach(function (v, m) {
          pts.push(v.p);
          bulgePoints(v.p, vx[(m + 1) % vx.length].p, v.b).slice(0, -1).forEach(function (q) { pts.push(q); });
        });
      } else {
        var ne = num(93);
        for (var e2 = 0; e2 < ne && i < R.length; e2++) {
          var et = num(72);
          if (et === 1) { pts.push([num(10), num(20)]); num(11); num(21); }
          else if (et === 2) {
            var cx = num(10), cy = num(20), r = num(40), a1 = num(50), a2 = num(51), ccw = num(73);
            var sw = ((a2 - a1) % 360 + 360) % 360 || 360, steps = Math.max(2, Math.ceil(sw / 10));
            for (var t = 0; t < steps; t++) {
              var aa = (ccw ? a1 + sw * t / steps : -(a1 + sw * t / steps)) * Math.PI / 180;
              pts.push([cx + r * Math.cos(aa), cy + r * Math.sin(aa)]);
            }
          } else { report.unknown['HATCH edge'] = (report.unknown['HATCH edge'] || 0) + 1; return null; }
        }
      }
      if (pts.length < 3 || pts.some(function (q) { return !isFinite(q[0]) || !isFinite(q[1]); })) { report.skipped++; return null; }
      count('HATCH');
      var pat = solid || pattern === 'SOLID' ? 'SOLID' : (pattern === 'ANSI37' ? 'ANSI37' : pattern === 'DOTS' ? 'DOTS' : 'ANSI31');
      return Object.assign(base, { type: 'hatch', pattern: pat, scale: sc > 0 ? sc : 1, angle: ang, pts: pts.map(function (q) { return [X(q[0]), Y(q[1])]; }) });
    }
    // SPLINE: fit points become a curve through them; otherwise the B-spline is evaluated from its control points
    function splineOf(d, base, X, Y) {
      var R = d.raw, deg = 3, knots = [], ctrl = [], fit = [], wts = [];
      R.forEach(function (q, k) {
        if (q.c === 71) deg = Number(q.v);
        else if (q.c === 40) knots.push(Number(q.v));
        else if (q.c === 41) wts.push(Number(q.v));
        else if (q.c === 10) ctrl.push([Number(q.v), 0]); else if (q.c === 20 && ctrl.length) ctrl[ctrl.length - 1][1] = Number(q.v);
        else if (q.c === 11) fit.push([Number(q.v), 0]); else if (q.c === 21 && fit.length) fit[fit.length - 1][1] = Number(q.v);
        void k;
      });
      var closed = !!(d.flags & 1), out;
      if (fit.length >= 2) { count('SPLINE'); return Object.assign(base, { type: 'spline', pts: fit.map(function (q) { return [X(q[0]), Y(q[1])]; }), closed: closed }); }
      if (ctrl.length < 2) { report.skipped++; return null; }
      if (knots.length !== ctrl.length + deg + 1) { out = ctrl; }
      else {
        out = [];
        var lo = knots[deg], hi = knots[knots.length - deg - 1], N = Math.max(16, ctrl.length * 8);
        for (var s2 = 0; s2 <= N; s2++) {
          var u = lo + (hi - lo) * s2 / N; if (s2 === N) u = hi - 1e-9 * (hi - lo);
          var kk = deg; while (kk < knots.length - deg - 2 && u >= knots[kk + 1]) kk++;
          var dP = [];
          for (var m = 0; m <= deg; m++) { var w = wts.length === ctrl.length ? wts[kk - deg + m] : 1, c0 = ctrl[kk - deg + m]; dP.push([c0[0] * w, c0[1] * w, w]); }
          for (var rr = 1; rr <= deg; rr++) for (var jj = deg; jj >= rr; jj--) {
            var den = knots[kk + 1 + jj - rr] - knots[kk - deg + jj], al = den ? (u - knots[kk - deg + jj]) / den : 0;
            dP[jj] = [0, 1, 2].map(function (z) { return (1 - al) * dP[jj - 1][z] + al * dP[jj][z]; });
          }
          out.push([dP[deg][0] / dP[deg][2], dP[deg][1] / dP[deg][2]]);
        }
      }
      count('SPLINE');
      return Object.assign(base, { type: 'pline', pts: out.map(function (q) { return [X(q[0]), Y(q[1])]; }), closed: closed });
    }

    function convert(d) {
      if (d.paper) { report.paper = (report.paper || 0) + 1; return null; }   // paper-space objects are not model geometry
      // extrusion (0,0,-1): the object is mirrored in X (AutoCAD writes mirrored circles, arcs and text this way)
      if (d.ez !== undefined && d.ez < 0 && d.type !== 'LINE' && d.type !== 'LWPOLYLINE_NOEXT') {
        if (d.x !== undefined) d.x = -d.x;
        if (d.type === 'LWPOLYLINE' || d.type === 'POLYLINE') { d.vx = d.vx.map(function (q) { return [-q[0], q[1]]; }); d.bulge = d.bulge.map(function (b) { return -b; }); }
        if (d.type === 'ARC') { var s0 = d.a50, e0 = d.a51; d.a50 = 180 - e0; d.a51 = 180 - s0; }
        if (d.type === 'INSERT') { d.a50 = 180 - (d.a50 || 0); d.b42 = -(d.b42 === undefined ? (d.s41 || 1) : d.b42); }
        if (d.type === 'ELLIPSE') {
          d.x2 = -d.x2;
          var s1 = Number.isFinite(d.s41) ? d.s41 : 0, e1 = Number.isFinite(d.b42) ? d.b42 : s1 + Math.PI * 2;
          d.s41 = Math.PI - e1; d.b42 = Math.PI - s1;
        }
        if (d.type === 'TEXT' || d.type === 'MTEXT') { /* position mirrored above; the text itself stays readable */ }
      }
      var lay = layerId(d.layer);
      var base = { layer: lay };
      if (d.color && d.color !== 256 && d.color !== 0) base.color = aciToHex(d.color);
      if (d.ltype && d.ltype.toUpperCase() !== 'BYLAYER' && M().LINETYPES.hasOwnProperty(d.ltype.toUpperCase())) base.linetype = d.ltype.toUpperCase();
      var F = factor, Y = function (y) { return -y * F; }, X = function (x) { return x * F; };
      var t = d.type;
      if (t === 'LINE') { count(t); return Object.assign(base, { type: 'line', x1: X(d.x), y1: Y(d.y), x2: X(d.x2), y2: Y(d.y2) }); }
      if (t === 'CIRCLE') { count(t); return Object.assign(base, { type: 'circle', cx: X(d.x), cy: Y(d.y), r: d.r * F }); }
      if (t === 'ARC') { count(t); return Object.assign(base, { type: 'arc', cx: X(d.x), cy: Y(d.y), r: d.r * F, a1: norm360(-d.a51), a2: norm360(-d.a50) }); }
      if (t === 'LWPOLYLINE' || t === 'POLYLINE') {
        if (!d.vx.length) { report.skipped++; return null; }
        var closed = !!(d.flags & 1), pts = [[d.vx[0][0], d.vx[0][1]]];
        var nV = d.vx.length;
        for (var i = 0; i < (closed ? nV : nV - 1); i++) {
          var a = d.vx[i], b = d.vx[(i + 1) % nV];
          bulgePoints(a, b, d.bulge[i] || 0).forEach(function (q) { pts.push(q); });
        }
        if (closed) pts.pop();
        count(t);
        return Object.assign(base, { type: 'pline', pts: pts.map(function (q) { return [X(q[0]), Y(q[1])]; }), closed: closed });
      }
      if (t === 'ELLIPSE') {
        var mx = d.x2 * F, my = d.y2 * F, rx = Math.hypot(mx, my), ry = rx * (d.r || 1);
        var startP = Number.isFinite(d.s41) ? d.s41 : 0, endP = Number.isFinite(d.b42) ? d.b42 : startP + Math.PI * 2;
        if (endP <= startP + 1e-9) endP += Math.PI * 2;   // a partial ellipse may run through parameter 0
        count(t);
        var rotUser = Math.atan2(my, mx) * 180 / Math.PI;
        if (Math.abs(endP - startP - Math.PI * 2) < 1e-6) return Object.assign(base, { type: 'ellipse', cx: X(d.x), cy: Y(d.y), rx: rx, ry: ry, rot: norm360(-rotUser) });
        var ptsE = [], steps = Math.max(8, Math.ceil((endP - startP) / (Math.PI * 2) * 72));
        var cr = Math.cos(rotUser * Math.PI / 180), sr = Math.sin(rotUser * Math.PI / 180);
        for (var k = 0; k <= steps; k++) {
          var u = startP + (endP - startP) * k / steps, ex = rx * Math.cos(u), ey = ry * Math.sin(u);
          ptsE.push([X(d.x) + ex * cr - ey * sr, Y(d.y) - (ex * sr + ey * cr)]);
        }
        return Object.assign(base, { type: 'pline', pts: ptsE, closed: false });
      }
      if (t === 'TEXT' || t === 'MTEXT') {
        var s = t === 'MTEXT' ? stripMtext((d.text3 || '') + (d.text || '')) : d.text;
        if (s === undefined || s === '') { report.skipped++; return null; }
        count(t);
        return Object.assign(base, { type: 'text', x: X(d.x), y: Y(d.y), text: s, h: Math.max(0.5, (d.r || 2.5 * n) * F / n) });
      }
      if (t === 'SOLID' || t === 'TRACE') {
        // corners are stored in zig-zag order 1, 2, 4, 3; a triangle repeats the third corner
        var q = [[d.x, d.y], [d.x2, d.y2], [d.x4, d.y4], [d.x3, d.y3]].filter(function (c) { return Number.isFinite(c[0]) && Number.isFinite(c[1]); });
        if (q.length >= 4 && q[2][0] === q[3][0] && q[2][1] === q[3][1]) q.splice(2, 1);
        if (q.length < 3) { report.skipped++; return null; }
        count(t);
        return Object.assign(base, { type: 'hatch', pattern: 'SOLID', scale: 1, angle: 0, pts: q.map(function (c) { return [X(c[0]), Y(c[1])]; }) });
      }
      if (t === 'INSERT') {
        if (!blocks[d.name]) { report.unknown['INSERT (missing block)'] = (report.unknown['INSERT (missing block)'] || 0) + 1; return null; }
        count(t);
        // DXF scale (sx, sy): a negative pair is a 180 degree turn; one negative sign is a mirror (flip of local y)
        var sx = d.s41 === undefined ? 1 : d.s41, sy = d.b42 === undefined ? sx : d.b42, rotD = d.a50 || 0;
        if (Math.abs(Math.abs(sx) - Math.abs(sy)) > 1e-6 * Math.max(1, Math.abs(sx))) report.nonUniform = (report.nonUniform || 0) + 1;
        if (sx < 0) { rotD += 180; sx = -sx; sy = -sy; }
        var ins = Object.assign(base, { type: 'insert', block: d.name, x: X(d.x), y: Y(d.y), scale: Math.abs(sx) || 1, rot: norm360(-rotD) });
        if (sy < 0) ins.flip = true;
        return ins;
      }
      if (t === 'DIMENSION' && d.name && anon[d.name]) {
        // AutoCAD stores the dimension picture as an anonymous block (*Dn) in world coordinates: bring in its lines and text
        count(t);
        var parts = [];
        anon[d.name].forEach(function (x) { var r = convert(x); if (Array.isArray(r)) parts = parts.concat(r); else if (r) parts.push(r); });
        parts.forEach(function (q) { q.layer = q.layer === layerId('0') ? lay : q.layer; });
        return parts;
      }
      if (t === 'HATCH') return hatchOf(d, base, X, Y);
      if (t === 'SPLINE') return splineOf(d, base, X, Y);
      if ((t === 'TEXT' || t === 'MTEXT') && d.a50) report.rotatedText = (report.rotatedText || 0) + 1;
      report.unknown[t] = (report.unknown[t] || 0) + 1;
      return null;
    }

    var i = 0;
    while (i < P.length) {
      if (P[i].c === 0 && P[i].v === 'SECTION' && P[i + 1]) {
        var sec = P[i + 1].v;
        i += 2;
        if (sec === 'TABLES') {
          while (i < P.length && !(P[i].c === 0 && P[i].v === 'ENDSEC')) {
            if (P[i].c === 0 && P[i].v === 'LAYER') {
              var nm = null, col = 7, lt = 'CONTINUOUS', fl = 0, j = i + 1;
              while (j < P.length && P[j].c !== 0) {
                if (P[j].c === 2) nm = P[j].v; else if (P[j].c === 62) col = Number(P[j].v);
                else if (P[j].c === 6) lt = P[j].v.toUpperCase(); else if (P[j].c === 70) fl = Number(P[j].v);
                j++;
              }
              if (nm !== null) {
                var id = M().layerIdFrom(nm) || 'L0';
                if (M().LAYERS.indexOf(id.toLowerCase()) >= 0) { id = id.toLowerCase(); nm = id; }
                layers[id] = M().layerDef(id, { name: nm, color: aciToHex(col === 7 ? 250 : col), linetype: M().LINETYPES.hasOwnProperty(lt) ? lt : 'CONTINUOUS', visible: col >= 0, locked: !!(fl & 4) });
              }
              i = j;
            } else i++;
          }
        } else if (sec === 'BLOCKS') {
          while (i < P.length && !(P[i].c === 0 && P[i].v === 'ENDSEC')) {
            if (P[i].c === 0 && P[i].v === 'BLOCK') {
              var bn = null, bx = 0, by = 0, k = i + 1;
              while (k < P.length && P[k].c !== 0) {
                if (P[k].c === 2) bn = P[k].v; else if (P[k].c === 10) bx = Number(P[k].v); else if (P[k].c === 20) by = Number(P[k].v);
                k++;
              }
              var r = readEntities(k, ['ENDBLK', 'ENDSEC']);
              if (bn && bn.charAt(0) !== '*') blocks[bn] = { base: [bx * factor, -by * factor], raw: r[0] };
              else if (bn && /^\*D/i.test(bn)) anon[bn] = r[0];   // dimension pictures, drawn in place
              i = r[1] + 1;
            } else i++;
          }
        } else if (sec === 'ENTITIES') {
          var e2 = readEntities(i, ['ENDSEC']);
          entities = e2[0];
          i = e2[1];
        } else {
          while (i < P.length && !(P[i].c === 0 && P[i].v === 'ENDSEC')) i++;
        }
      }
      i++;
    }
    // blocks first (inserts inside blocks may refer to each other)
    var names = Object.keys(blocks);
    names.forEach(function (bn2) { blocks[bn2].entities = []; });
    names.forEach(function (bn2) {
      blocks[bn2].entities = flat(blocks[bn2].raw.map(convert));
      delete blocks[bn2].raw;
    });
    var ents = flat(entities.map(convert));
    return { layers: layers, blocks: blocks, entities: ents, report: report };
  }

  // Merge an import into a document as one change (one clone, linear in the entity count).
  // A layer that already exists keeps its settings. A block whose name is taken is renamed NAME_1, NAME_2, ...
  // and every insert that refers to it (in the drawing and inside other imported blocks) follows the new name.
  function mergeImport(doc, imp) {
    var next = M().cloneDoc(doc);
    next.blocks = next.blocks || {};
    Object.keys(imp.layers).forEach(function (id) { if (!next.layers[id]) next.layers[id] = imp.layers[id]; });
    var rename = {}, renamed = 0;
    Object.keys(imp.blocks).forEach(function (b) {
      var nm = b, k = 1;
      while (next.blocks[nm] || (nm !== b && imp.blocks[nm])) nm = b + '_' + (k++);
      if (nm !== b) renamed++;
      rename[b] = nm;
    });
    function fix(e) { if (e.type === 'insert' && rename[e.block]) e.block = rename[e.block]; return e; }
    Object.keys(imp.blocks).forEach(function (b) {
      next.blocks[rename[b]] = { base: imp.blocks[b].base, entities: imp.blocks[b].entities.map(function (e) { return fix(JSON.parse(JSON.stringify(e))); }) };
    });
    var added = 0, errors = 0;
    imp.entities.forEach(function (e0) {
      var e = fix(JSON.parse(JSON.stringify(e0)));
      if (M().entityErrors(e, next.layers, next.blocks).length) { errors++; return; }
      e.id = next.nextId++;
      if (e.type === 'insert') { if (e.scale === undefined) e.scale = 1; if (e.rot === undefined) e.rot = 0; }
      next.entities.push(e);
      added++;
    });
    return { doc: next, added: added, errors: errors, renamedBlocks: renamed };
  }

  UA.cad.dxf = { exportDxf: exportDxf, importDxf: importDxf, mergeImport: mergeImport, nearestAci: nearestAci, aciToHex: aciToHex, bulgePoints: bulgePoints };
})();
