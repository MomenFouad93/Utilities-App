/* Utilities App - open PDF drawings in the drawing section. Namespace: UA.cad.pdfimp. SPEC 8.3 [v1.5].
 * Uses Mozilla pdf.js (vendor/pdfjs, Apache 2.0), loaded only when a PDF is opened. In the single-file build the
 * library is inlined as text and started from a blob URL; pdf.js then runs in the page (fake worker), which also
 * works from file://.
 * Two ways to bring a page in:
 *   objects: the vector paths of the page become lines, polylines and solid fills, and its text becomes text
 *            objects, on one new layer; sizes follow "drawn at 1:n" (1 PDF point = 25.4/72 mm on paper);
 *   image:   the page is rendered to an image and placed as the tracing underlay at the same size.
 * The pure parts (operator list -> objects, text items -> objects) take plain arrays and are tested in Node.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.cad = UA.cad || {};
  var PT_MM = 25.4 / 72;

  /* ---------- library loading ---------- */
  var loading = null;
  function loadScript(tag) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      var text = tag && tag.textContent && tag.textContent.trim();
      if (text) s.src = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
      else s.src = tag.getAttribute('data-src');
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('load ' + (tag.getAttribute('data-src') || 'pdf.js'))); };
      document.head.appendChild(s);
    });
  }
  function loadLib() {
    if (window.pdfjsLib && window.pdfjsWorker) return Promise.resolve(window.pdfjsLib);
    if (loading) return loading;
    var w = document.querySelector('script[data-vendor="pdfjs-worker"]'), m = document.querySelector('script[data-vendor="pdfjs"]');
    if (!w || !m) return Promise.reject(new Error('pdf.js missing'));
    // the worker first: it defines globalThis.pdfjsWorker, which makes pdf.js work without a separate worker thread
    loading = loadScript(w).then(function () { return loadScript(m); }).then(function () {
      if (!window.pdfjsLib) throw new Error('pdf.js missing');
      return window.pdfjsLib;
    });
    loading.catch(function () { loading = null; });
    return loading;
  }

  /* ---------- pure conversion ---------- */
  function mul(m, n) {   // m x n (PDF matrix order: [a b c d e f])
    return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
      m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  }
  function apply(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  function hex(r, g, b) { return '#' + [r, g, b].map(function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join(''); }
  function bez(p0, p1, p2, p3, out) {
    var N = 8;
    for (var i = 1; i <= N; i++) {
      var t = i / N, u = 1 - t;
      out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
    }
  }
  // white (page background, masks): not drawing content
  function isWhite(c) { var n = parseInt(c.slice(1), 16); return ((n >> 16) & 255) > 245 && ((n >> 8) & 255) > 245 && (n & 255) > 245; }
  function isDark(c) {
    var n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return Math.max(r, g, b) < 70 && Math.max(r, g, b) - Math.min(r, g, b) < 20;
  }

  // fnArray/argsArray: pdf.js operator list. OPS: pdf.js operator codes. vt: viewport transform (PDF space -> page
  // points, y down). k: mm in the model per page point. Returns {ents, stats}.
  function opsToEntities(fnArray, argsArray, OPS, vt, k, layer, limit) {
    limit = limit || 30000;
    var ctm = [1, 0, 0, 1, 0, 0], stack = [], stroke = '#000000', fillC = '#000000', dashed = false;
    var subs = [], cur = null, curPt = [0, 0], start = [0, 0];
    var ents = [], stats = { paths: 0, fills: 0, skipped: 0, capped: false, images: 0 };
    function P(x, y) { var q = apply(mul(ctm, vt), x, y); return [q[0] * k, q[1] * k]; }
    function newSub(x, y) { cur = { pts: [P(x, y)], closed: false }; subs.push(cur); curPt = [x, y]; start = [x, y]; }
    function lineTo(x, y) { if (!cur) newSub(curPt[0], curPt[1]); cur.pts.push(P(x, y)); curPt = [x, y]; }
    function curve(x1, y1, x2, y2, x3, y3) {
      if (!cur) newSub(curPt[0], curPt[1]);
      bez(P(curPt[0], curPt[1]), P(x1, y1), P(x2, y2), P(x3, y3), cur.pts); curPt = [x3, y3];
    }
    function construct(ops, a) {
      var i = 0;
      for (var s = 0; s < ops.length; s++) {
        var op = ops[s];
        if (op === OPS.moveTo) { newSub(a[i], a[i + 1]); i += 2; }
        else if (op === OPS.lineTo) { lineTo(a[i], a[i + 1]); i += 2; }
        else if (op === OPS.curveTo) { curve(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]); i += 6; }
        else if (op === OPS.curveTo2) { curve(curPt[0], curPt[1], a[i], a[i + 1], a[i + 2], a[i + 3]); i += 4; }
        else if (op === OPS.curveTo3) { curve(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 2], a[i + 3]); i += 4; }
        else if (op === OPS.closePath) { if (cur) { cur.closed = true; curPt = start; cur = null; } }
        else if (op === OPS.rectangle) {
          var x = a[i], y = a[i + 1], w = a[i + 2], h = a[i + 3]; i += 4;
          subs.push({ pts: [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)], closed: true, rect: true });
          cur = null; curPt = [x, y];
        }
      }
    }
    function emit(e) { if (ents.length >= limit) { stats.capped = true; return; } ents.push(e); }
    function paint(doStroke, doFill, closeAll) {
      subs.forEach(function (sp) {
        var pts = sp.pts.filter(function (q, j) { return j === 0 || Math.hypot(q[0] - sp.pts[j - 1][0], q[1] - sp.pts[j - 1][1]) > 1e-6; });
        var closed = sp.closed || closeAll;
        if (closed && pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6) pts.pop();
        if (pts.length < 2) { stats.skipped++; return; }
        if (doFill && !doStroke) {
          if (pts.length < 3 || isWhite(fillC)) { stats.skipped++; return; }
          var hf = { type: 'hatch', layer: layer, pattern: 'SOLID', pts: pts };
          if (!isDark(fillC)) hf.color = fillC;
          stats.fills++; emit(hf); return;
        }
        if (isWhite(stroke)) { stats.skipped++; return; }
        var e = pts.length === 2 && !closed ? { type: 'line', layer: layer, x1: pts[0][0], y1: pts[0][1], x2: pts[1][0], y2: pts[1][1] }
          : { type: 'pline', layer: layer, pts: pts, closed: closed && pts.length > 2 };
        if (!isDark(stroke)) e.color = stroke;
        if (dashed) e.linetype = 'DASHED';
        stats.paths++; emit(e);
        if (doFill && pts.length >= 3 && !isWhite(fillC)) {
          var h2 = { type: 'hatch', layer: layer, pattern: 'SOLID', pts: pts };
          if (!isDark(fillC)) h2.color = fillC;
          stats.fills++; emit(h2);
        }
      });
      subs = []; cur = null;
    }
    for (var i = 0; i < fnArray.length; i++) {
      var fn = fnArray[i], a = argsArray[i] || [];
      if (fn === OPS.save) stack.push({ ctm: ctm.slice(), stroke: stroke, fill: fillC, dashed: dashed });
      else if (fn === OPS.restore) { var st = stack.pop(); if (st) { ctm = st.ctm; stroke = st.stroke; fillC = st.fill; dashed = st.dashed; } }
      else if (fn === OPS.setDash) dashed = !!(a[0] && a[0].length && a[0].some(function (v) { return v > 0; }));
      else if (fn === OPS.transform) ctm = mul(a, ctm);
      else if (fn === OPS.paintFormXObjectBegin) { stack.push({ ctm: ctm.slice(), stroke: stroke, fill: fillC }); if (a[0] && a[0].length === 6) ctm = mul(a[0], ctm); }
      else if (fn === OPS.paintFormXObjectEnd) { var s2 = stack.pop(); if (s2) { ctm = s2.ctm; stroke = s2.stroke; fillC = s2.fill; } }
      else if (fn === OPS.setStrokeRGBColor) stroke = typeof a[0] === 'string' ? a[0] : hex(a[0], a[1], a[2]);
      else if (fn === OPS.setFillRGBColor) fillC = typeof a[0] === 'string' ? a[0] : hex(a[0], a[1], a[2]);
      else if (fn === OPS.constructPath) construct(a[0], a[1]);
      else if (fn === OPS.moveTo) newSub(a[0], a[1]);
      else if (fn === OPS.lineTo) lineTo(a[0], a[1]);
      else if (fn === OPS.closePath) { if (cur) { cur.closed = true; cur = null; } }
      else if (fn === OPS.stroke) paint(true, false, false);
      else if (fn === OPS.closeStroke) paint(true, false, true);
      else if (fn === OPS.fill || fn === OPS.eoFill) paint(false, true, true);
      else if (fn === OPS.fillStroke || fn === OPS.eoFillStroke) paint(true, true, false);
      else if (fn === OPS.closeFillStroke || fn === OPS.closeEOFillStroke) paint(true, true, true);
      else if (fn === OPS.endPath) { subs = []; cur = null; }
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) stats.images++;
    }
    return { ents: ents, stats: stats };
  }

  // text items of page.getTextContent(): {str, transform:[a,b,c,d,e,f], height}. Height in paper mm = size x 25.4/72.
  function textToEntities(items, vt, k, layer) {
    var out = [];
    items.forEach(function (it) {
      var s = String(it.str || '').replace(/\s+$/, '');
      if (!s.trim()) return;
      var tr = it.transform, q = apply(vt, tr[4], tr[5]);
      var size = Math.hypot(tr[2], tr[3]) || it.height || 10;
      out.push({ type: 'text', layer: layer, x: q[0] * k, y: q[1] * k, text: s, h: Math.max(0.5, size * PT_MM) });
    });
    return out;
  }

  /* ---------- page reading (browser) ---------- */
  function open(buffer) {
    return loadLib().then(function (lib) { return lib.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, disableFontFace: true }).promise; });
  }
  // {ents, stats, wMm, hMm} for one page at drawing scale 1:n
  function pageObjects(pdf, pageNo, n, layer) {
    var lib = window.pdfjsLib;
    return pdf.getPage(pageNo).then(function (page) {
      var vp = page.getViewport({ scale: 1 }), k = PT_MM * n;
      return Promise.all([page.getOperatorList(), page.getTextContent()]).then(function (r) {
        var g = opsToEntities(r[0].fnArray, r[0].argsArray, lib.OPS, vp.transform, k, layer);
        var t = textToEntities(r[1].items, vp.transform, k, layer);
        g.stats.texts = t.length;
        return { ents: g.ents.concat(t), stats: g.stats, wMm: vp.width * k, hMm: vp.height * k };
      });
    });
  }
  // {src (data URL), wMm, hMm} for one page rendered as an image (longest side up to maxPx pixels)
  function pageImage(pdf, pageNo, n, maxPx) {
    return pdf.getPage(pageNo).then(function (page) {
      var vp1 = page.getViewport({ scale: 1 }), sc = Math.min(6, (maxPx || 3600) / Math.max(vp1.width, vp1.height));
      var vp = page.getViewport({ scale: sc }), cv = document.createElement('canvas');
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      var ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
      return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
        var png = cv.toDataURL('image/png'), src = png.length > 6e6 ? cv.toDataURL('image/jpeg', 0.85) : png;
        return { src: src, wMm: vp1.width * PT_MM * n, hMm: vp1.height * PT_MM * n };
      });
    });
  }

  UA.cad.pdfimp = { loadLib: loadLib, open: open, pageObjects: pageObjects, pageImage: pageImage,
    opsToEntities: opsToEntities, textToEntities: textToEntities, PT_MM: PT_MM };
})();
