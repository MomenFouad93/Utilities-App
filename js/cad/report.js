/* Utilities App - utilities drawing reports (pure, no DOM). Namespace: UA.cad.report. SPEC 8.3 [v1.5].
 * serviceLayers(doc)  adds the standard utilities service layers (skips names that already exist)
 * bom(doc, lang)      equipment bill of materials: symbols by type and blocks by name, with counts
 * rooms(doc)          room / area schedule: closed rectangles and polylines on the walls layer, on a ROOM/AREA layer or
 *                     holding a text; named by the
 *                     first text inside them; area m2 and perimeter m
 * runLengths(doc)  length of lines, polylines and arcs per non built-in layer (service runs), m
 * toCsv(rows)         CSV text with a UTF-8 byte-order mark so Excel opens Arabic correctly
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.cad = UA.cad || {};
  var M = function () { return UA.cad.model; };

  // [name, colour, linetype, lineweight mm]
  var SERVICE_LAYERS = [
    ['CHWS', '#1565c0', 'CONTINUOUS', 0.35], ['CHWR', '#1565c0', 'DASHED', 0.35],
    ['HWS', '#c62828', 'CONTINUOUS', 0.35], ['HWR', '#c62828', 'DASHED', 0.35],
    ['CA', '#2e7d32', 'CONTINUOUS', 0.25], ['PW', '#00838f', 'CONTINUOUS', 0.35], ['WFI', '#6a1b9a', 'CONTINUOUS', 0.35],
    ['STEAM', '#e65100', 'CONTINUOUS', 0.35], ['COND', '#e65100', 'DASHDOT', 0.25], ['DRAIN', '#5d4037', 'DASHED', 0.35],
    ['FIRE', '#d50000', 'CENTER', 0.35], ['POWER', '#ad1457', 'CONTINUOUS', 0.35], ['LIGHTING', '#f9a825', 'DASHED', 0.25],
    ['ELV', '#455a64', 'HIDDEN', 0.18]
  ];

  function serviceLayers(doc) {
    var d = doc, added = 0;
    var names = {};
    M().layerIds(doc).forEach(function (id) { names[String(doc.layers[id].name || id).toUpperCase()] = true; });
    SERVICE_LAYERS.forEach(function (s) {
      if (names[s[0]]) return;
      var r = M().addLayer(d, s[0], { color: s[1], linetype: s[2], lw: s[3] });
      if (!r.error) { d = r.doc; added++; }
    });
    return { doc: d, added: added };
  }

  function bom(doc, lang) {
    var rows = {}, order = [];
    var en = lang === 'en';
    function add(key, row, k, e) {
      if (!rows[key]) { row.tags = []; rows[key] = row; order.push(key); }
      rows[key].count += (k || 1);
      if (e && e.tag) rows[key].tags.push(String(e.tag) + (e.note ? ' (' + e.note + ')' : ''));
    }
    // symbols inside blocks count once per insert (nested blocks multiply)
    function walk(ents, k, depth) {
      ents.forEach(function (e) {
        if (e.type === 'sym') addSym(e, k);
        else if (e.type === 'insert' && depth < 8 && doc.blocks && doc.blocks[e.block]) walk(doc.blocks[e.block].entities, k, depth + 1);
      });
    }
    function addSym(e, k) {
      var def = UA.cad.symbols && UA.cad.symbols.get(e.sym);
      var w = e.props && e.props.w !== undefined ? e.props.w : (def && def.defaults.w !== undefined ? def.defaults.w : (def ? def.width : ''));
      var dd = e.props && e.props.d !== undefined ? e.props.d : (def && def.defaults.d !== undefined ? def.defaults.d : (def ? def.depth : ''));
      var size = w !== '' && dd !== '' ? Math.round(w) + ' x ' + Math.round(dd) : '';
      add('s:' + e.sym + ':' + size, { item: def ? (en ? def.name.en : def.name.ar) : e.sym, code: e.sym,
        category: def ? def.category : '', size: size, layer: layerName(doc, e.layer), count: 0 }, k, k === 1 ? e : null);
    }
    doc.entities.forEach(function (e) {
      if (e.type === 'sym') addSym(e, 1);   // k === 1 at top level: its tag is listed
      else if (e.type === 'insert') {
        add('b:' + e.block, { item: e.block, code: 'BLOCK', category: 'block', size: '', layer: layerName(doc, e.layer), count: 0 }, 1, e);
        if (doc.blocks && doc.blocks[e.block]) walk(doc.blocks[e.block].entities, 1, 1);
      }
    });
    return order.map(function (k) { return rows[k]; });
  }
  // Total length of lines, polylines and arcs per layer (m), for the layers that are not built in (service runs)
  function runLengths(doc) {
    var tot = {};
    doc.entities.forEach(function (e) {
      if (M().LAYERS.indexOf(e.layer) >= 0) return;
      var L = 0;
      if (e.type === 'line') L = Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
      else if (e.type === 'pline' || e.type === 'arc') {
        var pts = M().pathOf(e).pts;
        for (var i = 0; i + 1 < pts.length; i++) L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        if (e.type === 'pline' && e.closed && pts.length > 2) L += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
      }
      if (L > 0) tot[e.layer] = (tot[e.layer] || 0) + L;
    });
    return Object.keys(tot).map(function (id) { return { layer: layerName(doc, id), length: tot[id] / 1000 }; })
      .sort(function (a, b) { return a.layer.localeCompare(b.layer); });
  }
  function layerName(doc, id) { var L = doc.layers[id]; return L ? String(L.name || id) : id; }

  function polyArea(pts) {
    var a = 0;
    for (var i = 0; i < pts.length; i++) { var j = (i + 1) % pts.length; a += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
    return Math.abs(a) / 2;
  }
  function perimeter(pts) {
    var s = 0;
    for (var i = 0; i < pts.length; i++) { var j = (i + 1) % pts.length; s += Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]); }
    return s;
  }

  function rooms(doc) {
    var texts = doc.entities.filter(function (e) { return e.type === 'text'; });
    var out = [];
    // a room: a rectangle or closed polyline on the walls layer or on a layer named like ROOM / AREA / SPACE,
    // or any rectangle or closed polyline with a text inside it (its name)
    var ROOMISH = /ROOM|AREA|SPACE|ZONE|غرف|مساح|منطق/i;
    doc.entities.forEach(function (e) {
      var pts = null;
      if (e.type === 'rect') pts = [[e.x, e.y], [e.x + e.w, e.y], [e.x + e.w, e.y + e.h], [e.x, e.y + e.h]];
      else if (e.type === 'pline' && e.closed && e.pts.length >= 3) pts = e.pts;
      if (!pts) return;
      var tag = texts.filter(function (t) { return M().pointInPoly(t.x, t.y, pts); })[0];
      var L = doc.layers[e.layer];
      if (e.layer !== 'walls' && !ROOMISH.test(L ? String(L.name || e.layer) : e.layer) && !tag) return;
      out.push({ id: e.id, name: tag ? String(tag.text).split('\n')[0] : '', area: polyArea(pts) / 1e6, perimeter: perimeter(pts) / 1000 });
    });
    out.sort(function (a, b) { return a.name.localeCompare(b.name) || a.id - b.id; });
    var n = 0;
    out.forEach(function (r) { if (!r.name) r.name = 'Room ' + (++n); });
    return out;
  }

  function cell(v) {
    var s = String(v === undefined || v === null ? '' : v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(rows) { return '﻿' + rows.map(function (r) { return r.map(cell).join(','); }).join('\r\n') + '\r\n'; }

  UA.cad.report = { SERVICE_LAYERS: SERVICE_LAYERS, serviceLayers: serviceLayers, bom: bom, runLengths: runLengths, rooms: rooms, toCsv: toCsv };
})();
