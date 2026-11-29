# pdf.js (vendored)

Mozilla pdf.js 3.2.146, files `build/pdf.min.js` and `build/pdf.worker.min.js` from the pdfjs-dist package
(https://github.com/mozilla/pdfjs-dist). Licence: Apache 2.0 (LICENSE in this folder). Unmodified.

Used by js/cad/pdfimport.js to open PDF drawings in the drawing section. Loaded only when a PDF is opened.
The worker file is loaded as a normal script, so pdf.js runs in the page ("fake worker"): this works from file://.
