/* Utilities App - cold room pictures: 3D outside, 3D inside (cut-away), 2D plan with dimensions, result cards and
 * the heat-load breakdown. Namespace: UA.viz.coldroom. SPEC 9.1 [v1.6].
 * model(input, res) is pure (tested in Node): it turns the form input and the engine result into what is drawn.
 * Geometry: x along the length L, y along the width W (y = 0 is the door wall), z up; metres.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var V = UA.viz;

  function fin(x) { return typeof x === 'number' && isFinite(x); }
  function pos(x) { return fin(x) && x > 0; }

  // What the pictures show. res may be null (form not complete): geometry is still drawn when the sizes are valid.
  function model(input, res) {
    var L = input.roomLength, W = input.roomWidth, H = input.roomHeight;
    var geo = pos(L) && pos(W) && pos(H);
    var t = pos(input.panelThicknessMm) ? input.panelThicknessMm / 1000 : 0.1;
    var dW = pos(input.doorWidth) ? Math.min(input.doorWidth, L * 0.8) : Math.min(1, L * 0.4);
    var dH = pos(input.doorHeight) ? Math.min(input.doorHeight, H * 0.95) : Math.min(2, H * 0.8);
    var nFan = Math.max(1, Math.min(6, Math.round(fin(input.nFan) ? input.nFan : 1)));
    var m = { geo: geo, L: L, W: W, H: H, t: t, tMm: Math.round(t * 1000), doorW: dW, doorH: dH, nFan: nFan,
      tRoom: input.tRoom, tOut: input.tOut, ok: !!(res && res.ok) };
    if (geo) { m.volume = L * W * H; m.floor = L * W; }
    // the picture is drawn only for sizes a room can have: up to 200 m, walls thinner than the room
    m.drawable = geo && Math.max(L, W, H) <= 200 && 2 * t < Math.min(L, W) && t < H;
    if (res && res.ok) {
      var sub = res.qSub > 0 ? res.qSub : 0;
      var share = function (x) { return sub > 0 ? x / sub : 0; };
      m.Q0 = res.Q0; m.kcal = res.Q0 * 859.845; m.pElec = res.pElec; m.qDesign = res.qDesign;
      m.bars = [
        { key: 'trans', value: res.qTrans, share: share(res.qTrans), tone: 'cold', parts: { wall: res.qWall, ceil: res.qCeil, floor: res.qFloor, door: res.qDoor } },
        { key: 'inf', value: res.qInf, share: share(res.qInf), tone: 'warn' },
        { key: 'prod', value: res.qProd, share: share(res.qProd), tone: 'ok' },
        { key: 'int', value: res.qFan + res.qLight + res.qPpl + res.qDef, share: share(res.qFan + res.qLight + res.qPpl + res.qDef), tone: 'hot',
          parts: { fan: res.qFan, light: res.qLight, ppl: res.qPpl, def: res.qDef } }
      ];
      m.sub = sub;
      m.tSurface = res.tSurface; m.tOutDew = res.tOutDew;
      m.condensation = fin(res.tSurface) && fin(res.tOutDew) && res.tSurface <= res.tOutDew;
    }
    return m;
  }

  /* ---------- pictures ---------- */
  var VW = 640, VH = 420;   // set per drawing from the shown width, so text stays readable on a phone
  var EVAP_D = 0.55, EVAP_H = 0.45, CU = { w: 1.1, d: 0.75, h: 0.9 };

  function evapBox(m) {
    var len = Math.min(m.L * 0.55, 0.9 + 0.75 * m.nFan), x0 = (m.L - len) / 2;
    return { x0: x0, x1: x0 + len, y0: m.W - m.t - EVAP_D - 0.15, y1: m.W - m.t - 0.15, z0: m.H - m.t - EVAP_H - 0.1, z1: m.H - m.t - 0.1, len: len };
  }
  // the unit is drawn a little larger on big rooms so it stays readable (illustrative, not to scale)
  function cuSize(m) { var k = Math.max(1, Math.max(m.L, m.W) / 7); return { w: CU.w * k, d: CU.d * k, h: CU.h * k }; }
  function cuPos(m) { var s = cuSize(m); return { x0: m.L + 0.45, x1: m.L + 0.45 + s.d, y0: m.W * 0.5, y1: m.W * 0.5 + s.w, z0: 0, z1: s.h, h: s.h }; }
  function doorX(m) { return Math.max(0.3, m.L * 0.62 - m.doorW / 2); }

  function tempTone(tRoom) { return fin(tRoom) && tRoom < -5 ? '#cfe0f5' : '#dde7f2'; }
  // vertical sandwich-panel joints (about every 1.15 m) on a wall face, drawn right after the face
  function joints(face, along, len, fixed, H, P) {
    face.after = function (parent) {
      var n = Math.min(120, Math.floor(len / 1.15));   // capped: a huge size must never stall the page
      for (var i = 1; i <= n; i++) {
        var a = i * len / (n + 1), p0 = along === 'x' ? P(a, fixed, 0.02) : P(fixed, a, 0.02), p1 = along === 'x' ? P(a, fixed, H - 0.02) : P(fixed, a, H - 0.02);
        parent.appendChild(V.el('line', { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: '#8ea6c4', 'stroke-width': 0.8, 'stroke-opacity': 0.8 }));
      }
    };
  }

  function draw3D(svg, m, view, yaw, zoom, L10n) {
    V.grid(svg, VW, VH, 20);
    var cam = V.camera(yaw, 30, [m.L / 2 + 0.4, m.W / 2, m.H / 2]);
    var cu = cuPos(m), ev = evapBox(m);
    var P = V.fit(cam, [[-0.4, -0.4, 0], [cu.x1 + 0.2, m.W + 0.4, 0], [0, 0, m.H], [m.L, m.W, m.H], [cu.x1, cu.y1, cu.z1]], VW, VH, 46, zoom);
    var g = V.el('g'), C = V.C, faces = [];
    svg.appendChild(g);
    // ground shadow
    faces.push({ pts: [[-0.35, -0.35, 0], [cu.x1 + 0.25, -0.35, 0], [cu.x1 + 0.25, m.W + 0.35, 0], [-0.35, m.W + 0.35, 0]], fill: '#050b14', opacity: 0.85, bias: 1e6, shade: false });
    var wall = tempTone(m.tRoom);
    if (view === 'ext') {
      V.box(0, 0, 0, m.L, m.W, m.H, { fill: wall, stroke: '#ffffff', sw: 1.1 }).forEach(function (f) {
        var n = f.normal;
        if (n[1] === -1) joints(f, 'x', m.L, 0, m.H, P); else if (n[1] === 1) joints(f, 'x', m.L, m.W, m.H, P);
        else if (n[0] === 1) joints(f, 'y', m.W, m.L, m.H, P); else if (n[0] === -1) joints(f, 'y', m.W, 0, m.H, P);
        faces.push(f);
      });
      // panel joints on the walls (every ~1.15 m) drawn on the visible faces
      var door = { x0: doorX(m), x1: doorX(m) + m.doorW };
      faces.push({ pts: [[door.x0, -0.012, 0], [door.x1, -0.012, 0], [door.x1, -0.012, m.doorH], [door.x0, -0.012, m.doorH]], normal: [0, -1, 0], cull: true, fill: '#3b5677', stroke: '#e9f2ff', sw: 1.4, cls: 'viz-door' });
      faces.push({ pts: [[door.x0 - 0.06, -0.02, m.doorH], [door.x1 + 0.06, -0.02, m.doorH], [door.x1 + 0.06, -0.02, m.doorH + 0.08], [door.x0 - 0.06, -0.02, m.doorH + 0.08]], normal: [0, -1, 0], cull: true, fill: '#1e293b' });
    } else {
      // cut-away: floor, far walls see-through, near walls as edges only
      faces.push({ pts: [[0, 0, 0], [m.L, 0, 0], [m.L, m.W, 0], [0, m.W, 0]], fill: C.floor, stroke: C.cold, sw: 1.2, shade: false, bias: 1e5 });
      V.box(0, 0, 0, m.L, m.W, m.H, { fill: C.cold2, stroke: C.cold, sw: 1.2, opacity: 0.08, cull: false, shade: false }).forEach(function (f) { if (f.normal[2] !== -1) faces.push(f); });
      // evaporator air throw
      for (var i = 0; i < m.nFan; i++) {
        var fx = ev.x0 + (i + 0.5) * ev.len / m.nFan;
        faces.push({ pts: [[fx, ev.y0, (ev.z0 + ev.z1) / 2], [fx, Math.max(0.3, m.W * 0.15), m.H * 0.55]], closed: false, stroke: C.cold, sw: 1.4, dash: '6 5', fill: 'none', shade: false, cls: 'viz-flow' });
      }
      var dx0 = doorX(m);
      faces.push({ pts: [[dx0, 0, 0], [dx0 + m.doorW, 0, 0], [dx0 + m.doorW, 0, m.doorH], [dx0, 0, m.doorH]], fill: 'none', stroke: C.hot, sw: 2, closed: true, shade: false });
    }
    // evaporator (inside: solid; outside: hidden lines on the roof)
    var evStyle = view === 'ext' ? { fill: 'none', stroke: C.cold, sw: 1.2, dash: '5 4', cull: false, shade: false } : { fill: '#dbe7f5', stroke: '#0b1726', sw: 0.8 };
    V.box(ev.x0, ev.y0, ev.z0, ev.x1, ev.y1, ev.z1, evStyle).forEach(function (f) {
      if (view === 'ext') f.bias = -1e6;   // on top of the roof
      faces.push(f);
    });
    // condensing unit outside the right wall
    V.box(cu.x0, cu.y0, cu.z0, cu.x1, cu.y1, cu.z1, { fill: C.unit, stroke: '#0b1726', sw: 0.8 }).forEach(function (f) { faces.push(f); });
    V.drawFaces(g, P, cam, faces);
    // fans: on the evaporator face towards the room, and on the outer face of the condensing unit
    var fans = V.el('g');
    svg.appendChild(fans);
    for (var j = 0; j < m.nFan; j++) {
      var cx = ev.x0 + (j + 0.5) * ev.len / m.nFan;
      fanOn(fans, P, cam, [cx, ev.y0 - 0.005, (ev.z0 + ev.z1) / 2], [0, -1, 0], EVAP_H * 0.36, view === 'ext' ? C.cold : '#0b1726', view === 'ext');
    }
    fanOn(fans, P, cam, [cu.x1 + 0.005, (cu.y0 + cu.y1) / 2, cu.h * 0.5], [1, 0, 0], cu.h * 0.36, C.hot, false);
    // refrigerant lines: from the unit to the wall, up the wall, along the roof, down to the evaporator
    // (suction blue, liquid orange)
    [[-0.09, C.cold, 3], [0.09, C.hot, 2]].forEach(function (q) {
      var yc = (cu.y0 + cu.y1) / 2 + q[0], ye = (ev.y0 + ev.y1) / 2 + q[0], zr = m.H + 0.1;
      pipe(svg, P, [[cu.x0 + 0.15, yc, cu.h], [cu.x0 + 0.15, yc, cu.h + 0.2], [m.L + 0.06, yc, cu.h + 0.2], [m.L + 0.06, yc, zr], [m.L - 0.2, yc, zr],
        [m.L - 0.2, ye, zr], [ev.x1 + 0.1, ye, zr], [ev.x1 + 0.1, ye, ev.z1]], q[1], q[2]);
    });
    // labels
    var lab = V.el('g', { class: 'viz-labels' });
    svg.appendChild(lab);
    var a = P(m.L / 2, -0.35, 0), b = P(m.L + 0.35, m.W / 2, 0), h = P(-0.3, -0.3, m.H / 2);
    var B = { bounds: [VW, VH] };
    V.tag(lab, a[0], a[1] + 18, 'L = ' + V.num(m.L, 2) + ' m', null, B);
    V.tag(lab, b[0] + 10, b[1] + 16, 'W = ' + V.num(m.W, 2) + ' m', null, B);
    V.tag(lab, h[0] - 6, h[1], 'H = ' + V.num(m.H, 2) + ' m', null, { anchor: 'end', bounds: [VW, VH] });
    var roof = P(m.L * 0.35, m.W * 0.4, m.H);
    V.tag(lab, roof[0], roof[1], 'PU ' + m.tMm + ' mm · ' + (fin(m.tRoom) ? V.num(m.tRoom, 1) + ' °C' : '—'), 'cold', B);
    var cut = P((cu.x0 + cu.x1) / 2, (cu.y0 + cu.y1) / 2, cu.h + 0.5);
    V.tag(lab, cut[0], cut[1] - 18, m.ok ? 'Q₀ ' + V.num(m.Q0, 2) + ' kW' : (L10n.unit || 'unit'), m.ok ? 'ok' : null, B);
  }
  function fanOn(g, P, cam, c, n, r, col, dashed) {
    var dot = n[0] * cam.view[0] + n[1] * cam.view[1] + n[2] * cam.view[2];
    if (dot <= 0 && !dashed) return;
    var u = n[0] ? [0, 1, 0] : [1, 0, 0], v = [0, 0, 1], pts = [];
    for (var i = 0; i <= 24; i++) { var a = i / 24 * Math.PI * 2; pts.push(P(c[0] + (u[0] * Math.cos(a)) * r, c[1] + (u[1] * Math.cos(a)) * r, c[2] + Math.sin(a) * r)); }
    g.appendChild(V.el('polygon', { points: pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '), fill: dashed ? 'none' : '#0b1726', stroke: col, 'stroke-width': 1.6, 'stroke-dasharray': dashed ? '4 3' : null }));
    var blades = V.el('g', { class: 'viz-fan-blades' });
    for (var b = 0; b < 4; b++) {
      var an = b * Math.PI / 4 + 0.3, p1 = P(c[0] + u[0] * Math.cos(an) * r * 0.85, c[1] + u[1] * Math.cos(an) * r * 0.85, c[2] + Math.sin(an) * r * 0.85),
        p2 = P(c[0] - u[0] * Math.cos(an) * r * 0.85, c[1] - u[1] * Math.cos(an) * r * 0.85, c[2] - Math.sin(an) * r * 0.85);
      blades.appendChild(V.el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: col, 'stroke-width': 1.3, 'stroke-dasharray': dashed ? '3 3' : null }));
    }
    g.appendChild(blades);
  }
  function pipe(svg, P, pts, col, w) {
    var s = pts.map(function (q) { var p = P(q[0], q[1], q[2]); return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    svg.appendChild(V.el('polyline', { points: s, fill: 'none', stroke: '#050b14', 'stroke-width': w + 3, 'stroke-linejoin': 'round' }));
    svg.appendChild(V.el('polyline', { points: s, fill: 'none', stroke: col, 'stroke-width': w, 'stroke-linejoin': 'round', class: 'viz-pipe' }));
  }

  // plan view with dimension lines, wall thickness, door swing, evaporator, unit and pipe run
  function drawPlan(svg, m, zoom) {
    V.grid(svg, VW, VH, 20);
    var C = V.C, cu = cuPos(m), ev = evapBox(m);
    var spanX = cu.x1 + 0.9, spanY = m.W + 1.6, k = Math.min((VW - 90) / spanX, (VH - 90) / spanY) * (zoom || 1);
    var ox = (VW - spanX * k) / 2 + 0.5 * k, oy = (VH - spanY * k) / 2 + 0.6 * k;
    var X = function (x) { return ox + x * k; }, Y = function (y) { return oy + (m.W - y) * k; };   // y = 0 (door wall) at the bottom
    var g = V.el('g');
    svg.appendChild(g);
    var rect = function (x0, y0, x1, y1, a) { g.appendChild(V.el('rect', Object.assign({ x: X(x0), y: Y(y1), width: (x1 - x0) * k, height: (y1 - y0) * k }, a))); };
    rect(0, 0, m.L, m.W, { fill: 'rgba(185,205,230,0.9)', stroke: '#e9f2ff', 'stroke-width': 1.2 });       // panel walls
    rect(m.t, m.t, m.L - m.t, m.W - m.t, { fill: '#0f2742', stroke: C.cold, 'stroke-width': 1 });          // inside
    // door opening and swing
    var dx = doorX(m);
    rect(dx, -0.01, dx + m.doorW, m.t + 0.01, { fill: '#0f2742', stroke: 'none' });
    g.appendChild(V.el('path', { d: 'M' + X(dx) + ' ' + Y(m.t) + ' L' + X(dx) + ' ' + Y(m.t + m.doorW) + ' A' + m.doorW * k + ' ' + m.doorW * k + ' 0 0 1 ' + X(dx + m.doorW) + ' ' + Y(m.t), fill: 'none', stroke: C.hot, 'stroke-width': 1.4, 'stroke-dasharray': '4 3' }));
    g.appendChild(V.el('line', { x1: X(dx), y1: Y(m.t), x2: X(dx), y2: Y(m.t + m.doorW), stroke: C.hot, 'stroke-width': 2.2 }));
    // evaporator and air throw
    rect(ev.x0, ev.y0, ev.x1, ev.y1, { fill: '#dbe7f5', stroke: '#0b1726', 'stroke-width': 0.8 });
    for (var i = 0; i < m.nFan; i++) {
      var fx = ev.x0 + (i + 0.5) * ev.len / m.nFan;
      g.appendChild(V.el('circle', { cx: X(fx), cy: Y((ev.y0 + ev.y1) / 2), r: Math.max(3, EVAP_D * k * 0.32), fill: 'none', stroke: '#0b1726', 'stroke-width': 1 }));
      g.appendChild(V.el('line', { x1: X(fx), y1: Y(ev.y0), x2: X(fx), y2: Y(Math.max(m.t + 0.3, m.W * 0.25)), stroke: C.cold, 'stroke-width': 1.3, 'stroke-dasharray': '6 5', class: 'viz-flow', 'marker-end': 'url(#viz-arrow)' }));
    }
    // condensing unit and pipe run
    rect(cu.x0, cu.y0, cu.x1, cu.y1, { fill: C.unit, stroke: '#0b1726', 'stroke-width': 0.8 });
    g.appendChild(V.el('circle', { cx: X((cu.x0 + cu.x1) / 2), cy: Y((cu.y0 + cu.y1) / 2), r: Math.min(cu.x1 - cu.x0, cu.y1 - cu.y0) * k * 0.34, fill: 'none', stroke: C.hot, 'stroke-width': 1.4 }));
    var py = (ev.y0 + ev.y1) / 2;
    g.appendChild(V.el('polyline', { points: [X(cu.x0), Y(cu.y0 + 0.3), X(m.L - m.t - 0.2), Y(cu.y0 + 0.3), X(m.L - m.t - 0.2), Y(py), X(ev.x1), Y(py)].join(' ').replace(/(\d) (\d)/g, '$1,$2'), fill: 'none', stroke: C.cold, 'stroke-width': 2.4 }));
    // dimension lines
    var defs = V.el('defs', null, [V.el('marker', { id: 'viz-arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, [V.el('path', { d: 'M0,0 L10,5 L0,10 z', fill: C.dim })])]);
    svg.insertBefore(defs, svg.firstChild);
    dim(svg, X(0), Y(0) + 26, X(m.L), Y(0) + 26, 'L = ' + V.num(m.L, 2) + ' m');
    dim(svg, X(0) - 26, Y(0), X(0) - 26, Y(m.W), 'W = ' + V.num(m.W, 2) + ' m', true);
    V.text(svg, X(m.L / 2), Y(m.W / 2), (fin(m.tRoom) ? V.num(m.tRoom, 1) + ' °C' : ''), { size: 16, fill: C.cold, weight: 700 });
    V.text(svg, X(m.L / 2), Y(m.W / 2) + 18, V.num(m.floor, 1) + ' m²  ·  ' + V.num(m.volume, 1) + ' m³', { size: 12, fill: C.text });
    V.text(svg, X(m.t / 2) + 4, Y(m.W) - 6, m.tMm + ' mm', { size: 11, fill: C.mute, anchor: 'start' });
    // north-free scale bar: 1 m
    var sx = VW - 30 - k, sy = VH - 18;
    svg.appendChild(V.el('line', { x1: sx, y1: sy, x2: sx + k, y2: sy, stroke: C.text, 'stroke-width': 3 }));
    V.text(svg, sx + k / 2, sy - 6, '1 m', { size: 11, fill: C.text });
  }
  function dim(svg, x1, y1, x2, y2, label, vertical) {
    var C = V.C;
    svg.appendChild(V.el('line', { x1: x1, y1: y1, x2: x2, y2: y2, stroke: C.dim, 'stroke-width': 1.2, 'marker-start': 'url(#viz-arrow)', 'marker-end': 'url(#viz-arrow)' }));
    var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    if (vertical) {
      var t = V.text(svg, mx - 6, my, label, { size: 12, fill: C.text, weight: 700 });
      t.setAttribute('transform', 'rotate(-90 ' + (mx - 6) + ' ' + my + ')');
    } else V.text(svg, mx, my - 6, label, { size: 12, fill: C.text, weight: 700 });
  }

  // node in the page: panel with tabs, cards, the drawing, the load bars
  // t: string lookup (UA.t), opts: {onEmpty}
  function create(t) {
    var state = { view: UA.storage.get('viz.coldroom.view', 'ext'), yaw: -32, zoom: 1, m: null };
    var cards = UA.h('div', { class: 'viz-cards-wrap' });
    var stage = UA.h('div', { class: 'viz-stage' });
    var bars = UA.h('div', { class: 'viz-bars-wrap' });
    var svg = V.svg(VW, VH, 'viz-coldroom');
    stage.appendChild(svg);
    var redraw = V.throttle(function () { drawNow(); });
    function drawNow() {
      V.clear(svg);
      var cw = svg.getBoundingClientRect().width || 640;
      VW = Math.round(Math.max(400, Math.min(640, cw)));
      VH = Math.round(VW * (cw < 520 ? 0.78 : 0.66));
      svg.setAttribute('viewBox', '0 0 ' + VW + ' ' + VH);
      var m = state.m;
      if (!m || !m.drawable) {
        V.grid(svg, VW, VH, 20);
        V.text(svg, VW / 2, VH / 2, t(m && m.geo ? 'viz.cr.badSize' : 'viz.cr.needSize'), { size: 15, fill: V.C.mute, dir: 'auto' });
        return;
      }
      svg.setAttribute('aria-label', t('viz.cr.aria', { L: V.num(m.L, 2), W: V.num(m.W, 2), H: V.num(m.H, 2) }));
      if (state.view === 'plan') drawPlan(svg, m, state.zoom);
      else draw3D(svg, m, state.view, state.yaw, state.zoom, { unit: t('viz.cr.unit') });
    }
    V.dragRotate(svg, function (d) { if (state.view === 'plan') return; state.yaw += d; redraw(); });
    var p = V.panel({
      title: t('viz.cr.title'),
      tabs: [['ext', t('viz.cr.ext')], ['int', t('viz.cr.int')], ['plan', t('viz.cr.plan')]],
      tab: state.view,
      onTab: function (id) { state.view = id; UA.storage.set('viz.coldroom.view', id); stage.classList.toggle('is-plan', id === 'plan'); drawNow(); },
      tools: [V.toolBtn('↻', t('viz.reset'), function () { state.yaw = -32; state.zoom = 1; drawNow(); }),
        V.toolBtn('+', t('viz.zoomIn'), function () { state.zoom = Math.min(3, state.zoom * 1.2); drawNow(); }),
        V.toolBtn('−', t('viz.zoomOut'), function () { state.zoom = Math.max(0.5, state.zoom / 1.2); drawNow(); })],
      foot: t('viz.cr.foot')
    });
    p.body.appendChild(cards);
    p.body.appendChild(stage);
    p.body.appendChild(bars);
    function update(input, res) {
      var m = state.m = model(input, res);
      // cards
      cards.innerHTML = '';
      cards.appendChild(V.cards([
        { label: t('viz.cr.q0'), value: m.ok ? V.num(m.Q0, 2) : '—', unit: 'kW', sub: m.ok ? V.num(m.kcal, 0) + ' kcal/h' : t('viz.cr.pressCalc'), tone: 'ok' },
        { label: t('viz.cr.vol'), value: m.geo ? V.num(m.volume, 1) : '—', unit: 'm³', sub: m.geo ? V.num(m.floor, 1) + ' m² ' + t('viz.cr.floor') : '', tone: 'cold' },
        { label: t('viz.cr.room'), value: fin(m.tRoom) ? V.num(m.tRoom, 1) : '—', unit: '°C', sub: m.ok && fin(m.pElec) ? t('viz.cr.elec') + ' ' + V.num(m.pElec, 2) + ' kW' : 'PU ' + m.tMm + ' mm', tone: 'hot' }
      ]));
      // bars
      bars.innerHTML = '';
      if (m.ok) {
        bars.appendChild(V.bars(t('viz.cr.barsTitle'), m.bars.map(function (b) {
          var detail = b.parts ? Object.keys(b.parts).map(function (k) { return t('viz.cr.p.' + k) + ' ' + V.num(b.parts[k], 2); }).join(' · ') : null;
          return { label: t('viz.cr.b.' + b.key), value: b.value, unit: 'kW', share: b.share, tone: b.tone, detail: detail };
        })));
        var notes = [];
        if (m.condensation) notes.push({ text: t('viz.cr.n.cond', { ts: V.num(m.tSurface, 1), td: V.num(m.tOutDew, 1) }), tone: 'warn' });
        if (fin(m.tRoom) && m.tRoom < 0) notes.push({ text: t('viz.cr.n.neg'), tone: 'cold' });
        var nn = V.notes(t('viz.cr.notes'), notes);
        if (nn) bars.appendChild(nn);
      } else bars.appendChild(UA.h('p', { class: 'viz-empty note' }, t('viz.cr.pressCalc')));
      redraw();
    }
    return { node: p.node, update: update, redrawNow: drawNow, state: state };
  }

  UA.viz.coldroom = { model: model, create: create };
})();

(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    'viz.cr.title': 'المجسم والمسقط — اسحب لتدوير الغرفة 360°', 'viz.cr.ext': '3D خارجي', 'viz.cr.int': '3D قطاع داخلي', 'viz.cr.plan': 'مسقط 2D بالأبعاد',
    'viz.cr.foot': 'الرسم يتحدث وأنت تكتب. أماكن الباب والمبخر ووحدة التكثيف توضيحية؛ الأبعاد والسماكة والحرارة من المدخلات.',
    'viz.cr.needSize': 'اكتب الطول والعرض والارتفاع لرسم الغرفة', 'viz.cr.badSize': 'الأبعاد خارج نطاق الرسم (حتى 200 م، والجدار أرفع من الغرفة)', 'viz.cr.aria': 'غرفة تبريد {L} × {W} × {H} م', 'viz.cr.unit': 'وحدة التكثيف',
    'viz.cr.q0': 'السعة المطلوبة Q₀', 'viz.cr.vol': 'حجم الغرفة', 'viz.cr.floor': 'أرضية', 'viz.cr.room': 'حرارة الغرفة', 'viz.cr.elec': 'كهرباء',
    'viz.cr.pressCalc': 'أكمل الحقول بقيم صحيحة لعرض الأحمال', 'viz.cr.barsTitle': 'تفصيل الحمل الحراري (قبل معامل الأمان)',
    'viz.cr.b.trans': 'انتقال الحرارة عبر الجدران والسقف والأرضية والباب', 'viz.cr.b.inf': 'تسرب الهواء وفتح الباب', 'viz.cr.b.prod': 'تبريد وتجميد المنتج',
    'viz.cr.b.int': 'المراوح والإضاءة والأشخاص وإذابة الثلج',
    'viz.cr.p.wall': 'جدران', 'viz.cr.p.ceil': 'سقف', 'viz.cr.p.floor': 'أرضية', 'viz.cr.p.door': 'باب', 'viz.cr.p.fan': 'مراوح', 'viz.cr.p.light': 'إضاءة', 'viz.cr.p.ppl': 'أشخاص', 'viz.cr.p.def': 'إذابة',
    'viz.cr.notes': 'تنبيهات هندسية', 'viz.cr.n.cond': 'خطر تكثف على السطح الخارجي للألواح: حرارة السطح {ts} °C ≤ نقطة الندى {td} °C. زد سماكة العزل أو قلل الرطوبة حول الغرفة.',
    'viz.cr.n.neg': 'غرفة تحت الصفر: راجع تسخين الأرضية لمنع تجمد التربة، وسخان إطار الباب، وصمام موازنة الضغط.'
  });
  UA.addStrings('en', {
    'viz.cr.title': 'Model and plan — drag to turn the room 360°', 'viz.cr.ext': '3D outside', 'viz.cr.int': '3D cut-away', 'viz.cr.plan': '2D plan with dimensions',
    'viz.cr.foot': 'The drawing follows what you type. Door, evaporator and condensing unit positions are illustrative; sizes, thickness and temperature come from the inputs.',
    'viz.cr.needSize': 'Enter length, width and height to draw the room', 'viz.cr.badSize': 'Sizes outside the drawing range (up to 200 m, walls thinner than the room)', 'viz.cr.aria': 'Cold room {L} × {W} × {H} m', 'viz.cr.unit': 'condensing unit',
    'viz.cr.q0': 'Required capacity Q₀', 'viz.cr.vol': 'Room volume', 'viz.cr.floor': 'floor', 'viz.cr.room': 'Room temperature', 'viz.cr.elec': 'Power',
    'viz.cr.pressCalc': 'Complete the fields with valid values to see the loads', 'viz.cr.barsTitle': 'Heat-load breakdown (before the safety factor)',
    'viz.cr.b.trans': 'Transmission through walls, ceiling, floor and door', 'viz.cr.b.inf': 'Air infiltration and door openings', 'viz.cr.b.prod': 'Product cooling and freezing',
    'viz.cr.b.int': 'Fans, lighting, people and defrost',
    'viz.cr.p.wall': 'walls', 'viz.cr.p.ceil': 'ceiling', 'viz.cr.p.floor': 'floor', 'viz.cr.p.door': 'door', 'viz.cr.p.fan': 'fans', 'viz.cr.p.light': 'lights', 'viz.cr.p.ppl': 'people', 'viz.cr.p.def': 'defrost',
    'viz.cr.notes': 'Engineering notes', 'viz.cr.n.cond': 'Condensation risk on the outside of the panels: surface {ts} °C ≤ dew point {td} °C. Add insulation or lower the humidity around the room.',
    'viz.cr.n.neg': 'Room below 0 °C: check floor heating against frost heave, the door frame heater and the pressure relief valve.'
  });
})();
