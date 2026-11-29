/* Utilities App - parametric drawing symbols (plan view).
 * Pure JS, no DOM. Footprints are INDICATIVE: the UI states "indicative footprint, replace with vendor dimensions".
 * No brand names. Each entry describes its geometry as neutral primitives in local mm
 * (origin = symbol insertion point, centred on the footprint unless noted). The same primitives
 * drive the SVG preview, the SVG export and the PDF export (see editor.js).
 *
 * Primitives (local mm):
 *   {k:'poly', pts:[[x,y],...], closed, fill, stroke, mw, dash}   mw = model width in mm (optional)
 *   {k:'circle', cx, cy, r, fill, stroke, dash}
 *   {k:'text', x, y, text, h, align}                              h = text height on paper, mm
 * fill: null | '#hex' | 'LAYER' (layer colour). stroke: undefined (layer colour) | null (none) | '#hex'.
 *
 * UA.cad.symbols.list      all entries
 * UA.cad.symbols.get(id)   entry or null
 * entry.geometry(props)    primitives for props (defaults merged)
 * entry.toSvg(props)       SVG fragment (local mm, for preview and export tests)
 * entry.toPdfOps(props, ox, oy)  pdfwriter items (mm, origin top-left, offset by ox, oy)
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.cad = UA.cad || {};

  function rectPts(x, y, w, h) {
    return [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
  }
  function poly(pts, closed, o) {
    o = o || {};
    return { k: 'poly', pts: pts, closed: !!closed, fill: o.fill || null, stroke: o.stroke, mw: o.mw, dash: o.dash };
  }
  function circle(cx, cy, r, o) {
    o = o || {};
    return { k: 'circle', cx: cx, cy: cy, r: r, fill: o.fill || null, stroke: o.stroke, dash: o.dash };
  }
  function text(x, y, t, h, align) {
    return { k: 'text', x: x, y: y, text: t, h: h, align: align || 'center' };
  }

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  function f(n) { return (Math.round(Number(n) * 1000) / 1000).toString(); }

  var INK = '#1d2733';

  // Symbol definitions. defaults are in mm. params = numeric props shown in the UI.
  var defs = [
    // ---------- equipment ----------
    {
      id: 'coldroom', category: 'equipment', layer: 'equipment', width: 10000, depth: 8000,
      name: { ar: 'غرفة تبريد', en: 'Cold room' }, defaults: { w: 10000, d: 8000 },
      params: [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }],
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true, { dash: [3, 1.5] }), text(0, 0, 'COLD ROOM', 3)];
      }
    },
    {
      id: 'ahu', category: 'equipment', layer: 'equipment', width: 2000, depth: 1000,
      name: { ar: 'وحدة مناولة هواء', en: 'Air handling unit (AHU)' }, defaults: { w: 2000, d: 1000 },
      params: [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }],
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(-p.w * 0.25, 0, p.d * 0.32),
          text(p.w * 0.22, 0, 'AHU', 2.5)];
      }
    },
    {
      id: 'fcu', category: 'equipment', layer: 'equipment', width: 1000, depth: 600,
      name: { ar: 'وحدة مروحة ملفات', en: 'Fan coil unit (FCU)' }, defaults: { w: 1000, d: 600 },
      params: [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }],
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(-p.w * 0.25, 0, p.d * 0.3),
          text(p.w * 0.2, 0, 'FCU', 2.2)];
      }
    },
    {
      id: 'pump', category: 'equipment', layer: 'equipment', width: 500, depth: 500,
      name: { ar: 'مضخة', en: 'Pump' }, defaults: { dia: 500 },
      params: [{ key: 'dia', en: 'Diameter', ar: 'القطر' }],
      geom: function (p) { return [circle(0, 0, p.dia / 2), text(0, 0, 'P', 2.8)]; }
    },
    {
      id: 'tank', category: 'equipment', layer: 'equipment', width: 2000, depth: 2000,
      name: { ar: 'خزان', en: 'Tank' }, defaults: { dia: 2000 },
      params: [{ key: 'dia', en: 'Diameter', ar: 'القطر' }],
      geom: function (p) { return [circle(0, 0, p.dia / 2), text(0, 0, 'TK', 3)]; }
    },
    {
      id: 'drain', category: 'equipment', layer: 'equipment', width: 300, depth: 300,
      name: { ar: 'مصرف أرضي', en: 'Floor drain' }, defaults: { w: 300, d: 300 },
      params: [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }],
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true),
          poly([[-p.w / 2, -p.d / 2], [p.w / 2, p.d / 2]], false),
          poly([[-p.w / 2, p.d / 2], [p.w / 2, -p.d / 2]], false)];
      }
    },
    {
      id: 'transformer', category: 'equipment', layer: 'equipment', width: 2000, depth: 1500,
      name: { ar: 'محول', en: 'Transformer' }, defaults: { w: 2000, d: 1500 },
      params: [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }],
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(-p.w * 0.22, 0, p.d * 0.3),
          circle(p.w * 0.22, 0, p.d * 0.3), text(0, -p.d * 0.36, 'TR', 2.5)];
      }
    },
    {
      id: 'panel', category: 'equipment', layer: 'equipment', width: 800, depth: 300,
      name: { ar: 'لوحة كهربائية', en: 'Electrical panel' }, defaults: { w: 800, d: 300 },
      params: [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }],
      geom: function (p) { return [poly(rectPts(0, 0, p.w, p.d), true), text(0, 0, 'EP', 2.2)]; }
    },
    {
      id: 'cooling_tower', category: 'equipment', layer: 'equipment', width: 3000, depth: 3000,
      name: { ar: 'برج تبريد', en: 'Cooling tower' }, defaults: { w: 3000, d: 3000 },
      params: [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }],
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(0, 0, p.w * 0.4), text(0, 0, 'CT', 3)];
      }
    },
    {
      id: 'compressor', category: 'equipment', layer: 'equipment', width: 2500, depth: 1000,
      name: { ar: 'وحدة ضاغط', en: 'Compressor unit' }, defaults: { w: 2500, d: 1000 },
      params: [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }],
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(-p.w * 0.25, 0, p.d * 0.35),
          text(p.w * 0.15, 0, 'CMP', 2.5)];
      }
    },
    {
      id: 'evaporator', category: 'equipment', layer: 'equipment', width: 1000, depth: 500,
      name: { ar: 'مبخر', en: 'Evaporator' }, defaults: { w: 1000, d: 500 },
      params: [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }],
      geom: function (p) {
        var out = [poly(rectPts(0, 0, p.w, p.d), true)];
        [-0.3, -0.1, 0.1, 0.3].forEach(function (k) {
          out.push(poly([[p.w * k, -p.d / 2], [p.w * k, p.d / 2]], false));
        });
        return out;
      }
    },
    {
      id: 'door', category: 'equipment', layer: 'walls', width: 1000, depth: 200,
      name: { ar: 'باب', en: 'Door' }, defaults: { width: 1000, t: 200 },
      params: [{ key: 'width', en: 'Leaf width', ar: 'عرض الباب' }, { key: 't', en: 'Wall thickness', ar: 'سماكة الجدار' }],
      geom: function (p) {
        var w = p.width, t = p.t, out = [];
        // opening in the wall: masked with paper colour, leaf and swing arc drawn over it
        out.push(poly(rectPts(0, 0, w, t), true, { fill: '#ffffff', stroke: null }));
        out.push(poly([[-w / 2, 0], [-w / 2, -w]], false));
        var arc = [];
        for (var i = 0; i <= 12; i++) {
          var th = -Math.PI / 2 * i / 12;
          arc.push([-w / 2 + w * Math.cos(th), w * Math.sin(th)]);
        }
        out.push(poly(arc, false, { dash: [1, 1] }));
        return out;
      }
    },
    {
      id: 'window', category: 'equipment', layer: 'walls', width: 1200, depth: 200,
      name: { ar: 'نافذة', en: 'Window' }, defaults: { width: 1200, t: 200 },
      params: [{ key: 'width', en: 'Width', ar: 'العرض' }, { key: 't', en: 'Wall thickness', ar: 'سماكة الجدار' }],
      geom: function (p) {
        return [poly(rectPts(0, 0, p.width, p.t), true, { fill: '#ffffff' }),
          poly([[-p.width / 2, 0], [p.width / 2, 0]], false)];
      }
    },
    // ---------- landscape ----------
    {
      id: 'tree', category: 'landscape', layer: 'landscape', width: 4000, depth: 4000,
      name: { ar: 'شجرة', en: 'Tree' }, defaults: { dia: 4000 },
      params: [{ key: 'dia', en: 'Canopy diameter', ar: 'قطر التاج' }],
      geom: function (p) {
        return [circle(0, 0, p.dia / 2, { fill: '#e4f1da' }), circle(0, 0, Math.min(150, p.dia * 0.04), { fill: 'LAYER' })];
      }
    },
    {
      id: 'shrub', category: 'landscape', layer: 'landscape', width: 1000, depth: 1000,
      name: { ar: 'شجيرة', en: 'Shrub' }, defaults: { dia: 1000 },
      params: [{ key: 'dia', en: 'Diameter', ar: 'القطر' }],
      geom: function (p) { return [circle(0, 0, p.dia / 2, { fill: '#eef6e4', dash: [1.2, 0.8] })]; }
    },
    {
      id: 'lawn', category: 'landscape', layer: 'landscape', width: 6000, depth: 4000,
      name: { ar: 'مسطح عشبي', en: 'Lawn (polygon)' }, defaults: { pts: [[-3000, -2000], [3000, -2000], [3000, 2000], [-3000, 2000]] },
      params: [],
      geom: function (p) {
        return [poly(p.pts, true, { fill: '#e3efd6' }), text(0, 0, 'LAWN', 2.5)];
      }
    },
    {
      id: 'paving', category: 'landscape', layer: 'landscape', width: 3000, depth: 3000,
      name: { ar: 'تبليط', en: 'Paving (polygon)' }, defaults: { pts: [[-1500, -1500], [1500, -1500], [1500, 1500], [-1500, 1500]] },
      params: [],
      geom: function (p) {
        return [poly(p.pts, true, { fill: '#ececec' }), text(0, 0, 'PAVING', 2.5)];
      }
    },
    {
      id: 'road', category: 'landscape', layer: 'landscape', width: 10000, depth: 6000,
      name: { ar: 'طريق', en: 'Road (polyline)' }, defaults: { pts: [[-5000, 0], [5000, 0]], width: 6000 },
      params: [{ key: 'width', en: 'Road width', ar: 'عرض الطريق' }],
      geom: function (p) {
        return [poly(p.pts, false, { mw: p.width, stroke: '#d4d4d4' }),
          poly(p.pts, false, { stroke: '#6b6b6b', dash: [3, 2] }),
          text(0, 0, 'ROAD', 2.5)];
      }
    }
  ];

  function merged(defaults, props) {
    var out = {};
    Object.keys(defaults).forEach(function (k) { out[k] = defaults[k]; });
    if (props) Object.keys(props).forEach(function (k) { if (props[k] !== undefined) out[k] = props[k]; });
    return out;
  }

  function svgFromPrims(prims, layerColour) {
    var out = [];
    prims.forEach(function (p) {
      var stroke = p.stroke === undefined ? layerColour : p.stroke;
      var fill = p.fill === 'LAYER' ? layerColour : (p.fill || 'none');
      var attrs = ' fill="' + (fill === 'none' ? 'none' : esc(fill)) + '"' +
        (stroke ? ' stroke="' + esc(stroke) + '" stroke-width="' + f(p.mw || 0.25) + '"' : ' stroke="none"') +
        (p.dash ? ' stroke-dasharray="' + f(p.dash[0]) + ' ' + f(p.dash[1]) + '"' : '');
      if (p.k === 'poly') {
        var d = p.pts.map(function (q) { return f(q[0]) + ',' + f(q[1]); }).join(' ');
        out.push(p.closed ? '<polygon points="' + d + '"' + attrs + '/>' : '<polyline points="' + d + '"' + attrs + '/>');
      } else if (p.k === 'circle') {
        out.push('<circle cx="' + f(p.cx) + '" cy="' + f(p.cy) + '" r="' + f(p.r) + '"' + attrs + '/>');
      } else if (p.k === 'text') {
        out.push('<text x="' + f(p.x) + '" y="' + f(p.y) + '" font-size="' + f(p.h || 2.5) + '" text-anchor="' +
          (p.align === 'left' ? 'start' : p.align === 'right' ? 'end' : 'middle') + '" fill="' + esc(stroke || INK) + '">' + esc(p.text) + '</text>');
      }
    });
    return out.join('');
  }

  function pdfItemsFromPrims(prims, ox, oy, layerColour) {
    var items = [];
    prims.forEach(function (p) {
      var stroke = p.stroke === undefined ? layerColour : p.stroke;
      var fill = p.fill === 'LAYER' ? layerColour : (p.fill || null);
      if (p.k === 'poly') {
        var pts = p.pts.map(function (q) { return [q[0] + ox, q[1] + oy]; });
        var item = { type: p.closed ? 'polygon' : 'polyline', pts: pts, stroke: stroke, fill: fill,
          width: p.mw || 0.25, dash: p.dash ? [p.dash[0], p.dash[1]] : null };
        if (p.closed) item.closed = true;
        items.push(item);
      } else if (p.k === 'circle') {
        items.push({ type: 'circle', cx: p.cx + ox, cy: p.cy + oy, r: p.r, stroke: stroke, fill: fill, width: 0.25,
          dash: p.dash ? [p.dash[0], p.dash[1]] : null });
      } else if (p.k === 'text') {
        items.push({ type: 'text', x: p.x + ox, y: p.y + oy, text: p.text, size: p.h || 2.5,
          align: p.align || 'center', fill: stroke || INK });
      }
    });
    return items;
  }

  function makeEntry(d) {
    return {
      id: d.id,
      category: d.category,
      layer: d.layer,
      name: { ar: d.name.ar, en: d.name.en },
      width: d.width,
      depth: d.depth,
      defaults: d.defaults,
      defaultProps: merged(d.defaults, null),
      params: d.params,
      indicative: true,
      // primitives in local mm for the given props (defaults filled in)
      geometry: function (props) { return d.geom(merged(d.defaults, props)); },
      toSvg: function (props, layerColour) {
        return svgFromPrims(this.geometry(props), layerColour || INK);
      },
      toPdfOps: function (props, ox, oy, layerColour) {
        return pdfItemsFromPrims(this.geometry(props), ox || 0, oy || 0, layerColour || INK);
      }
    };
  }

  var list = defs.map(makeEntry);
  var byId = {};
  list.forEach(function (e) { byId[e.id] = e; });

  UA.cad.symbols = {
    list: list,
    get: function (id) { return byId[id] || null; },
    // defaults merged with props, or null for an unknown id
    merged: function (id, props) { var e = byId[id]; return e ? merged(e.defaults, props) : null; },
    primitives: function (id, props) { var e = byId[id]; return e ? e.geometry(props) : []; },
    FOOTPRINT_NOTE: 'indicative footprint, replace with vendor dimensions'
  };
  // Helpers reused by editor.js (pure geometry, no DOM).
  UA.cad.geom = { rectPts: rectPts, svgFromPrims: svgFromPrims, pdfItemsFromPrims: pdfItemsFromPrims };
})();
