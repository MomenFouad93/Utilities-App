/* Utilities App - drawing canvas renderer (DOM, SVG). Namespace: UA.cad.canvas. SPEC 8.3 [v1.5].
 * One <svg> with four groups: grid, entities, selection (bounds and grips), overlay (preview, snap marker,
 * readouts, selection box). Entities are kept as one <g> per entity, keyed by id, and only rebuilt when the
 * entity, its style or the scale changed, so a change to one object does not redraw 3000.
 * Pan and zoom only change the viewBox. Line weights and linetypes are drawn in screen pixels
 * (non-scaling stroke): lineweight mm x 4.4 px (minimum 1 px), dash pattern paper mm x 3 px.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.cad = UA.cad || {};
  var NS = 'http://www.w3.org/2000/svg';
  var FONT = 'Noto Sans Arabic, Segoe UI, Tahoma, Arial, sans-serif';
  var LW_PX = 4.4, DASH_PX = 3;

  function node(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, String(attrs[k]));
    return n;
  }
  function dashAttr(d) {
    if (!d) return null;
    if (d === true) return '5 3';
    if (!d.length) return null;
    return d.map(function (v) { return Math.max(0.6, v * DASH_PX).toFixed(1); }).join(' ');
  }
  function lwPx(mm) { return Math.max(1, (Number(mm) || 0.25) * LW_PX).toFixed(2); }

  // One primitive as an SVG node. sty = {color, dash, lw} of the entity (ByLayer resolved). n = scale 1:n.
  function primEl(p, sty, n) {
    var col = p.sc || sty.color;
    var fill = p.fill === 'LAYER' ? col : (p.fill || 'none');
    var stroke = (p.stroke === undefined || p.stroke === 'LAYER') ? col : (p.stroke === null ? 'none' : p.stroke);
    if (p.k === 'text') {
      var t = node('text', {
        x: p.x, y: p.y, 'font-size': (p.h || 3) * n, 'font-family': FONT,
        'text-anchor': p.align === 'center' ? 'middle' : (p.align === 'right' ? 'end' : 'start'),
        fill: stroke === 'none' ? col : stroke
      });
      t.textContent = p.text;
      return t;
    }
    var a = { fill: fill, stroke: stroke };
    if (p.mw) a['stroke-width'] = p.mw;
    else { a['stroke-width'] = lwPx(p.w || p.slw || sty.lw); a['vector-effect'] = 'non-scaling-stroke'; }
    var da = dashAttr(p.dash || p.sdash || sty.dash);
    if (da) { a['stroke-dasharray'] = da; a['vector-effect'] = 'non-scaling-stroke'; }
    if (p.k === 'poly') {
      a.points = p.pts.map(function (q) { return q[0] + ',' + q[1]; }).join(' ');
      return node(p.closed ? 'polygon' : 'polyline', a);
    }
    a.cx = p.cx; a.cy = p.cy; a.r = p.r;
    return node('circle', a);
  }

  function create(svg, uid) {
    var M = UA.cad.model;
    var gridId = uid + '-grid';
    var defs = node('defs');
    var pat = node('pattern', { id: gridId, width: 100, height: 100, patternUnits: 'userSpaceOnUse' });
    var patPath = node('path', { d: 'M 100 0 L 0 0 0 100', fill: 'none', stroke: '#d9dde3', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' });
    pat.appendChild(patPath); defs.appendChild(pat);
    var gridRect = node('rect', { fill: '#ffffff' });
    var gGrid = node('g', { class: 'cad-g-grid' }), gUnder = node('g', { class: 'cad-g-under', 'pointer-events': 'none' }), gEnt = node('g', { class: 'cad-g-ent' });
    var gSel = node('g', { class: 'cad-g-sel' }), gOv = node('g', { class: 'cad-g-ov', 'pointer-events': 'none' });
    gGrid.appendChild(gridRect);
    [defs, gGrid, gUnder, gEnt, gSel, gOv].forEach(function (g) { svg.appendChild(g); });
    // traced image under the drawing (not part of the drawing file's objects, not printed)
    var underKey = '';
    function setUnderlay(u) {
      var k = u ? [u.src.length, u.src.slice(-40), u.x, u.y, u.w, u.h, u.opacity].join('|') : '';
      if (k === underKey) return;
      underKey = k;
      while (gUnder.firstChild) gUnder.removeChild(gUnder.firstChild);
      if (!u) return;
      var im = node('image', { x: u.x, y: u.y, width: u.w, height: u.h, opacity: u.opacity, preserveAspectRatio: 'none' });
      im.setAttribute('href', u.src);
      gUnder.appendChild(im);
    }

    var cache = {};        // id -> {key, g}
    var order = [];        // ids in DOM order
    var gridStep = 0, view = null;

    function setView(v, grid) {
      view = v;
      svg.setAttribute('viewBox', v.x + ' ' + v.y + ' ' + v.w + ' ' + v.h);
      gridRect.setAttribute('x', v.x); gridRect.setAttribute('y', v.y);
      gridRect.setAttribute('width', v.w); gridRect.setAttribute('height', v.h);
      if (grid && grid !== gridStep) {
        gridStep = grid;
        pat.setAttribute('width', grid); pat.setAttribute('height', grid);
        patPath.setAttribute('d', 'M ' + grid + ' 0 L 0 0 0 ' + grid);
      }
      gridRect.setAttribute('fill', gridStep && v.w / gridStep <= 400 ? 'url(#' + gridId + ')' : '#ffffff');
    }

    // Draw the document; returns the number of entity groups rebuilt (for the performance test).
    function drawDoc(doc) {
      var n = doc.sheet.scale || 50;
      var blockSig = {};
      var seen = {}, ids = [], rebuilt = 0;
      M.drawOrder(doc).forEach(function (e) {
        var L = doc.layers[e.layer];
        if (L && !L.visible) return;
        var sty = M.styleOf(doc, e);
        var key = JSON.stringify(e) + '|' + sty.color + sty.linetype + sty.lw + '|' + n + (L && L.locked ? 'L' : '');
        if (e.type === 'insert') {
          if (blockSig[e.block] === undefined) blockSig[e.block] = JSON.stringify(doc.blocks && doc.blocks[e.block]) + JSON.stringify(doc.layers);
          key += blockSig[e.block];
        }
        var id = String(e.id);
        seen[id] = true;
        ids.push(id);
        var c = cache[id];
        if (c && c.key === key) return;
        var g = node('g', { 'data-id': id });
        if (L && L.locked) g.setAttribute('opacity', '0.55');
        M.primitives(doc, e).forEach(function (p) { g.appendChild(primEl(p, sty, n)); });
        if (c) gEnt.replaceChild(g, c.g); else gEnt.appendChild(g);
        cache[id] = { key: key, g: g };
        rebuilt++;
      });
      Object.keys(cache).forEach(function (id) {
        if (!seen[id]) { if (cache[id].g.parentNode) gEnt.removeChild(cache[id].g); delete cache[id]; }
      });
      // keep the DOM in draw order (only re-append when the order changed)
      var same = ids.length === order.length;
      for (var i = 0; same && i < ids.length; i++) if (ids[i] !== order[i]) same = false;
      if (!same) {
        var cur = [];
        for (var ch = gEnt.firstChild; ch; ch = ch.nextSibling) cur.push(ch.getAttribute('data-id'));
        var ok = cur.length === ids.length;
        for (var j = 0; ok && j < ids.length; j++) if (cur[j] !== ids[j]) ok = false;
        if (!ok) ids.forEach(function (id2) { gEnt.appendChild(cache[id2].g); });
        order = ids;
      }
      return rebuilt;
    }

    function clear(g) { while (g.firstChild) g.removeChild(g.firstChild); }

    // Faded entities (previews), into the overlay
    function ghost(doc, ents, opacity) {
      var n = doc.sheet.scale || 50;
      ents.forEach(function (e) {
        e.layer = e.layer && doc.layers[e.layer] ? e.layer : 'draft';
        var sty = M.styleOf(doc, e);
        M.primitives(doc, e).forEach(function (p) {
          var el = primEl(p, sty, n);
          el.setAttribute('opacity', String(opacity || 0.55));
          gOv.appendChild(el);
        });
      });
    }

    function reset() { cache = {}; order = []; clear(gEnt); }

    return { setView: setView, drawDoc: drawDoc, setUnderlay: setUnderlay, ghost: ghost, reset: reset, gSel: gSel, gOv: gOv, clear: clear,
      node: node, entityNode: function (id) { var c = cache[String(id)]; return c ? c.g : null; } };
  }

  UA.cad.canvas = { create: create, primEl: primEl, node: node, FONT: FONT };
})();
