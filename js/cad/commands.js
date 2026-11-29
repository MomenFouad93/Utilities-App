/* Utilities App - drawing command table (v1.5). Namespace: UA.cad.commands. SPEC 8.3.
 * Each command is a small state machine driven by js/modules/cad.js through a context object (ctx):
 *   ctx.doc()  ctx.sel()  ctx.setSel(ids)  ctx.set (settings)  ctx.layer()  ctx.edit(remove, adds, replace, merge)
 *   ctx.apply(doc, merge)  ctx.restart()  ctx.err(key, vars)  ctx.log(text)  ctx.hit(p)  ctx.textEditor(p, text, done)
 *   ctx.zoomBox(a, b)  ctx.saveSet()  ctx.render()  ctx.n()  ctx.clip (object)
 * A definition: {aliases, sel (needs a selection first), start(c, ctx), prompt(c, ctx) -> [key, vars],
 *   point(c, ctx, p) (p = snapped point with p.raw), value(c, ctx, v, kind) -> handled, word(c, ctx, w) -> handled,
 *   rawText(c) -> true when the step takes free text, text(c, ctx, raw), enter(c, ctx) -> handled,
 *   selected(c, ctx) (Enter after the selection step), preview(c, ctx, q) -> entities, readout: true}
 * Points: model mm, y down. Angles typed by the user: degrees, counter-clockwise, Y up (as AutoCAD).
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.cad = UA.cad || {};
  var M = function () { return UA.cad.model; };
  var D = function () { return UA.cad.draft; };
  var T = {};

  function pt(p) { return { x: p.x, y: p.y }; }
  function ent(ctx, id) { return M().findEntity(ctx.doc(), id); }
  function pick(ctx, p, types) {
    var id = ctx.hit(p, types ? function (e) { return types.indexOf(e.type) >= 0; } : null);
    if (id === null || id === undefined) { ctx.err('cad.nothingSelected'); return null; }
    return id;
  }
  var LINES = ['line'], CIRCS = ['circle', 'arc'];
  function modelDeg(a, b) { return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; }
  function norm360(a) { return ((a % 360) + 360) % 360; }

  /* ---------- draw ---------- */
  T.ellipse = {
    aliases: ['EL', 'ELLIPSE'], readout: true,
    prompt: function (c) { return [['cad.p.elC', 'cad.p.elAxis', 'cad.p.elOther'][c.pts.length]]; },
    point: function (c, ctx, p) {
      c.pts.push(pt(p));
      if (c.pts.length === 3) this.make(c, ctx, Math.hypot(p.x - c.pts[0].x, p.y - c.pts[0].y));
    },
    value: function (c, ctx, v) { if (c.pts.length === 2) { this.make(c, ctx, v); return true; } return false; },
    make: function (c, ctx, ry) {
      var a = c.pts[0], b = c.pts[1], rx = Math.hypot(b.x - a.x, b.y - a.y);
      if (!(rx > 0) || !(ry > 0)) { ctx.err('cad.err.radius'); c.pts.pop(); return; }
      ctx.edit(null, [{ type: 'ellipse', layer: ctx.layer(), cx: a.x, cy: a.y, rx: rx, ry: ry, rot: modelDeg(a, b) }]);
      ctx.restart();
    },
    preview: function (c, ctx, q) {
      if (!c.pts.length) return [];
      var a = c.pts[0], b = c.pts.length > 1 ? c.pts[1] : q, rx = Math.hypot(b.x - a.x, b.y - a.y);
      var ry = c.pts.length > 1 ? Math.hypot(q.x - a.x, q.y - a.y) : rx / 2;
      return rx > 0 && ry > 0 ? [{ type: 'ellipse', layer: ctx.layer(), cx: a.x, cy: a.y, rx: rx, ry: ry, rot: modelDeg(a, b) }] : [];
    }
  };

  T.mtext = {
    aliases: ['MT', 'MTEXT'],
    prompt: function () { return ['cad.p.mtext']; },
    point: function (c, ctx, p) {
      var at = pt(p);
      ctx.textEditor(at, '', function (s) {
        if (s && s.trim()) ctx.edit(null, [{ type: 'text', layer: 'text', x: at.x, y: at.y, text: s, h: ctx.set.textH }]);
      });
    }
  };

  T.hatch = {
    aliases: ['H', 'BH', 'HATCH'],
    start: function (c) { c.data.n = 0; },
    prompt: function (c, ctx) { return ['cad.p.hatch', { pat: ctx.set.hatchPat }]; },
    point: function (c, ctx, p) {
      var doc = ctx.doc(), raw = p.raw || p, best = null, bestA = Infinity;
      doc.entities.forEach(function (e) {
        if (e.type === 'hatch' || !M().isSelectable(doc, e)) return;
        var b = D().boundaryOf(e);
        if (!b || !M().pointInPoly(raw.x, raw.y, b)) return;
        var a = Math.abs(D().areaOf(e) || Infinity);
        if (a < bestA) { bestA = a; best = b; }
      });
      if (!best) {
        var id = ctx.hit(p), e2 = id !== null && id !== undefined ? ent(ctx, id) : null;
        best = e2 ? D().boundaryOf(e2) : null;
      }
      if (!best) { ctx.err('cad.err.hatchNone'); return; }
      ctx.edit(null, [{ type: 'hatch', layer: ctx.layer(), pts: best.map(function (q) { return [q[0], q[1]]; }),
        pattern: ctx.set.hatchPat, scale: ctx.set.hatchScale, angle: ctx.set.hatchAng }], null, c.data.n > 0);
      c.data.n++;
    }
  };

  /* ---------- modify ---------- */
  T.extend = {
    aliases: ['EX', 'EXTEND'],
    prompt: function () { return ['cad.p.extend']; },
    point: function (c, ctx, p) {
      var id = pick(ctx, p, ['line', 'pline', 'arc']); if (id === null) return;
      var r = D().extendEntity(ctx.doc(), ent(ctx, id), p.raw || p);
      if (r.err) { ctx.err(r.err); return; }
      var rep = {}; rep[String(id)] = r.ent;
      ctx.edit(null, null, rep);
    }
  };

  function cornerCmd(kind) {
    return {
      aliases: kind === 'fillet' ? ['F', 'FILLET'] : ['CHA', 'CHAMFER'],
      prompt: function (c, ctx) {
        if (c.step === 'radius') return [kind === 'fillet' ? 'cad.p.filletR' : 'cad.p.chamD'];
        if (c.step === 'd2') return ['cad.p.chamD2', { v: ctx.set.chamD }];
        return [c.data.a ? 'cad.p.line2' : (kind === 'fillet' ? 'cad.p.fillet1' : 'cad.p.cham1'),
          { r: kind === 'fillet' ? ctx.set.filletR : ctx.set.chamD + (ctx.set.chamD2 !== ctx.set.chamD ? ' / ' + ctx.set.chamD2 : '') }];
      },
      word: function (c, ctx, w) { if (w === 'R' || w === 'D') { c.step = 'radius'; return true; } return false; },
      value: function (c, ctx, v) {
        if (!(v >= 0)) { ctx.err('cad.err.radius'); return true; }
        if (kind === 'fillet') { ctx.set.filletR = v; c.step = 'first'; }
        else if (c.step === 'd2') { ctx.set.chamD2 = v; c.step = 'first'; }
        else { ctx.set.chamD = v; ctx.set.chamD2 = v; c.step = 'd2'; }   // second distance defaults to the first
        ctx.saveSet();
        return true;
      },
      enter: function (c) { if (c.step === 'd2' || c.step === 'radius') { c.step = 'first'; return true; } return false; },
      point: function (c, ctx, p) {
        var id = pick(ctx, p, LINES); if (id === null) return;
        var raw = pt(p.raw || p);
        if (!c.data.a) { c.data.a = { id: id, p: raw }; ctx.setSel([id]); return; }
        if (id === c.data.a.id) { ctx.err('cad.err.filletSame'); return; }
        var l1 = ent(ctx, c.data.a.id), l2 = ent(ctx, id);
        var r = kind === 'fillet' ? D().filletLines(l1, l2, c.data.a.p, raw, ctx.set.filletR)
          : D().chamferLines(l1, l2, c.data.a.p, raw, ctx.set.chamD, ctx.set.chamD2 === undefined ? ctx.set.chamD : ctx.set.chamD2);
        c.data.a = null; ctx.setSel([]);
        if (r.err) { ctx.err(r.err); return; }
        ctx.edit([l1.id, l2.id], r.ents);
      }
    };
  }
  T.fillet = cornerCmd('fillet');
  T.chamfer = cornerCmd('chamfer');

  T['break'] = {
    aliases: ['BR', 'BREAK'],
    prompt: function (c) { return [c.data.id === undefined ? 'cad.p.break1' : 'cad.p.break2']; },
    point: function (c, ctx, p) {
      if (c.data.id === undefined) {
        var id = pick(ctx, p); if (id === null) return;
        c.data.id = id; c.data.p1 = pt(p); ctx.setSel([id]); return;
      }
      this.go(c, ctx, pt(p));
    },
    enter: function (c, ctx) { if (c.data.id !== undefined) { this.go(c, ctx, c.data.p1); return true; } return false; },
    go: function (c, ctx, p2) {
      var e = ent(ctx, c.data.id), r = e ? D().breakEntity(e, c.data.p1, p2) : { err: 'cad.nothingSelected' };
      var id = c.data.id;
      ctx.setSel([]); ctx.restart();
      if (r.err) { ctx.err(r.err); return; }
      ctx.edit([id], r.ents);
    }
  };

  T.join = {
    aliases: ['J', 'JOIN'], sel: true,
    selected: function (c, ctx) {
      var ents = ctx.sel().map(function (id) { return ent(ctx, id); }).filter(Boolean);
      var r = D().joinEntities(ents, 0.5);
      if (r.err) { ctx.err(r.err); ctx.restart(); return; }
      var ids = ctx.edit(r.usedIds, [r.ent]);
      ctx.setSel(ids); ctx.log(UA.t('cad.msg.joined', { n: r.used }));
      ctx.restart();
    }
  };

  T.stretch = {
    aliases: ['S', 'STRETCH'],
    prompt: function (c) { return [{ first: 'cad.p.str1', c2: 'cad.p.str2', base: 'cad.p.base', dest: 'cad.p.dest' }[c.step]]; },
    point: function (c, ctx, p) {
      var q = pt(p);
      if (c.step === 'first') { c.data.a = q; c.step = 'c2'; return; }
      if (c.step === 'c2') {
        c.data.box = { a: c.data.a, b: q };
        var ids = D().entitiesInBox(ctx.doc(), c.data.a, q, true);
        if (!ids.length) { ctx.err('cad.nothingSelected'); c.step = 'first'; return; }
        ctx.setSel(ids); c.step = 'base'; return;
      }
      if (c.step === 'base') { c.base = q; c.step = 'dest'; return; }
      var dx = q.x - c.base.x, dy = q.y - c.base.y, rep = {}, nRep = 0;
      ctx.sel().forEach(function (id) {
        var e = ent(ctx, id), s = e ? D().stretchEntity(e, c.data.box, dx, dy) : null;
        if (s) { rep[String(id)] = s; nRep++; }
      });
      if (nRep) ctx.edit(null, null, rep);
      ctx.setSel([]); ctx.restart();
    },
    preview: function (c, ctx, q) {
      if (c.step === 'c2') return [{ type: 'rect', layer: 'draft', x: Math.min(c.data.a.x, q.x), y: Math.min(c.data.a.y, q.y), w: Math.abs(q.x - c.data.a.x), h: Math.abs(q.y - c.data.a.y), linetype: 'DASHED' }];
      if (c.step !== 'dest') return [];
      var dx = q.x - c.base.x, dy = q.y - c.base.y, out = [];
      ctx.sel().forEach(function (id) { var e = ent(ctx, id), s = e ? D().stretchEntity(e, c.data.box, dx, dy) : null; if (s) out.push(s); });
      return out;
    }, readout: true
  };

  T.array = {
    aliases: ['AR', 'ARRAY', 'ARRAYRECT'], sel: true,
    prompt: function (c, ctx) {
      var s = ctx.set;
      return [{ kind: 'cad.p.arKind', rows: 'cad.p.arRows', cols: 'cad.p.arCols', dx: 'cad.p.arDx', dy: 'cad.p.arDy',
        center: 'cad.p.arCenter', count: 'cad.p.arCount', total: 'cad.p.arTotal' }[c.step] || 'cad.p.select',
        { v: { rows: s.arRows, cols: s.arCols, dx: s.arDx, dy: s.arDy, count: s.arN, total: s.arAng }[c.step] }];
    },
    selected: function (c) { c.step = 'kind'; },
    word: function (c, ctx, w) {
      if (c.step !== 'kind') return false;
      if (w === 'R') { c.step = 'rows'; return true; }
      if (w === 'PO' || w === 'P') { c.step = 'center'; return true; }
      return false;
    },
    value: function (c, ctx, v) {
      var s = ctx.set, key = { rows: 'arRows', cols: 'arCols', dx: 'arDx', dy: 'arDy', count: 'arN', total: 'arAng' }[c.step];
      if (!key) return false;
      if ((key === 'arRows' || key === 'arCols' || key === 'arN') && !(v >= 1 && v <= 500)) { ctx.err('cad.err.arCount'); return true; }
      s[key] = (key === 'arRows' || key === 'arCols' || key === 'arN') ? Math.round(v) : v;
      ctx.saveSet();
      this.next(c, ctx);
      return true;
    },
    enter: function (c, ctx) { if (c.step === 'kind') { c.step = 'rows'; return true; } if (c.step === 'center') return false; this.next(c, ctx); return true; },
    next: function (c, ctx) {
      var order = ['rows', 'cols', 'dx', 'dy'], i = order.indexOf(c.step);
      if (i >= 0 && i < 3) { c.step = order[i + 1]; return; }
      if (c.step === 'count') { c.step = 'total'; return; }
      var s = ctx.set, adds = [];
      ctx.sel().forEach(function (id) {
        var e = ent(ctx, id);
        if (!e) return;
        adds = adds.concat(c.step === 'dy' ? D().arrayRect(e, s.arRows, s.arCols, s.arDx, s.arDy) : D().arrayPolar(e, c.base, s.arN, s.arAng, true));
      });
      ctx.edit(null, adds);
      ctx.log(UA.t('cad.msg.done', { n: adds.length }));
      ctx.setSel([]); ctx.restart();
    },
    point: function (c, ctx, p) { if (c.step === 'center') { c.base = pt(p); c.step = 'count'; } },
    preview: function (c, ctx) {
      if (c.step !== 'dy' && c.step !== 'total') return [];
      var s = ctx.set, out = [];
      ctx.sel().slice(0, 20).forEach(function (id) {
        var e = ent(ctx, id); if (!e) return;
        out = out.concat(c.step === 'dy' ? D().arrayRect(e, Math.min(s.arRows, 20), Math.min(s.arCols, 20), s.arDx, s.arDy) : D().arrayPolar(e, c.base, Math.min(s.arN, 72), s.arAng, true));
      });
      return out;
    }
  };

  T.matchprop = {
    aliases: ['MA', 'MATCHPROP', 'PAINTER'],
    prompt: function (c) { return [c.data.src ? 'cad.p.maDst' : 'cad.p.maSrc']; },
    point: function (c, ctx, p) {
      var id = pick(ctx, p); if (id === null) return;
      var e = ent(ctx, id);
      if (!c.data.src) { c.data.src = { layer: e.layer, color: e.color, linetype: e.linetype, lw: e.lw, h: e.h }; ctx.setSel([id]); return; }
      var s = c.data.src;
      ctx.apply(M().updateEntity(ctx.doc(), id, (function () { var u = { layer: s.layer }; ['color', 'linetype', 'lw'].forEach(function (k) { u[k] = s[k]; }); if (e.type === 'text' && s.h) u.h = s.h; return u; })()), c.data.n > 0);
      c.data.n = (c.data.n || 0) + 1;
    }
  };

  /* ---------- blocks and groups ---------- */
  T.block = {
    aliases: ['B', 'BLOCK', 'BMAKE'], sel: true,
    prompt: function (c, ctx) { return [c.step === 'name' ? 'cad.p.blockName' : 'cad.p.blockBase', { name: suggestName(ctx) }]; },
    selected: function (c) { c.step = 'base'; },
    point: function (c, ctx, p) { if (c.step === 'base') { c.base = pt(p); c.step = 'name'; } },
    rawText: function (c) { return c.step === 'name'; },
    text: function (c, ctx, raw) { this.make(c, ctx, String(raw).trim() || suggestName(ctx)); },
    enter: function (c, ctx) { if (c.step === 'name') { this.make(c, ctx, suggestName(ctx)); return true; } return false; },
    make: function (c, ctx, name) {
      var r = D().makeBlock(ctx.doc(), name, c.base, ctx.sel());
      if (r.err) { ctx.err(r.err, { name: name }); return; }
      ctx.apply(r.doc); ctx.setSel([r.id]); ctx.set.lastBlock = r.name; ctx.saveSet();
      ctx.log(UA.t('cad.msg.blockMade', { name: r.name }));
      ctx.restart();
    }
  };
  function suggestName(ctx) {
    var b = ctx.doc().blocks || {}, i = 1;
    while (b['BLOCK' + i]) i++;
    return 'BLOCK' + i;
  }

  T.insert = {
    aliases: ['I', 'INSERT', 'DDINSERT'],
    start: function (c, ctx) {
      var names = Object.keys(ctx.doc().blocks || {});
      c.data.name = ctx.set.insertName && names.indexOf(ctx.set.insertName) >= 0 ? ctx.set.insertName
        : (names.indexOf(ctx.set.lastBlock) >= 0 ? ctx.set.lastBlock : names[0]);
      ctx.set.insertName = null;
      c.step = c.data.name && ctx.set.insertDirect ? 'point' : 'name';
      ctx.set.insertDirect = false;
    },
    prompt: function (c, ctx) {
      if (c.step === 'name') return [Object.keys(ctx.doc().blocks || {}).length ? 'cad.p.insName' : 'cad.err.noBlocks', { name: c.data.name || '', list: Object.keys(ctx.doc().blocks || {}).join(', ') }];
      return ['cad.p.insPt', { name: c.data.name, s: ctx.set.insScale, r: ctx.set.insRot }];
    },
    rawText: function (c) { return c.step === 'name'; },
    text: function (c, ctx, raw) {
      var nm = String(raw).trim().toUpperCase(), b = ctx.doc().blocks || {};
      var hit = Object.keys(b).filter(function (k) { return k.toUpperCase() === nm; })[0];
      if (!hit) { ctx.err('cad.err.unknownBlock', { block: raw }); return; }
      c.data.name = hit; c.step = 'point';
    },
    enter: function (c, ctx) {
      if (c.step === 'name') { if (c.data.name) { c.step = 'point'; } else ctx.err('cad.err.noBlocks'); return true; }
      return false;
    },
    point: function (c, ctx, p) {
      if (c.step !== 'point') return;
      ctx.set.lastBlock = c.data.name; ctx.saveSet();
      var ids = ctx.edit(null, [{ type: 'insert', block: c.data.name, x: p.x, y: p.y, scale: ctx.set.insScale, rot: norm360(-ctx.set.insRot), layer: ctx.layer() }], null, !!c.data.placed);
      c.data.placed = true;
      if (ids.length) ctx.setSel(ids);
    },
    preview: function (c, ctx, q) {
      if (c.step !== 'point') return [];
      return [{ type: 'insert', block: c.data.name, x: q.x, y: q.y, scale: ctx.set.insScale, rot: norm360(-ctx.set.insRot), layer: ctx.layer() }];
    }
  };

  T.group = {
    aliases: ['G', 'GROUP'], sel: true,
    selected: function (c, ctx) {
      var doc = M().cloneDoc(ctx.doc()), used = {}, k = 1;
      doc.entities.forEach(function (e) { if (e.group) used[e.group] = true; });
      while (used['G' + k]) k++;
      var set = {};
      ctx.sel().forEach(function (id) { set[String(id)] = true; });
      doc.entities.forEach(function (e) { if (set[String(e.id)]) e.group = 'G' + k; });
      ctx.apply(doc);
      ctx.log(UA.t('cad.msg.grouped', { n: ctx.sel().length, g: 'G' + k }));
      ctx.restart();
    }
  };
  T.ungroup = {
    aliases: ['UG', 'UNGROUP'], sel: true,
    selected: function (c, ctx) {
      var doc = M().cloneDoc(ctx.doc()), set = {}, n = 0;
      ctx.sel().forEach(function (id) { set[String(id)] = true; });
      doc.entities.forEach(function (e) { if (set[String(e.id)] && e.group) { delete e.group; n++; } });
      if (n) ctx.apply(doc);
      ctx.log(UA.t('cad.msg.ungrouped', { n: n }));
      ctx.restart();
    }
  };

  /* ---------- annotation ---------- */
  T.dimlin = {
    aliases: ['DLI', 'DIMLINEAR'], readout: true,
    prompt: function (c) { return [['cad.p.first', 'cad.p.dim2', 'cad.p.dimPos'][c.pts.length]]; },
    point: function (c, ctx, p) {
      c.pts.push(pt(p));
      if (c.pts.length === 3) { var e = this.make(c.pts[0], c.pts[1], c.pts[2]); if (e) ctx.edit(null, [e]); ctx.restart(); }
    },
    make: function (a, b, q) {
      if (a.x === b.x && a.y === b.y) return null;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      var dir = Math.abs(q.y - my) >= Math.abs(q.x - mx) ? 'h' : 'v';
      if (dir === 'h' && a.x === b.x) dir = 'v';
      if (dir === 'v' && a.y === b.y) dir = 'h';
      return { type: 'dimlin', layer: 'dimensions', x1: a.x, y1: a.y, x2: b.x, y2: b.y, px: q.x, py: q.y, dir: dir };
    },
    preview: function (c, ctx, q) {
      if (c.pts.length === 1) return [{ type: 'line', layer: 'dimensions', x1: c.pts[0].x, y1: c.pts[0].y, x2: q.x, y2: q.y }];
      if (c.pts.length === 2) { var e = this.make(c.pts[0], c.pts[1], q); return e ? [e] : []; }
      return [];
    }
  };
  T.dimang = {
    aliases: ['DAN', 'DIMANGULAR'],
    prompt: function (c) { return [c.data.l2 ? 'cad.p.dimPos' : (c.data.l1 ? 'cad.p.dan2' : 'cad.p.dan1')]; },
    geom: function (ctx, c, q) {
      var A = ent(ctx, c.data.l1.id), B = ent(ctx, c.data.l2.id);
      if (!A || !B) return null;
      var I = lineInt(A, B);
      if (!I) return null;
      var r = Math.max(1, Math.hypot(q.x - I.x, q.y - I.y));
      var dirTo = function (L, pk) {
        var e1 = { x: L.x1, y: L.y1 }, e2 = { x: L.x2, y: L.y2 };
        var far = Math.hypot(pk.x - e1.x, pk.y - e1.y) > Math.hypot(pk.x - e2.x, pk.y - e2.y) ? e2 : e1;
        // the side of the vertex where the user picked
        var u = { x: pk.x - I.x, y: pk.y - I.y }, L0 = Math.hypot(u.x, u.y);
        if (L0 < 1e-9) { u = { x: far.x - I.x, y: far.y - I.y }; L0 = Math.hypot(u.x, u.y); }
        return { x: u.x / L0, y: u.y / L0 };
      };
      var u1 = dirTo(A, c.data.l1.p), u2 = dirTo(B, c.data.l2.p);
      return { type: 'dimang', layer: 'dimensions', cx: I.x, cy: I.y, r: r, x1: I.x + u1.x * r, y1: I.y + u1.y * r, x2: I.x + u2.x * r, y2: I.y + u2.y * r };
    },
    point: function (c, ctx, p) {
      if (!c.data.l1 || !c.data.l2) {
        var id = pick(ctx, p, ['line', 'wall']); if (id === null) return;
        var e = ent(ctx, id);
        var proj = projectOn(e, p.raw || p);
        if (!c.data.l1) { c.data.l1 = { id: id, p: proj }; ctx.setSel([id]); return; }
        c.data.l2 = { id: id, p: proj };
        if (!lineInt(ent(ctx, c.data.l1.id), e)) { ctx.err('cad.err.parallel'); c.data.l2 = null; return; }
        ctx.setSel([c.data.l1.id, id]); return;
      }
      var d = this.geom(ctx, c, pt(p));
      if (d) ctx.edit(null, [d]);
      ctx.setSel([]); ctx.restart();
    },
    preview: function (c, ctx, q) { if (!c.data.l2) return []; var d = this.geom(ctx, c, q); return d ? [d] : []; }
  };
  function lineInt(A, B) {
    var x1 = A.x1, y1 = A.y1, x2 = A.x2, y2 = A.y2, x3 = B.x1, y3 = B.y1, x4 = B.x2, y4 = B.y2;
    var d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(d) < 1e-9) return null;
    var t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / d;
    return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
  }
  function projectOn(L, p) {
    var dx = L.x2 - L.x1, dy = L.y2 - L.y1, l2 = dx * dx + dy * dy || 1;
    var t = ((p.x - L.x1) * dx + (p.y - L.y1) * dy) / l2;
    return { x: L.x1 + t * dx, y: L.y1 + t * dy };
  }
  function radCmd(dia) {
    return {
      aliases: dia ? ['DDI', 'DIMDIAMETER'] : ['DRA', 'DIMRADIUS'],
      prompt: function (c) { return [c.data.id === undefined ? 'cad.p.dimCirc' : 'cad.p.dimPos']; },
      make: function (ctx, c, q) {
        var e = ent(ctx, c.data.id);
        return e ? { type: 'dimrad', layer: 'dimensions', cx: e.cx, cy: e.cy, r: e.r, ang: modelDeg({ x: e.cx, y: e.cy }, q), dia: dia } : null;
      },
      point: function (c, ctx, p) {
        if (c.data.id === undefined) {
          var id = pick(ctx, p, CIRCS); if (id === null) return;
          c.data.id = id; ctx.setSel([id]); return;
        }
        var d = this.make(ctx, c, pt(p));
        if (d) ctx.edit(null, [d]);
        ctx.setSel([]); ctx.restart();
      },
      preview: function (c, ctx, q) { if (c.data.id === undefined) return []; var d = this.make(ctx, c, q); return d ? [d] : []; }
    };
  }
  T.dimrad = radCmd(false);
  T.dimdia = radCmd(true);

  T.leader = {
    aliases: ['LE', 'LEADER', 'QLEADER', 'MLD', 'MLEADER'], readout: true,
    prompt: function (c) { return [c.pts.length ? 'cad.p.leNext' : 'cad.p.le1']; },
    point: function (c, ctx, p) { c.pts.push(pt(p)); if (c.pts.length >= 3) this.enter(c, ctx); },
    enter: function (c, ctx) {
      if (c.pts.length < 2) return false;
      var pts = c.pts.map(function (q) { return [q.x, q.y]; });
      ctx.restart();
      ctx.textEditor({ x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] }, '', function (s) {
        ctx.edit(null, [{ type: 'leader', layer: 'dimensions', pts: pts, text: s || '', h: ctx.set.textH }]);
      });
      return true;
    },
    preview: function (c, ctx, q) {
      if (!c.pts.length) return [];
      return [{ type: 'leader', layer: 'dimensions', pts: c.pts.concat([q]).map(function (z) { return [z.x, z.y]; }), text: '' }];
    }
  };

  /* ---------- inquiry ---------- */
  T.area = {
    aliases: ['AA', 'AREA'], readout: true,
    prompt: function (c) { return [c.data.obj ? 'cad.p.areaObj' : (c.pts.length ? 'cad.p.areaNext' : 'cad.p.area1')]; },
    word: function (c, ctx, w) { if (w === 'O') { c.data.obj = true; return true; } return false; },
    point: function (c, ctx, p) {
      if (c.data.obj) {
        var id = pick(ctx, p); if (id === null) return;
        var e = ent(ctx, id), a = D().areaOf(e);
        if (a === null || a === undefined) { ctx.err('cad.err.areaObj'); return; }
        ctx.log(UA.t('cad.msg.area', { a: UA.fmt(Math.abs(a) / 1e6, 3), p: UA.fmt(D().perimeterOf(e) / 1000, 3) }));
        return;
      }
      c.pts.push(pt(p));
    },
    enter: function (c, ctx) {
      if (c.data.obj) return false;
      if (c.pts.length < 3) { ctx.err('cad.err.close3'); return true; }
      var pts = c.pts.map(function (q) { return [q.x, q.y]; }), a = 0;
      for (var i = 0; i < pts.length; i++) { var j = (i + 1) % pts.length; a += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
      ctx.log(UA.t('cad.msg.area', { a: UA.fmt(Math.abs(a) / 2 / 1e6, 3), p: UA.fmt(perim(pts, true) / 1000, 3) }));
      ctx.restart();
      return true;
    },
    preview: function (c, ctx, q) {
      if (c.data.obj || !c.pts.length) return [];
      return [{ type: 'pline', layer: 'dimensions', pts: c.pts.concat([q]).map(function (z) { return [z.x, z.y]; }), closed: c.pts.length > 1 }];
    }
  };
  function perim(pts, closed) {
    if (!pts) return 0;
    var s = 0;
    for (var i = 0; i + 1 < pts.length; i++) s += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if (closed && pts.length > 2) s += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
    return s;
  }
  T.list = {
    aliases: ['LI', 'LS', 'LIST'], sel: true,
    selected: function (c, ctx) {
      var doc = ctx.doc();
      ctx.sel().slice(0, 30).forEach(function (id) {
        var e = ent(ctx, id); if (!e) return;
        var L = doc.layers[e.layer], sty = M().styleOf(doc, e);
        var parts = [UA.t('cad.type.' + e.type), UA.t('cad.lst.layer') + ': ' + (L && L.name ? layerLabel(e.layer, L) : e.layer),
          UA.t('cad.lst.colour') + ': ' + (e.color || 'ByLayer'), UA.t('cad.lst.lt') + ': ' + (e.linetype || 'ByLayer') + ' (' + sty.linetype + ')'];
        D().properties(e).forEach(function (x) { parts.push(UA.t(x.key) + ': ' + UA.fmt(x.value, x.digits === undefined ? 0 : x.digits) + (x.unit ? ' ' + UA.unit(x.unit) : '')); });
        var a = D().areaOf(e);
        if (a !== null && a !== undefined && !D().properties(e).some(function (x) { return /area/i.test(x.key); })) parts.push(UA.t('cad.lst.area') + ': ' + UA.fmt(Math.abs(a) / 1e6, 3) + ' ' + UA.unit('m2'));
        if (e.group) parts.push(UA.t('cad.lst.group') + ': ' + e.group);
        ctx.log(parts.join(' · '));
      });
      ctx.restart();
    }
  };
  function layerLabel(id, L) { return UA.cad.layerLabel ? UA.cad.layerLabel(id, L) : (L.name || id); }
  T.id = {
    aliases: ['ID'],
    prompt: function () { return ['cad.p.id']; },
    point: function (c, ctx, p) { ctx.log(UA.t('cad.msg.id', { x: Math.round(p.x), y: Math.round(-p.y) })); }
  };

  /* ---------- view and clipboard ---------- */
  T.zoomw = {
    aliases: ['ZW'], readout: false,
    prompt: function (c) { return [c.pts.length ? 'cad.p.corner2' : 'cad.p.zw1']; },
    point: function (c, ctx, p) {
      c.pts.push(pt(p));
      if (c.pts.length === 2) { ctx.zoomBox(c.pts[0], c.pts[1]); ctx.restart(); ctx.done(); }
    },
    preview: function (c, ctx, q) {
      if (!c.pts.length) return [];
      var a = c.pts[0];
      return [{ type: 'rect', layer: 'dimensions', x: Math.min(a.x, q.x), y: Math.min(a.y, q.y), w: Math.abs(q.x - a.x), h: Math.abs(q.y - a.y), linetype: 'DASHED' }];
    }
  };
  T.paste = {
    aliases: ['PASTECLIP'],
    prompt: function () { return ['cad.p.paste']; },
    shifted: function (ctx, q) {
      var cl = ctx.clip;
      if (!cl || !cl.ents.length) return [];
      var op = D().transformOp('move', cl.base, q);
      return cl.ents.map(function (e) { return D().transformEntity(e, op.T, op.info); }).filter(Boolean);
    },
    point: function (c, ctx, p) {
      var adds = this.shifted(ctx, pt(p));
      if (!adds.length) { ctx.err('cad.err.clipEmpty'); ctx.done(); return; }
      var ids = ctx.edit(null, adds);
      ctx.setSel(ids); ctx.restart(); ctx.done();
    },
    preview: function (c, ctx, q) { return this.shifted(ctx, q); }
  };

  /* ---------- utilities: service line (pipe or cable run) ---------- */
  // Points like a polyline; Enter places the run on the current layer with a tag (layer name + size, e.g. "CHWS DN100")
  // at the middle of the longest segment and a flow arrow on each segment longer than 3 x the arrow. All parts are grouped.
  T.pipe = {
    aliases: ['PIPE', 'PP', 'SERVICE'], readout: true,
    prompt: function (c, ctx) { return [c.pts.length ? 'cad.p.pipeNext' : 'cad.p.pipe1', { tag: tagOf(ctx) }]; },
    point: function (c, ctx, p) { var l = c.pts[c.pts.length - 1]; if (!l || l.x !== p.x || l.y !== p.y) c.pts.push(pt(p)); },
    rawText: function (c) { return false; },
    enter: function (c, ctx) {
      if (c.pts.length < 2) return false;
      var lay = ctx.layer(), n = ctx.n(), pts = c.pts.map(function (q) { return [q.x, q.y]; });
      var doc = ctx.doc(), used = {}, k = 1;
      doc.entities.forEach(function (e) { if (e.group) used[e.group] = true; });
      while (used['G' + k]) k++;
      var g = 'G' + k, adds = [{ type: 'pline', layer: lay, pts: pts, closed: false, group: g }];
      var best = 0, bi = 0;
      for (var i = 0; i + 1 < pts.length; i++) {
        var a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L > best) { best = L; bi = i; }
        var al = 2.2 * n, aw = 0.9 * n;
        if (ctx.set.pipeArrows && L > 3 * al) {
          var ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, mx = a[0] + ux * L * 0.3, my = a[1] + uy * L * 0.3;
          adds.push({ type: 'hatch', layer: lay, pattern: 'SOLID', group: g,
            pts: [[mx + ux * al / 2, my + uy * al / 2], [mx - ux * al / 2 - uy * aw, my - uy * al / 2 + ux * aw], [mx - ux * al / 2 + uy * aw, my - uy * al / 2 - ux * aw]] });
        }
      }
      var A = pts[bi], B = pts[bi + 1], horiz = Math.abs(B[0] - A[0]) >= Math.abs(B[1] - A[1]);
      var tx = (A[0] + B[0]) / 2 + (horiz ? 0 : 1.2 * n), ty = (A[1] + B[1]) / 2 - (horiz ? 1.2 * n : 0);
      adds.push({ type: 'text', layer: lay, x: tx, y: ty, text: tagOf(ctx), h: 2.5, group: g });
      ctx.addGrouped(adds);
      ctx.restart();
      return true;
    },
    preview: function (c, ctx, q) {
      if (!c.pts.length) return [];
      return [{ type: 'pline', layer: ctx.layer(), pts: c.pts.concat([q]).map(function (z) { return [z.x, z.y]; }), closed: false }];
    }
  };
  function tagOf(ctx) {
    var d = ctx.doc(), L = d.layers[ctx.layer()];
    var nm = UA.cad.layerLabel ? UA.cad.layerLabel(ctx.layer(), L) : (L && L.name) || ctx.layer();
    return (nm + ' ' + (ctx.set.pipeSize || '')).trim();
  }

  /* ---------- image underlay: calibrate (two points + real distance) and move ---------- */
  T.ucal = {
    aliases: ['UCAL', 'IMAGESCALE'],
    start: function (c, ctx) { if (!ctx.underlay()) { c.step = 'none'; } },
    prompt: function (c) { return [c.step === 'none' ? 'cad.err.noUnderlay' : c.step === 'dist' ? 'cad.p.ucalD' : (c.pts.length ? 'cad.p.ucal2' : 'cad.p.ucal1')]; },
    point: function (c, ctx, p) {
      if (c.step === 'none') return;
      if (c.pts.length < 2) c.pts.push(pt(p.raw || p));
      if (c.pts.length === 2) c.step = 'dist';
    },
    value: function (c, ctx, v) {
      if (c.step !== 'dist') return false;
      var a = c.pts[0], b = c.pts[1], d0 = Math.hypot(b.x - a.x, b.y - a.y);
      if (!(v > 0) || !(d0 > 0)) { ctx.err('cad.err.radius'); return true; }
      var u = Object.assign({}, ctx.underlay()), k = v / d0;
      u.x = a.x + (u.x - a.x) * k; u.y = a.y + (u.y - a.y) * k; u.w *= k; u.h *= k;
      ctx.setUnderlay(u);
      ctx.log(UA.t('cad.msg.ucal', { k: UA.fmt(k, 4) }));
      ctx.done();
      return true;
    },
    preview: function (c, ctx, q) { return c.pts.length === 1 && c.step !== 'dist' ? [{ type: 'line', layer: 'dimensions', x1: c.pts[0].x, y1: c.pts[0].y, x2: q.x, y2: q.y }] : []; },
    readout: true
  };
  T.umove = {
    aliases: ['UMOVE'],
    start: function (c, ctx) { if (!ctx.underlay()) c.step = 'none'; },
    prompt: function (c) { return [c.step === 'none' ? 'cad.err.noUnderlay' : (c.base ? 'cad.p.dest' : 'cad.p.base')]; },
    point: function (c, ctx, p) {
      if (c.step === 'none') return;
      if (!c.base) { c.base = pt(p); return; }
      var u = Object.assign({}, ctx.underlay());
      u.x += p.x - c.base.x; u.y += p.y - c.base.y;
      ctx.setUnderlay(u); ctx.done();
    },
    readout: true
  };

  // every alias -> command name (merged into the typed-command table by cad.js)
  var ALIASES = {};
  Object.keys(T).forEach(function (name) { (T[name].aliases || []).forEach(function (a) { ALIASES[a] = name; }); });

  UA.cad.commands = { table: T, aliases: ALIASES, lineInt: lineInt };
})();
