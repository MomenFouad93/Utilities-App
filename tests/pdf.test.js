// Tests for js/pdf/pdfwriter.js (UA.pdf.write). Run: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const UA = require('./load-engine.js')(['js/core/ua.js', 'js/pdf/pdfwriter.js']);

const MM = 72 / 25.4;

function asText(bytes) { return Buffer.from(bytes).toString('latin1'); }

function contentStream(text) {
  const start = text.indexOf('stream\n') + 'stream\n'.length;
  const end = text.indexOf('\nendstream');
  return text.slice(start, end);
}

// Length of every segment: "x y m" starts a subpath, "x y l" draws to a point (operands first).
function segmentLengths(content) {
  const lens = [];
  let last = null;
  for (const ln of content.split('\n')) {
    const parts = ln.trim().split(/\s+/);
    if (parts.length !== 3) continue;
    const op = parts[2];
    if (op === 'm') last = [Number(parts[0]), Number(parts[1])];
    else if (op === 'l' && last) {
      const p = [Number(parts[0]), Number(parts[1])];
      lens.push(Math.hypot(p[0] - last[0], p[1] - last[1]));
      last = p;
    }
  }
  return lens;
}

function sheetWithLine(lenMm, paper) {
  return {
    width: paper ? paper.w : 420, height: paper ? paper.h : 297, title: 'test',
    items: [{ type: 'line', x1: 10, y1: 20, x2: 10 + lenMm, y2: 20, stroke: '#000000', width: 0.25 }]
  };
}

test('A3 landscape MediaBox is 1190.55 x 841.89 pt', () => {
  const bytes = UA.pdf.write(sheetWithLine(100));
  const text = asText(bytes);
  const m = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(text);
  assert.ok(m, 'MediaBox present');
  assert.ok(Math.abs(Number(m[1]) - 420 * MM) < 0.01, 'width ' + m[1]);
  assert.ok(Math.abs(Number(m[2]) - 297 * MM) < 0.01, 'height ' + m[2]);
});

test('100 mm line at 1:1 measures 283.46 pt in the content stream', () => {
  const text = asText(UA.pdf.write(sheetWithLine(100)));
  const lens = segmentLengths(contentStream(text));
  assert.strictEqual(lens.length, 1);
  assert.ok(Math.abs(lens[0] - 283.46) < 0.01, 'length ' + lens[0]);
});

test('100 mm line at 1:50 (2 mm on paper) measures 5.67 pt', () => {
  const text = asText(UA.pdf.write(sheetWithLine(2)));
  const lens = segmentLengths(contentStream(text));
  assert.ok(Math.abs(lens[0] - 5.67) < 0.01, 'length ' + lens[0]);
});

test('10000 mm wall at 1:50 is 200 mm on paper = 566.93 pt', () => {
  const text = asText(UA.pdf.write(sheetWithLine(200)));
  const lens = segmentLengths(contentStream(text));
  assert.ok(Math.abs(lens[0] - 566.93) < 0.01, 'length ' + lens[0]);
});

test('xref offsets point at the matching "N 0 obj" strings and entries are 20 bytes', () => {
  const text = asText(UA.pdf.write(sheetWithLine(100)));
  const sx = Number(/startxref\n(\d+)\n%%EOF/.exec(text)[1]);
  assert.strictEqual(text.substr(sx, 4), 'xref');
  const tableStart = text.indexOf('0000000000 65535 f', sx);
  for (let i = 1; i <= 6; i++) {
    const entry = text.substr(tableStart + 20 * i, 20);
    const off = Number(entry.slice(0, 10));
    assert.ok(/^\d{10} 00000 n \n$/.test(entry), 'entry ' + i + ' format: ' + JSON.stringify(entry));
    assert.strictEqual(text.substr(off, (i + ' 0 obj').length), i + ' 0 obj', 'object ' + i);
  }
});

test('stream /Length equals the exact content byte count', () => {
  const text = asText(UA.pdf.write(sheetWithLine(100)));
  const len = Number(/\/Length (\d+) >>/.exec(text)[1]);
  assert.strictEqual(contentStream(text).length, len);
});

