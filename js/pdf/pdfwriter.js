/* Utilities App - minimal vector PDF writer (PDF 1.4, one page per sheet).
 * Pure JS, no DOM. Works in the browser and in the Node test VM.
 *
 * Input: UA.pdf.write(sheet) where
 *   sheet = { width, height, title, items: [...] }   width/height in mm on paper
 * Coordinates are mm with origin at TOP-LEFT (same as SVG). They are converted to points
 * with origin at BOTTOM-LEFT, 1 mm = 72/25.4 pt.
 *
 * Item types (common style fields: stroke (#hex|null), fill (#hex|null), width (mm), dash ([on,off] mm)):
 *   line      {x1,y1,x2,y2}
 *   polyline  {pts:[[x,y],...], closed}
 *   polygon   {pts:[[x,y],...]}
 *   rect      {x,y,w,h}
 *   circle    {cx,cy,r}                      drawn as 4 cubic Bezier arcs
 *   text      {x,y,text,size,align}          size = font height in mm, align left|center|right
 *
 * Output: Uint8Array. Warnings are attached as bytes.warnings = [{key, vars}].
 * Text is Helvetica (WinAnsi). Characters outside Latin are replaced by '?' with a warning.
 * Every output byte is ASCII or a single byte from a char code < 256 (no TextEncoder),
 * so xref offsets are plain string indices.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.pdf = UA.pdf || {};

  var PT_PER_MM = 72 / 25.4;
  var KAPPA = 0.5522847498;

  // Helvetica advance widths (1/1000 em) for character codes 32..126.
  var HELV = [
    278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,
    556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
    1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,
    667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
    333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,
    556,556,333,500,278,556,500,722,500,500,500,334,260,334,584
  ];

  // Unicode punctuation that exists in WinAnsiEncoding (above 0x7F).
  var WIN_MAP = {
    0x20AC: 0x80, 0x2026: 0x85, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93,
    0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97
  };

  function fail(list, key, vars) { list.push({ key: key, vars: vars || {} }); }

  function fnum(v, warn) {
    var x = Number(v);
    if (!isFinite(x)) { fail(warn, 'cad.pdf.badNumber', { value: String(v) }); x = 0; }
    return x.toFixed(4);
  }

  function pt(mm) { return mm * PT_PER_MM; }

  // '#rrggbb' or '#rgb' -> 'r g b' (0..1). null/undefined -> null. Bad value -> black.
  function colour(hex, warn) {
    if (hex === null || hex === undefined) return null;
    var s = String(hex).replace(/^#/, '');
    if (s.length === 3) s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    if (!/^[0-9a-fA-F]{6}$/.test(s)) { fail(warn, 'cad.pdf.badColour', { value: String(hex) }); return '0 0 0'; }
    var r = parseInt(s.substr(0, 2), 16) / 255;
    var g = parseInt(s.substr(2, 2), 16) / 255;
    var b = parseInt(s.substr(4, 2), 16) / 255;
    return r.toFixed(4) + ' ' + g.toFixed(4) + ' ' + b.toFixed(4);
  }

  // Replaces non-Latin characters; returns an array of byte codes.
  function latinCodes(text, warn) {
    var out = [];
    var bad = [];
    var s = String(text === undefined || text === null ? '' : text);
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 9 || c === 10 || c === 13) { out.push(32); continue; }
      if ((c >= 32 && c <= 126) || (c >= 160 && c <= 255)) { out.push(c); continue; }
      if (WIN_MAP[c] !== undefined) { out.push(WIN_MAP[c]); continue; }
      out.push(63);
      if (bad.indexOf(s.charAt(i)) < 0) bad.push(s.charAt(i));
    }
    if (bad.length) fail(warn, 'cad.pdf.nonLatin', { chars: bad.join(' ') });
    return out;
  }

  function escapeCodes(codes) {
    var s = '';
    for (var i = 0; i < codes.length; i++) {
      var c = codes[i];
      if (c === 40 || c === 41 || c === 92) s += '\\' + String.fromCharCode(c);
      else if (c >= 32 && c <= 126) s += String.fromCharCode(c);
      else s += '\\' + ('000' + c.toString(8)).slice(-3);
    }
    return s;
  }

  function textWidthPt(codes, sizeMm) {
    var w = 0;
    for (var i = 0; i < codes.length; i++) {
      var c = codes[i];
      w += (c >= 32 && c <= 126) ? HELV[c - 32] : 556;
    }
    return pt(sizeMm) * w / 1000;
  }

  function paint(fill, stroke) {
    if (fill && stroke) return 'B';
    if (fill) return 'f';
    if (stroke) return 'S';
    return 'n';
  }

  function circlePath(cx, cy, r, warn) {
    var k = r * KAPPA;
    return [
      'm ' + fnum(cx + r, warn) + ' ' + fnum(cy, warn),
      'c ' + fnum(cx + r, warn) + ' ' + fnum(cy + k, warn) + ' ' + fnum(cx + k, warn) + ' ' + fnum(cy + r, warn) + ' ' + fnum(cx, warn) + ' ' + fnum(cy + r, warn),
      'c ' + fnum(cx - k, warn) + ' ' + fnum(cy + r, warn) + ' ' + fnum(cx - r, warn) + ' ' + fnum(cy + k, warn) + ' ' + fnum(cx - r, warn) + ' ' + fnum(cy, warn),
      'c ' + fnum(cx - r, warn) + ' ' + fnum(cy - k, warn) + ' ' + fnum(cx - k, warn) + ' ' + fnum(cy - r, warn) + ' ' + fnum(cx, warn) + ' ' + fnum(cy - r, warn),
      'c ' + fnum(cx + k, warn) + ' ' + fnum(cy - r, warn) + ' ' + fnum(cx + r, warn) + ' ' + fnum(cy - k, warn) + ' ' + fnum(cx + r, warn) + ' ' + fnum(cy, warn),
      'h'
    ];
  }

  // One sheet item -> content-stream operators. H = sheet height in pt (for the y flip).
  function itemOps(it, H, warn) {
    var ops = ['q'];
    var stroke = it.stroke === undefined ? '#000000' : it.stroke;
    var strokeC = stroke === null ? null : colour(stroke, warn);
    var fillC = it.fill ? colour(it.fill, warn) : null;
    var Y = function (y) { return fnum(H - pt(Number(y)), warn); };
    var X = function (x) { return fnum(pt(Number(x)), warn); };

    if (strokeC) ops.push(strokeC + ' RG');
    if (fillC) ops.push(fillC + ' rg');
    var wmm = it.width === undefined ? 0.25 : Number(it.width);
    ops.push(fnum(pt(wmm), warn) + ' w');
    if (it.dash && it.dash.length === 2) {
      ops.push('[' + fnum(pt(it.dash[0]), warn) + ' ' + fnum(pt(it.dash[1]), warn) + '] 0 d');
    }

    var pts, i, path;
    var p = paint(!!fillC, !!strokeC);
    switch (it.type) {
      case 'line':
        ops.push('m ' + X(it.x1) + ' ' + Y(it.y1), 'l ' + X(it.x2) + ' ' + Y(it.y2), paint(false, !!strokeC));
        break;
      case 'polyline':
      case 'polygon':
        pts = it.pts || [];
        if (pts.length < 2) break;
        ops.push('m ' + X(pts[0][0]) + ' ' + Y(pts[0][1]));
        for (i = 1; i < pts.length; i++) ops.push('l ' + X(pts[i][0]) + ' ' + Y(pts[i][1]));
        if (it.type === 'polygon' || it.closed) ops.push('h');
        ops.push(p);
        break;
      case 'rect':
        ops.push('re ' + X(it.x) + ' ' + Y(Number(it.y) + Number(it.h)) + ' ' +
          fnum(pt(Number(it.w)), warn) + ' ' + fnum(pt(Number(it.h)), warn), p);
        break;
      case 'circle':
        path = circlePath(pt(Number(it.cx)), H - pt(Number(it.cy)), pt(Number(it.r)), warn);
        ops.push.apply(ops, path);
        ops.push(p);
        break;
      case 'text':
        var codes = latinCodes(it.text, warn);
        var size = pt(Number(it.size) || 3);
        var w = textWidthPt(codes, Number(it.size) || 3);
        var x0 = pt(Number(it.x));
        if (it.align === 'center') x0 -= w / 2;
        else if (it.align === 'right') x0 -= w;
        ops.push('BT /F1 ' + fnum(size, warn) + ' Tf ' + (fillC ? fillC + ' rg' : '0 g') + ' ' +
          fnum(x0, warn) + ' ' + Y(it.y) + ' Td (' + escapeCodes(codes) + ') Tj ET');
        break;
      default:
        fail(warn, 'cad.pdf.unknownItem', { type: String(it.type) });
    }
    ops.push('Q');
    return ops.join('\n');
  }

  function pad10(n) { var s = String(n); while (s.length < 10) s = '0' + s; return s; }

  function write(sheet) {
    var warn = [];
    var W = Number(sheet && sheet.width), H = Number(sheet && sheet.height);
    if (!(W > 0 && H > 0 && isFinite(W) && isFinite(H))) {
      fail(warn, 'cad.pdf.badSize', { width: String(sheet && sheet.width), height: String(sheet && sheet.height) });
      W = 297; H = 210;
    }
    var Wpt = pt(W), Hpt = pt(H);
    var items = (sheet && sheet.items) || [];
    var content = items.map(function (it) { return itemOps(it, Hpt, warn); }).join('\n');
    var title = escapeCodes(latinCodes((sheet && sheet.title) || 'Drawing', warn));

    var objs = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[2] = '<< /Type /Pages /Kids [3 0 R] /Count 1 >>';
    objs[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + fnum(Wpt, warn) + ' ' + fnum(Hpt, warn) +
      '] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> /ProcSet [/PDF /Text] >> >>';
    objs[4] = '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream';
    objs[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[6] = '<< /Title (' + title + ') /Producer (Utilities Engineering App) >>';

    var out = '%PDF-1.4\n%âãÏÓ\n';
    var offsets = [];
    var i;
    for (i = 1; i <= 6; i++) {
      offsets[i] = out.length;
      out += i + ' 0 obj\n' + objs[i] + '\nendobj\n';
    }
    var xref = out.length;
    out += 'xref\n0 7\n0000000000 65535 f \n';
    for (i = 1; i <= 6; i++) out += pad10(offsets[i]) + ' 00000 n \n';
    out += 'trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';

    var bytes = new Uint8Array(out.length);
    for (i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
    bytes.warnings = warn;
    return bytes;
  }

  UA.pdf.PT_PER_MM = PT_PER_MM;
  UA.pdf.write = write;
  UA.pdf.blob = function (bytes) {
    if (typeof Blob === 'undefined') return bytes;
    return new Blob([bytes], { type: 'application/pdf' });
  };
})();
