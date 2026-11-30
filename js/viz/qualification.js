/* Utilities App - qualification pictures (v1.6): a V-model (URS → DQ → IQ → OQ → PQ with the verification arrows across),
 * each stage coloured by what the section tracks, with done/total counts and the current phase highlighted; plus cards.
 * Namespace: UA.viz.qualification. SPEC 9.
 * What is tracked (and therefore drawn): URS = the header fields (project, system tag, URS reference); DQ = the design
 * values the calc sections published (last.<section>); IQ / OQ / PQ = the verdict of each protocol row for the chosen
 * system type (pass = complies, fail = deviation, open = open item).
 */
(function () {
  'use strict';
  var UA = window.UA;
  var V = UA.viz;
  var STAGES = ['URS', 'DQ', 'IQ', 'OQ', 'PQ'];

  function filled(v) { return typeof v === 'string' ? v.trim() !== '' : (v !== null && v !== undefined); }
  function statusOf(done, total, fail) {
    if (fail > 0) return 'fail';
    if (total > 0 && done >= total) return 'done';
    if (done > 0) return 'progress';
    return 'todo';
  }

  // st: saved qualification state {project, system, urs, type, phase, rows}; tests: {IQ: [[id, ar, en]...], OQ, PQ}
  // for st.type; basisRows: [[key, labelKey, unit]...]; stored: last.<basis> object or null.
  function model(st, tests, basisRows, stored) {
    st = st || {};
    tests = tests || {};
    var rows = st.rows || {}, type = st.type;
    var stages = [];
    var hdr = ['project', 'system', 'urs'], nHdr = hdr.filter(function (k) { return filled(st[k]); }).length;
    stages.push({ id: 'URS', total: hdr.length, done: nHdr, pass: nHdr, fail: 0, open: hdr.length - nHdr, status: statusOf(nHdr, hdr.length, 0) });
    var br = basisRows || [], vals = stored && stored.values ? stored.values : {};
    var nB = br.filter(function (b) { return typeof vals[b[0]] === 'number' && isFinite(vals[b[0]]); }).length;
    stages.push({ id: 'DQ', total: br.length, done: nB, pass: nB, fail: 0, open: br.length - nB, status: statusOf(nB, br.length, 0) });
    var tot = { pass: 0, fail: 0, open: 0, total: 0 };
    ['IQ', 'OQ', 'PQ'].forEach(function (ph) {
      var list = tests[ph] || [], pass = 0, fail = 0;
      list.forEach(function (r) {
        var v = (rows[type + '.' + ph + '.' + r[0]] || {}).verdict;
        if (v === 'pass') pass++; else if (v === 'fail') fail++;
      });
      var s = { id: ph, total: list.length, done: pass + fail, pass: pass, fail: fail, open: list.length - pass - fail };
      s.status = fail > 0 ? 'fail' : statusOf(pass, list.length, 0);
      stages.push(s);
      tot.pass += pass; tot.fail += fail; tot.open += s.open; tot.total += list.length;
    });
    var cur = STAGES.indexOf(st.phase) >= 0 ? st.phase : 'IQ';
    var curStage = stages.filter(function (s) { return s.id === cur; })[0];
    return {
      stages: stages, current: cur, type: type,
      passed: tot.pass, failed: tot.fail, open: tot.open, totalTests: tot.total,
      progress: tot.total > 0 ? tot.pass / tot.total : 0,
      openInPhase: curStage ? curStage.open : 0
    };
  }

  /* ---------- the V-model ---------- */
  var C = V.C, el = V.el;
  var COL = { done: '#4ade80', progress: '#fbbf24', fail: '#ef4444', todo: '#5b7392' };
  var FILL = { done: 'rgba(74,222,128,0.12)', progress: 'rgba(251,191,36,0.10)', fail: 'rgba(239,68,68,0.14)', todo: '#0f2036' };
  function rtl() { return UA.lang === 'ar'; }
  // o.align: 'left' (text starts at x and runs right), 'right' (text ends at x) or centred; works in both directions
  function label(parent, x, y, s, o) {
    o = o || {};
    var anc = o.align === 'left' ? (rtl() ? 'end' : 'start') : o.align === 'right' ? (rtl() ? 'start' : 'end') : 'middle';
    var t = el('text', { x: x, y: y, 'font-size': o.size || 11, fill: o.fill || C.mute, 'text-anchor': anc,
      'font-weight': o.weight || 400, direction: rtl() ? 'rtl' : 'ltr' }, [String(s)]);
    parent.appendChild(t);
    return t;
  }

  function draw(svg, m, W, H, t) {
    V.grid(svg, W, H, 20);
    svg.appendChild(el('defs', null, [
      el('marker', { id: 'vq-arr', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
        [el('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#7fb3e6' })]),
      el('marker', { id: 'vq-arr-v', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
        [el('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#38bdf8' })])
    ]));
    var narrow = W < 520, nw = narrow ? 90 : 120, nh = narrow ? 62 : 64;
    var y1 = 34 + nh / 2, dy = narrow ? 88 : 82;
    var pos = {
      URS: [W * 0.125, y1], DQ: [W * 0.31, y1 + dy], IQ: [W * 0.5, y1 + 2 * dy], OQ: [W * 0.69, y1 + dy], PQ: [W * 0.875, y1]
    };
    var g = el('g');
    svg.appendChild(g);
    // V band behind the nodes
    var pts = STAGES.map(function (s) { return pos[s][0].toFixed(1) + ',' + pos[s][1].toFixed(1); }).join(' ');
    g.appendChild(el('polyline', { points: pts, fill: 'none', stroke: '#13304d', 'stroke-width': narrow ? 26 : 32, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    // flow arrows between stages (edge to edge)
    for (var i = 0; i < STAGES.length - 1; i++) {
      var a = pos[STAGES[i]], b = pos[STAGES[i + 1]], dx = b[0] - a[0], dyy = b[1] - a[1];
      var sh = Math.min(1, (nh / 2 + 4) / Math.abs(dyy));
      g.appendChild(el('line', { x1: a[0] + dx * sh, y1: a[1] + dyy * sh, x2: b[0] - dx * sh, y2: b[1] - dyy * sh, stroke: '#7fb3e6', 'stroke-width': 1.6, 'marker-end': 'url(#vq-arr)' }));
    }
    // verification arrows across the V (PQ verifies URS, OQ verifies DQ)
    [['PQ', 'URS'], ['OQ', 'DQ']].forEach(function (pr) {
      var a2 = pos[pr[0]], b2 = pos[pr[1]], y = a2[1];
      g.appendChild(el('line', { x1: a2[0] - nw / 2 - 4, y1: y, x2: b2[0] + nw / 2 + 4, y2: y, stroke: '#38bdf8', 'stroke-width': 1.4, 'stroke-dasharray': '6 4', 'marker-end': 'url(#vq-arr-v)', class: 'viz-flow' }));
      var mx = (a2[0] + b2[0]) / 2;
      V.text(g, mx, y - 7, pr[0] + ' → ' + pr[1], { size: 11, fill: '#8fd3ff', weight: 700 });
      label(g, mx, y + 15, t('viz.q.verifies'), { size: narrow ? 10.8 : 10, fill: C.mute });
    });
    label(g, pos.IQ[0], pos.IQ[1] + nh / 2 + 16, t('viz.q.iqNote'), { size: narrow ? 10.8 : 10, fill: C.mute });
    // arm captions
    label(g, narrow ? 8 : 16, H - 30, t('viz.q.specArm'), { size: narrow ? 11.5 : 10.5, fill: '#7fb3e6', align: 'left' });
    label(g, narrow ? W - 8 : W - 16, H - 30, t('viz.q.verArm'), { size: narrow ? 11.5 : 10.5, fill: '#7fb3e6', align: 'right' });
    // nodes
    m.stages.forEach(function (s) {
      var c = pos[s.id], x0 = c[0] - nw / 2, yy = c[1] - nh / 2, col = COL[s.status], cur = s.id === m.current;
      var ng = el('g', { class: 'vq-node' + (cur ? ' is-current' : ''), 'data-stage': s.id });
      if (cur) ng.appendChild(el('rect', { x: x0 - 5, y: yy - 5, width: nw + 10, height: nh + 10, rx: 11, fill: 'none', stroke: '#38bdf8', 'stroke-width': 2, class: 'vq-glow' }));
      ng.appendChild(el('rect', { x: x0, y: yy, width: nw, height: nh, rx: 8, fill: '#0b1a2c' }));
      ng.appendChild(el('rect', { x: x0, y: yy, width: nw, height: nh, rx: 8, fill: FILL[s.status], stroke: col, 'stroke-width': cur ? 2 : 1.4 }));
      V.text(ng, x0 + 9, yy + 21, s.id, { size: narrow ? 16 : 18, anchor: 'start', fill: '#f1f7ff', weight: 800 });
      V.text(ng, x0 + nw - 9, yy + 20, s.total ? V.num(s.done, 0) + '/' + V.num(s.total, 0) : '—', { size: 12, anchor: 'end', fill: col, weight: 700 });
      label(ng, c[0], yy + 38, t('viz.q.s.' + s.id), { size: narrow ? 11.5 : 10.5, fill: '#cfe3ff' });
      // segmented bar: pass, fail, open
      var bx = x0 + 9, bw = nw - 18, by = yy + nh - 14, tot = Math.max(1, s.total);
      ng.appendChild(el('rect', { x: bx, y: by, width: bw, height: 5, rx: 2.5, fill: '#1c3350' }));
      if (s.pass) ng.appendChild(el('rect', { x: bx, y: by, width: bw * s.pass / tot, height: 5, rx: 2.5, fill: COL.done }));
      if (s.fail) ng.appendChild(el('rect', { x: bx + bw * s.pass / tot, y: by, width: bw * s.fail / tot, height: 5, rx: 2.5, fill: COL.fail }));
      g.appendChild(ng);
    });
    // legend
    var keys = ['done', 'progress', 'fail', 'todo'], lw = (W - 24) / 4;
    keys.forEach(function (k, j) {
      var lx = 12 + j * lw + 8, ly = H - 10;
      var li = rtl() ? 12 + (3 - j) * lw + lw - 8 : lx;
      g.appendChild(el('circle', { cx: li, cy: ly - 4, r: 5, fill: COL[k] }));
      label(g, rtl() ? li - 10 : li + 10, ly, t('viz.q.st.' + k), { size: 10.5, align: rtl() ? 'right' : 'left', fill: '#cfe3ff' });
    });
  }

  function create(t) {
    var state = { m: null };
    var cards = UA.h('div', { class: 'viz-cards-wrap' });
    var stage = UA.h('div', { class: 'viz-stage is-plan' });
    var svg = V.svg(640, 330, 'viz-qualification');
    stage.appendChild(svg);
    var W = 640, H = 330;
    function drawNow() {
      V.clear(svg);
      var cw = svg.getBoundingClientRect().width || 640;
      W = Math.round(Math.max(400, Math.min(640, cw)));
      H = W < 520 ? 350 : 330;
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      if (!state.m) { V.grid(svg, W, H, 20); return; }
      svg.setAttribute('aria-label', t('viz.q.aria', { cur: state.m.current, pct: V.num(state.m.progress * 100, 0) }));
      draw(svg, state.m, W, H, t);
    }
    var redraw = V.throttle(drawNow);
    var p = V.panel({ title: t('viz.q.title'), foot: t('viz.q.foot') });
    p.node.classList.add('viz-q-panel');
    p.body.appendChild(cards);
    p.body.appendChild(stage);
    // st, tests, basisRows, stored: see model(); opts.systemName: the chosen system type, in the page language
    function update(st, tests, basisRows, stored, opts) {
      var m = state.m = model(st, tests, basisRows, stored);
      opts = opts || {};
      cards.innerHTML = '';
      cards.appendChild(V.cards([
        { label: t('viz.q.cProg'), value: V.num(m.progress * 100, 0), unit: '%', sub: t('viz.q.cProgSub', { p: V.num(m.passed, 0), n: V.num(m.totalTests, 0) }), tone: m.progress >= 1 ? 'ok' : 'cold' },
        { label: t('viz.q.cOpen'), value: V.num(m.open, 0), unit: '', sub: t('viz.q.cOpenSub', { ph: m.current, n: V.num(m.openInPhase, 0) }), tone: m.open ? 'warn' : 'ok' },
        { label: t('viz.q.cDev'), value: V.num(m.failed, 0), unit: '', sub: m.failed ? t('viz.q.cDevSub') : t('viz.q.cDevNone'), tone: m.failed ? 'hot' : 'ok' },
        { label: t('viz.q.cCur'), value: m.current, unit: '', sub: opts.systemName || '', tone: 'cold' }
      ]));
      redraw();
    }
    return { node: p.node, update: update, redrawNow: drawNow, state: state };
  }

  UA.viz.qualification = { model: model, create: create, STAGES: STAGES };
})();

(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    'viz.q.title': 'نموذج V للتأهيل — حالة كل مرحلة', 'viz.q.foot': 'URS من بيانات رأس البروتوكول، وDQ من قيم التصميم المحسوبة في الأقسام، وIQ/OQ/PQ من حكم كل اختبار للنظام المختار. الإطار الأزرق: المرحلة المختارة.',
    'viz.q.s.URS': 'متطلبات المستخدم', 'viz.q.s.DQ': 'تأهيل التصميم', 'viz.q.s.IQ': 'تأهيل التركيب', 'viz.q.s.OQ': 'تأهيل التشغيل', 'viz.q.s.PQ': 'تأهيل الأداء',
    'viz.q.verifies': 'يتحقق من', 'viz.q.iqNote': 'التركيب مطابق للتصميم المعتمد', 'viz.q.specArm': '▼ المواصفات والتصميم', 'viz.q.verArm': 'التحقق والاختبار ▲',
    'viz.q.st.done': 'مكتمل', 'viz.q.st.progress': 'قيد التنفيذ', 'viz.q.st.fail': 'انحراف', 'viz.q.st.todo': 'لم يبدأ',
    'viz.q.cProg': 'نسبة الإنجاز', 'viz.q.cProgSub': '{p} من {n} اختبار مطابق', 'viz.q.cOpen': 'بنود مفتوحة', 'viz.q.cOpenSub': '{n} في {ph}',
    'viz.q.cDev': 'انحرافات', 'viz.q.cDevSub': 'اختبارات غير مطابقة', 'viz.q.cDevNone': 'لا توجد', 'viz.q.cCur': 'المرحلة الحالية',
    'viz.q.aria': 'نموذج V للتأهيل، المرحلة الحالية {cur}، الإنجاز {pct} %'
  });
  UA.addStrings('en', {
    'viz.q.title': 'Qualification V-model — status of each stage', 'viz.q.foot': 'URS from the protocol header, DQ from the design values the calc sections produced, IQ/OQ/PQ from the verdict of each test for the chosen system. Blue frame: the selected phase.',
    'viz.q.s.URS': 'User requirements', 'viz.q.s.DQ': 'Design qualification', 'viz.q.s.IQ': 'Installation', 'viz.q.s.OQ': 'Operation', 'viz.q.s.PQ': 'Performance',
    'viz.q.verifies': 'verifies', 'viz.q.iqNote': 'installed as the approved design', 'viz.q.specArm': '▼ Specification and design', 'viz.q.verArm': 'Verification and testing ▲',
    'viz.q.st.done': 'Complete', 'viz.q.st.progress': 'In progress', 'viz.q.st.fail': 'Deviation', 'viz.q.st.todo': 'Not started',
    'viz.q.cProg': 'Progress', 'viz.q.cProgSub': '{p} of {n} tests comply', 'viz.q.cOpen': 'Open items', 'viz.q.cOpenSub': '{n} in {ph}',
    'viz.q.cDev': 'Deviations', 'viz.q.cDevSub': 'tests that do not comply', 'viz.q.cDevNone': 'none', 'viz.q.cCur': 'Current phase',
    'viz.q.aria': 'Qualification V-model, current phase {cur}, progress {pct} %'
  });
})();