test('text is escaped and non-Latin text is replaced with a warning', () => {
  const bytes = UA.pdf.write({
    width: 100, height: 50, title: 'T',
    items: [
      { type: 'text', x: 5, y: 10, text: 'a (b) \\ c', size: 3 },
      { type: 'text', x: 5, y: 20, text: 'مرحبا', size: 3 }
    ]
  });
  const content = contentStream(asText(bytes));
  assert.ok(content.indexOf('(a \\(b\\) \\\\ c)') >= 0, 'escaped text present');
  assert.ok(bytes.warnings.some(w => w.key === 'cad.pdf.nonLatin'), 'warning returned');
  assert.ok(content.indexOf('(?????)') >= 0, 'five Arabic letters replaced by five question marks');
});

test('circle is four Bezier arcs and polygon fill uses the B operator', () => {
  const bytes = UA.pdf.write({
    width: 50, height: 50, title: 'shapes',
    items: [
      { type: 'circle', cx: 25, cy: 25, r: 10, stroke: '#000000', fill: '#ffffff', width: 0.2 },
      { type: 'polygon', pts: [[1, 1], [9, 1], [9, 9]], stroke: '#123456', fill: '#abcdef', width: 0.2 }
    ]
  });
  const content = contentStream(asText(bytes));
  assert.strictEqual(content.split('\n').filter(l => l.trim().split(/\s+/).pop() === 'c').length, 4);
  assert.ok(/^B$/m.test(content));
  assert.strictEqual(bytes.warnings.length, 0);
});

test('dash pattern and colour operators are emitted', () => {
  const bytes = UA.pdf.write({
    width: 50, height: 50, title: 'dash',
    items: [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0, stroke: '#ff0000', width: 0.5, dash: [2, 1] }]
  });
  const content = contentStream(asText(bytes));
  assert.ok(/\[5\.6693 2\.8346\] 0 d/.test(content), 'dash present (2 mm, 1 mm in points)');
  assert.ok(/1\.0000 0\.0000 0\.0000 RG/.test(content), 'red stroke');
});

test('blob helper returns the bytes unchanged inside the VM (no Blob global)', () => {
  const bytes = UA.pdf.write(sheetWithLine(10));
  const out = UA.pdf.blob(bytes);
  assert.ok(out === bytes || (typeof Blob !== 'undefined' && out instanceof Blob));
});

test('qpdf --check accepts the file when qpdf is installed', (t) => {
  const probe = spawnSync('qpdf', ['--version']);
  if (probe.status !== 0) { t.skip('qpdf not installed'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfcheck-'));
  const file = path.join(dir, 'sheet.pdf');
  fs.writeFileSync(file, Buffer.from(UA.pdf.write(sheetWithLine(100))));
  const res = spawnSync('qpdf', ['--check', file], { encoding: 'utf8' });
  assert.strictEqual(res.status, 0, res.stdout + res.stderr);
});

test('rasteriser accepts the content stream when pdftoppm is installed (no Syntax Error)', (t) => {
  const probe = spawnSync('pdftoppm', ['-v']);
  if (probe.error) { t.skip('pdftoppm not installed'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfraster-'));
  const file = path.join(dir, 'sheet.pdf');
  const items = [
    { type: 'rect', x: 10, y: 10, w: 50, h: 30, stroke: '#000000', fill: '#eeeeee', width: 0.3 },
    { type: 'circle', cx: 80, cy: 40, r: 12, stroke: '#123456', fill: null, width: 0.3 },
    { type: 'polyline', pts: [[10, 60], [90, 60], [90, 80]], stroke: '#000000', width: 0.3, dash: [2, 1] },
    { type: 'polygon', pts: [[100, 10], [140, 10], [120, 40]], stroke: '#000000', fill: '#ffcc00', width: 0.2 },
    { type: 'text', x: 10, y: 95, text: 'Rect (test) \\ text', size: 4, align: 'left' }
  ];
  fs.writeFileSync(file, Buffer.from(UA.pdf.write({ width: 150, height: 100, title: 't', items })));
  const res = spawnSync('pdftoppm', ['-r', '20', '-png', file, path.join(dir, 'out')], { encoding: 'utf8' });
  assert.strictEqual(res.status, 0, res.stderr);
  assert.ok(!/Syntax Error/.test(res.stderr), res.stderr);
});
