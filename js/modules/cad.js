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
  var D = UA.cad.draft;
  // Tools that take points (AutoCAD-style commands). [id, label key, shortcut shown on the button]
  var DRAW_GROUP = [
    ['line', 'cad.tool.line', 'L'], ['pline', 'cad.tool.pline', 'PL'], ['rect', 'cad.tool.rect', 'REC'],
    ['circle', 'cad.tool.circle', 'C'], ['arc', 'cad.tool.arc', 'A'], ['spline', 'cad.tool.spline', 'SPL'],
    ['polygon', 'cad.tool.polygon', 'POL'], ['sketch', 'cad.tool.sketch', 'SK'], ['wall', 'cad.tool.wall', 'W'],
    ['room', 'cad.tool.room', ''], ['door', 'cad.tool.door', ''], ['window', 'cad.tool.window', ''],
    ['text', 'cad.tool.text', 'T'], ['dim', 'cad.tool.dim', 'DIM']
  ];
  var MODIFY_GROUP = [
    ['select', 'cad.tool.select', ''], ['move', 'cad.tool.move', 'M'], ['copy', 'cad.tool.copy', 'CO'],
    ['rotate', 'cad.tool.rotate', 'RO'], ['mirror', 'cad.tool.mirror', 'MI'], ['scale', 'cad.tool.scale', 'SC'],
    ['offset', 'cad.tool.offset', 'O'], ['trim', 'cad.tool.trim', 'TR'], ['explode', 'cad.tool.explode', 'X'],
    ['delete', 'cad.tool.delete', 'E'], ['measure', 'cad.tool.measure', 'DI'], ['pan', 'cad.tool.pan', 'P']
  ];
  var TOOLS = DRAW_GROUP.concat(MODIFY_GROUP);
  // Commands driven by points: the step machine in mountCad handles them.
  var POINT_CMDS = ['line', 'wall', 'dim', 'room', 'rect', 'pline', 'spline', 'circle', 'arc', 'polygon', 'measure'];
  var SEL_CMDS = ['move', 'copy', 'rotate', 'mirror', 'scale', 'explode', 'erase'];
  var DRAFT_LAYER_CMDS = ['line', 'rect', 'pline', 'spline', 'circle', 'arc', 'polygon', 'sketch'];
  var CAD_ACTIVE = { inst: null, bound: false };   // page-level F-key routing (see mountCad)
  var HINT = {
    select: 'cad.hint.select', move: 'cad.hint.move', pan: 'cad.hint.pan', line: 'cad.hint.line',
    wall: 'cad.hint.wall', room: 'cad.hint.room', door: 'cad.hint.door', window: 'cad.hint.window',
    dim: 'cad.hint.dim', text: 'cad.hint.text', delete: 'cad.hint.delete', sym: 'cad.hint.place'
  };

  /* ---------- strings: AutoCAD-style tools (v1.4) ---------- */
  UA.addStrings('ar', {
    'cad.grp.draw': 'رسم', 'cad.grp.modify': 'تعديل', 'cad.grp.aids': 'مساعدات الرسم',
    'cad.tool.pline': 'خط متعدد', 'cad.tool.rect': 'مستطيل', 'cad.tool.circle': 'دائرة', 'cad.tool.arc': 'قوس',
    'cad.tool.spline': 'منحنى', 'cad.tool.polygon': 'مضلع', 'cad.tool.sketch': 'رسم حر',
    'cad.tool.copy': 'نسخ', 'cad.tool.rotate': 'تدوير', 'cad.tool.mirror': 'انعكاس', 'cad.tool.scale': 'تكبير/تصغير',
    'cad.tool.offset': 'إزاحة موازية', 'cad.tool.trim': 'قص', 'cad.tool.explode': 'تفكيك', 'cad.tool.measure': 'قياس',
    'cad.aid.ortho': 'Ortho (F8)', 'cad.aid.osnap': 'التقاط الكائنات (F3)', 'cad.aid.grid': 'التقاط الشبكة (F9)',
    'cad.aid.on': '{name}: تشغيل', 'cad.aid.off': '{name}: إيقاف',
    'cad.cmd.label': 'سطر الأوامر', 'cad.cmd.placeholder': 'اكتب أمراً (L, PL, C…) أو قيمة (3000، 3000<45، @1000,500)',
    'cad.cmd.enter': 'Enter', 'cad.cmd.esc': 'Esc', 'cad.cmd.caret': 'أمر:',
    'cad.err.close3': 'الإغلاق يحتاج 3 نقاط على الأقل.',
    'cad.cmd.keys': 'اختصارات: L خط، PL متعدد، REC مستطيل، C دائرة، A قوس، SPL منحنى، POL مضلع، SK رسم حر، W جدار، DIM بعد، T نص، M نقل، CO نسخ، RO تدوير، MI انعكاس، SC تكبير، O إزاحة، TR قص، X تفكيك، E حذف، DI قياس، Z ملاءمة، U تراجع. Enter أو مسافة أو كليك يمين = إنهاء، Esc = إلغاء، عجلة الماوس = تكبير، ضغط العجلة والسحب = تحريك.',
    'cad.p.idle': 'اختر أداة أو اكتب أمراً.',
    'cad.p.first': 'حدّد النقطة الأولى: اضغط، أو اكتب x,y.',
    'cad.p.next': 'النقطة التالية: اضغط، أو اكتب طولاً (3000) أو طولاً<زاوية (3000<45) أو @dx,dy. C إغلاق، U تراجع، Enter إنهاء.',
    'cad.p.wallNext': 'نهاية الجدار (سماكة {t} mm): اضغط أو اكتب طولاً أو 3000<90 أو @dx,dy. Enter إنهاء.',
    'cad.p.dim2': 'نهاية البعد: اضغط أو اكتب طولاً.',
    'cad.p.corner2': 'الركن المقابل: اضغط أو اكتب @عرض,ارتفاع (مثلاً @4000,3000).',
    'cad.p.plNext': 'النقطة التالية: اضغط أو اكتب قيمة. C إغلاق، U حذف آخر نقطة، Enter أو كليك يمين إنهاء.',
    'cad.p.center': 'حدّد المركز: اضغط أو اكتب x,y.',
    'cad.p.radius': 'نصف القطر: اضغط، أو اكتب الرقم، أو D ثم القطر (D600).',
    'cad.p.arc1': 'بداية القوس.', 'cad.p.arc2': 'نقطة على القوس.', 'cad.p.arc3': 'نهاية القوس.',
    'cad.p.polyR': 'رأس المضلع ({n} أضلاع): اضغط أو اكتب نصف القطر.',
    'cad.p.sketch': 'اضغط واسحب لترسم بحرية. الرسم يُحفظ كخط متعدد.',
    'cad.p.meas1': 'قياس: النقطة الأولى.', 'cad.p.meas2': 'قياس: النقطة الثانية.',
    'cad.p.select': 'حدّد العناصر ثم Enter أو كليك يمين. اسحب صندوقاً: من اليسار لليمين = داخل الصندوق، من اليمين لليسار = يلمس الصندوق.',
    'cad.p.base': 'نقطة الأساس.',
    'cad.p.dest': 'الوجهة: اضغط أو اكتب مسافة أو @dx,dy.',
    'cad.p.copyDest': 'مكان النسخة: اضغط أو اكتب @dx,dy. يمكن عمل أكثر من نسخة، وEsc للإنهاء.',
    'cad.p.angle': 'زاوية الدوران بالدرجات (عكس عقارب الساعة): اكتب رقماً أو اضغط.',
    'cad.p.mir1': 'أول نقطة على محور الانعكاس.', 'cad.p.mir2': 'ثاني نقطة على المحور.',
    'cad.p.factor': 'اكتب معامل التكبير (2 = الضعف، 0.5 = النصف).',
    'cad.p.offDist': 'مسافة الإزاحة <{d}>: اكتب قيمة أو Enter للإبقاء.',
    'cad.p.offPick': 'اختر العنصر المراد إزاحته (خط، مستطيل، دائرة، قوس، خط متعدد).',
    'cad.p.offSide': 'اضغط في الجهة التي تريد الإزاحة إليها.',
    'cad.p.trim': 'اضغط الجزء المراد قصه من الخط. القص للخطوط فقط: فكّك المستطيلات والخطوط المتعددة أولاً.',
    'cad.msg.measure': 'المسافة {d} mm، ΔX {dx}، ΔY {dy}، الزاوية {a}°',
    'cad.msg.done': 'تم: {n} عنصر', 'cad.msg.exploded': 'تم تفكيك {n} عنصر',
    'cad.msg.cancel': 'تم الإلغاء',
    'cad.err.offsetDist': 'مسافة الإزاحة يجب أن تكون أكبر من صفر.',
    'cad.err.offsetTooBig': 'المسافة أكبر من العنصر من الداخل.',
    'cad.err.offsetType': 'لا يمكن إزاحة هذا النوع. استخدم خطاً أو مستطيلاً أو دائرة أو قوساً أو خطاً متعدداً.',
    'cad.err.trimType': 'القص يعمل على الخطوط فقط. فكّك المستطيل أو الخط المتعدد أولاً (X).',
    'cad.err.trimNone': 'لا يوجد تقاطع على هذا الخط للقص عنده.',
    'cad.err.arc3': 'النقاط الثلاث على خط واحد. اختر نقطة أخرى.',
    'cad.err.needBase': 'حدّد نقطة أولاً.', 'cad.err.badInput': 'قيمة غير مفهومة: {t}',
    'cad.err.unknownCmd': 'أمر غير معروف: {t}', 'cad.err.factor': 'المعامل يجب أن يكون أكبر من صفر.',
    'cad.err.scaleClick': 'اكتب معامل التكبير في سطر الأوامر.', 'cad.err.radius': 'نصف القطر يجب أن يكون أكبر من صفر.',
    'cad.err.nothingExplode': 'لا يوجد مستطيل أو خط متعدد بين العناصر المحددة.',
    'cad.set.layer': 'الطبقة الحالية للخطوط والأشكال', 'cad.set.sides': 'عدد أضلاع المضلع', 'cad.set.offset': 'مسافة الإزاحة',
    'cad.layer.draft': 'رسم عام',
    'cad.type.circle': 'دائرة', 'cad.type.arc': 'قوس', 'cad.type.pline': 'خط متعدد', 'cad.type.spline': 'منحنى',
    'cad.prop.length': 'الطول', 'cad.prop.angle': 'الزاوية', 'cad.prop.dx': 'ΔX', 'cad.prop.dy': 'ΔY',
    'cad.prop.width': 'العرض', 'cad.prop.height': 'الارتفاع', 'cad.prop.perimeter': 'المحيط', 'cad.prop.area': 'المساحة',
    'cad.prop.radius': 'نصف القطر', 'cad.prop.diameter': 'القطر', 'cad.prop.circumference': 'المحيط', 'cad.prop.sweep': 'زاوية القوس',
    'cad.prop.vertices': 'عدد النقاط',
    'cad.snap.end': 'طرف', 'cad.snap.mid': 'منتصف', 'cad.snap.center': 'مركز', 'cad.snap.quad': 'ربع دائرة',
    'cad.snap.int': 'تقاطع', 'cad.snap.ins': 'نقطة إدراج'
  });
  UA.addStrings('en', {
    'cad.grp.draw': 'Draw', 'cad.grp.modify': 'Modify', 'cad.grp.aids': 'Drafting aids',
    'cad.tool.pline': 'Polyline', 'cad.tool.rect': 'Rectangle', 'cad.tool.circle': 'Circle', 'cad.tool.arc': 'Arc',
    'cad.tool.spline': 'Curve', 'cad.tool.polygon': 'Polygon', 'cad.tool.sketch': 'Freehand',
    'cad.tool.copy': 'Copy', 'cad.tool.rotate': 'Rotate', 'cad.tool.mirror': 'Mirror', 'cad.tool.scale': 'Scale',
    'cad.tool.offset': 'Offset', 'cad.tool.trim': 'Trim', 'cad.tool.explode': 'Explode', 'cad.tool.measure': 'Measure',
    'cad.aid.ortho': 'Ortho (F8)', 'cad.aid.osnap': 'Object snap (F3)', 'cad.aid.grid': 'Grid snap (F9)',
    'cad.aid.on': '{name}: on', 'cad.aid.off': '{name}: off',
    'cad.cmd.label': 'Command line', 'cad.cmd.placeholder': 'Type a command (L, PL, C…) or a value (3000, 3000<45, @1000,500)',
    'cad.cmd.enter': 'Enter', 'cad.cmd.esc': 'Esc', 'cad.cmd.caret': 'Command:',
    'cad.err.close3': 'Closing needs at least 3 points.',
    
    'cad.cmd.keys': 'Shortcuts: L line, PL polyline, REC rectangle, C circle, A arc, SPL curve, POL polygon, SK freehand, W wall, DIM dimension, T text, M move, CO copy, RO rotate, MI mirror, SC scale, O offset, TR trim, X explode, E erase, DI measure, Z fit, U undo. Enter, Space or right-click = finish, Esc = cancel, mouse wheel = zoom, press the wheel and drag = pan.',
    'cad.p.idle': 'Pick a tool or type a command.',
    'cad.p.first': 'First point: click, or type x,y.',
    'cad.p.next': 'Next point: click, or type a length (3000), length<angle (3000<45) or @dx,dy. C closes, U undoes, Enter ends.',
    'cad.p.wallNext': 'Wall end (thickness {t} mm): click, or type a length, 3000<90 or @dx,dy. Enter ends.',
    'cad.p.dim2': 'Dimension end: click or type a length.',
    'cad.p.corner2': 'Other corner: click, or type @width,height (e.g. @4000,3000).',
    'cad.p.plNext': 'Next point: click or type a value. C closes, U removes the last point, Enter or right-click finishes.',
    'cad.p.center': 'Centre: click or type x,y.',
    'cad.p.radius': 'Radius: click, type the number, or D and the diameter (D600).',
    'cad.p.arc1': 'Arc start.', 'cad.p.arc2': 'A point on the arc.', 'cad.p.arc3': 'Arc end.',
    'cad.p.polyR': 'Polygon vertex ({n} sides): click or type the radius.',
    'cad.p.sketch': 'Press and drag to draw freehand. The stroke is kept as a polyline.',
    'cad.p.meas1': 'Measure: first point.', 'cad.p.meas2': 'Measure: second point.',
    'cad.p.select': 'Select objects, then Enter or right-click. Drag a box: left to right = window (inside), right to left = crossing (touching).',
    'cad.p.base': 'Base point.',
    'cad.p.dest': 'Destination: click, or type a distance or @dx,dy.',
    'cad.p.copyDest': 'Copy to: click or type @dx,dy. Place more copies, Esc to end.',
    'cad.p.angle': 'Rotation angle in degrees (counter-clockwise): type a number or click.',
    'cad.p.mir1': 'First point of the mirror line.', 'cad.p.mir2': 'Second point of the mirror line.',
    'cad.p.factor': 'Type the scale factor (2 = double, 0.5 = half).',
    'cad.p.offDist': 'Offset distance <{d}>: type a value, or Enter to keep it.',
    'cad.p.offPick': 'Pick the object to offset (line, rectangle, circle, arc, polyline).',
    'cad.p.offSide': 'Click on the side to offset to.',
    'cad.p.trim': 'Click the part of a line to cut away. Lines only: explode rectangles and polylines first.',
    'cad.msg.measure': 'Distance {d} mm, ΔX {dx}, ΔY {dy}, angle {a}°',
    'cad.msg.done': 'Done: {n} object(s)', 'cad.msg.exploded': '{n} object(s) exploded',
    'cad.msg.cancel': 'Cancelled',
    'cad.err.offsetDist': 'The offset distance must be above zero.',
    'cad.err.offsetTooBig': 'The distance is larger than the object from the inside.',
    'cad.err.offsetType': 'This object cannot be offset. Use a line, rectangle, circle, arc or polyline.',
    'cad.err.trimType': 'Trim works on lines only. Explode the rectangle or polyline first (X).',
    'cad.err.trimNone': 'Nothing crosses this line, so there is nothing to trim to.',
    'cad.err.arc3': 'The three points are in a line. Pick another point.',
    'cad.err.needBase': 'Pick a point first.', 'cad.err.badInput': 'Not understood: {t}',
    'cad.err.unknownCmd': 'Unknown command: {t}', 'cad.err.factor': 'The factor must be above zero.',
    'cad.err.scaleClick': 'Type the scale factor in the command line.', 'cad.err.radius': 'The radius must be above zero.',
    'cad.err.nothingExplode': 'No rectangle or polyline among the selected objects.',
    'cad.set.layer': 'Current layer for lines and shapes', 'cad.set.sides': 'Polygon sides', 'cad.set.offset': 'Offset distance',
    'cad.layer.draft': 'General drafting',
    'cad.type.circle': 'Circle', 'cad.type.arc': 'Arc', 'cad.type.pline': 'Polyline', 'cad.type.spline': 'Curve',
    'cad.prop.length': 'Length', 'cad.prop.angle': 'Angle', 'cad.prop.dx': 'ΔX', 'cad.prop.dy': 'ΔY',
    'cad.prop.width': 'Width', 'cad.prop.height': 'Height', 'cad.prop.perimeter': 'Perimeter', 'cad.prop.area': 'Area',
    'cad.prop.radius': 'Radius', 'cad.prop.diameter': 'Diameter', 'cad.prop.circumference': 'Circumference', 'cad.prop.sweep': 'Included angle',
    'cad.prop.vertices': 'Vertices',
    'cad.snap.end': 'Endpoint', 'cad.snap.mid': 'Midpoint', 'cad.snap.center': 'Centre', 'cad.snap.quad': 'Quadrant',
    'cad.snap.int': 'Intersection', 'cad.snap.ins': 'Insertion'
  });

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
    'cad.type.line': 'خط',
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
    'cad.type.line': 'Line',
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
      UA.h('span', { class: 'field-row' }, input, unit ? UA.h('span', { class: 'unit' }, unit) : null));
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
      set: { t: 200, doorW: 900, winW: 1200, text: 'Text', textH: 3, sides: 6, offset: 500, layer: 'draft' },
      cmd: null,           // current AutoCAD-style command (see the command engine below)
      aids: (function () {
        var a = UA.storage.get('cad.aids', null);
        return { ortho: !!(a && a.ortho), osnap: !(a && a.osnap === false), grid: !(a && a.grid === false) };
      })(),
      snapHit: null, box: null, sketch: null, lastCmd: null, lastMsg: '',
      cmdInput: null, cmdPrompt: null, cmdMsg: null, aidBtns: {},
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
    // merge: fold this change into the current undo step (one undo per finished command, SPEC 8.2)
    function apply(next, merge) {
      if (!next || next === present()) return false;
      if (merge && st.hist.past.length) st.hist = { present: next, past: st.hist.past, future: [], limit: st.hist.limit };
      else st.hist = M.commit(st.hist, next);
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
    /* ---------- AutoCAD-style command engine (SPEC 8.2) ----------
     * st.cmd = {name, step, pts:[], base, data:{}}. Points come from clicks (with object snap, grid snap and
     * Ortho) or from the command line (typed values, parsed by UA.cad.draft). Each finished command is one
     * apply(), so one undo step.
     */
    function aidsSave() { UA.storage.set('cad.aids', st.aids); }
    function curLayer() { return st.set.layer || 'draft'; }
    function isPointCmd(n) { return POINT_CMDS.indexOf(n) >= 0; }
    function isSelCmd(n) { return SEL_CMDS.indexOf(n) >= 0; }

    function newCmd(name) {
      var c = { name: name, step: 'first', pts: [], base: null, data: { added: [] } };
      if (isSelCmd(name)) c.step = st.sel.length ? (name === 'explode' || name === 'erase' ? 'select' : 'base') : 'select';
      if (name === 'offset') { c.step = 'dist'; c.data.dist = st.set.offset; }
      if (name === 'trim') c.step = 'pick';
      return c;
    }
    // basePoint: the point a typed relative value is measured from
    function basePoint() {
      var c = st.cmd;
      if (!c) return null;
      if (c.base) return c.base;
      if (c.pts.length) return c.pts[c.pts.length - 1];
      return null;
    }
    function prompt() {
      var c = st.cmd, n = c ? c.name : st.tool;
      if (!c) {
        if (n === 'sketch') return UA.t('cad.p.sketch');
        if (n === 'trim') return UA.t('cad.p.trim');
        return UA.t(HINT[n] || 'cad.p.idle', { t: st.set.t, name: '' });
      }
      var k = c.pts.length;
      if (c.step === 'select') return UA.t('cad.p.select');
      if (c.step === 'base') return UA.t('cad.p.base');
      if (c.step === 'dest') return UA.t(c.name === 'copy' ? 'cad.p.copyDest' : 'cad.p.dest');
      if (c.step === 'angle') return UA.t('cad.p.angle');
      if (c.step === 'mir2') return UA.t('cad.p.mir2');
      if (c.step === 'factor') return UA.t('cad.p.factor');
      if (c.step === 'dist') return UA.t('cad.p.offDist', { d: c.data.dist });
      if (c.step === 'pick') return UA.t(c.name === 'trim' ? 'cad.p.trim' : 'cad.p.offPick');
      if (c.step === 'side') return UA.t('cad.p.offSide');
      if (c.name === 'mirror') return UA.t('cad.p.mir1');
      if (c.name === 'circle') return UA.t(k ? 'cad.p.radius' : 'cad.p.center');
      if (c.name === 'polygon') return UA.t(k ? 'cad.p.polyR' : 'cad.p.center', { n: st.set.sides });
      if (c.name === 'arc') return UA.t(['cad.p.arc1', 'cad.p.arc2', 'cad.p.arc3'][Math.min(k, 2)]);
      if (c.name === 'measure') return UA.t(k ? 'cad.p.meas2' : 'cad.p.meas1');
      if (!k) return UA.t('cad.p.first');
      if (c.name === 'wall') return UA.t('cad.p.wallNext', { t: st.set.t });
      if (c.name === 'dim') return UA.t('cad.p.dim2');
      if (c.name === 'rect' || c.name === 'room') return UA.t('cad.p.corner2');
      if (c.name === 'pline' || c.name === 'spline') return UA.t('cad.p.plNext');
      return UA.t('cad.p.next');
    }

    // Build a new document from removals and additions, in one step for undo.
    function edit(removeIds, adds, replace, merge) {
      var doc = removeIds && removeIds.length ? M.deleteEntities(present(), removeIds) : present();
      var ids = [];
      if (replace) {
        doc = M.cloneDoc(doc);
        Object.keys(replace).forEach(function (id) {
          for (var i = 0; i < doc.entities.length; i++) {
            if (String(doc.entities[i].id) === id) {
              var keep = { id: doc.entities[i].id, layer: doc.entities[i].layer };
              doc.entities[i] = Object.assign({}, replace[id], keep);
            }
          }
        });
      }
      for (var j = 0; j < (adds || []).length; j++) {
        var r = M.addEntity(doc, adds[j]);
        if (r.errors && r.errors.length) { UA.toast(UA.t(r.errors[0].key, r.errors[0].vars)); continue; }
        doc = r.doc; ids.push(r.id);
      }
      apply(doc, merge);
      return ids;
    }
    function addOne(ent) {
      var ids = edit(null, [ent]);
      return ids[0];
    }
    // Add inside a running command: the first add opens the undo step, later adds join it.
    function addInCmd(ent) {
      var c = st.cmd;
      var ids = edit(null, [ent], null, !!(c && c.data.inStep));
      if (c && ids.length) c.data.inStep = true;
      return ids[0];
    }

    function startCmd(name) {
      if (name === 'undo') { doUndo(); return; }
      if (name === 'redo') { doRedo(); return; }
      if (name === 'fit') { fitView(); return; }
      if (name === 'erase' && st.sel.length) { doDeleteSel(); return; }
      if (name === 'explode' && st.sel.length) { st.tool = 'explode'; doExplode(); setTool('select'); return; }
      if (name === 'erase') name = 'delete';
      st.lastCmd = name;
      setTool(name);
    }

    function cancelCmd(quiet) {
      var had = !!(st.cmd && (st.cmd.pts.length || st.cmd.base || st.cmd.step !== newCmd(st.cmd.name).step));
      st.box = null; st.sketch = null;
      if (st.cmd) st.cmd = newCmd(st.cmd.name);
      if (!had && !quiet) {
        // a second Esc leaves the tool, as in AutoCAD
        if (st.tool !== 'select') setTool('select');
        else if (st.sel.length) { st.sel = []; renderSelection(); }
      }
      renderCanvas(); renderHint();
    }

    function finishCmd() {
      var c = st.cmd;
      if (!c) { if (st.lastCmd && st.tool === 'select') startCmd(st.lastCmd); return; }
      if (c.step === 'select') {
        if (!st.sel.length) { UA.toast(UA.t('cad.nothingSelected')); return; }
        if (c.name === 'explode') { doExplode(); st.cmd = newCmd(c.name); renderAll(); return; }
        if (c.name === 'erase') { doDeleteSel(); st.cmd = newCmd(c.name); return; }
        c.step = 'base'; renderCanvas(); renderHint(); return;
      }
      if (c.step === 'dist') { c.step = 'pick'; renderHint(); return; }
      if ((c.name === 'pline' || c.name === 'spline') && c.pts.length >= 2) {
        addOne({ type: c.name, layer: curLayer(), pts: c.pts.map(function (q) { return [q.x, q.y]; }), closed: false });
      }
      st.cmd = newCmd(c.name);
      renderCanvas(); renderHint();
    }

    function closeShape() {
      var c = st.cmd;
      if (!c) return false;
      if ((c.name === 'pline' || c.name === 'spline') && c.pts.length >= 3) {
        addOne({ type: c.name, layer: curLayer(), pts: c.pts.map(function (q) { return [q.x, q.y]; }), closed: true });
        st.cmd = newCmd(c.name); renderCanvas(); renderHint(); return true;
      }
      if ((c.name === 'line' || c.name === 'wall') && c.pts.length >= 3) {
        var a = c.pts[c.pts.length - 1], b = c.pts[0];
        addInCmd(c.name === 'wall' ? { type: 'wall', t: st.set.t, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
          : { type: 'line', layer: curLayer(), x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        st.cmd = newCmd(c.name); renderCanvas(); renderHint(); return true;
      }
      return false;
    }
    function undoVertex() {
      var c = st.cmd;
      if (!c || !c.pts.length) return false;
      if ((c.name === 'line' || c.name === 'wall') && c.data.added.length) {
        var id = c.data.added.pop();
        if (!c.data.added.length && c.data.inStep && st.hist.past.length) {
          // the command's step held only this segment: remove the step itself
          st.hist = { present: st.hist.past[st.hist.past.length - 1], past: st.hist.past.slice(0, -1), future: [], limit: st.hist.limit };
          c.data.inStep = false;
          st.sel = [];
          persist(); renderAll();
        } else {
          apply(M.deleteEntities(present(), [id]), true);
        }
      }
      c.pts.pop();
      renderCanvas(); renderHint();
      return true;
    }

    // A point for the current command (from a click or the command line).
    function feedPoint(p) {
      var c = st.cmd;
      if (!c) return;
      var n = c.name;
      if (n === 'line' || n === 'wall') {
        c.pts.push(p);
        if (c.pts.length >= 2) {
          var a = c.pts[c.pts.length - 2];
          if (a.x === p.x && a.y === p.y) { c.pts.pop(); return; }
          var id = addInCmd(n === 'wall' ? { type: 'wall', t: st.set.t, x1: a.x, y1: a.y, x2: p.x, y2: p.y }
            : { type: 'line', layer: curLayer(), x1: a.x, y1: a.y, x2: p.x, y2: p.y });
          if (id !== undefined) c.data.added.push(id);
        }
      } else if (n === 'dim' || n === 'measure') {
        c.pts.push(p);
        if (c.pts.length === 2) {
          var q0 = c.pts[0];
          if (n === 'dim') { if (q0.x !== p.x || q0.y !== p.y) addOne({ type: 'dim', x1: q0.x, y1: q0.y, x2: p.x, y2: p.y }); }
          else showMeasure(q0, p);
          st.cmd = newCmd(n);
        }
      } else if (n === 'rect' || n === 'room') {
        c.pts.push(p);
        if (c.pts.length === 2) {
          var r0 = c.pts[0], w = Math.abs(p.x - r0.x), h = Math.abs(p.y - r0.y);
          if (w && h) addOne({ type: 'rect', layer: n === 'room' ? 'walls' : curLayer(), x: Math.min(r0.x, p.x), y: Math.min(r0.y, p.y), w: w, h: h });
          st.cmd = newCmd(n);
        }
      } else if (n === 'pline' || n === 'spline') {
        var last = c.pts[c.pts.length - 1];
        if (!last || last.x !== p.x || last.y !== p.y) c.pts.push(p);
      } else if (n === 'circle') {
        if (!c.pts.length) c.pts.push(p);
        else makeCircle(Math.hypot(p.x - c.pts[0].x, p.y - c.pts[0].y));
      } else if (n === 'polygon') {
        if (!c.pts.length) c.pts.push(p);
        else makePolygon(p);
      } else if (n === 'arc') {
        c.pts.push(p);
        if (c.pts.length === 3) {
          var arc = D.arcFrom3(c.pts[0], c.pts[1], c.pts[2]);
          if (!arc) { UA.toast(UA.t('cad.err.arc3')); c.pts.pop(); }
          else { addOne(Object.assign({ type: 'arc', layer: curLayer() }, arc)); st.cmd = newCmd(n); }
        }
      } else if (isSelCmd(n)) {
        if (c.step === 'base') {
          c.base = p;
          c.step = n === 'rotate' ? 'angle' : n === 'mirror' ? 'mir2' : n === 'scale' ? 'factor' : 'dest';
        } else if (c.step === 'dest') {
          transformSel(n, c.base, p, null, n === 'copy');
          if (n !== 'copy') st.cmd = newCmd(n);
        } else if (c.step === 'angle') {
          transformSel('rotate', c.base, null, D.userAngle(c.base, p), false);
          st.cmd = newCmd(n);
        } else if (c.step === 'mir2') {
          if (p.x === c.base.x && p.y === c.base.y) return;
          transformSel('mirror', c.base, p, null, true);
          st.cmd = newCmd(n);
        } else if (c.step === 'factor') {
          UA.toast(UA.t('cad.err.scaleClick'));
        }
      }
      renderCanvas(); renderHint();
    }

    function makeCircle(r) {
      var c = st.cmd;
      if (!(r > 0)) { UA.toast(UA.t('cad.err.radius')); return; }
      addOne({ type: 'circle', layer: curLayer(), cx: c.pts[0].x, cy: c.pts[0].y, r: r });
      st.cmd = newCmd('circle');
    }
    function makePolygon(vertex) {
      var c = st.cmd;
      if (vertex.x === c.pts[0].x && vertex.y === c.pts[0].y) return;
      addOne({ type: 'pline', layer: curLayer(), pts: D.polygonPts(c.pts[0], vertex, st.set.sides), closed: true });
      st.cmd = newCmd('polygon');
    }
    function showMeasure(a, b) {
      var m = D.measure(a, b);
      var text = UA.t('cad.msg.measure', { d: UA.fmt(m.dist, 0), dx: UA.fmt(m.dx, 0), dy: UA.fmt(m.dy, 0), a: UA.fmt(m.angle, 1) });
      st.lastMsg = text;
      st.cmdMsg.textContent = text;
      UA.toast(text);
    }

    // move / copy / rotate / mirror / scale of the selection, as one undo step
    function transformSel(kind, a, b, value, copy) {
      var op = D.transformOp(kind, a, b, value);
      if (!op) return;
      var doc = present();
      var adds = [], replace = {};
      st.sel.forEach(function (id) {
        var e = M.findEntity(doc, id);
        if (!e) return;
        var t = D.transformEntity(e, op.T, op.info);
        if (!t) return;
        if (copy) adds.push(t); else replace[String(id)] = t;
      });
      var c = st.cmd;
      var merge = !!(copy && (kind === 'move' || kind === 'copy') && c && c.data.inStep);
      var ids = edit(null, adds, copy ? null : replace, merge);
      if (copy && (kind === 'move' || kind === 'copy') && c && ids.length) c.data.inStep = true;
      if (copy && kind === 'mirror' && ids.length) st.sel = ids;
      UA.toast(UA.t('cad.msg.done', { n: copy ? ids.length : Object.keys(replace).length }));
    }

    function doExplode() {
      var doc = present();
      var remove = [], adds = [];
      st.sel.forEach(function (id) {
        var e = M.findEntity(doc, id);
        var parts = e ? D.explodeEntity(e) : null;
        if (parts && parts.length) { remove.push(id); adds = adds.concat(parts); }
      });
      if (!remove.length) { UA.toast(UA.t('cad.err.nothingExplode')); return; }
      st.sel = [];
      edit(remove, adds);
      UA.toast(UA.t('cad.msg.exploded', { n: remove.length }));
    }

    // Typed input from the command line.
    function feedText(raw) {
      var parsed = D.parseInput(raw);
      var c = st.cmd;
      st.cmdMsg.textContent = '';
      if (parsed.kind === 'enter') { finishCmd(); return; }
      if (parsed.kind === 'bad') { UA.toast(UA.t('cad.err.badInput', { t: raw })); return; }
      if (parsed.kind === 'word') {
        var chain = c && ['line', 'wall', 'pline', 'spline'].indexOf(c.name) >= 0 && c.pts.length;
        if (chain && parsed.w === 'C') { if (!closeShape()) UA.toast(UA.t('cad.err.close3')); return; }
        if (chain && parsed.w === 'U') { undoVertex(); return; }
        if (parsed.cmd) { startCmd(parsed.cmd); return; }
        UA.toast(UA.t('cad.err.unknownCmd', { t: raw }));
        return;
      }
      if (!c) { UA.toast(UA.t('cad.err.needBase')); return; }
      // numbers that are not points in this step
      if (parsed.kind === 'num' || parsed.kind === 'diam') {
        var v = parsed.v;
        if (c.name === 'circle' && c.pts.length) { makeCircle(parsed.kind === 'diam' ? v / 2 : v); renderCanvas(); renderHint(); return; }
        if (c.name === 'polygon' && c.pts.length) { makePolygon(D.polarPoint(c.pts[0], v, 90)); renderCanvas(); renderHint(); return; }
        if (c.step === 'angle') { transformSel('rotate', c.base, null, v, false); st.cmd = newCmd(c.name); renderCanvas(); renderHint(); return; }
        if (c.step === 'factor') {
          if (!(v > 0)) { UA.toast(UA.t('cad.err.factor')); return; }
          transformSel('scale', c.base, null, v, false); st.cmd = newCmd(c.name); renderCanvas(); renderHint(); return;
        }
        if (c.step === 'dist') {
          if (!(v > 0)) { UA.toast(UA.t('cad.err.offsetDist')); return; }
          c.data.dist = v; st.set.offset = v; c.step = 'pick'; renderHint(); return;
        }
        if (parsed.kind === 'diam') { UA.toast(UA.t('cad.err.badInput', { t: raw })); return; }
      }
      if (c.step === 'select' || c.step === 'pick' || c.step === 'side') { UA.toast(UA.t('cad.err.badInput', { t: raw })); return; }
      var p = D.resolvePoint(parsed, basePoint(), st.cursor, st.aids.ortho);
      if (!p) { UA.toast(UA.t('cad.err.needBase')); return; }
      feedPoint(p);
    }

    // Snapped point under the pointer: object snap first, then grid, then Ortho from the base point.
    function pointAt(cx, cy) {
      var raw = toModel(cx, cy);
      if (!raw) return null;
      var doc = present();
      st.snapHit = null;
      if (st.aids.osnap && st.tool !== 'pan' && st.tool !== 'select') {
        var s = D.findSnap(doc, raw, 12 / raw.s);
        if (s) { st.snapHit = s; return { x: s.x, y: s.y, s: raw.s, raw: raw }; }
      }
      var p = st.aids.grid ? M.snapPoint(raw.x, raw.y, doc.grid) : { x: raw.x, y: raw.y };
      var b = basePoint();
      if (st.aids.ortho && b && st.cmd && (st.cmd.pts.length || st.cmd.base)) p = D.orthoPoint(b, p);
      return { x: p.x, y: p.y, s: raw.s, raw: raw };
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
    // what the current command would add or change, drawn faded on the canvas
    function previewEntities() {
      var c = st.cmd, q = st.cursor, out = [];
      var doc = present();
      if (st.sketch && st.sketch.length > 1) out.push({ type: 'pline', layer: curLayer(), pts: st.sketch, closed: false });
      if (!c || !q) return out;
      var k = c.pts.length, last = k ? c.pts[k - 1] : null, lay = curLayer();
      var seg = function (type, a, b, layer) { return { type: type, layer: layer, x1: a.x, y1: a.y, x2: b.x, y2: b.y, t: st.set.t }; };
      if (last && (c.name === 'line' || c.name === 'measure')) out.push(seg('line', last, q, c.name === 'measure' ? 'dimensions' : lay));
      else if (last && c.name === 'wall') out.push(seg('wall', last, q, 'walls'));
      else if (last && c.name === 'dim') out.push(seg('dim', last, q, 'dimensions'));
      else if (last && (c.name === 'rect' || c.name === 'room')) {
        out.push({ type: 'rect', layer: c.name === 'room' ? 'walls' : lay, x: Math.min(last.x, q.x), y: Math.min(last.y, q.y), w: Math.abs(q.x - last.x), h: Math.abs(q.y - last.y) });
      } else if (k && (c.name === 'pline' || c.name === 'spline')) {
        out.push({ type: c.name, layer: lay, pts: c.pts.concat([q]).map(function (z) { return [z.x, z.y]; }), closed: false });
      } else if (k && c.name === 'circle') {
        var r = Math.hypot(q.x - c.pts[0].x, q.y - c.pts[0].y);
        if (r > 0) out.push({ type: 'circle', layer: lay, cx: c.pts[0].x, cy: c.pts[0].y, r: r });
      } else if (k && c.name === 'polygon' && (q.x !== c.pts[0].x || q.y !== c.pts[0].y)) {
        out.push({ type: 'pline', layer: lay, pts: D.polygonPts(c.pts[0], q, st.set.sides), closed: true });
      } else if (k && c.name === 'arc') {
        var arc = k === 2 ? D.arcFrom3(c.pts[0], c.pts[1], q) : null;
        out.push(arc ? Object.assign({ type: 'arc', layer: lay }, arc) : seg('line', last, q, lay));
      } else if (c.base && isSelCmd(c.name) && c.step !== 'factor') {
        var op = c.step === 'dest' ? D.transformOp('move', c.base, q)
          : c.step === 'angle' ? D.transformOp('rotate', c.base, null, D.userAngle(c.base, q))
          : c.step === 'mir2' && (q.x !== c.base.x || q.y !== c.base.y) ? D.transformOp('mirror', c.base, q) : null;
        if (op) st.sel.forEach(function (id) {
          var e = M.findEntity(doc, id);
          var t = e ? D.transformEntity(e, op.T, op.info) : null;
          if (t) out.push(t);
        });
      } else if (c.name === 'offset' && c.step === 'side') {
        var tg = M.findEntity(doc, c.data.target);
        var o = tg ? D.offsetEntity(tg, c.data.dist, q) : null;
        if (o && o.ent) out.push(o.ent);
      }
      return out;
    }

    function overlay(svg, doc, n) {
      var px = pxToMm();
      previewEntities().forEach(function (e) {
        e.layer = e.layer || 'draft';
        M.primitives(doc, e).forEach(function (p) {
          var node = primEl(p, M.colourOf(e.layer), n);
          node.setAttribute('opacity', '0.55');
          svg.appendChild(node);
        });
      });
      var c = st.cmd, q = st.cursor, b = basePoint();
      // helper line from the base point (move, copy, rotate, mirror)
      if (c && c.base && q && isSelCmd(c.name)) {
        svg.appendChild(svgNode('line', { x1: c.base.x, y1: c.base.y, x2: q.x, y2: q.y, stroke: '#0b6e69',
          'stroke-width': 1.2, 'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke' }));
      }
      // selection box: window solid blue, crossing dashed green
      if (st.box) {
        var bx = st.box;
        svg.appendChild(svgNode('rect', {
          x: Math.min(bx.a.x, bx.b.x), y: Math.min(bx.a.y, bx.b.y), width: Math.abs(bx.b.x - bx.a.x), height: Math.abs(bx.b.y - bx.a.y),
          fill: bx.crossing ? 'rgba(46,125,50,0.08)' : 'rgba(29,79,122,0.08)', stroke: bx.crossing ? '#2e7d32' : '#1d4f7a',
          'stroke-width': 1.2, 'stroke-dasharray': bx.crossing ? '6 4' : 'none', 'vector-effect': 'non-scaling-stroke'
        }));
      }
      // object snap marker: square endpoint, triangle midpoint, circle centre, diamond quadrant, X intersection
      if (st.snapHit) {
        var s = st.snapHit, h = 6 * px, node;
        var st2 = { fill: 'none', stroke: '#d97706', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' };
        if (s.kind === 'mid') node = svgNode('polygon', { points: [s.x, s.y - h, s.x + h, s.y + h, s.x - h, s.y + h].join(' ') });
        else if (s.kind === 'center') node = svgNode('circle', { cx: s.x, cy: s.y, r: h });
        else if (s.kind === 'quad') node = svgNode('polygon', { points: [s.x, s.y - h, s.x + h, s.y, s.x, s.y + h, s.x - h, s.y].join(' ') });
        else if (s.kind === 'int') node = svgNode('path', { d: 'M' + (s.x - h) + ' ' + (s.y - h) + 'L' + (s.x + h) + ' ' + (s.y + h) + 'M' + (s.x + h) + ' ' + (s.y - h) + 'L' + (s.x - h) + ' ' + (s.y + h) });
        else node = svgNode('rect', { x: s.x - h, y: s.y - h, width: 2 * h, height: 2 * h });
        Object.keys(st2).forEach(function (k2) { node.setAttribute(k2, st2[k2]); });
        svg.appendChild(node);
        readout(svg, s.x + 10 * px, s.y + 22 * px, UA.t('cad.snap.' + s.kind), '#d97706');
      }
      // dynamic readout: length and angle from the base point (radius for circles)
      if (c && q && b && (isPointCmd(c.name) || (c.base && (c.step === 'dest' || c.step === 'angle')))) {
        var m = D.measure(b, q);
        var label = c.name === 'circle' && c.pts.length ? 'R ' + Math.round(m.dist)
          : c.step === 'angle' ? '∠ ' + UA.fmt(m.angle, 1) + '°'
          : 'L ' + Math.round(m.dist) + '  ∠ ' + UA.fmt(m.angle, 1) + '°';
        readout(svg, q.x + 12 * px, q.y - 12 * px, label, '#0b3d66');
      }
    }
    function readout(svg, x, y, text, col) {
      var px = pxToMm();
      var tnode = svgNode('text', { x: x, y: y, 'font-size': 12 * px, 'font-family': FONT, fill: col,
        stroke: '#ffffff', 'stroke-width': 3 * px, 'paint-order': 'stroke' });
      tnode.textContent = text;
      svg.appendChild(tnode);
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
      overlay(svg, doc, n);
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
      }
      var props = D.properties(e);
      if (props.length) box.appendChild(UA.resultTable(props.map(function (x) {
        return { label: UA.t(x.key), value: x.value, unit: x.unit, digits: x.digits };
      })));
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
      var text;
      if (st.tool === 'sym' && st.sym) {
        var def = SYM.get(st.sym);
        text = UA.t('cad.armed', { name: def ? nameOf(def) : st.sym });
      } else {
        text = prompt();
      }
      st.statusHint.textContent = text;
      if (st.cmdPrompt) st.cmdPrompt.textContent = text;
      // cursor in user coordinates: Y up, as in AutoCAD
      st.statusCursor.textContent = st.cursor ? UA.t('cad.cursor', { x: Math.round(st.cursor.x), y: Math.round(-st.cursor.y) }) : '';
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
      st.box = null;
      st.sketch = null;
      st.cmd = (isPointCmd(t) || isSelCmd(t) || t === 'offset' || t === 'trim') ? newCmd(t) : null;
      if (isPointCmd(t) || t === 'sketch' || t === 'offset' || t === 'trim') st.snapHit = null;
      if (t !== 'sym') st.sym = null;
      updateTools();
      renderHint();
      renderCanvas();
    }

    function armSym(id) {
      st.cmd = null;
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
    function hitAt(p) {
      var raw = p.raw || p;
      return M.hitTest(present(), raw.x, raw.y, 10 / p.s);
    }
    function startPan(ev, p) { st.drag = { mode: 'pan', cx: ev.clientX, cy: ev.clientY, vx: st.view.x, vy: st.view.y, s: p.s }; }

    function onDown(ev) {
      var p = pointAt(ev.clientX, ev.clientY);
      if (!p) return;
      try { st.svg.focus({ preventScroll: true }); } catch (err) { /* focus is optional */ }
      try { st.svg.setPointerCapture(ev.pointerId); } catch (err) { /* capture is optional */ }
      // middle button pans in any tool, as in AutoCAD
      if (ev.pointerType === 'mouse' && ev.button === 1) { ev.preventDefault(); startPan(ev, p); return; }
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      var doc = present();
      st.cursor = { x: p.x, y: p.y };
      st.downAt = { cx: ev.clientX, cy: ev.clientY, moved: false, p: p, mouse: ev.pointerType === 'mouse' };
      var t = st.tool, c = st.cmd;

      if (t === 'pan') { startPan(ev, p); return; }
      if (t === 'delete') {
        var victim = hitAt(p);
        if (victim !== null) apply(M.deleteEntities(doc, [victim]));
        else UA.toast(UA.t('cad.nothingSelected'));
        return;
      }
      if (t === 'door' || t === 'window') { placeAsset(t, p); return; }
      if (t === 'text') { addEnt({ type: 'text', x: p.x, y: p.y, text: st.set.text || 'Text', h: st.set.textH }); return; }
      if (t === 'sym') { if (st.sym) placeSym(st.sym, p); return; }
      if (t === 'sketch') { st.sketch = [[p.x, p.y]]; st.drag = { mode: 'sketch' }; return; }
      if (c && isPointCmd(c.name)) { feedPoint({ x: p.x, y: p.y }); st.drag = { mode: 'draw' }; return; }

      if (c && c.name === 'trim') {
        var tid = hitAt(p);
        if (tid === null) { UA.toast(UA.t('cad.nothingSelected')); return; }
        var r = D.trimLine(doc, M.findEntity(doc, tid), p.raw);
        if (r.err) { UA.toast(UA.t(r.err)); return; }
        edit([tid], r.lines);
        return;
      }
      if (c && c.name === 'offset') {
        if (c.step === 'dist') c.step = 'pick';
        if (c.step === 'pick') {
          var oid = hitAt(p);
          if (oid === null) { UA.toast(UA.t('cad.nothingSelected')); return; }
          c.data.target = oid; c.step = 'side'; st.sel = [oid];
          renderSelection(); renderCanvas(); renderHint(); return;
        }
        if (c.step === 'side') {
          var tgt = M.findEntity(doc, c.data.target);
          var o = tgt ? D.offsetEntity(tgt, c.data.dist, p.raw) : { err: 'cad.nothingSelected' };
          if (o.err) { UA.toast(UA.t(o.err)); return; }
          addOne(o.ent);
          c.step = 'pick'; st.sel = [];
          renderSelection(); renderCanvas(); renderHint(); return;
        }
      }
      if (c && isSelCmd(c.name) && c.step !== 'select') {
        feedPoint({ x: p.x, y: p.y });
        return;
      }

      // selecting: select tool, or the selection step of a modify command
      var hit = hitAt(p);
      if (hit === null) {
        if (st.downAt.mouse) st.drag = { mode: 'box', a: p.raw, ax: ev.clientX };
        else { if (!c && !ev.shiftKey) st.sel = []; startPan(ev, p); }
        renderSelection(); renderCanvas(); renderHint();
        return;
      }
      if (c && c.step === 'select') {
        // move/copy keep the old tap-object-then-destination behaviour; others collect a selection
        if ((c.name === 'move' || c.name === 'copy') && !st.sel.length) {
          st.sel = [hit];
          st.drag = { mode: 'item', start: { x: p.x, y: p.y }, ids: [hit], tapBase: true };
        } else {
          st.sel = st.sel.indexOf(hit) >= 0 ? st.sel.filter(function (x) { return x !== hit; }) : st.sel.concat([hit]);
        }
        renderSelection(); renderCanvas(); renderHint();
        return;
      }
      if (ev.shiftKey) {
        st.sel = st.sel.indexOf(hit) >= 0 ? st.sel.filter(function (x) { return x !== hit; }) : st.sel.concat([hit]);
      } else if (st.sel.indexOf(hit) < 0) {
        st.sel = [hit];
      }
      st.drag = { mode: 'item', start: { x: p.x, y: p.y }, ids: st.sel.slice() };
      renderSelection(); renderCanvas(); renderHint();
    }

    function onMove(ev) {
      var p = pointAt(ev.clientX, ev.clientY);
      if (!p) return;
      st.cursor = { x: p.x, y: p.y };
      if (st.downAt && !st.downAt.moved && Math.hypot(ev.clientX - st.downAt.cx, ev.clientY - st.downAt.cy) > 6) st.downAt.moved = true;
      var d = st.drag;
      if (d && d.mode === 'pan') {
        st.view.x = d.vx - (ev.clientX - d.cx) / d.s;
        st.view.y = d.vy - (ev.clientY - d.cy) / d.s;
        renderCanvas();
        return;
      }
      if (d && d.mode === 'sketch') {
        var lastS = st.sketch[st.sketch.length - 1];
        var rp = p.raw;
        if (Math.hypot(rp.x - lastS[0], rp.y - lastS[1]) * p.s >= 2) st.sketch.push([rp.x, rp.y]);
        renderCanvas();
        return;
      }
      if (d && d.mode === 'box') { st.box = { a: d.a, b: p.raw, crossing: ev.clientX < d.ax }; renderCanvas(); return; }
      if (d && d.mode === 'item') {
        if (st.downAt && st.downAt.moved && d.ids.length) {
          var dx = p.x - d.start.x, dy = p.y - d.start.y;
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
      var p = pointAt(ev.clientX, ev.clientY);
      if (d && d.mode === 'sketch') {
        var pts = st.sketch || [];
        st.sketch = null;
        var tol = p ? 1.5 / p.s : 1;
        var simple = D.simplify(pts, tol);
        if (simple.length >= 2) addOne({ type: 'pline', layer: curLayer(), pts: simple, closed: false });
        else renderCanvas();
        return;
      }
      if (d && d.mode === 'box') {
        var box = st.box;
        st.box = null;
        if (box && down && down.moved) {
          var ids = D.entitiesInBox(present(), box.a, box.b, box.crossing);
          st.sel = ev.shiftKey || st.cmd ? st.sel.concat(ids.filter(function (id) { return st.sel.indexOf(id) < 0; })) : ids;
        } else if (!st.cmd && !ev.shiftKey) {
          st.sel = [];
        }
        renderSelection(); renderCanvas(); renderHint();
        return;
      }
      if (d && d.mode === 'item') {
        var moved = st.preview;
        st.preview = null;
        if (moved) { apply(moved); if (st.cmd) st.cmd = newCmd(st.cmd.name); renderHint(); return; }
        if (d.tapBase && st.cmd) { st.cmd.base = d.start; st.cmd.step = 'dest'; }
      }
      st.preview = null;
      // press-drag-release draws the second point of a two-point tool
      if (d && d.mode === 'draw' && p && down && down.moved && st.cmd && isPointCmd(st.cmd.name)) {
        feedPoint({ x: p.x, y: p.y });
        return;
      }
      renderCanvas();
      renderHint();
    }

    function onCancel() {
      st.drag = null;
      st.downAt = null;
      st.preview = null;
      st.box = null;
      st.sketch = null;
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
    root.appendChild(UA.h('div', { class: 'page-head cad-head' },
      UA.h('h1', null, UA.t('cad.title')),
      UA.h('p', null, UA.t('cad.intro'))));

    // toolbar: Draw, Modify and Drafting aids groups. Each button shows its AutoCAD shortcut.
    function toolBtn(t) {
      var b = UA.h('button', {
        type: 'button', class: 'btn cad-tool', 'aria-pressed': 'false', 'data-tool': t[0],
        title: t[2] ? UA.t(t[1]) + ' (' + t[2] + ')' : UA.t(t[1]),
        onclick: function () { startCmd(t[0]); focusCanvas(); }
      }, UA.t(t[1]), t[2] ? UA.h('span', { class: 'cad-key' }, t[2]) : null);
      st.toolBtns[t[0]] = b;
      return b;
    }
    function aidBtn(key, labelKey) {
      var b = UA.h('button', {
        type: 'button', class: 'btn cad-tool cad-aid', 'aria-pressed': st.aids[key] ? 'true' : 'false',
        onclick: function () { toggleAid(key); focusCanvas(); }
      }, UA.t(labelKey));
      st.aidBtns[key] = b;
      return b;
    }
    // After a toolbar click, keys (Enter, typed values) go to the drawing, not back to the button.
    function focusCanvas() { try { st.svg.focus({ preventScroll: true }); } catch (err) { /* optional */ } }
    function toggleAid(key) {
      st.aids[key] = !st.aids[key];
      aidsSave();
      var b = st.aidBtns[key];
      if (b) { b.setAttribute('aria-pressed', st.aids[key] ? 'true' : 'false'); b.classList.toggle('is-active', st.aids[key]); }
      var name = UA.t({ ortho: 'cad.aid.ortho', osnap: 'cad.aid.osnap', grid: 'cad.aid.grid' }[key]);
      UA.toast(UA.t(st.aids[key] ? 'cad.aid.on' : 'cad.aid.off', { name: name }));
      st.snapHit = null;
      renderCanvas();
    }
    st.undoBtn = UA.button(UA.t('cad.undo'), doUndo, 'ghost');
    st.redoBtn = UA.button(UA.t('cad.redo'), doRedo, 'ghost');
    st.undoBtn.classList.add('cad-tool'); st.redoBtn.classList.add('cad-tool');
    var toolbar = UA.h('div', { class: 'cad-toolbar', role: 'toolbar', 'aria-label': UA.t('cad.toolbar') },
      UA.h('div', { class: 'cad-tgroup' }, UA.h('span', { class: 'cad-tgroup-name' }, UA.t('cad.grp.draw')), DRAW_GROUP.map(toolBtn)),
      UA.h('div', { class: 'cad-tgroup' }, UA.h('span', { class: 'cad-tgroup-name' }, UA.t('cad.grp.modify')), MODIFY_GROUP.map(toolBtn)),
      UA.h('div', { class: 'cad-tgroup' }, UA.h('span', { class: 'cad-tgroup-name' }, UA.t('cad.grp.aids')),
        aidBtn('ortho', 'cad.aid.ortho'), aidBtn('osnap', 'cad.aid.osnap'), aidBtn('grid', 'cad.aid.grid'),
        UA.h('span', { class: 'cad-sep', 'aria-hidden': 'true' }), st.undoBtn, st.redoBtn));
    Object.keys(st.aidBtns).forEach(function (k) { st.aidBtns[k].classList.toggle('is-active', st.aids[k]); });
    root.appendChild(toolbar);

    // palette: horizontal strip on phones, column on wide screens
    // Symbols palette folds away so the canvas stays near the top of the page; the open state is remembered.
    var pal = UA.h('details', { class: 'cad-palette', 'aria-label': UA.t('cad.palette.equipment') },
      UA.h('summary', { class: 'cad-pal-summary' }, UA.t('cad.palette.equipment') + ' / ' + UA.t('cad.palette.landscape')));
    if (UA.storage.get('cad.palOpen', false)) pal.open = true;
    pal.addEventListener('toggle', function () { UA.storage.set('cad.palOpen', pal.open); });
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
    // command line: prompt, input, Enter and Esc (Enter/Esc buttons also serve touch screens)
    st.cmdPrompt = UA.h('div', { class: 'cad-cmd-prompt', role: 'status', 'aria-live': 'polite' });
    st.cmdInput = UA.h('input', { type: 'text', class: 'input cad-cmd-input mono', id: uid + '-cmd', autocomplete: 'off',
      autocapitalize: 'characters', spellcheck: 'false', inputmode: 'text', placeholder: UA.t('cad.cmd.placeholder'),
      'aria-label': UA.t('cad.cmd.label') });
    st.cmdMsg = UA.h('div', { class: 'cad-cmd-msg mono' });
    function submitCmd() { var v = st.cmdInput.value; st.cmdInput.value = ''; feedText(v); }
    st.cmdInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || (ev.key === ' ' && !ev.isComposing)) { ev.preventDefault(); ev.stopPropagation(); submitCmd(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); st.cmdInput.value = ''; cancelCmd(); }
    });
    var cmdBar = UA.h('div', { class: 'cad-cmd' },
      st.cmdPrompt,
      UA.h('div', { class: 'cad-cmd-row' },
        UA.h('span', { class: 'cad-cmd-caret mono', 'aria-hidden': 'true' }, UA.t('cad.cmd.caret')),
        st.cmdInput,
        UA.h('button', { type: 'button', class: 'btn btn-primary cad-cmd-btn', onclick: function () { submitCmd(); } }, UA.t('cad.cmd.enter')),
        UA.h('button', { type: 'button', class: 'btn btn-ghost cad-cmd-btn', onclick: function () { st.cmdInput.value = ''; cancelCmd(); } }, UA.t('cad.cmd.esc'))),
      st.cmdMsg,
      UA.h('details', { class: 'cad-cmd-keys note' }, UA.h('summary', null, UA.t('cad.cmd.label')), UA.h('p', null, UA.t('cad.cmd.keys'))));
    root.appendChild(UA.h('section', { class: 'cad-work' },
      UA.h('div', { class: 'cad-canvas' }, st.svg, cmdBar,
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
    // F3, F8 and F9 work wherever focus is while the drawing section is on screen (F3 would open the browser's
    // find bar). One page-level listener for the module; it serves the mount that is attached to the page.
    if (root.isConnected) CAD_ACTIVE.inst = { root: root, toggle: toggleAid };
    if (!CAD_ACTIVE.bound) {
      CAD_ACTIVE.bound = true;
      document.addEventListener('keydown', function (ev) {
        if (ev.key !== 'F3' && ev.key !== 'F8' && ev.key !== 'F9') return;
        var a = CAD_ACTIVE.inst;
        if (!a || !a.root.isConnected || !a.root.querySelector('.cad-svg')) return;
        ev.preventDefault();
        a.toggle(ev.key === 'F3' ? 'osnap' : ev.key === 'F8' ? 'ortho' : 'grid');
      });
    }

    // Right-click = Enter (finish), as in AutoCAD.
    st.svg.addEventListener('contextmenu', function (ev) { ev.preventDefault(); finishCmd(); });
    st.svg.addEventListener('auxclick', function (ev) { if (ev.button === 1) ev.preventDefault(); });
    st.svg.addEventListener('pointerleave', function () { if (!st.drag) { st.snapHit = null; renderCanvas(); } });

    // Keyboard on the whole section (not document: the self-test mounts this module more than once).
    // Typing a letter or number on the canvas or a toolbar button goes to the command line.
    var CODE_KEYS = { Comma: ',', Period: '.', Minus: '-', Digit2: '2' };
    root.addEventListener('keydown', function (ev) {
      var tg = ev.target;
      var inField = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
      if (tg === st.cmdInput) inField = false;
      if (ev.key === 'F3' || ev.key === 'F8' || ev.key === 'F9') return;   // page-level handler below
      if (inField || tg === st.cmdInput) return;
      if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'z' || ev.key === 'Z' || ev.code === 'KeyZ')) { ev.preventDefault(); doUndo(); return; }
      if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'y' || ev.key === 'Y' || ev.code === 'KeyY')) { ev.preventDefault(); doRedo(); return; }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === 'Escape') { ev.preventDefault(); st.sym = null; if (st.tool === 'sym') setTool('select'); else cancelCmd(); return; }
      if (ev.key === 'Enter') { if (tg && tg.tagName === 'BUTTON') return; ev.preventDefault(); finishCmd(); return; }
      if (ev.key === ' ' && tg === st.svg) { ev.preventDefault(); finishCmd(); return; }
      if (ev.key === 'Delete' || (ev.key === 'Backspace' && tg === st.svg)) {
        if (st.sel.length) { ev.preventDefault(); doDeleteSel(); }
        return;
      }
      // printable key: letters by physical key (works on an Arabic layout), digits and signs as typed
      var ch = null;
      if (/^Key[A-Z]$/.test(ev.code || '')) ch = ev.code.slice(3);
      else if (ev.key && ev.key.length === 1 && /[0-9@<,.\-٠-٩٫،]/.test(ev.key)) ch = ev.key;
      else if (CODE_KEYS[ev.code] && ev.key && ev.key.length === 1) ch = ev.key;
      if (ch) {
        ev.preventDefault();
        st.cmdInput.value += ch;
        try { st.cmdInput.focus({ preventScroll: true }); } catch (err) { st.cmdInput.focus(); }
      }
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
      var saved = UA.storage.get('cad.set', null);
      if (saved && typeof saved === 'object') {
        if (M.LAYERS.indexOf(saved.layer) >= 0) st.set.layer = saved.layer;
        if (saved.sides >= 3 && saved.sides <= 64) st.set.sides = Math.round(saved.sides);
        if (saved.offset > 0) st.set.offset = saved.offset;
      }
      function saveSet() { UA.storage.set('cad.set', { layer: st.set.layer, sides: st.set.sides, offset: st.set.offset }); }
      var layerSel = UA.select({
        id: uid + '-layer', label: UA.t('cad.set.layer'), value: st.set.layer,
        options: M.LAYERS.map(function (id) { return { value: id, label: UA.t('cad.layer.' + id) }; }),
        onChange: function (v) { st.set.layer = v; saveSet(); }
      });
      return UA.h('section', { class: 'cad-panel' },
        UA.h('h2', { class: 'cad-panel-title' }, UA.t('cad.set.title')),
        grid,
        layerSel,
        UA.h('div', { class: 'grid-2' },
          numField(UA.t('cad.set.sides'), '', st.set.sides, function (v) {
            st.set.sides = Math.max(3, Math.min(64, Math.round(v))); saveSet(); renderHint(); renderCanvas();
          }),
          numField(UA.t('cad.set.offset'), 'mm', st.set.offset, function (v) {
            st.set.offset = v; saveSet(); if (st.cmd && st.cmd.name === 'offset') st.cmd.data.dist = v; renderHint();
          })),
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
