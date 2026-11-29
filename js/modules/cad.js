/* Utilities App - drawing and layout section (DOM only).
 * Logic lives in js/cad/editor.js (UA.cad.model) and js/cad/symbols.js. Contract: docs/CONTRACT.md.
 * State is per mount; the drawing is persisted in UA.storage under 'cad.doc'.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var M = UA.cad.model;
  var SYM = UA.cad.symbols;
  var NS = 'http://www.w3.org/2000/svg';
  var STORE = 'cad.doc';
  var FONT = 'Noto Sans Arabic, Segoe UI, Tahoma, Arial, sans-serif';
  var DEFAULT_VIEW = { x: -1000, y: -1000, w: 14000, h: 10000 };
  var DRAW_TOOLS = ['line', 'wall', 'room', 'dim'];
  var TOOLS = [
    ['select', 'cad.tool.select'], ['move', 'cad.tool.move'], ['pan', 'cad.tool.pan'],
    ['line', 'cad.tool.line'], ['wall', 'cad.tool.wall'], ['room', 'cad.tool.room'],
    ['door', 'cad.tool.door'], ['window', 'cad.tool.window'], ['dim', 'cad.tool.dim'],
    ['text', 'cad.tool.text'], ['delete', 'cad.tool.delete']
  ];
  var HINT = {
    select: 'cad.hint.select', move: 'cad.hint.move', pan: 'cad.hint.pan', line: 'cad.hint.line',
    wall: 'cad.hint.wall', room: 'cad.hint.room', door: 'cad.hint.door', window: 'cad.hint.window',
    dim: 'cad.hint.dim', text: 'cad.hint.text', delete: 'cad.hint.delete', sym: 'cad.hint.place'
  };

  /* ---------- strings ---------- */
  UA.addStrings('ar', {
    'cad.title': 'الرسم والمخطط',
    'cad.intro': 'ارسم مخططاً بالمليمتر، أضف المعدات والمناظر الطبيعية، ثم صدّر لوحة بمقياس رسم ثابت.',
    'cad.toolbar': 'أدوات الرسم',
    'cad.tool.select': 'تحديد',
    'cad.tool.move': 'نقل',
    'cad.tool.pan': 'تحريك',
    'cad.tool.line': 'خط',
    'cad.tool.wall': 'جدار',
    'cad.tool.room': 'غرفة',
    'cad.tool.door': 'باب',
    'cad.tool.window': 'نافذة',
    'cad.tool.dim': 'بُعد',
    'cad.tool.text': 'نص',
    'cad.tool.delete': 'حذف',
    'cad.undo': 'تراجع',
    'cad.redo': 'إعادة',
    'cad.nothingUndo': 'لا يوجد ما يُتراجع عنه',
    'cad.nothingRedo': 'لا يوجد ما يُعاد',
    'cad.zoomIn': 'تكبير',
    'cad.zoomOut': 'تصغير',
    'cad.fit': 'ملاءمة الرسم',
    'cad.rotate': 'تدوير 90°',
    'cad.deleteSelected': 'حذف المحدد',
    'cad.nothingSelected': 'لم يتم تحديد عنصر',
    'cad.palette.equipment': 'معدات',
    'cad.palette.landscape': 'مناظر طبيعية',
    'cad.footprintNote': 'أبعاد تقريبية، استبدلها بأبعاد المورد (indicative footprint, replace with vendor dimensions)',
    'cad.armed': 'اضغط المكان لوضع: {name}',
    'cad.dropOutside': 'أفلت الرمز فوق منطقة الرسم',
    'cad.hint.select': 'اضغط عنصراً لتحديده، واسحبه لنقله. اسحب مكاناً فارغاً لتحريك العرض.',
    'cad.hint.move': 'اضغط عنصراً ثم اضغط الوجهة، أو اسحبه مباشرة.',
    'cad.hint.moveBase': 'اضغط الوجهة للعنصر المحدد',
    'cad.hint.pan': 'اسحب لتحريك العرض.',
    'cad.hint.line': 'اضغط نقطة البداية ثم النهاية، أو اسحب.',
    'cad.hint.wall': 'اضغط البداية ثم النهاية. سماكة الجدار {t} mm.',
    'cad.hint.room': 'اضغط الركن الأول ثم الركن المقابل.',
    'cad.hint.door': 'اضغط موضع الباب على الجدار.',
    'cad.hint.window': 'اضغط موضع النافذة على الجدار.',
    'cad.hint.dim': 'اضغط بداية البعد ثم نهايته. يظهر الطول بالمليمتر والمتر.',
    'cad.hint.text': 'اضغط المكان لإضافة النص.',
    'cad.hint.delete': 'اضغط عنصراً لحذفه.',
    'cad.hint.place': 'اضغط المكان لوضع الرمز.',
    'cad.cursor': 'x {x} mm, y {y} mm',
    'cad.set.title': 'إعدادات الرسم',
    'cad.set.grid': 'الشبكة',
    'cad.set.wallT': 'سماكة الجدار',
    'cad.set.doorW': 'عرض الباب',
    'cad.set.winW': 'عرض النافذة',
    'cad.set.text': 'نص الملاحظة',
    'cad.set.textH': 'ارتفاع النص على الورقة',
    'cad.layers': 'الطبقات',
    'cad.layer.walls': 'الجدران',
    'cad.layer.equipment': 'المعدات',
    'cad.layer.services': 'الخدمات',
    'cad.layer.dimensions': 'الأبعاد',
    'cad.layer.text': 'النصوص',
    'cad.layer.landscape': 'المناظر الطبيعية',
    'cad.layer.visible': 'ظاهر',
    'cad.layer.locked': 'مقفل',
    'cad.selection': 'المحدد',
    'cad.sel.none': 'لا يوجد تحديد',
    'cad.sel.count': '{n} عنصر محدد',
    'cad.type.wall': 'جدار',
    'cad.type.line': 'خط خدمات',
    'cad.type.rect': 'غرفة',
    'cad.type.dim': 'بُعد',
    'cad.type.text': 'نص',
    'cad.type.sym': 'رمز',
    'cad.sheet': 'اللوحة',
    'cad.paper': 'مقاس الورقة',
    'cad.orientation': 'الاتجاه',
    'cad.landscape': 'أفقي',
    'cad.portrait': 'رأسي',
    'cad.custom': 'مخصص',
    'cad.customW': 'عرض مخصص',
    'cad.customH': 'ارتفاع مخصص',
    'cad.scale': 'مقياس الرسم 1:n',
    'cad.scaleLine': 'طول {model} mm في الواقع = {paper} mm على الورقة عند المقياس 1:{n}',
    'cad.titleBlock': 'بيانات اللوحة',
    'cad.tb.project': 'المشروع',
    'cad.tb.drawnBy': 'رسم بواسطة',
    'cad.tb.date': 'التاريخ',
    'cad.tb.sheetNo': 'رقم اللوحة',
    'cad.tb.revision': 'المراجعة',
    'cad.file': 'ملف وتصدير',
    'cad.exportSvg': 'تصدير SVG',
    'cad.exportPdf': 'تصدير PDF بالمقياس',
    'cad.saveJson': 'حفظ المشروع (JSON)',
    'cad.openJson': 'فتح مشروع (JSON)',
    'cad.newDrawing': 'رسم جديد',
    'cad.example': 'مثال جاهز',
    'cad.loadExample': 'حمّل المثال',
    'cad.noExample': 'لا توجد أمثلة',
    'cad.loaded': 'تم فتح المشروع',
    'cad.exported': 'تم تصدير {name}',
    'cad.invalidScale': 'أدخل مقياساً صحيحاً أكبر من صفر',
    'cad.invalidSize': 'أدخل قيمة موجبة بالمليمتر',
    'cad.preview': 'معاينة اللوحة',
    'cad.pdfNote': 'ملف PDF بخطوط لاتينية فقط، وبيانات اللوحة بالإنجليزية. استخدم SVG للنص العربي.',
    'cad.printNote': 'عند طباعة PDF اختر نسبة 100 % (بدون Fit to page)، وإلا يفقد الرسم مقياسه.',
    'cad.warn.contentExceeds': 'الرسم أكبر من منطقة الرسم عند 1:{scale}. استخدم ورقة أكبر أو مقياساً أصغر.',
    'cad.warn.scaleBarWide': 'شريط المقياس أعرض من منطقة الرسم.',
    'cad.pdf.nonLatin': 'تعذر كتابة بعض الحروف في PDF ({chars})، وأُبدلت بعلامات استفهام.',
    'cad.pdf.badNumber': 'قيمة رقمية غير صالحة في PDF ({value})',
    'cad.pdf.badColour': 'لون غير صالح في PDF ({value})',
    'cad.pdf.badSize': 'مقاس ورقة غير صالح للـ PDF ({width} x {height})',
    'cad.pdf.unknownItem': 'عنصر رسم غير معروف في PDF ({type})',
    'cad.err.badJson': 'الملف ليس مشروع رسم صالحاً (JSON).',
    'cad.err.badVersion': 'إصدار الملف غير مدعوم: {version}',
    'cad.err.badEntity': 'عنصر غير صالح في الملف ({type}).',
    'cad.err.badLayer': 'طبقة غير معروفة: {layer}',
    'cad.err.unknownSymbol': 'رمز غير معروف في الملف: {sym}',
    'cad.lbl.project': 'المشروع',
    'cad.lbl.drawnBy': 'رسم بواسطة',
    'cad.lbl.date': 'التاريخ',
    'cad.lbl.sheetNo': 'رقم اللوحة',
    'cad.lbl.revision': 'المراجعة',
    'cad.lbl.scale': 'المقياس',
    'cad.lbl.paper': 'الورقة',
    'cad.lbl.paperName': 'الورقة',
    'cad.lbl.scaleCheck': 'فحص المقياس: الخط 100 mm على الورقة = {model} mm في الواقع عند 1:{ratio}',
    'cad.lbl.scaleBar': 'م',
    'cad.dimText': 'البعد'
  });
  UA.addStrings('en', {
    'cad.title': 'Drawing and layout',
    'cad.intro': 'Draw a plan in millimetres, place equipment and landscape, then export a sheet at a fixed scale.',
    'cad.toolbar': 'Drawing tools',
    'cad.tool.select': 'Select',
    'cad.tool.move': 'Move',
    'cad.tool.pan': 'Pan',
    'cad.tool.line': 'Line',
    'cad.tool.wall': 'Wall',
    'cad.tool.room': 'Room',
    'cad.tool.door': 'Door',
    'cad.tool.window': 'Window',
    'cad.tool.dim': 'Dimension',
    'cad.tool.text': 'Text',
    'cad.tool.delete': 'Delete',
    'cad.undo': 'Undo',
    'cad.redo': 'Redo',
    'cad.nothingUndo': 'Nothing to undo',
    'cad.nothingRedo': 'Nothing to redo',
    'cad.zoomIn': 'Zoom in',
    'cad.zoomOut': 'Zoom out',
    'cad.fit': 'Fit drawing',
    'cad.rotate': 'Rotate 90°',
    'cad.deleteSelected': 'Delete selected',
    'cad.nothingSelected': 'Nothing selected',
    'cad.palette.equipment': 'Equipment',
    'cad.palette.landscape': 'Landscape',
    'cad.footprintNote': 'indicative footprint, replace with vendor dimensions',
    'cad.armed': 'Tap the place for: {name}',
    'cad.dropOutside': 'Drop the symbol over the drawing area',
    'cad.hint.select': 'Tap an item to select it, drag to move it. Drag empty space to pan.',
    'cad.hint.move': 'Tap an item, then tap the destination, or drag it.',
    'cad.hint.moveBase': 'Tap the destination for the selected item',
    'cad.hint.pan': 'Drag to pan.',
    'cad.hint.line': 'Tap the start, then the end, or drag.',
    'cad.hint.wall': 'Tap the start, then the end. Wall thickness {t} mm.',
    'cad.hint.room': 'Tap the first corner, then the opposite corner.',
    'cad.hint.door': 'Tap a wall to place the door.',
    'cad.hint.window': 'Tap a wall to place the window.',
    'cad.hint.dim': 'Tap the start and end. The length shows in mm and m.',
    'cad.hint.text': 'Tap a place to add the text.',
    'cad.hint.delete': 'Tap an item to delete it.',
    'cad.hint.place': 'Tap a place to put the symbol.',
    'cad.cursor': 'x {x} mm, y {y} mm',
    'cad.set.title': 'Drawing settings',
    'cad.set.grid': 'Grid',
    'cad.set.wallT': 'Wall thickness',
    'cad.set.doorW': 'Door width',
    'cad.set.winW': 'Window width',
    'cad.set.text': 'Note text',
    'cad.set.textH': 'Text height on paper',
    'cad.layers': 'Layers',
    'cad.layer.walls': 'Walls',
    'cad.layer.equipment': 'Equipment',
    'cad.layer.services': 'Services',
    'cad.layer.dimensions': 'Dimensions',
    'cad.layer.text': 'Text',
    'cad.layer.landscape': 'Landscape',
    'cad.layer.visible': 'Visible',
    'cad.layer.locked': 'Locked',
    'cad.selection': 'Selection',
    'cad.sel.none': 'Nothing selected',
    'cad.sel.count': '{n} item(s) selected',
    'cad.type.wall': 'Wall',
    'cad.type.line': 'Service line',
    'cad.type.rect': 'Room',
    'cad.type.dim': 'Dimension',
    'cad.type.text': 'Text',
    'cad.type.sym': 'Symbol',
    'cad.sheet': 'Sheet',
    'cad.paper': 'Paper size',
    'cad.orientation': 'Orientation',
    'cad.landscape': 'Landscape',
    'cad.portrait': 'Portrait',
    'cad.custom': 'Custom',
    'cad.customW': 'Custom width',
    'cad.customH': 'Custom height',
    'cad.scale': 'Scale 1:n',
    'cad.scaleLine': '{model} mm real = {paper} mm on paper at 1:{n}',
    'cad.titleBlock': 'Title block',
    'cad.tb.project': 'Project',
    'cad.tb.drawnBy': 'Drawn by',
    'cad.tb.date': 'Date',
    'cad.tb.sheetNo': 'Sheet number',
    'cad.tb.revision': 'Revision',
    'cad.file': 'File and export',
    'cad.exportSvg': 'Export SVG',
    'cad.exportPdf': 'Export PDF at scale',
    'cad.saveJson': 'Save project (JSON)',
    'cad.openJson': 'Open project (JSON)',
    'cad.newDrawing': 'New drawing',
    'cad.example': 'Ready example',
    'cad.loadExample': 'Load example',
    'cad.noExample': 'No examples',
    'cad.loaded': 'Project opened',
    'cad.exported': 'Exported {name}',
    'cad.invalidScale': 'Enter a whole scale number greater than zero',
    'cad.invalidSize': 'Enter a positive value in mm',
    'cad.preview': 'Sheet preview',
    'cad.pdfNote': 'The PDF uses Latin text only, and its title block is in English. Use SVG for Arabic text.',
    'cad.printNote': 'When printing the PDF, choose 100 % scale (no fit-to-page), or the drawing loses its scale.',
    'cad.warn.contentExceeds': 'The drawing is larger than the drawing area at 1:{scale}. Use a larger sheet or a smaller scale.',
    'cad.warn.scaleBarWide': 'The scale bar is wider than the drawing area.',
    'cad.pdf.nonLatin': 'Some characters cannot be written in PDF ({chars}) and were replaced with question marks.',
    'cad.pdf.badNumber': 'Invalid number in PDF ({value})',
    'cad.pdf.badColour': 'Invalid colour in PDF ({value})',
    'cad.pdf.badSize': 'Invalid sheet size for PDF ({width} x {height})',
    'cad.pdf.unknownItem': 'Unknown drawing item in PDF ({type})',
    'cad.err.badJson': 'The file is not a valid drawing project (JSON).',
    'cad.err.badVersion': 'Unsupported file version: {version}',
    'cad.err.badEntity': 'Invalid item in the file ({type}).',
    'cad.err.badLayer': 'Unknown layer: {layer}',
    'cad.err.unknownSymbol': 'Unknown symbol in the file: {sym}',
    'cad.lbl.project': 'Project',
    'cad.lbl.drawnBy': 'Drawn by',
    'cad.lbl.date': 'Date',
    'cad.lbl.sheetNo': 'Sheet',
    'cad.lbl.revision': 'Revision',
    'cad.lbl.scale': 'Scale',
    'cad.lbl.paper': 'Paper',
    'cad.lbl.paperName': 'Paper',
    'cad.lbl.scaleCheck': 'Scale check: 100 mm on paper = {model} mm model at 1:{ratio}',
    'cad.lbl.scaleBar': 'm',
    'cad.dimText': 'Dimension'
  });

  /* ---------- helpers ---------- */
  function svgNode(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
    return n;
  }
  function nameOf(entry) { return UA.lang === 'en' ? entry.name.en : entry.name.ar; }
  function segLen(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
  function loadDoc() {
    var raw = UA.storage.get(STORE, null);
    if (!raw) return M.createDoc();
    var r = M.deserialize(JSON.stringify(raw));
    return r.ok ? r.doc : M.createDoc();
  }
  // Runs fn with UA.lang forced (used for the PDF labels, which are Latin).
  function withLang(lang, fn) {
    var prev = UA.lang;
    UA.lang = lang;
    try { return fn(); } finally { UA.lang = prev; }
  }
  function labelsFor(lang) {
    return withLang(lang, function () {
      return {
        project: UA.t('cad.lbl.project'), drawnBy: UA.t('cad.lbl.drawnBy'), date: UA.t('cad.lbl.date'),
        sheetNo: UA.t('cad.lbl.sheetNo'), revision: UA.t('cad.lbl.revision'), scale: UA.t('cad.lbl.scale'),
        paper: UA.t('cad.lbl.paper'), paperName: UA.t('cad.lbl.paperName'),
        scaleCheck: UA.t('cad.lbl.scaleCheck'), scaleBar: UA.t('cad.lbl.scaleBar')
      };
    });
  }
  function fileBase(doc) {
    return 'drawing-' + doc.sheet.paper.toLowerCase() + '-1-' + doc.sheet.scale;
  }
  function msgs(list) { return list.map(function (w) { return UA.t(w.key, w.vars); }); }

  // numeric field that commits on change (not on each keystroke)
  function numField(label, unit, value, onValid) {
    var input = UA.h('input', { type: 'text', inputmode: 'decimal', class: 'input', value: String(value) });
    input.addEventListener('change', function () {
      var v = UA.num(input.value);
      if (!isFinite(v) || v <= 0) { UA.toast(UA.t('cad.invalidSize')); input.value = String(value); return; }
      onValid(v);
    });
    return UA.h('label', { class: 'field' },
      UA.h('span', { class: 'field-label' }, label),
      UA.h('span', { class: 'field-row' }, input, UA.h('span', { class: 'unit' }, unit)));
  }

  function textField(label, value, onValid) {
    var input = UA.h('input', { type: 'text', class: 'input', value: String(value || '') });
    input.addEventListener('change', function () { onValid(input.value); });
    return { node: UA.h('label', { class: 'field' }, UA.h('span', { class: 'field-label' }, label), input), input: input };
  }

  /* ---------- module ---------- */
  UA.registerModule({
    id: 'cad',
    titleKey: 'cad.title',
    order: 10,
    mount: function (root) { mountCad(root); }
  });

  function mountCad(root) {
    var uid = 'cad' + Math.random().toString(36).slice(2, 8);
    var st = {
      hist: M.createHistory(loadDoc()),
      tool: 'select',
      sym: null,
      sel: [],
      pending: null,       // first point of a two-tap drawing tool
      moveBase: null,      // base point of a two-tap move
      drag: null,          // {mode:'pan'|'item', ...}
      downAt: null,        // {cx, cy, moved}
      preview: null,       // document preview during a drag
      cursor: null,        // last snapped model point
      ghost: null,         // symbol being dragged from the palette
      view: { x: DEFAULT_VIEW.x, y: DEFAULT_VIEW.y, w: DEFAULT_VIEW.w, h: DEFAULT_VIEW.h },
      justDragged: false,
      set: { t: 200, doorW: 900, winW: 1200, text: 'Text', textH: 3 },
      refresh: [],
      svg: null, toolBtns: {}, undoBtn: null, redoBtn: null, selBox: null, sheetBox: null,
      warnBox: null, statusCursor: null, statusHint: null, scaleLine: null, fileInput: null,
      paperSel: null, orientSel: null, customRow: null, customW: null, customH: null, scaleInput: null,
      layerChecks: {}, exSel: null
    };

    function present() { return st.hist.present; }
    function currentDoc() { return st.preview || present(); }
    function persist() { UA.storage.set(STORE, present()); }

    // every document change goes through here, so undo covers all of them
    function apply(next) {
      if (!next || next === present()) return false;
      st.hist = M.commit(st.hist, next);
      st.sel = st.sel.filter(function (id) { return !!M.findEntity(present(), id); });
      persist();
      renderAll();
      return true;
    }
    function addEnt(ent) {
      var r = M.addEntity(present(), ent);
      if (r.errors && r.errors.length) { UA.toast(UA.t(r.errors[0].key, r.errors[0].vars)); return; }
      st.sel = [r.id];
      apply(r.doc);
    }
    function placeSym(id, p) {
      addEnt({ type: 'sym', sym: id, x: p.x, y: p.y, rot: 0, props: {} });
    }
    function placeAsset(tool, p) {
      if (tool === 'door') addEnt({ type: 'sym', sym: 'door', x: p.x, y: p.y, rot: 0, props: { width: st.set.doorW, t: st.set.t } });
      else addEnt({ type: 'sym', sym: 'window', x: p.x, y: p.y, rot: 0, props: { width: st.set.winW, t: st.set.t } });
    }
    function completeDraw(tool, a, b) {
      if (tool === 'room') {
        var w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
        if (w && h) addEnt({ type: 'rect', x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: w, h: h });
        return;
      }
      if (a.x === b.x && a.y === b.y) return;
      var base = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
      if (tool === 'line') addEnt(Object.assign({ type: 'line' }, base));
      else if (tool === 'wall') addEnt(Object.assign({ type: 'wall', t: st.set.t }, base));
      else if (tool === 'dim') addEnt(Object.assign({ type: 'dim' }, base));
    }

    /* ---------- view and coordinates ---------- */
    function svgRect() { return st.svg.getBoundingClientRect(); }
    function toModel(cx, cy) {
      var r = svgRect();
      if (!r.width || !r.height) return null;
      var v = st.view;
      var s = Math.min(r.width / v.w, r.height / v.h);
      var ox = r.left + (r.width - v.w * s) / 2, oy = r.top + (r.height - v.h * s) / 2;
      return { x: v.x + (cx - ox) / s, y: v.y + (cy - oy) / s, s: s };
    }
    function toModelInside(cx, cy) {
      var r = svgRect();
      if (!r.width || cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
      return toModel(cx, cy);
    }
    function pxToMm() {
      var r = svgRect();
      return r.width ? st.view.w / r.width : st.view.w / 800;
    }
    function svgAspect() {
      var r = svgRect();
      return r.width && r.height ? r.width / r.height : 1.6;
    }
    function zoomAt(p, f) {
      var v = st.view;
      var nw = v.w * f, nh = v.h * f;
      if (nw < 200 || nw > 400000) return;
      v.x = p.x - (p.x - v.x) * f;
      v.y = p.y - (p.y - v.y) * f;
      v.w = nw; v.h = nh;
      renderCanvas();
    }
    function fitView() {
      var b = M.docBounds(present());
      var asp = svgAspect();
      var v = st.view;
      if (!b) {
        v.x = DEFAULT_VIEW.x; v.y = DEFAULT_VIEW.y; v.w = DEFAULT_VIEW.w; v.h = DEFAULT_VIEW.w / asp;
      } else {
        var w = Math.max(b.maxX - b.minX, 2000) * 1.15, h = Math.max(b.maxY - b.minY, 2000) * 1.15;
        if (w / h > asp) h = w / asp; else w = h * asp;
        v.w = w; v.h = h;
        v.x = (b.minX + b.maxX) / 2 - w / 2;
        v.y = (b.minY + b.maxY) / 2 - h / 2;
      }
      renderCanvas();
    }

    /* ---------- canvas rendering ---------- */
    function primEl(p, col, n) {
      var fill = p.fill === 'LAYER' ? col : (p.fill || 'none');
      var stroke = (p.stroke === undefined || p.stroke === 'LAYER') ? col : (p.stroke === null ? 'none' : p.stroke);
      var attrs = { fill: fill, stroke: stroke };
      if (p.mw) attrs['stroke-width'] = p.mw;
      else { attrs['stroke-width'] = 1.1; attrs['vector-effect'] = 'non-scaling-stroke'; }
      if (p.dash) attrs['stroke-dasharray'] = '5 3';
      var node;
      if (p.k === 'poly') {
        node = svgNode(p.closed ? 'polygon' : 'polyline', { points: p.pts.map(function (q) { return q[0] + ',' + q[1]; }).join(' ') });
        Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
        if (p.dash) node.setAttribute('vector-effect', 'non-scaling-stroke');
      } else if (p.k === 'circle') {
        node = svgNode('circle', { cx: p.cx, cy: p.cy, r: p.r });
        Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
      } else {
        node = svgNode('text', {
          x: p.x, y: p.y, 'font-size': (p.h || 3) * n, 'font-family': FONT,
          'text-anchor': p.align === 'center' ? 'middle' : (p.align === 'right' ? 'end' : 'start'),
          fill: stroke === 'none' ? col : stroke
        });
        node.textContent = p.text;
      }
      return node;
    }

    // what would be placed at the cursor (ghost), or the rubber band of a two-tap tool
    function ghostEntity() {
      var p = st.cursor;
      if (!p) return null;
      if (st.ghost) return { type: 'sym', sym: st.ghost.sym, x: st.ghost.x, y: st.ghost.y, rot: 0, props: {}, layer: 'equipment' };
      if (st.tool === 'sym' && st.sym) return { type: 'sym', sym: st.sym, x: p.x, y: p.y, rot: 0, props: {}, layer: 'equipment' };
      if (st.tool === 'door') return { type: 'sym', sym: 'door', x: p.x, y: p.y, rot: 0, props: { width: st.set.doorW, t: st.set.t }, layer: 'walls' };
      if (st.tool === 'window') return { type: 'sym', sym: 'window', x: p.x, y: p.y, rot: 0, props: { width: st.set.winW, t: st.set.t }, layer: 'walls' };
      return null;
    }
    function rubberEntity() {
      if (!st.pending || !st.cursor || DRAW_TOOLS.indexOf(st.tool) < 0) return null;
      var a = st.pending, b = st.cursor;
      if (st.tool === 'room') return { type: 'rect', x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y), layer: 'walls' };
      var base = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
      if (st.tool === 'line') return Object.assign({ type: 'line', layer: 'services' }, base);
      if (st.tool === 'wall') return Object.assign({ type: 'wall', t: st.set.t, layer: 'walls' }, base);
      return Object.assign({ type: 'dim', layer: 'dimensions' }, base);
    }

    function renderCanvas() {
      var svg = st.svg;
      if (!svg) return;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var v = st.view;
      svg.setAttribute('viewBox', v.x + ' ' + v.y + ' ' + v.w + ' ' + v.h);
      var doc = currentDoc();
      var n = doc.sheet.scale || 50;
      var g = doc.grid || 100;
      var gridId = uid + '-grid';
      var defs = svgNode('defs');
      var pat = svgNode('pattern', { id: gridId, width: g, height: g, patternUnits: 'userSpaceOnUse' });
      pat.appendChild(svgNode('path', { d: 'M ' + g + ' 0 L 0 0 0 ' + g, fill: 'none', stroke: '#d9dde3', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
      defs.appendChild(pat);
      svg.appendChild(defs);
      if (v.w / g <= 400) svg.appendChild(svgNode('rect', { x: v.x, y: v.y, width: v.w, height: v.h, fill: 'url(#' + gridId + ')' }));
      else svg.appendChild(svgNode('rect', { x: v.x, y: v.y, width: v.w, height: v.h, fill: '#ffffff' }));

      M.drawOrder(doc).forEach(function (e) {
        var lay = doc.layers[e.layer];
        if (lay && !lay.visible) return;
        var col = M.colourOf(e.layer);
        M.primitives(doc, e).forEach(function (p) { svg.appendChild(primEl(p, col, n)); });
      });

      var pad = pxToMm() * 6;
      st.sel.forEach(function (id) {
        var e = M.findEntity(doc, id);
        var b = e ? M.entityBounds(doc, e) : null;
        if (!b) return;
        svg.appendChild(svgNode('rect', {
          x: b.minX - pad, y: b.minY - pad, width: b.maxX - b.minX + 2 * pad, height: b.maxY - b.minY + 2 * pad,
          fill: 'none', stroke: '#0b6e69', 'stroke-width': 1.2, 'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke'
        }));
      });

      var ghost = ghostEntity();
      if (ghost) {
        ghost.layer = ghost.layer || 'equipment';
        M.primitives(doc, ghost).forEach(function (p) {
          var node = primEl(p, M.colourOf(ghost.layer), n);
          node.setAttribute('opacity', '0.5');
          svg.appendChild(node);
        });
      }
      var rb = rubberEntity();
      if (rb) {
        M.primitives(doc, rb).forEach(function (p) {
          var node = primEl(p, M.colourOf(rb.layer), n);
          node.setAttribute('opacity', '0.6');
          svg.appendChild(node);
        });
      }
      if (st.tool === 'move' && st.moveBase && st.cursor) {
        svg.appendChild(svgNode('line', {
          x1: st.moveBase.x, y1: st.moveBase.y, x2: st.cursor.x, y2: st.cursor.y,
          stroke: '#0b6e69', 'stroke-width': 1.2, 'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke'
        }));
      }
    }

    /* ---------- side panels and sheet preview ---------- */
    function renderSelection() {
      var box = st.selBox;
      box.innerHTML = '';
      var doc = present();
      var ents = st.sel.map(function (id) { return M.findEntity(doc, id); }).filter(Boolean);
      if (!ents.length) { box.appendChild(UA.h('p', { class: 'note' }, UA.t('cad.sel.none'))); return; }
      box.appendChild(UA.h('p', { class: 'note' }, UA.t('cad.sel.count', { n: ents.length })));
      var actions = UA.h('div', { class: 'row' },
        UA.button(UA.t('cad.deleteSelected'), doDeleteSel, 'danger'),
        ents.length === 1 && ents[0].type === 'sym' ? UA.button(UA.t('cad.rotate'), doRotate) : null);
      if (ents.length !== 1) { box.appendChild(actions); return; }
      var e = ents[0];
      box.appendChild(UA.h('p', { class: 'mono' }, UA.t('cad.type.' + e.type)));
      if (e.type === 'wall') {
        box.appendChild(numField(UA.t('cad.set.wallT'), 'mm', e.t === undefined ? 200 : e.t, function (v) {
          apply(M.updateEntity(present(), e.id, { t: v }));
        }));
      } else if (e.type === 'text') {
        box.appendChild(textField(UA.t('cad.set.text'), e.text, function (v) {
          apply(M.updateEntity(present(), e.id, { text: v || 'Text' }));
        }).node);
        box.appendChild(numField(UA.t('cad.set.textH'), 'mm', e.h || 3, function (v) {
          apply(M.updateEntity(present(), e.id, { h: v }));
        }));
      } else if (e.type === 'sym') {
        var def = SYM.get(e.sym);
        if (def) {
          box.appendChild(UA.h('p', { class: 'note' }, nameOf(def)));
          def.params.forEach(function (p) {
            var cur = e.props && e.props[p.key] !== undefined ? e.props[p.key] : def.defaults[p.key];
            box.appendChild(numField(UA.lang === 'en' ? p.en : p.ar, 'mm', cur, function (v) {
              var props = {};
              Object.keys(e.props || {}).forEach(function (k) { props[k] = e.props[k]; });
              props[p.key] = v;
              apply(M.updateEntity(present(), e.id, { props: props }));
            }));
          });
        }
      } else if (e.type === 'dim') {
        box.appendChild(UA.h('p', { class: 'mono' }, M.dimensionInfo(e.x1, e.y1, e.x2, e.y2).text));
      } else if (e.type === 'rect') {
        box.appendChild(UA.h('p', { class: 'mono' }, Math.round(e.w) + ' x ' + Math.round(e.h) + ' mm'));
      }
      box.appendChild(actions);
    }

    function renderSheet() {
      var doc = present();
      var sheet = M.buildSheet(doc, { labels: labelsFor(UA.lang) });
      var svgText = M.sheetToSvg(sheet).replace(/^<\?xml[^>]*\?>\s*/, '');
      st.sheetBox.innerHTML = svgText;
      st.warnBox.innerHTML = '';
      var list = msgs(sheet.warnings);
      if (list.length) st.warnBox.appendChild(UA.warnings(list, 'warn'));
    }

    function renderScaleLine() {
      var doc = present();
      var n = doc.sheet.scale;
      var L = 1000;
      if (st.sel.length === 1) {
        var e = M.findEntity(doc, st.sel[0]);
        if (e && (e.type === 'wall' || e.type === 'line' || e.type === 'dim')) L = segLen({ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 });
      }
      st.scaleLine.textContent = UA.t('cad.scaleLine', { model: Math.round(L), paper: UA.fmt(L / n, 2), n: n });
    }

    function renderHint() {
      var vars = { t: st.set.t, name: '' };
      var key = HINT[st.tool] || HINT.select;
      if (st.tool === 'sym' && st.sym) {
        var def = SYM.get(st.sym);
        vars.name = def ? nameOf(def) : st.sym;
        key = 'cad.armed';
      }
      if (st.tool === 'move' && st.moveBase) key = 'cad.hint.moveBase';
      st.statusHint.textContent = UA.t(key, vars);
      st.statusCursor.textContent = st.cursor ? UA.t('cad.cursor', { x: Math.round(st.cursor.x), y: Math.round(st.cursor.y) }) : '';
    }

    function updateTools() {
      Object.keys(st.toolBtns).forEach(function (k) {
        var on = st.tool === k;
        st.toolBtns[k].setAttribute('aria-pressed', on ? 'true' : 'false');
        st.toolBtns[k].classList.toggle('is-active', on);
      });
    }

    function setTool(t) {
      st.tool = t;
      st.pending = null;
      st.moveBase = null;
      if (t !== 'sym') st.sym = null;
      updateTools();
      renderHint();
      renderCanvas();
    }

    function armSym(id) {
      st.tool = 'sym';
      st.sym = id;
      st.pending = null;
      st.moveBase = null;
      updateTools();
      renderHint();
      renderCanvas();
    }

    function renderAll() {
      var doc = present();
      st.undoBtn.disabled = !st.hist.past.length;
      st.redoBtn.disabled = !st.hist.future.length;
      st.refresh.forEach(function (f) { f(doc); });
      renderSelection();
      renderCanvas();
      renderSheet();
      renderScaleLine();
      renderHint();
    }

    /* ---------- actions ---------- */
    function doUndo() {
      if (!st.hist.past.length) { UA.toast(UA.t('cad.nothingUndo')); return; }
      st.hist = M.undo(st.hist);
      st.sel = [];
      persist();
      renderAll();
    }
    function doRedo() {
      if (!st.hist.future.length) { UA.toast(UA.t('cad.nothingRedo')); return; }
      st.hist = M.redo(st.hist);
      st.sel = [];
      persist();
      renderAll();
    }
    function doDeleteSel() {
      if (!st.sel.length) { UA.toast(UA.t('cad.nothingSelected')); return; }
      apply(M.deleteEntities(present(), st.sel));
    }
    function doRotate() {
      var id = st.sel[0];
      var e = id !== undefined ? M.findEntity(present(), id) : null;
      if (!e || e.type !== 'sym') { UA.toast(UA.t('cad.nothingSelected')); return; }
      apply(M.rotateEntity(present(), id, 90));
    }

    function exportSvg() {
      var doc = present();
      var sheet = M.buildSheet(doc, { labels: labelsFor(UA.lang) });
      UA.download(fileBase(doc) + '.svg', M.sheetToSvg(sheet), 'image/svg+xml');
      UA.toast(UA.t('cad.exported', { name: fileBase(doc) + '.svg' }));
      showWarnings(msgs(sheet.warnings));
    }
    function exportPdf() {
      var doc = present();
      var sheet = M.buildSheet(doc, { labels: labelsFor('en') });
      var bytes = UA.pdf.write({ width: sheet.width, height: sheet.height, title: sheet.title, items: sheet.items });
      UA.download(fileBase(doc) + '.pdf', UA.pdf.blob(bytes), 'application/pdf');
      UA.toast(UA.t('cad.exported', { name: fileBase(doc) + '.pdf' }));
      var list = msgs(sheet.warnings.concat(bytes.warnings || []));
      showWarnings(list);
    }
    function saveJson() {
      UA.download(fileBase(present()) + '-project.json', M.serialize(present()), 'application/json');
      UA.toast(UA.t('cad.exported', { name: 'JSON' }));
    }
    function showWarnings(list) {
      st.warnBox.innerHTML = '';
      if (list.length) st.warnBox.appendChild(UA.warnings(list, 'warn'));
    }
    function showErrors(list) {
      st.warnBox.innerHTML = '';
      if (list.length) st.warnBox.appendChild(UA.warnings(list, 'error'));
    }

    function loadExample() {
      var id = st.exSel ? st.exSel.value : '';
      var ex = UA.getExamples('cad').filter(function (x) { return x.id === id; })[0];
      if (!ex) { UA.toast(UA.t('cad.noExample')); return; }
      var r = M.deserialize(JSON.stringify(ex.data));
      if (!r.ok) { showErrors(r.errors.map(function (e) { return UA.t(e.key, e.vars); })); return; }
      st.sel = [];
      apply(r.doc);
      fitView();
    }

    /* ---------- pointer handling on the canvas ---------- */
    function onDown(ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      var p = toModel(ev.clientX, ev.clientY);
      if (!p) return;
      try { st.svg.focus({ preventScroll: true }); } catch (err) { /* focus is optional */ }
      try { st.svg.setPointerCapture(ev.pointerId); } catch (err) { /* capture is optional */ }
      var doc = present();
      var sp = M.snapPoint(p.x, p.y, doc.grid);
      st.cursor = sp;
      st.downAt = { cx: ev.clientX, cy: ev.clientY, moved: false };
      var tol = 10 / p.s;
      var t = st.tool;

      if (t === 'pan') { st.drag = { mode: 'pan', cx: ev.clientX, cy: ev.clientY, vx: st.view.x, vy: st.view.y, s: p.s }; return; }
      if (t === 'delete') {
        var victim = M.hitTest(doc, p.x, p.y, tol);
        if (victim !== null) apply(M.deleteEntities(doc, [victim]));
        else UA.toast(UA.t('cad.nothingSelected'));
        return;
      }
      if (t === 'door' || t === 'window') { placeAsset(t, sp); return; }
      if (t === 'text') { addEnt({ type: 'text', x: sp.x, y: sp.y, text: st.set.text || 'Text', h: st.set.textH }); return; }
      if (t === 'sym') { if (st.sym) placeSym(st.sym, sp); return; }
      if (DRAW_TOOLS.indexOf(t) >= 0) {
        if (st.pending) { var a = st.pending; st.pending = null; completeDraw(t, a, sp); }
        else st.pending = sp;
        renderCanvas();
        renderHint();
        return;
      }
      // select and move
      if (t === 'move' && st.moveBase) {
        var dx = sp.x - st.moveBase.x, dy = sp.y - st.moveBase.y;
        st.moveBase = null;
        if (dx || dy) apply(M.moveEntities(doc, st.sel, dx, dy));
        else { renderCanvas(); renderHint(); }
        return;
      }
      var hit = M.hitTest(doc, p.x, p.y, tol);
      if (hit === null) {
        st.sel = [];
        st.drag = { mode: 'pan', cx: ev.clientX, cy: ev.clientY, vx: st.view.x, vy: st.view.y, s: p.s };
        renderSelection();
        renderCanvas();
        renderHint();
        return;
      }
      if (ev.shiftKey) {
        st.sel = st.sel.indexOf(hit) >= 0 ? st.sel.filter(function (x) { return x !== hit; }) : st.sel.concat([hit]);
      } else if (st.sel.indexOf(hit) < 0) {
        st.sel = [hit];
      }
      st.drag = { mode: 'item', start: sp, ids: st.sel.slice() };
      renderSelection();
      renderCanvas();
      renderHint();
    }

    function onMove(ev) {
      var p = toModel(ev.clientX, ev.clientY);
      if (!p) return;
      var sp = M.snapPoint(p.x, p.y, present().grid);
      st.cursor = sp;
      if (st.downAt && !st.downAt.moved && Math.hypot(ev.clientX - st.downAt.cx, ev.clientY - st.downAt.cy) > 6) {
        st.downAt.moved = true;
      }
      var d = st.drag;
      if (d && d.mode === 'pan') {
        st.view.x = d.vx - (ev.clientX - d.cx) / d.s;
        st.view.y = d.vy - (ev.clientY - d.cy) / d.s;
        renderCanvas();
        return;
      }
      if (d && d.mode === 'item') {
        if (st.downAt && st.downAt.moved && d.ids.length) {
          var dx = sp.x - d.start.x, dy = sp.y - d.start.y;
          st.preview = (dx || dy) ? M.moveEntities(present(), d.ids, dx, dy) : null;
        }
        renderCanvas();
        return;
      }
      renderCanvas();
      renderHint();
    }

    function onUp(ev) {
      var d = st.drag;
      st.drag = null;
      var down = st.downAt;
      st.downAt = null;
      var p = toModel(ev.clientX, ev.clientY);
      var sp = p ? M.snapPoint(p.x, p.y, present().grid) : null;
      if (d && d.mode === 'item') {
        var moved = st.preview;
        st.preview = null;
        if (moved) { apply(moved); return; }
        if (st.tool === 'move' && !(down && down.moved)) {
          st.moveBase = d.start;
        }
      }
      st.preview = null;
      if (DRAW_TOOLS.indexOf(st.tool) >= 0 && st.pending && sp && down && down.moved) {
        var a = st.pending;
        st.pending = null;
        completeDraw(st.tool, a, sp);
        return;
      }
      renderCanvas();
      renderHint();
    }

    function onCancel() {
      st.drag = null;
      st.downAt = null;
      st.preview = null;
      renderCanvas();
    }

    /* ---------- palette (drag from palette, or tap then tap) ---------- */
    function bindPaletteDrag(btn, id) {
      var d = null;
      btn.addEventListener('pointerdown', function (ev) {
        st.justDragged = false;
        d = { x: ev.clientX, y: ev.clientY, moved: false };
        try { btn.setPointerCapture(ev.pointerId); } catch (err) { /* optional */ }
      });
      btn.addEventListener('pointermove', function (ev) {
        if (!d) return;
        if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 8) d.moved = true;
        if (!d.moved) return;
        var p = toModelInside(ev.clientX, ev.clientY);
        if (p) {
          var sp = M.snapPoint(p.x, p.y, present().grid);
          st.ghost = { sym: id, x: sp.x, y: sp.y };
        } else {
          st.ghost = null;
        }
        renderCanvas();
      });
      function finish(ev, cancelled) {
        if (!d) return;
        var was = d;
        d = null;
        var ghost = st.ghost;
        st.ghost = null;
        if (cancelled || !was.moved) { renderCanvas(); return; }
        st.justDragged = true;
        var p = toModelInside(ev.clientX, ev.clientY);
        if (p) { placeSym(id, M.snapPoint(p.x, p.y, present().grid)); }
        else if (ghost) { UA.toast(UA.t('cad.dropOutside')); renderCanvas(); }
        else renderCanvas();
      }
      btn.addEventListener('pointerup', function (ev) { finish(ev, false); });
      btn.addEventListener('pointercancel', function (ev) { finish(ev, true); });
    }

    /* ---------- build the page ---------- */
    root.appendChild(UA.h('div', { class: 'page-head' },
      UA.h('h1', null, UA.t('cad.title')),
      UA.h('p', null, UA.t('cad.intro'))));

    // toolbar
    var toolbar = UA.h('div', { class: 'cad-toolbar', role: 'toolbar', 'aria-label': UA.t('cad.toolbar') });
    TOOLS.forEach(function (t) {
      var b = UA.h('button', {
        type: 'button', class: 'btn cad-tool', 'aria-pressed': 'false', 'data-tool': t[0],
        onclick: function () { setTool(t[0]); }
      }, UA.t(t[1]));
      st.toolBtns[t[0]] = b;
      toolbar.appendChild(b);
    });
    st.undoBtn = UA.button(UA.t('cad.undo'), doUndo, 'ghost');
    st.redoBtn = UA.button(UA.t('cad.redo'), doRedo, 'ghost');
    toolbar.appendChild(UA.h('span', { class: 'cad-sep', 'aria-hidden': 'true' }));
    toolbar.appendChild(st.undoBtn);
    toolbar.appendChild(st.redoBtn);
    root.appendChild(toolbar);

    // palette: horizontal strip on phones, column on wide screens
    var pal = UA.h('div', { class: 'cad-palette', 'aria-label': UA.t('cad.palette.equipment') });
    ['equipment', 'landscape'].forEach(function (cat) {
      var strip = UA.h('div', { class: 'cad-pal-strip' });
      SYM.list.filter(function (e) { return e.category === cat; }).forEach(function (e) {
        var btn = UA.h('button', {
          type: 'button', class: 'cad-sym', 'data-sym': e.id, title: UA.t('cad.footprintNote'),
          onclick: function () {
            if (st.justDragged) { st.justDragged = false; return; }
            armSym(e.id);
          }
        }, UA.h('span', { class: 'cad-sym-name' }, nameOf(e)),
          UA.h('span', { class: 'cad-sym-size mono' }, e.width + ' x ' + e.depth + ' mm'));
        bindPaletteDrag(btn, e.id);
        strip.appendChild(btn);
      });
      pal.appendChild(UA.h('div', { class: 'cad-pal-group' },
        UA.h('h3', null, UA.t('cad.palette.' + cat)), strip));
    });
    pal.appendChild(UA.h('p', { class: 'note cad-pal-note' }, UA.t('cad.footprintNote')));
    root.appendChild(pal);

    // canvas
    st.svg = svgNode('svg', { class: 'cad-svg', role: 'img', tabindex: '0', 'aria-label': UA.t('cad.title') });
    st.svg.style.direction = 'ltr';
    st.statusCursor = UA.h('span', { class: 'mono cad-cursor' });
    st.statusHint = UA.h('span', { class: 'cad-hint', role: 'status' });
    st.scaleLine = UA.h('span', { class: 'cad-scale-line' });
    var zoomRow = UA.h('div', { class: 'row cad-zoom' },
      UA.button('+', function () { zoomAt(viewCentre(), 1 / 1.25); }, 'ghost'),
      UA.button('−', function () { zoomAt(viewCentre(), 1.25); }, 'ghost'),
      UA.button(UA.t('cad.fit'), fitView, 'ghost'),
      st.statusCursor);
    root.appendChild(UA.h('section', { class: 'cad-work' },
      UA.h('div', { class: 'cad-canvas' }, st.svg,
        UA.h('div', { class: 'cad-status' }, st.statusHint, st.scaleLine), zoomRow),
      UA.h('div', { class: 'cad-side' },
        panelSettings(), panelLayers(), UA.h('section', { class: 'cad-panel' },
          UA.h('h2', { class: 'cad-panel-title' }, UA.t('cad.selection')), st.selBox = UA.h('div')),
        panelSheet(), panelFile())));

    // sheet preview
    st.warnBox = UA.h('div', { class: 'cad-warn', role: 'alert' });
    st.sheetBox = UA.h('div', { class: 'cad-sheet' });
    root.appendChild(UA.h('section', { class: 'cad-panel cad-preview' },
      UA.h('h2', { class: 'cad-panel-title' }, UA.t('cad.preview')),
      st.sheetBox, st.warnBox));

    function viewCentre() { return { x: st.view.x + st.view.w / 2, y: st.view.y + st.view.h / 2 }; }

    st.svg.addEventListener('pointerdown', onDown);
    st.svg.addEventListener('pointermove', onMove);
    st.svg.addEventListener('pointerup', onUp);
    st.svg.addEventListener('pointercancel', onCancel);
    st.svg.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      var p = toModel(ev.clientX, ev.clientY);
      if (!p) return;
      zoomAt(p, ev.deltaY > 0 ? 1.15 : 1 / 1.15);
    }, { passive: false });
    st.svg.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { st.pending = null; st.moveBase = null; st.sym = null; if (st.tool === 'sym') st.tool = 'select'; setTool(st.tool); }
      else if (ev.key === 'Delete' || ev.key === 'Backspace') { if (st.sel.length) doDeleteSel(); }
      else if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'z' || ev.key === 'Z')) { ev.preventDefault(); doUndo(); }
      else if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'y' || ev.key === 'Y')) { ev.preventDefault(); doRedo(); }
    });

    function panelSettings() {
      var doc = present();
      var grid = UA.select({
        id: uid + '-grid', label: UA.t('cad.set.grid'), value: doc.grid,
        options: M.GRID_CHOICES.map(function (g) { return { value: g, label: g + ' mm' }; }),
        onChange: function (v) { apply(M.setGrid(present(), Number(v))); }
      });
      st.refresh.push(function (d) {
        var s = grid.querySelector('select');
        if (s) s.value = String(d.grid);
      });
      var txt = textField(UA.t('cad.set.text'), st.set.text, function (v) { st.set.text = v || 'Text'; });
      return UA.h('section', { class: 'cad-panel' },
        UA.h('h2', { class: 'cad-panel-title' }, UA.t('cad.set.title')),
        grid,
        numField(UA.t('cad.set.wallT'), 'mm', st.set.t, function (v) { st.set.t = v; renderHint(); }),
        numField(UA.t('cad.set.doorW'), 'mm', st.set.doorW, function (v) { st.set.doorW = v; renderCanvas(); }),
        numField(UA.t('cad.set.winW'), 'mm', st.set.winW, function (v) { st.set.winW = v; renderCanvas(); }),
        txt.node,
        numField(UA.t('cad.set.textH'), 'mm', st.set.textH, function (v) { st.set.textH = v; }));
    }

    function panelLayers() {
      var list = UA.h('div', { class: 'cad-layers' });
      M.LAYERS.forEach(function (id) {
        var vis = UA.h('input', { type: 'checkbox', 'aria-label': UA.t('cad.layer.' + id) + ' ' + UA.t('cad.layer.visible') });
        var lock = UA.h('input', { type: 'checkbox', 'aria-label': UA.t('cad.layer.' + id) + ' ' + UA.t('cad.layer.locked') });
        vis.addEventListener('change', function () { apply(M.setLayer(present(), id, { visible: vis.checked })); });
        lock.addEventListener('change', function () { apply(M.setLayer(present(), id, { locked: lock.checked })); });
        st.layerChecks[id] = { vis: vis, lock: lock };
        list.appendChild(UA.h('div', { class: 'cad-layer-row' },
          UA.h('span', { class: 'cad-layer-name' }, UA.t('cad.layer.' + id)),
          UA.h('label', { class: 'cad-check' }, vis, UA.h('span', null, UA.t('cad.layer.visible'))),
          UA.h('label', { class: 'cad-check' }, lock, UA.h('span', null, UA.t('cad.layer.locked')))));
      });
      st.refresh.push(function (d) {
        M.LAYERS.forEach(function (id) {
          st.layerChecks[id].vis.checked = !!d.layers[id].visible;
          st.layerChecks[id].lock.checked = !!d.layers[id].locked;
        });
      });
      return UA.h('section', { class: 'cad-panel' },
        UA.h('h2', { class: 'cad-panel-title' }, UA.t('cad.layers')), list);
    }

    function panelSheet() {
      st.paperSel = UA.select({
        id: uid + '-paper', label: UA.t('cad.paper'), value: present().sheet.paper,
        options: M.PAPER_IDS.map(function (p) { return { value: p, label: p === 'custom' ? UA.t('cad.custom') : p }; }),
        onChange: function (v) { apply(M.setSheet(present(), { paper: v })); }
      });
      st.orientSel = UA.select({
        id: uid + '-orient', label: UA.t('cad.orientation'), value: present().sheet.orientation,
        options: [{ value: 'landscape', label: UA.t('cad.landscape') }, { value: 'portrait', label: UA.t('cad.portrait') }],
        onChange: function (v) { apply(M.setSheet(present(), { orientation: v })); }
      });
      st.customW = numField(UA.t('cad.customW'), 'mm', present().sheet.customW, function (v) { apply(M.setSheet(present(), { customW: v })); });
      st.customH = numField(UA.t('cad.customH'), 'mm', present().sheet.customH, function (v) { apply(M.setSheet(present(), { customH: v })); });
      st.customRow = UA.h('div', { class: 'grid-2' }, st.customW, st.customH);
      st.scaleInput = UA.h('input', { type: 'text', inputmode: 'numeric', class: 'input', value: String(present().sheet.scale) });
      st.scaleInput.addEventListener('change', function () {
        var n = Math.round(UA.num(st.scaleInput.value));
        if (!isFinite(n) || n < 1) { UA.toast(UA.t('cad.invalidScale')); st.scaleInput.value = String(present().sheet.scale); return; }
        apply(M.setSheet(present(), { scale: n }));
      });
      st.refresh.push(function (d) {
        var s = d.sheet;
        st.paperSel.querySelector('select').value = s.paper;
        st.orientSel.querySelector('select').value = s.orientation;
        st.customRow.hidden = s.paper !== 'custom';
        st.customW.querySelector('input').value = String(s.customW);
        st.customH.querySelector('input').value = String(s.customH);
        st.scaleInput.value = String(s.scale);
      });
      var tb = [];
      ['project', 'drawnBy', 'date', 'sheetNo', 'revision'].forEach(function (k) {
        var f = textField(UA.t('cad.tb.' + k), present().titleBlock[k], function (v) {
          apply(M.setTitleBlock(present(), (function () { var o = {}; o[k] = v; return o; })()));
        });
        tb.push({ k: k, f: f });
      });
      st.refresh.push(function (d) {
        tb.forEach(function (x) { x.f.input.value = d.titleBlock[x.k]; });
      });
      return UA.h('section', { class: 'cad-panel' },
        UA.h('h2', { class: 'cad-panel-title' }, UA.t('cad.sheet')),
        st.paperSel, st.orientSel, st.customRow,
        UA.h('label', { class: 'field' }, UA.h('span', { class: 'field-label' }, UA.t('cad.scale')), st.scaleInput),
        UA.h('h3', null, UA.t('cad.titleBlock')),
        tb.map(function (x) { return x.f.node; }));
    }

    function panelFile() {
      st.fileInput = UA.h('input', { type: 'file', accept: '.json,application/json', class: 'cad-file' });
      st.fileInput.addEventListener('change', function () {
        var f = st.fileInput.files && st.fileInput.files[0];
        st.fileInput.value = '';
        if (!f) return;
        var rd = new FileReader();
        rd.onload = function () {
          var r = M.deserialize(String(rd.result));
          if (!r.ok) { showErrors(r.errors.map(function (e) { return UA.t(e.key, e.vars); })); return; }
          st.sel = [];
          apply(r.doc);
          fitView();
          UA.toast(UA.t('cad.loaded'));
        };
        rd.onerror = function () { showErrors([UA.t('cad.err.badJson')]); };
        rd.readAsText(f);
      });
      var exOpts = UA.getExamples('cad').map(function (x) { return { value: x.id, label: (typeof x.name === 'object' ? x.name[UA.lang] : x.name) }; });
      st.exSel = null;
      var exWrap = UA.select({ id: uid + '-example', label: UA.t('cad.example'), options: exOpts.length ? exOpts : [{ value: '', label: UA.t('cad.noExample') }], value: exOpts.length ? exOpts[0].value : '' });
      st.exSel = exWrap.querySelector('select');
      return UA.h('section', { class: 'cad-panel' },
        UA.h('h2', { class: 'cad-panel-title' }, UA.t('cad.file')),
        UA.h('div', { class: 'stack' },
          UA.h('p', { class: 'note' }, UA.t('cad.pdfNote')),
          exWrap,
          UA.button(UA.t('cad.loadExample'), loadExample, 'ghost'),
          UA.h('label', { class: 'field' }, UA.h('span', { class: 'field-label' }, UA.t('cad.openJson')), st.fileInput),
          UA.h('p', { class: 'note' }, UA.t('cad.printNote')),
          UA.h('div', { class: 'row' },
            UA.h('button', { type: 'button', class: 'btn btn-primary', 'data-selftest-skip': true, onclick: exportSvg }, UA.t('cad.exportSvg')),
            UA.h('button', { type: 'button', class: 'btn btn-primary', 'data-selftest-skip': true, onclick: exportPdf }, UA.t('cad.exportPdf')),
            UA.h('button', { type: 'button', class: 'btn', 'data-selftest-skip': true, onclick: saveJson }, UA.t('cad.saveJson')),
            UA.button(UA.t('cad.newDrawing'), function () { st.sel = []; apply(M.createDoc({ grid: present().grid })); fitView(); }, 'ghost'))));
    }

    // first paint
    st.toolBtns.select.setAttribute('aria-pressed', 'true');
    st.toolBtns.select.classList.add('is-active');
    renderAll();
    fitView();
  }
})();
