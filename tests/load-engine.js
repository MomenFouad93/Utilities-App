// Loads the browser-style engine files into a Node VM context and returns window.UA.
// Usage in tests:  const UA = require('./load-engine.js')();
// Files that do not exist yet are skipped, so partial builds can still be tested.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

// Pure engine + helpers only. DOM-bound files (modules, editor) are never loaded here.
const DEFAULT_FILES = [
  'js/core/ua.js',
  'js/core/strings.js',
  'js/calc/psychro.js',
  'js/calc/loads.js',
  'js/calc/electrical.js',
  'js/calc/bms.js',
  'js/calc/refrig.js',
  'js/calc/takeoff.js',
  'js/pdf/pdfwriter.js',
  'js/cad/symbols.js',
  'js/cad/editor.js',
  'js/cad/draft.js',
  'js/cad/dxf.js',
  'js/cad/report.js',
  'js/cad/commands.js',
  'js/cad/pdfimport.js',
];

module.exports = function loadEngine(files) {
  const win = {};
  const ctx = vm.createContext({ window: win, console, Math, Date, JSON, Number, Array, Object, String });
  win.window = win;
  ctx.globalThis = ctx;
  for (const rel of files || DEFAULT_FILES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    vm.runInContext(fs.readFileSync(full, 'utf8'), ctx, { filename: rel });
  }
  return win.UA;
};
