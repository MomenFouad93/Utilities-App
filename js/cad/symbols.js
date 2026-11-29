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
  // Schematic valve body: two triangles meeting at the origin, length l along x, height h.
  // fillRight fills the right-hand triangle with the layer colour (check valve).
  function bowtie(l, h, fillRight) {
    return [poly([[-l / 2, -h / 2], [-l / 2, h / 2], [0, 0]], true),
      poly([[l / 2, -h / 2], [l / 2, h / 2], [0, 0]], true, fillRight ? { fill: 'LAYER' } : null)];
  }
  // Instrument balloon: circle with a tag, and a short stem down to the process line.
  function instrument(dia, tag) {
    var r = dia / 2;
    return [circle(0, 0, r), poly([[0, r], [0, r * 1.6]], false), text(0, 0, tag, 2)];
  }
  // Valve size param shared by the piping valves.
  var VALVE_PARAMS = [{ key: 'size', en: 'Size (length)', ar: 'المقاس (الطول)' }];
  var DIA_PARAMS = [{ key: 'dia', en: 'Diameter', ar: 'القطر' }];
  var WD_PARAMS = [{ key: 'w', en: 'Width', ar: 'العرض' }, { key: 'd', en: 'Depth', ar: 'العمق' }];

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
    // ---------- utilities equipment ----------
    {
      id: 'chiller', category: 'equipment', layer: 'equipment', width: 4000, depth: 1500,
      name: { ar: 'مبرد مياه (تشيلر)', en: 'Chiller' }, defaults: { w: 4000, d: 1500 },
      params: WD_PARAMS,
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(-p.w * 0.3, 0, p.d * 0.3),
          circle(p.w * 0.3, 0, p.d * 0.3), text(0, 0, 'CH', 3)];
      }
    },
    {
      id: 'boiler', category: 'equipment', layer: 'equipment', width: 3000, depth: 1800,
      name: { ar: 'غلاية', en: 'Boiler' }, defaults: { w: 3000, d: 1800 },
      params: WD_PARAMS,
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(-p.w * 0.3, 0, p.d * 0.25),
          text(p.w * 0.12, 0, 'BLR', 3)];
      }
    },
    {
      id: 'air_dryer', category: 'equipment', layer: 'equipment', width: 800, depth: 700,
      name: { ar: 'مجفف هواء', en: 'Air dryer' }, defaults: { w: 800, d: 700 },
      params: WD_PARAMS,
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true),
          poly([[-p.w / 2, p.d * 0.25], [p.w / 2, p.d * 0.25]], false), text(0, -p.d * 0.08, 'AD', 2.2)];
      }
    },
    {
      id: 'air_receiver', category: 'equipment', layer: 'equipment', width: 1000, depth: 1000,
      name: { ar: 'خزان هواء مضغوط', en: 'Air receiver' }, defaults: { dia: 1000 },
      params: DIA_PARAMS,
      geom: function (p) {
        return [circle(0, 0, p.dia / 2), circle(0, 0, p.dia * 0.42, { dash: [1, 1] }), text(0, 0, 'AR', 2.5)];
      }
    },
    {
      id: 'plate_hx', category: 'equipment', layer: 'equipment', width: 1200, depth: 500,
      name: { ar: 'مبادل حراري لوحي', en: 'Heat exchanger (plate)' }, defaults: { w: 1200, d: 500 },
      params: WD_PARAMS,
      geom: function (p) {
        var out = [poly(rectPts(0, 0, p.w, p.d), true),
          poly(rectPts(-p.w * 0.45, 0, p.w * 0.1, p.d), true, { fill: 'LAYER' }),
          poly(rectPts(p.w * 0.45, 0, p.w * 0.1, p.d), true, { fill: 'LAYER' })];
        [-0.3, -0.2, -0.1, 0.1, 0.2, 0.3].forEach(function (k) {
          out.push(poly([[p.w * k, -p.d / 2], [p.w * k, p.d / 2]], false));
        });
        out.push(text(0, 0, 'HX', 2.2));
        return out;
      }
    },
    {
      id: 'filter', category: 'equipment', layer: 'equipment', width: 600, depth: 400,
      name: { ar: 'مرشح (هواء / مياه)', en: 'Filter (air / water)' }, defaults: { w: 600, d: 400 },
      params: WD_PARAMS,
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true),
          poly([[-p.w / 2, p.d / 2], [p.w / 2, -p.d / 2]], false, { dash: [1, 0.8] }), text(-p.w * 0.25, -p.d * 0.2, 'F', 2.2)];
      }
    },
    {
      id: 'pw_skid', category: 'equipment', layer: 'equipment', width: 3000, depth: 1500,
      name: { ar: 'خزان / وحدة دائرة المياه النقية', en: 'Purified water loop tank / skid' }, defaults: { w: 3000, d: 1500 },
      params: WD_PARAMS,
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(-p.w * 0.25, 0, p.d * 0.38),
          text(-p.w * 0.25, 0, 'PW', 3), poly([[p.w * 0.05, 0], [p.w * 0.45, 0]], false), text(p.w * 0.25, -p.d * 0.2, 'LOOP', 2)];
      }
    },
    {
      id: 'generator', category: 'equipment', layer: 'equipment', width: 4000, depth: 1500,
      name: { ar: 'مولد كهربائي', en: 'Generator' }, defaults: { w: 4000, d: 1500 },
      params: WD_PARAMS,
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(p.w * 0.25, 0, p.d * 0.3),
          text(p.w * 0.25, 0, 'G', 2.8), text(-p.w * 0.15, 0, 'GEN', 3)];
      }
    },
    {
      id: 'ups', category: 'equipment', layer: 'equipment', width: 1200, depth: 800,
      name: { ar: 'مصدر طاقة غير منقطع (UPS)', en: 'UPS' }, defaults: { w: 1200, d: 800 },
      params: WD_PARAMS,
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true),
          poly([[-p.w / 2, -p.d * 0.3], [p.w / 2, -p.d * 0.3]], false), text(0, p.d * 0.1, 'UPS', 2.5)];
      }
    },
    {
      id: 'mcc', category: 'equipment', layer: 'equipment', width: 4000, depth: 600,
      name: { ar: 'مركز التحكم في المحركات (MCC)', en: 'Motor control centre (MCC)' }, defaults: { w: 4000, d: 600 },
      params: WD_PARAMS,
      geom: function (p) {
        var out = [poly(rectPts(0, 0, p.w, p.d), true)];
        [-0.3, -0.1, 0.1, 0.3].forEach(function (k) {
          out.push(poly([[p.w * k, -p.d / 2], [p.w * k, p.d / 2]], false));
        });
        out.push(text(0, 0, 'MCC', 2.5));
        return out;
      }
    },
    {
      id: 'fire_extinguisher', category: 'equipment', layer: 'equipment', width: 400, depth: 400,
      name: { ar: 'طفاية حريق', en: 'Fire extinguisher' }, defaults: { dia: 400 },
      params: DIA_PARAMS,
      geom: function (p) {
        return [circle(0, 0, p.dia / 2), poly([[0, -p.dia / 2], [0, -p.dia * 0.7]], false), text(0, 0, 'FE', 2)];
      }
    },
    {
      id: 'fire_hose_cabinet', category: 'equipment', layer: 'equipment', width: 800, depth: 300,
      name: { ar: 'صندوق خرطوم حريق', en: 'Fire hose cabinet' }, defaults: { w: 800, d: 300 },
      params: WD_PARAMS,
      geom: function (p) {
        return [poly(rectPts(0, 0, p.w, p.d), true), circle(-p.w * 0.28, 0, p.d * 0.35),
          text(p.w * 0.15, 0, 'FHC', 2)];
      }
    },
    {
      id: 'exhaust_fan', category: 'equipment', layer: 'equipment', width: 600, depth: 600,
      name: { ar: 'مروحة شفط', en: 'Exhaust fan' }, defaults: { w: 600 },
      params: [{ key: 'w', en: 'Size', ar: 'المقاس' }],
      geom: function (p) {
        var s = p.w / 2;
        return [poly(rectPts(0, 0, p.w, p.w), true), circle(0, 0, p.w * 0.42),
          poly([[-s * 0.6, -s * 0.6], [-s * 0.3, -s * 0.3]], false), poly([[s * 0.3, s * 0.3], [s * 0.6, s * 0.6]], false),
          poly([[-s * 0.6, s * 0.6], [-s * 0.3, s * 0.3]], false), poly([[s * 0.3, -s * 0.3], [s * 0.6, -s * 0.6]], false),
          text(0, 0, 'EF', 2)];
      }
    },
    {
      id: 'water_heater', category: 'equipment', layer: 'equipment', width: 600, depth: 600,
      name: { ar: 'سخان مياه', en: 'Water heater' }, defaults: { dia: 600 },
      params: DIA_PARAMS,
      geom: function (p) { return [circle(0, 0, p.dia / 2), text(0, 0, 'WH', 2.2)]; }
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
    },
    // ---------- piping (schematic, layer services) ----------
    // Valves: bow-tie of length size, height 0.6 x size, centred on the pipe axis (x). "Up" is -y.
    {
      id: 'gate_valve', category: 'piping', layer: 'services', width: 300, depth: 180,
      name: { ar: 'صمام بوابة', en: 'Gate valve' }, defaults: { size: 300 },
      params: VALVE_PARAMS,
      geom: function (p) { return bowtie(p.size, p.size * 0.6); }
    },
    {
      id: 'globe_valve', category: 'piping', layer: 'services', width: 300, depth: 180,
      name: { ar: 'صمام جلوب', en: 'Globe valve' }, defaults: { size: 300 },
      params: VALVE_PARAMS,
      geom: function (p) {
        return bowtie(p.size, p.size * 0.6).concat([circle(0, 0, p.size * 0.12, { fill: '#ffffff' })]);
      }
    },
    {
      id: 'check_valve', category: 'piping', layer: 'services', width: 300, depth: 180,
      name: { ar: 'صمام عدم رجوع', en: 'Check valve' }, defaults: { size: 300 },
      params: VALVE_PARAMS,
      geom: function (p) {
        var l = p.size, h = l * 0.6, y = -h * 0.75;
        return bowtie(l, h, true).concat([
          poly([[-l * 0.4, y], [l * 0.4, y]], false),
          poly([[l * 0.4 - l * 0.12, y - l * 0.06], [l * 0.4, y], [l * 0.4 - l * 0.12, y + l * 0.06]], false)]);
      }
    },
    {
      id: 'ball_valve', category: 'piping', layer: 'services', width: 300, depth: 180,
      name: { ar: 'صمام كروي (بول)', en: 'Ball valve' }, defaults: { size: 300 },
      params: VALVE_PARAMS,
      geom: function (p) {
        return bowtie(p.size, p.size * 0.6).concat([circle(0, 0, p.size * 0.12, { fill: 'LAYER' })]);
      }
    },
    {
      id: 'butterfly_valve', category: 'piping', layer: 'services', width: 300, depth: 180,
      name: { ar: 'صمام فراشة', en: 'Butterfly valve' }, defaults: { size: 300 },
      params: VALVE_PARAMS,
      geom: function (p) {
        var h = p.size * 0.6;
        return bowtie(p.size, h).concat([poly([[0, -h * 0.6], [0, h * 0.6]], false),
          circle(0, 0, p.size * 0.05, { fill: 'LAYER' })]);
      }
    },
    {
      id: 'prv', category: 'piping', layer: 'services', width: 300, depth: 180,
      name: { ar: 'صمام تخفيض الضغط', en: 'Pressure reducing valve (PRV)' }, defaults: { size: 300 },
      params: VALVE_PARAMS,
      geom: function (p) {
        var l = p.size, h = l * 0.6, top = -h * 0.35, zz = [[0, 0], [0, top]];
        for (var i = 1; i <= 6; i++) zz.push([(i % 2 ? 1 : -1) * l * 0.08, top - i * l * 0.05]);
        zz.push([0, top - 7 * l * 0.05]);
        return bowtie(l, h).concat([poly(zz, false),
          poly([[-l * 0.35, h * 0.4], [l * 0.35, -h * 0.4]], false),
          poly([[l * 0.35 - l * 0.1, -h * 0.4], [l * 0.35, -h * 0.4], [l * 0.35 - l * 0.03, -h * 0.4 + l * 0.1]], false)]);
      }
    },
    {
      id: 'solenoid_valve', category: 'piping', layer: 'services', width: 300, depth: 180,
      name: { ar: 'صمام كهرومغناطيسي (سولينويد)', en: 'Solenoid valve' }, defaults: { size: 300 },
      params: VALVE_PARAMS,
      geom: function (p) {
        var l = p.size, h = l * 0.6, s = l * 0.3, stem = -h * 0.7;
        return bowtie(l, h).concat([poly([[0, 0], [0, stem]], false),
          poly(rectPts(0, stem - s / 2, s, s), true)]);
      }
    },
    {
      id: 'y_strainer', category: 'piping', layer: 'services', width: 300, depth: 220,
      name: { ar: 'مصفاة على شكل Y', en: 'Strainer (Y)' }, defaults: { size: 300 },
      params: VALVE_PARAMS,
      geom: function (p) {
        var l = p.size, a = [-l * 0.2, 0], b = [l * 0.15, l * 0.55], n = [l * 0.07, -l * 0.045];
        return [poly([[-l / 2, 0], [l / 2, 0]], false),
          poly([[-l / 2, -l * 0.12], [-l / 2, l * 0.12]], false),
          poly([[l / 2, -l * 0.12], [l / 2, l * 0.12]], false),
          poly([[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0] + l * 0.12, a[1] + n[1]]], false),
          poly([a, b], false, { dash: [0.8, 0.6] }),
          text(-l * 0.3, -l * 0.2, 'Y', 2)];
      }
    },
    {
      id: 'pressure_gauge', category: 'piping', layer: 'services', width: 400, depth: 520,
      name: { ar: 'مقياس ضغط', en: 'Pressure gauge (PI)' }, defaults: { dia: 400 },
      params: DIA_PARAMS,
      geom: function (p) { return instrument(p.dia, 'PI'); }
    },
    {
      id: 'thermometer', category: 'piping', layer: 'services', width: 400, depth: 520,
      name: { ar: 'مقياس حرارة', en: 'Thermometer (TI)' }, defaults: { dia: 400 },
      params: DIA_PARAMS,
      geom: function (p) { return instrument(p.dia, 'TI'); }
    },
    {
      id: 'flow_meter', category: 'piping', layer: 'services', width: 400, depth: 520,
      name: { ar: 'عداد تدفق', en: 'Flow meter (FI)' }, defaults: { dia: 400 },
      params: DIA_PARAMS,
      geom: function (p) { return instrument(p.dia, 'FI'); }
    },
    {
      id: 'level_transmitter', category: 'piping', layer: 'services', width: 400, depth: 520,
      name: { ar: 'مرسل مستوى', en: 'Level transmitter (LI)' }, defaults: { dia: 400 },
      params: DIA_PARAMS,
      geom: function (p) { return instrument(p.dia, 'LI'); }
    },
    {
      id: 'sight_glass', category: 'piping', layer: 'services', width: 300, depth: 180,
      name: { ar: 'زجاج رؤية', en: 'Sight glass' }, defaults: { size: 300 },
      params: VALVE_PARAMS,
      geom: function (p) {
        var l = p.size, h = l * 0.6;
        return [poly([[-l / 2, 0], [-l * 0.3, 0]], false), poly([[l * 0.3, 0], [l / 2, 0]], false),
          poly(rectPts(0, 0, l * 0.6, h), true), circle(0, 0, h * 0.35), circle(0, 0, h * 0.2, { dash: [0.6, 0.5] })];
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
