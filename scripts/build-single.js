#!/usr/bin/env node
// Builds dist/utilities-app.html: one self-contained file with every CSS and JS file inlined,
// in the same order as index.html. Works from file:// (no fetch, no external URLs).
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const indexPath = path.join(root, 'index.html');
const outDir = path.join(root, 'dist');
const outPath = path.join(outDir, 'utilities-app.html');

let html = fs.readFileSync(indexPath, 'utf8');

// Inline stylesheets.
html = html.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/g, (m, href) => {
  const css = fs.readFileSync(path.join(root, href), 'utf8');
  return '<style>\n/* ' + href + ' */\n' + css.replace(/<\/style/gi, '<\\/style') + '\n</style>';
});

// Inline scripts. The </script sequence is escaped so a string in the code cannot end the tag.
let count = 0;
html = html.replace(/<script\s+src="([^"]+)"\s*><\/script>/g, (m, src) => {
  const js = fs.readFileSync(path.join(root, src), 'utf8');
  count++;
  return '<script>\n/* ' + src + ' */\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>';
});

// Vendored libraries loaded on demand (pdf.js): inlined as text, started from a blob URL when needed.
html = html.replace(/<script\s+type="text\/plain"\s+data-vendor="([^"]+)"\s+data-src="([^"]+)"\s*><\/script>/g, (m, name, src) => {
  const js = fs.readFileSync(path.join(root, src), 'utf8');
  return '<script type="text/plain" data-vendor="' + name + '" data-src="' + src + '">' +
    js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--') + '</script>';
});

// Any remaining external reference is a failure. The single file must not depend on the network.
const external = html.match(/(?:src|href)="(https?:|\/\/)[^"]*"/g);
if (external) {
  console.error('External references found, the single file would not be offline:\n' + external.join('\n'));
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log('Wrote ' + path.relative(root, outPath) + ' (' + count + ' scripts inlined, ' + html.length + ' bytes)');
