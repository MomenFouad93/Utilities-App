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
  var CT = UA.cad.commands.table, CA = UA.cad.commands.aliases;   // v1.5 command table (js/cad/commands.js)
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
  // v1.5: every ribbon button. id -> [label key, shortcut]
  var TOOL_INFO = {};
  TOOLS.forEach(function (t) { TOOL_INFO[t[0]] = [t[1], t[2]]; });
  [['ellipse', 'EL'], ['mtext', 'MT'], ['leader', 'LE'], ['dimlin', 'DLI'], ['dimang', 'DAN'], ['dimrad', 'DRA'], ['dimdia', 'DDI'],
    ['hatch', 'H'], ['area', 'AA'], ['list', 'LI'], ['id', 'ID'], ['stretch', 'S'], ['extend', 'EX'], ['fillet', 'F'], ['chamfer', 'CHA'],
    ['break', 'BR'], ['join', 'J'], ['array', 'AR'], ['matchprop', 'MA'], ['block', 'B'], ['insert', 'I'], ['group', 'G'],
    ['ungroup', 'UG'], ['fit', 'Z'], ['zoomw', 'ZW'], ['pipe', 'PIPE'], ['ucal', 'UCAL'], ['umove', 'UMOVE']].forEach(function (t) { TOOL_INFO[t[0]] = ['cad.tool.' + t[0], t[1]]; });
  TOOL_INFO.dim = ['cad.tool.dimAligned', 'DIM'];
  var SAVED_SET = ['t', 'doorW', 'winW', 'pipeSize', 'pipeArrows', 'layer', 'sides', 'offset', 'filletR', 'chamD', 'chamD2', 'polarInc', 'textH', 'hatchPat', 'hatchScale', 'hatchAng',
    'arRows', 'arCols', 'arDx', 'arDy', 'arN', 'arAng', 'insScale', 'insRot', 'lastBlock'];
  var HATCH_PATS = ['SOLID', 'ANSI31', 'ANSI37', 'DOTS'];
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
    'cad.snap.int': 'تقاطع', 'cad.snap.ins': 'نقطة إدراج', 'cad.snap.perp': 'عمودي', 'cad.snap.tan': 'مماس', 'cad.snap.near': 'أقرب نقطة'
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
    'cad.snap.int': 'Intersection', 'cad.snap.ins': 'Insertion', 'cad.snap.perp': 'Perpendicular', 'cad.snap.tan': 'Tangent', 'cad.snap.near': 'Nearest'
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
    'cad.hint.select': 'اضغط لتحديد عنصر (Shift للإضافة). اسحب نافذة: من اليسار لليمين = ما بداخلها، ومن اليمين لليسار = ما تلمسه. اسحب عنصراً محدداً أو مقابضه الزرقاء لتعديله. العجلة للتكبير، واضغط العجلة واسحب للتحريك. على شاشة اللمس: اسحب مكاناً فارغاً لتحريك العرض.',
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
    'cad.hint.select': 'Click to select (Shift adds). Drag a window: left to right = inside, right to left = crossing. Drag a selected object or its blue grips to edit. Wheel zooms, press the wheel and drag to pan. On a touch screen, drag empty space to pan.',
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

  /* ---------- strings: v1.5 workspace, commands, layers, blocks, DXF, utilities ---------- */
  UA.addStrings('ar', {
    'cad.tab.home': 'الرئيسية', 'cad.tab.annotate': 'التعليقات والأبعاد', 'cad.tab.insert': 'إدراج', 'cad.tab.util': 'المرافق', 'cad.tab.view': 'العرض',
    'cad.grp.text': 'نص', 'cad.grp.dims': 'أبعاد', 'cad.grp.hatch': 'تهشير', 'cad.grp.inquiry': 'استعلام', 'cad.grp.blocks': 'بلوكات ومجموعات',
    'cad.grp.dxf': 'DXF (أوتوكاد)', 'cad.grp.util': 'أدوات المرافق', 'cad.grp.view': 'العرض',
    'cad.tool.ellipse': 'قطع ناقص', 'cad.tool.mtext': 'نص متعدد الأسطر', 'cad.tool.leader': 'سهم توضيح', 'cad.tool.dimAligned': 'بعد مائل',
    'cad.tool.dimlin': 'بعد أفقي/رأسي', 'cad.tool.dimang': 'بعد زاوي', 'cad.tool.dimrad': 'نصف قطر', 'cad.tool.dimdia': 'قطر',
    'cad.tool.hatch': 'تهشير', 'cad.tool.area': 'مساحة', 'cad.tool.list': 'خصائص (LIST)', 'cad.tool.id': 'إحداثي نقطة',
    'cad.tool.stretch': 'مط', 'cad.tool.extend': 'مد', 'cad.tool.fillet': 'تدوير ركن', 'cad.tool.chamfer': 'شطف ركن', 'cad.tool.break': 'كسر',
    'cad.tool.join': 'دمج', 'cad.tool.array': 'مصفوفة', 'cad.tool.matchprop': 'نسخ الخصائص', 'cad.tool.block': 'إنشاء بلوك',
    'cad.tool.insert': 'إدراج بلوك', 'cad.tool.group': 'تجميع', 'cad.tool.ungroup': 'فك التجميع', 'cad.tool.fit': 'ملاءمة الرسم',
    'cad.tool.zoomw': 'تكبير نافذة', 'cad.grp.open': 'فتح رسمة', 'cad.open.btn': 'فتح رسمة', 'cad.open.img': 'صورة',
    'cad.open.title': 'افتح ملف DXF أو PDF أو صورة. ملف DWG: احفظه DXF أولاً.',
    'cad.open.dwg': 'ملف DWG صيغة مغلقة خاصة بأوتوكاد ولا يمكن قراءتها داخل المتصفح. احفظه DXF ثم افتحه هنا: من أوتوكاد SAVEAS ← AutoCAD 2000/LT2000 DXF أو أي إصدار DXF، أو مجاناً ببرنامج ODA File Converter (يحوّل DWG إلى DXF دفعة واحدة)، أو LibreCAD (افتح DWG واحفظه DXF).',
    'cad.open.unknown': 'نوع الملف غير مدعوم: {name}. الأنواع: DXF أو PDF أو صورة (PNG/JPG).',
    'cad.pdf.title': 'فتح ملف PDF', 'cad.pdf.loading': 'جاري قراءة الملف...', 'cad.pdf.reading': 'جاري تحويل الصفحة...',
    'cad.pdf.page': 'الصفحة', 'cad.pdf.scale': 'مقياس الرسم في الملف',
    'cad.pdf.hint': 'عدد الصفحات {n}. «كعناصر رسم» يحول خطوط الملف ونصوصه لعناصر تقدر تعدلها وتقيس عليها (لملفات PDF المُصدَّرة من أوتوكاد). «كصورة للتتبع» يضع الصفحة تحت الرسم (مناسب للمسح الضوئي). اكتب مقياس الرسمة الأصلي لتظهر بمقاسها الحقيقي.',
    'cad.pdf.asObjects': 'كعناصر رسم', 'cad.pdf.asImage': 'كصورة للتتبع',
    'cad.pdf.bad': 'تعذرت قراءة ملف PDF (قد يكون تالفاً أو محمياً بكلمة سر).', 'cad.pdf.noLib': 'تعذر تحميل قارئ PDF المدمج.',
    'cad.pdf.empty': 'لا توجد خطوط أو نصوص في هذه الصفحة.', 'cad.pdf.scanned': 'هذه الصفحة صورة ممسوحة بلا خطوط: استخدم «كصورة للتتبع».',
    'cad.pdf.done': 'تم إدراج {n} عنصر من PDF ({p} خط، {f} تعبئة، {t} نص) على الطبقة «{layer}» بمقياس 1:{s}',
    'cad.pdf.capped': 'الصفحة كبيرة جداً؛ تم إدراج أول {n} عنصر فقط.', 'cad.pdf.hasImages': 'في الصفحة {n} صورة لم تُحوَّل؛ لرؤيتها استخدم «كصورة للتتبع».',
    'cad.pdf.imgDone': 'تم وضع الصفحة كصورة تحت الرسم بمقياس 1:{s}. للتصحيح استخدم «معايرة المقياس».', 'cad.grp.under': 'صورة للتتبع', 'cad.under.add': 'إدراج صورة', 'cad.tool.ucal': 'معايرة المقياس', 'cad.tool.umove': 'نقل الصورة',
    'cad.under.opacity': 'شفافية الصورة', 'cad.under.remove': 'إزالة الصورة', 'cad.under.bad': 'الملف ليس صورة (PNG أو JPG).',
    'cad.under.done': 'تم إدراج الصورة تحت الرسم. استخدم «معايرة المقياس»: اضغط نقطتين على بعد معروف في الصورة واكتب طوله الحقيقي.',
    'cad.under.noKeep': 'الصورة كبيرة على الحفظ التلقائي؛ ستظهر حتى تغلق الصفحة. احفظ المشروع (JSON) للاحتفاظ بها.',
    'cad.err.noUnderlay': 'لا توجد صورة. استخدم «إدراج صورة» أولاً.', 'cad.p.ucal1': 'معايرة: اضغط أول نقطة لبعد معروف على الصورة.',
    'cad.p.ucal2': 'اضغط النقطة الثانية.', 'cad.p.ucalD': 'اكتب الطول الحقيقي بين النقطتين (مم) ثم Enter:', 'cad.msg.ucal': 'تم ضبط مقياس الصورة (× {k})', 'cad.tool.pipe': 'خط خدمة (مواسير/كابلات)', 'cad.set.pipeSize': 'المقاس في الوسم (DN100 مثلاً)', 'cad.set.pipeArrows': 'أسهم الاتجاه',
    'cad.p.pipe1': 'خط خدمة على الطبقة الحالية، الوسم «{tag}». أول نقطة:', 'cad.p.pipeNext': 'النقطة التالية، Enter للإنهاء (الوسم «{tag}»).', 'cad.tool.paste': 'لصق',
    'cad.type.ellipse': 'قطع ناقص', 'cad.type.hatch': 'تهشير', 'cad.type.insert': 'بلوك', 'cad.type.dimlin': 'بعد خطي',
    'cad.type.dimang': 'بعد زاوي', 'cad.type.dimrad': 'بعد نصف قطر / قطر', 'cad.type.leader': 'سهم توضيح',
    'cad.palette.piping': 'محابس وأجهزة قياس',
    'cad.aid.polar': 'تتبع الزوايا (F10)', 'cad.aidS.grid': 'شبكة F9', 'cad.aidS.ortho': 'Ortho F8', 'cad.aidS.polar': 'زوايا F10', 'cad.aidS.osnap': 'التقاط F3',
    'cad.zoomIn': 'تكبير', 'cad.zoomOut': 'تصغير', 'cad.focus': 'وضع التركيز',
    'cad.pal.props': 'الخصائص', 'cad.pal.blocks': 'البلوكات',
    'cad.prop.layer': 'الطبقة', 'cad.prop.colour': 'اللون', 'cad.prop.lt': 'نوع الخط', 'cad.prop.lw': 'سُمك الخط',
    'cad.prop.byLayer': 'حسب الطبقة (ByLayer)', 'cad.prop.custom': 'لون خاص', 'cad.prop.radius': 'نصف القطر',
    'cad.layer.current': 'الطبقة الحالية', 'cad.layer.on': 'ظاهر', 'cad.layer.lock': 'قفل', 'cad.layer.name': 'اسم الطبقة',
    'cad.layer.newName': 'اسم طبقة جديدة', 'cad.layer.add': 'إضافة طبقة', 'cad.layer.delete': 'حذف الطبقة',
    'cad.status.layer': 'الطبقة: {l}',
    'cad.blk.none': 'لا توجد بلوكات. حدّد عناصر واستخدم «إنشاء بلوك» (B).', 'cad.blk.count': 'مستخدم {n} مرة · {k} عنصر',
    'cad.blk.delete': 'حذف البلوك', 'cad.blk.note': 'المقياس والدوران هنا يُطبَّقان على الإدراج الجديد. التفكيك (X) يحول البلوك لعناصره.',
    'cad.set.filletR': 'نصف قطر التدوير', 'cad.set.chamD': 'مسافة الشطف', 'cad.set.chamD2': 'مسافة الشطف الثانية', 'cad.set.polarInc': 'زاوية التتبع',
    'cad.set.hatchPat': 'نمط التهشير', 'cad.set.hatchScale': 'مقياس التهشير', 'cad.set.hatchAng': 'زاوية التهشير',
    'cad.set.arrayH': 'المصفوفة', 'cad.set.arRows': 'صفوف', 'cad.set.arCols': 'أعمدة', 'cad.set.arDx': 'مسافة الأعمدة', 'cad.set.arDy': 'مسافة الصفوف',
    'cad.set.arN': 'عدد العناصر (دائرية)', 'cad.set.arAng': 'زاوية الملء', 'cad.set.archH': 'جدران وأبواب', 'cad.set.insScale': 'مقياس الإدراج', 'cad.set.insRot': 'زاوية الإدراج',
    'cad.cmd.word': 'الأمر: {c}',
    'cad.te.hint1': 'Enter وضع النص · Esc إلغاء', 'cad.blk.rename': 'اسم البلوك (للتغيير)', 'cad.te.label': 'النص', 'cad.te.ok': 'وضع النص', 'cad.te.hint': 'Enter سطر جديد · Ctrl+Enter وضع · Esc إلغاء',
    'cad.p.elC': 'مركز القطع الناقص:', 'cad.p.elAxis': 'نهاية المحور الأول:', 'cad.p.elOther': 'المحور الثاني: اضغط أو اكتب المسافة.',
    'cad.p.mtext': 'اضغط مكان النص، ثم اكتب.', 'cad.p.hatch': 'اضغط داخل شكل مغلق (أو على حدّه) لتهشيره بنمط {pat}. Enter إنهاء.',
    'cad.p.extend': 'اضغط قرب طرف الخط أو القوس المراد مدّه لأقرب حد.',
    'cad.p.fillet1': 'اختر الخط الأول (نصف القطر الحالي {r}). اكتب R لتغييره.', 'cad.p.cham1': 'اختر الخط الأول (مسافة الشطف {r}). اكتب D لتغييرها.',
    'cad.p.corner2': 'الركن المقابل: اضغط أو اكتب @عرض,ارتفاع (مثلاً @4000,3000).',
    'cad.p.line2': 'اختر الخط الثاني.', 'cad.p.chamD2': 'مسافة الشطف الثانية <{v}>:',
    'cad.p.filletR': 'اكتب نصف قطر التدوير (0 = ركن حاد):', 'cad.p.chamD': 'اكتب مسافة الشطف:',
    'cad.p.break1': 'اختر العنصر عند نقطة الكسر الأولى.', 'cad.p.break2': 'النقطة الثانية (Enter = كسر في نفس النقطة).',
    'cad.p.str1': 'المط: الركن الأول لنافذة التقاطع.', 'cad.p.str2': 'الركن الثاني (الرؤوس داخل النافذة هي اللي هتتحرك).',
    'cad.p.arKind': 'نوع المصفوفة: R مستطيلة / PO دائرية <R>', 'cad.p.arRows': 'عدد الصفوف <{v}>:', 'cad.p.arCols': 'عدد الأعمدة <{v}>:',
    'cad.p.arDx': 'المسافة بين الأعمدة <{v}>:', 'cad.p.arDy': 'المسافة بين الصفوف <{v}>:', 'cad.p.arCenter': 'مركز المصفوفة الدائرية:',
    'cad.p.arCount': 'عدد العناصر <{v}>:', 'cad.p.arTotal': 'زاوية الملء <{v}>:',
    'cad.p.maSrc': 'اختر العنصر المصدر.', 'cad.p.maDst': 'اختر العناصر اللي تاخد نفس الخصائص. Enter إنهاء.',
    'cad.p.blockBase': 'نقطة الأساس للبلوك:', 'cad.p.blockName': 'اسم البلوك <{name}>:',
    'cad.p.insName': 'اسم البلوك <{name}> (الموجود: {list}):', 'cad.p.insPt': 'نقطة إدراج {name} (مقياس {s}، زاوية {r}°). Enter إنهاء.',
    'cad.p.dimPos': 'مكان خط البعد:', 'cad.p.dan1': 'اختر الخط الأول للزاوية.', 'cad.p.dan2': 'اختر الخط الثاني.',
    'cad.p.dimCirc': 'اختر دائرة أو قوس.', 'cad.p.le1': 'رأس السهم:', 'cad.p.leNext': 'النقطة التالية (Enter لكتابة النص).',
    'cad.p.area1': 'أول نقطة للمساحة (أو اكتب O لاختيار شكل).', 'cad.p.areaNext': 'النقطة التالية، Enter للحساب.', 'cad.p.areaObj': 'اختر شكلاً مغلقاً.',
    'cad.p.id': 'اضغط نقطة لمعرفة إحداثياتها.', 'cad.p.zw1': 'الركن الأول لنافذة التكبير.', 'cad.p.paste': 'نقطة اللصق:',
    'cad.msg.joined': 'تم دمج {n} عنصر في خط متعدد واحد', 'cad.msg.blockMade': 'تم إنشاء البلوك {name}',
    'cad.msg.grouped': 'تم تجميع {n} عنصر ({g})', 'cad.msg.ungrouped': 'تم فك تجميع {n} عنصر',
    'cad.msg.area': 'المساحة = {a} م² · المحيط = {p} م', 'cad.msg.id': 'X = {x}  Y = {y}', 'cad.msg.copied': 'تم نسخ {n} عنصر (Ctrl+V للصق)',
    'cad.lst.layer': 'الطبقة', 'cad.lst.colour': 'اللون', 'cad.lst.lt': 'نوع الخط', 'cad.lst.area': 'المساحة', 'cad.lst.group': 'المجموعة',
    'cad.err.extendType': 'المد يعمل على الخطوط والخطوط المتعددة المفتوحة والأقواس.', 'cad.err.extendNone': 'لا يوجد حد يمكن المد إليه في هذا الاتجاه.',
    'cad.err.filletType': 'التدوير والشطف يعملان على خطين مستقيمين.', 'cad.err.filletSame': 'اختر خطاً مختلفاً.',
    'cad.err.parallel': 'الخطان متوازيان.', 'cad.err.filletBig': 'نصف القطر أو المسافة أكبر من الخطين.',
    'cad.err.breakClosed': 'نقطتا الكسر متطابقتان على شكل مغلق.', 'cad.err.breakEnd': 'لا يمكن الكسر عند طرف العنصر.',
    'cad.err.breakType': 'الكسر يعمل على الخطوط والخطوط المتعددة والدوائر والأقواس.', 'cad.err.joinNone': 'لا توجد عناصر متلامسة للدمج.',
    'cad.err.blockName': 'اسم البلوك غير صالح.', 'cad.err.blockExists': 'يوجد بلوك بنفس الاسم: {name}',
    'cad.err.unknownBlock': 'بلوك غير موجود: {block}', 'cad.err.noBlocks': 'لا توجد بلوكات بعد. أنشئ بلوكاً بالأمر B.',
    'cad.err.layerExists': 'توجد طبقة بنفس الاسم: {name}', 'cad.err.layerName': 'اسم الطبقة غير صالح أو مكرر: {name}',
    'cad.err.layerBuiltIn': 'لا يمكن حذف طبقة أساسية.', 'cad.err.layerUsed': 'الطبقة {name} عليها عناصر. انقلها أولاً.',
    'cad.err.hatchNone': 'لم يُعثر على حد مغلق هنا.', 'cad.err.arCount': 'العدد بين 1 و500.', 'cad.err.areaObj': 'هذا العنصر ليس شكلاً مغلقاً.',
    'cad.err.danLines': 'البعد الزاوي يحتاج خطين.', 'cad.err.dimCirc': 'اختر دائرة أو قوساً.', 'cad.err.clipEmpty': 'الحافظة فارغة. حدّد ثم Ctrl+C.',
    'cad.err.quota': 'الرسم كبير على الحفظ التلقائي في المتصفح. احفظ المشروع (JSON) من «الملف والتصدير».',
    'cad.dxf.import': 'فتح DXF', 'cad.dxf.export': 'تصدير DXF', 'cad.dxf.bad': 'الملف ليس DXF صالحاً (نصي ASCII).',
    'cad.dxf.empty': 'لم يُعثر على عناصر يمكن قراءتها في الملف.', 'cad.dxf.done': 'تم إدراج {n} عنصر من DXF (الوحدة: {u})',
    'cad.dxf.skipped': 'عناصر لم تُقرأ: {list}', 'cad.dxf.renamed': 'تمت إعادة تسمية {n} بلوك لتكرار الاسم.', 'cad.dxf.rejected': '{n} عنصر رُفض لعدم صلاحيته.',
    'cad.util.layers': 'طبقات الخدمات', 'cad.util.layersDone': 'تمت إضافة {n} طبقة (CHWS, CHWR, HWS, CA, PW, WFI, ...)',
    'cad.util.layersNone': 'طبقات الخدمات موجودة بالفعل.', 'cad.util.bom': 'قائمة المعدات والأطوال (CSV)', 'cad.util.bomNone': 'لا توجد معدات أو بلوكات في الرسم.',
    'cad.util.rooms': 'جدول الغرف والمساحات (CSV)', 'cad.util.roomsNone': 'لا توجد غرف (مستطيلات أو أشكال مغلقة على طبقة الجدران).',
    'cad.csv.item': 'البند', 'cad.csv.code': 'الكود', 'cad.csv.cat': 'الفئة', 'cad.csv.size': 'المقاس (مم)', 'cad.csv.layer': 'الطبقة', 'cad.csv.qty': 'العدد',
    'cad.csv.runs': 'أطوال خطوط الخدمات', 'cad.csv.run': 'خط خدمة', 'cad.csv.lenM': 'الطول (م)', 'cad.csv.tags': 'الأكواد (Tags)', 'cad.prop.tag': 'كود المعدة (Tag) مثل P-101', 'cad.prop.note': 'وصف / Duty (مثل 50 m³/h @ 3 bar)', 'cad.csv.room': 'الغرفة', 'cad.csv.area': 'المساحة (م²)', 'cad.csv.perim': 'المحيط (م)', 'cad.csv.total': 'الإجمالي',
    'cad.cmd.keys': 'رسم: L خط، PL متعدد، REC مستطيل، C دائرة، A قوس، EL قطع ناقص، SPL منحنى، POL مضلع، SK حر، W جدار، T نص، MT نص متعدد، H تهشير. تعديل: M نقل، CO نسخ، RO تدوير، MI انعكاس، SC تكبير، S مط، O إزاحة، TR قص، EX مد، F تدوير ركن، CHA شطف، BR كسر، J دمج، AR مصفوفة، X تفكيك، MA نسخ خصائص، E حذف. بلوكات: B إنشاء، I إدراج، G تجميع، UG فك. أبعاد: DIM مائل، DLI أفقي/رأسي، DAN زاوي، DRA نصف قطر، DDI قطر، LE سهم. استعلام: DI مسافة، AA مساحة، LI خصائص، ID نقطة. عرض: Z ملاءمة، ZW نافذة. Ctrl+Z/Y تراجع/إعادة، Ctrl+C/V نسخ/لصق، Ctrl+A تحديد الكل. F3 التقاط، F8 Ortho، F9 شبكة، F10 زوايا. Enter أو مسافة أو كليك يمين = إنهاء، Esc = إلغاء، العجلة = تكبير، ضغط العجلة والسحب = تحريك.'
  });
  UA.addStrings('en', {
    'cad.tab.home': 'Home', 'cad.tab.annotate': 'Annotate', 'cad.tab.insert': 'Insert', 'cad.tab.util': 'Utilities', 'cad.tab.view': 'View',
    'cad.grp.text': 'Text', 'cad.grp.dims': 'Dimensions', 'cad.grp.hatch': 'Hatch', 'cad.grp.inquiry': 'Inquiry', 'cad.grp.blocks': 'Blocks and groups',
    'cad.grp.dxf': 'DXF (AutoCAD)', 'cad.grp.util': 'Utilities tools', 'cad.grp.view': 'View',
    'cad.tool.ellipse': 'Ellipse', 'cad.tool.mtext': 'Multiline text', 'cad.tool.leader': 'Leader', 'cad.tool.dimAligned': 'Aligned',
    'cad.tool.dimlin': 'Linear', 'cad.tool.dimang': 'Angular', 'cad.tool.dimrad': 'Radius', 'cad.tool.dimdia': 'Diameter',
    'cad.tool.hatch': 'Hatch', 'cad.tool.area': 'Area', 'cad.tool.list': 'List', 'cad.tool.id': 'ID point',
    'cad.tool.stretch': 'Stretch', 'cad.tool.extend': 'Extend', 'cad.tool.fillet': 'Fillet', 'cad.tool.chamfer': 'Chamfer', 'cad.tool.break': 'Break',
    'cad.tool.join': 'Join', 'cad.tool.array': 'Array', 'cad.tool.matchprop': 'Match prop.', 'cad.tool.block': 'Create block',
    'cad.tool.insert': 'Insert block', 'cad.tool.group': 'Group', 'cad.tool.ungroup': 'Ungroup', 'cad.tool.fit': 'Zoom extents',
    'cad.tool.zoomw': 'Zoom window', 'cad.grp.open': 'Open drawing', 'cad.open.btn': 'Open drawing', 'cad.open.img': 'image',
    'cad.open.title': 'Open a DXF, PDF or image file. DWG: save it as DXF first.',
    'cad.open.dwg': 'DWG is AutoCAD\'s closed format and cannot be read in the browser. Save it as DXF, then open it here: in AutoCAD use SAVEAS and pick a DXF version; free: ODA File Converter (converts DWG to DXF in one go) or LibreCAD (open the DWG, save as DXF).',
    'cad.open.unknown': 'File type not supported: {name}. Use DXF, PDF or an image (PNG/JPG).',
    'cad.pdf.title': 'Open a PDF', 'cad.pdf.loading': 'Reading the file...', 'cad.pdf.reading': 'Converting the page...',
    'cad.pdf.page': 'Page', 'cad.pdf.scale': 'Drawing scale in the file',
    'cad.pdf.hint': '{n} page(s). "As drawing objects" turns the lines and text of the file into objects you can edit and measure (for PDFs exported from CAD). "As image to trace" puts the page under the drawing (for scans). Type the scale of the original drawing so it comes in at real size.',
    'cad.pdf.asObjects': 'As drawing objects', 'cad.pdf.asImage': 'As image to trace',
    'cad.pdf.bad': 'The PDF could not be read (damaged or password protected).', 'cad.pdf.noLib': 'The built-in PDF reader could not be loaded.',
    'cad.pdf.empty': 'No lines or text on this page.', 'cad.pdf.scanned': 'This page is a scanned image without lines: use "As image to trace".',
    'cad.pdf.done': '{n} objects from the PDF ({p} lines, {f} fills, {t} texts) on layer "{layer}" at 1:{s}',
    'cad.pdf.capped': 'The page is very large; only the first {n} objects were brought in.', 'cad.pdf.hasImages': 'The page holds {n} image(s) that were not converted; use "As image to trace" to see them.',
    'cad.pdf.imgDone': 'Page placed as an image under the drawing at 1:{s}. To correct it, use Calibrate scale.', 'cad.grp.under': 'Image to trace', 'cad.under.add': 'Insert image', 'cad.tool.ucal': 'Calibrate scale', 'cad.tool.umove': 'Move image',
    'cad.under.opacity': 'Image opacity', 'cad.under.remove': 'Remove image', 'cad.under.bad': 'The file is not an image (PNG or JPG).',
    'cad.under.done': 'Image placed under the drawing. Use Calibrate scale: click two points a known distance apart on the image and type the real length.',
    'cad.under.noKeep': 'The image is too large for the autosave; it stays until you close the page. Save the project (JSON) to keep it.',
    'cad.err.noUnderlay': 'No image yet. Use Insert image first.', 'cad.p.ucal1': 'Calibrate: click the first point of a known distance on the image.',
    'cad.p.ucal2': 'Click the second point.', 'cad.p.ucalD': 'Type the real length between the two points (mm), then Enter:', 'cad.msg.ucal': 'Image scale set (x {k})', 'cad.tool.pipe': 'Service line (pipe/cable)', 'cad.set.pipeSize': 'Size in the tag (e.g. DN100)', 'cad.set.pipeArrows': 'Flow arrows',
    'cad.p.pipe1': 'Service line on the current layer, tag "{tag}". First point:', 'cad.p.pipeNext': 'Next point, Enter to finish (tag "{tag}").', 'cad.tool.paste': 'Paste',
    'cad.type.ellipse': 'Ellipse', 'cad.type.hatch': 'Hatch', 'cad.type.insert': 'Block', 'cad.type.dimlin': 'Linear dimension',
    'cad.type.dimang': 'Angular dimension', 'cad.type.dimrad': 'Radius / diameter', 'cad.type.leader': 'Leader',
    'cad.palette.piping': 'Valves and instruments',
    'cad.aid.polar': 'Polar tracking (F10)', 'cad.aidS.grid': 'GRID F9', 'cad.aidS.ortho': 'ORTHO F8', 'cad.aidS.polar': 'POLAR F10', 'cad.aidS.osnap': 'OSNAP F3',
    'cad.zoomIn': 'Zoom in', 'cad.zoomOut': 'Zoom out', 'cad.focus': 'Focus mode',
    'cad.pal.props': 'Properties', 'cad.pal.blocks': 'Blocks',
    'cad.prop.layer': 'Layer', 'cad.prop.colour': 'Colour', 'cad.prop.lt': 'Linetype', 'cad.prop.lw': 'Lineweight',
    'cad.prop.byLayer': 'ByLayer', 'cad.prop.custom': 'Own colour', 'cad.prop.radius': 'Radius',
    'cad.layer.current': 'current layer', 'cad.layer.on': 'On', 'cad.layer.lock': 'Lock', 'cad.layer.name': 'Layer name',
    'cad.layer.newName': 'New layer name', 'cad.layer.add': 'Add layer', 'cad.layer.delete': 'Delete layer',
    'cad.status.layer': 'Layer: {l}',
    'cad.blk.none': 'No blocks yet. Select objects and use Create block (B).', 'cad.blk.count': 'used {n} times · {k} objects',
    'cad.blk.delete': 'Delete block', 'cad.blk.note': 'Scale and rotation here apply to new inserts. Explode (X) turns an insert back into objects.',
    'cad.set.filletR': 'Fillet radius', 'cad.set.chamD': 'Chamfer distance', 'cad.set.chamD2': 'Second chamfer distance', 'cad.set.polarInc': 'Polar angle',
    'cad.set.hatchPat': 'Hatch pattern', 'cad.set.hatchScale': 'Hatch scale', 'cad.set.hatchAng': 'Hatch angle',
    'cad.set.arrayH': 'Array', 'cad.set.arRows': 'Rows', 'cad.set.arCols': 'Columns', 'cad.set.arDx': 'Column spacing', 'cad.set.arDy': 'Row spacing',
    'cad.set.arN': 'Items (polar)', 'cad.set.arAng': 'Angle to fill', 'cad.set.archH': 'Walls and doors', 'cad.set.insScale': 'Insert scale', 'cad.set.insRot': 'Insert angle',
    'cad.cmd.word': 'Command: {c}',
    'cad.te.hint1': 'Enter places the text · Esc cancels', 'cad.blk.rename': 'Block name (edit to rename)', 'cad.te.label': 'Text', 'cad.te.ok': 'Place text', 'cad.te.hint': 'Enter new line · Ctrl+Enter place · Esc cancel',
    'cad.p.elC': 'Centre of the ellipse:', 'cad.p.elAxis': 'End of the first axis:', 'cad.p.elOther': 'Other axis: click or type the distance.',
    'cad.p.mtext': 'Click where the text goes, then type.', 'cad.p.hatch': 'Click inside a closed shape (or on its edge) to hatch it with {pat}. Enter to finish.',
    'cad.p.extend': 'Click near the end of the line or arc to extend to the nearest boundary.',
    'cad.p.fillet1': 'Select the first line (radius {r}). Type R to change it.', 'cad.p.cham1': 'Select the first line (distance {r}). Type D to change it.',
    'cad.p.line2': 'Select the second line.', 'cad.p.chamD2': 'Second chamfer distance <{v}>:',
    'cad.p.filletR': 'Type the fillet radius (0 = sharp corner):', 'cad.p.chamD': 'Type the chamfer distance:',
    'cad.p.break1': 'Select the object at the first break point.', 'cad.p.break2': 'Second break point (Enter = break at the same point).',
    'cad.p.str1': 'Stretch: first corner of the crossing window.', 'cad.p.str2': 'Other corner (points inside the window move).',
    'cad.p.arKind': 'Array type: R rectangular / PO polar <R>', 'cad.p.arRows': 'Rows <{v}>:', 'cad.p.arCols': 'Columns <{v}>:',
    'cad.p.arDx': 'Column spacing <{v}>:', 'cad.p.arDy': 'Row spacing <{v}>:', 'cad.p.arCenter': 'Centre of the polar array:',
    'cad.p.arCount': 'Number of items <{v}>:', 'cad.p.arTotal': 'Angle to fill <{v}>:',
    'cad.p.maSrc': 'Select the source object.', 'cad.p.maDst': 'Select objects to receive its properties. Enter to finish.',
    'cad.p.blockBase': 'Base point of the block:', 'cad.p.blockName': 'Block name <{name}>:',
    'cad.p.insName': 'Block name <{name}> (available: {list}):', 'cad.p.insPt': 'Insertion point for {name} (scale {s}, angle {r}°). Enter to finish.',
    'cad.p.dimPos': 'Dimension line location:', 'cad.p.dan1': 'Select the first line of the angle.', 'cad.p.dan2': 'Select the second line.',
    'cad.p.dimCirc': 'Select a circle or arc.', 'cad.p.le1': 'Arrow point:', 'cad.p.leNext': 'Next point (Enter to type the text).',
    'cad.p.area1': 'First corner of the area (or type O to pick an object).', 'cad.p.areaNext': 'Next corner, Enter to calculate.', 'cad.p.areaObj': 'Select a closed object.',
    'cad.p.id': 'Click a point to read its coordinates.', 'cad.p.zw1': 'First corner of the zoom window.', 'cad.p.paste': 'Insertion point:',
    'cad.msg.joined': '{n} objects joined into one polyline', 'cad.msg.blockMade': 'Block {name} created',
    'cad.msg.grouped': '{n} objects grouped ({g})', 'cad.msg.ungrouped': '{n} objects ungrouped',
    'cad.msg.area': 'Area = {a} m² · Perimeter = {p} m', 'cad.msg.id': 'X = {x}  Y = {y}', 'cad.msg.copied': '{n} object(s) copied (Ctrl+V to paste)',
    'cad.lst.layer': 'Layer', 'cad.lst.colour': 'Colour', 'cad.lst.lt': 'Linetype', 'cad.lst.area': 'Area', 'cad.lst.group': 'Group',
    'cad.err.extendType': 'Extend works on lines, open polylines and arcs.', 'cad.err.extendNone': 'No boundary to extend to in that direction.',
    'cad.err.filletType': 'Fillet and chamfer work on two straight lines.', 'cad.err.filletSame': 'Select a different line.',
    'cad.err.parallel': 'The lines are parallel.', 'cad.err.filletBig': 'The radius or distance is larger than the lines.',
    'cad.err.breakClosed': 'Both break points are the same on a closed shape.', 'cad.err.breakEnd': 'Cannot break at the end of the object.',
    'cad.err.breakType': 'Break works on lines, polylines, circles and arcs.', 'cad.err.joinNone': 'No touching objects to join.',
    'cad.err.blockName': 'Invalid block name.', 'cad.err.blockExists': 'A block with this name exists: {name}',
    'cad.err.unknownBlock': 'Unknown block: {block}', 'cad.err.noBlocks': 'No blocks yet. Create one with B.',
    'cad.err.layerExists': 'A layer with this name exists: {name}', 'cad.err.layerName': 'Invalid or duplicate layer name: {name}',
    'cad.err.layerBuiltIn': 'A built-in layer cannot be deleted.', 'cad.err.layerUsed': 'Layer {name} has objects on it. Move them first.',
    'cad.err.hatchNone': 'No closed boundary found here.', 'cad.err.arCount': 'Enter a count from 1 to 500.', 'cad.err.areaObj': 'This object is not a closed shape.',
    'cad.err.danLines': 'An angular dimension needs two lines.', 'cad.err.dimCirc': 'Select a circle or an arc.', 'cad.err.clipEmpty': 'The clipboard is empty. Select, then Ctrl+C.',
    'cad.err.quota': 'The drawing is too large for the browser autosave. Save the project (JSON) from File and export.',
    'cad.dxf.import': 'Open DXF', 'cad.dxf.export': 'Export DXF', 'cad.dxf.bad': 'The file is not a valid ASCII DXF.',
    'cad.dxf.empty': 'No readable objects found in the file.', 'cad.dxf.done': '{n} objects imported from DXF (units: {u})',
    'cad.dxf.skipped': 'Not imported: {list}', 'cad.dxf.renamed': '{n} block(s) renamed because the name was taken.', 'cad.dxf.rejected': '{n} invalid object(s) rejected.',
    'cad.util.layers': 'Service layers', 'cad.util.layersDone': '{n} layers added (CHWS, CHWR, HWS, CA, PW, WFI, ...)',
    'cad.util.layersNone': 'The service layers are already there.', 'cad.util.bom': 'Equipment and lengths (CSV)', 'cad.util.bomNone': 'No equipment or blocks in the drawing.',
    'cad.util.rooms': 'Room and area schedule (CSV)', 'cad.util.roomsNone': 'No rooms (rectangles or closed shapes on the walls layer).',
    'cad.csv.item': 'Item', 'cad.csv.code': 'Code', 'cad.csv.cat': 'Category', 'cad.csv.size': 'Size (mm)', 'cad.csv.layer': 'Layer', 'cad.csv.qty': 'Qty',
    'cad.csv.runs': 'Service run lengths', 'cad.csv.run': 'Service run', 'cad.csv.lenM': 'Length (m)', 'cad.csv.tags': 'Tags', 'cad.prop.tag': 'Equipment tag (e.g. P-101)', 'cad.prop.note': 'Description / duty (e.g. 50 m³/h @ 3 bar)', 'cad.csv.room': 'Room', 'cad.csv.area': 'Area (m²)', 'cad.csv.perim': 'Perimeter (m)', 'cad.csv.total': 'Total',
    'cad.cmd.keys': 'Draw: L line, PL polyline, REC rectangle, C circle, A arc, EL ellipse, SPL curve, POL polygon, SK freehand, W wall, T text, MT multiline text, H hatch. Modify: M move, CO copy, RO rotate, MI mirror, SC scale, S stretch, O offset, TR trim, EX extend, F fillet, CHA chamfer, BR break, J join, AR array, X explode, MA match properties, E erase. Blocks: B create, I insert, G group, UG ungroup. Dimensions: DIM aligned, DLI linear, DAN angular, DRA radius, DDI diameter, LE leader. Inquiry: DI distance, AA area, LI list, ID point. View: Z extents, ZW window. Ctrl+Z/Y undo/redo, Ctrl+C/V copy/paste, Ctrl+A select all. F3 osnap, F8 ortho, F9 grid, F10 polar. Enter, Space or right-click = finish, Esc = cancel, wheel = zoom, press the wheel and drag = pan.'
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

  // focus mode belongs to one visit of the drawing section
  window.addEventListener('hashchange', function () { if (!/^#cad/.test(location.hash)) document.body.classList.remove('cad-focus'); });
  function mountCad(root) {
    document.body.classList.remove('cad-focus');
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
      set: { t: 200, doorW: 900, winW: 1200, text: 'Text', textH: 3, sides: 6, offset: 500, layer: 'draft',
        filletR: 0, chamD: 100, chamD2: 100, polarInc: 15, hatchPat: 'ANSI31', hatchScale: 1, hatchAng: 0,
        pipeSize: 'DN100', pipeArrows: true, arRows: 2, arCols: 3, arDx: 1000, arDy: 1000, arN: 6, arAng: 360, insScale: 1, insRot: 0, lastBlock: null },
      clip: null, hotGrip: null, gripDrag: null, dragMove: null, polarHit: null, R: null,
      cmd: null,           // current AutoCAD-style command (see the command engine below)
      aids: (function () {
        var a = UA.storage.get('cad.aids', null);
        return { ortho: !!(a && a.ortho), osnap: !(a && a.osnap === false), grid: !(a && a.grid === false), polar: !!(a && a.polar) };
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
    var warnedQuota = false;
    loadSettings();
    function currentDoc() { return st.preview || present(); }
    function persist() {
      var ok = UA.storage.set(STORE, present());
      if (!ok && !warnedQuota) { warnedQuota = true; UA.toast(UA.t('cad.err.quota')); }
      if (ok) warnedQuota = false;
    }

    // every document change goes through here, so undo covers all of them
    // merge: fold this change into the current undo step (one undo per finished command, SPEC 8.2)
    // merge folds the change into the undo step this command opened. It is only allowed while that step is still the
    // last one: after an undo, redo or another command's change, a merge becomes a new step (no earlier work is lost).
    function apply(next, merge) {
      if (!next || next === present()) return false;
      var open = st.openStep;
      var canMerge = merge && open && open.cmd === st.cmd && open.len === st.hist.past.length && open.doc === st.hist.present;
      if (canMerge) st.hist = { present: next, past: st.hist.past, future: [], limit: st.hist.limit };
      else st.hist = M.commit(st.hist, next);
      st.openStep = { cmd: st.cmd, len: st.hist.past.length, doc: st.hist.present };
      st.stickyWarn = null; st.stickyErr = null;
      selFilter();
      persist();
      renderAll();
      return true;
    }
    // the selection keeps only objects that exist and are on a visible, unlocked layer
    function selFilter() {
      var d = present();
      st.sel = st.sel.filter(function (id) { var e = M.findEntity(d, id); return !!e && M.isSelectable(d, e); });
      if (st.hotGrip && st.sel.indexOf(st.hotGrip.id) < 0) st.hotGrip = null;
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
    function curLayer() { var d = present(); return st.set.layer && d.layers[st.set.layer] ? st.set.layer : 'draft'; }
    function layerLabel(id, L) {
      L = L || present().layers[id] || {};
      return M.LAYERS.indexOf(id) >= 0 && (!L.name || L.name === id) ? UA.t('cad.layer.' + id) : String(L.name || id);
    }
    UA.cad.layerLabel = layerLabel;
    // a layer name may not repeat the name shown for another layer (built-in layers show a translated label)
    function labelTaken(name, exceptId) {
      var up = String(name || '').trim().toUpperCase(), d = present();
      return M.layerIds(d).some(function (id) {
        if (id === exceptId) return false;
        return layerLabel(id).trim().toUpperCase() === up || String(d.layers[id].name || id).trim().toUpperCase() === up ||
          (M.LAYERS.indexOf(id) >= 0 && ['ar', 'en'].some(function (lg) { return withLang(lg, function () { return UA.t('cad.layer.' + id); }).trim().toUpperCase() === up; }));
      });
    }
    function ltLabel(k) { return k === 'BYLAYER' ? UA.t('cad.prop.byLayer') : k.charAt(0) + k.slice(1).toLowerCase(); }
    function renderStatusLayer() {
      if (st.statusLayer) st.statusLayer.textContent = UA.t('cad.status.layer', { l: layerLabel(curLayer()) }) + '  ·  1:' + present().sheet.scale;
    }
    function isPointCmd(n) { return POINT_CMDS.indexOf(n) >= 0; }
    function isSelCmd(n) { return SEL_CMDS.indexOf(n) >= 0; }

    function newCmd(name) {
      var c = { name: name, step: 'first', pts: [], base: null, data: { added: [] } };
      if (CT[name]) {
        if (CT[name].sel) c.step = 'select';
        if (CT[name].start) CT[name].start(c, ctx);
        return c;
      }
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
      if (CT[c.name] && CT[c.name].prompt) { var pr = CT[c.name].prompt(c, ctx); return UA.t(pr[0], pr[1]); }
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
      // new objects: validated, added in one pass (one copy of the drawing), never inside the source's group
      if (adds && adds.length) {
        if (doc === present()) doc = M.cloneDoc(doc);
        var firstErr = null;
        adds.forEach(function (a0) {
          var e = JSON.parse(JSON.stringify(a0));
          delete e.id; delete e.group;
          e.layer = e.layer || M.defaultLayer(e);
          var errs = M.entityErrors(e, doc.layers, doc.blocks || {});
          if (errs.length) { firstErr = firstErr || errs[0]; return; }
          if (e.type === 'sym' && e.rot === undefined) e.rot = 0;
          if (e.type === 'insert') { if (e.scale === undefined) e.scale = 1; if (e.rot === undefined) e.rot = 0; }
          e.id = doc.nextId++;
          doc.entities.push(e);
          ids.push(e.id);
        });
        if (firstErr) UA.toast(UA.t(firstErr.key, firstErr.vars));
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

    /* ---------- context for the v1.5 command table (js/cad/commands.js) ---------- */
    var ctx = {
      doc: function () { return present(); },
      sel: function () { return st.sel.slice(); },
      setSel: function (ids) { st.sel = ids.slice(); renderSelection(); },
      set: st.set,
      layer: function () { return curLayer(); },
      edit: function (rm, adds, replace, merge) { return edit(rm, adds, replace, merge); },
      apply: function (doc, merge) { return apply(doc, merge); },
      restart: function () { if (st.cmd) st.cmd = newCmd(st.cmd.name); },
      done: function () { setTool('select'); },
      err: function (key, vars) { var m = UA.t(key, vars); UA.toast(m); log('! ' + m); },
      log: function (text) { log(text); st.cmdMsg.textContent = text; },
      hit: function (p, filter) { return hitAt(p, filter); },
      textEditor: function (p, text, done) { openTextEditor(p, text, done); },
      zoomBox: function (a, b) { zoomBox(a, b); },
      saveSet: function () { saveSettings(); },
      render: function () { renderAll(); },
      n: function () { return present().sheet.scale || 50; },
      // add objects that belong together as one group (edit() strips groups from copies, so this path keeps them)
      addGrouped: function (ents) {
        var doc = M.cloneDoc(present()), ids = [];
        ents.forEach(function (e0) {
          var e = JSON.parse(JSON.stringify(e0));
          e.layer = e.layer || M.defaultLayer(e);
          if (M.entityErrors(e, doc.layers, doc.blocks || {}).length) return;
          e.id = doc.nextId++; doc.entities.push(e); ids.push(e.id);
        });
        apply(doc);
        return ids;
      },
      underlay: function () { return st.underlay; },
      setUnderlay: function (u) { setUnderlay(u); },
      get clip() { return st.clip; }
    };

    // command history (last 60 lines) shown above the command line
    function log(text) {
      if (!st.histBox) return;
      st.histLines.push(String(text));
      if (st.histLines.length > 60) st.histLines.shift();
      var ln = UA.h('div', { class: 'cad-hist-line' }, String(text));
      st.histBox.appendChild(ln);
      while (st.histBox.childNodes.length > 60) st.histBox.removeChild(st.histBox.firstChild);
      st.histBox.scrollTop = st.histBox.scrollHeight;
    }

    function zoomBox(a, b) {
      var w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
      if (w < 10 || h < 10) return;
      var asp = svgAspect(), v = st.view;
      if (w / h > asp) h = w / asp; else w = h * asp;
      v.w = Math.max(200, w * 1.05); v.h = v.w / asp;
      v.x = (a.x + b.x) / 2 - v.w / 2; v.y = (a.y + b.y) / 2 - v.h / 2;
      viewChanged();
    }

    // In-place text editor (MTEXT, leader text, editing a text object): Ctrl+Enter or OK places it, Esc cancels.
    function openTextEditor(p, text, done, single) {
      closeTextEditor();
      var r = svgRect(), v = st.view, s = Math.min(r.width / v.w, r.height / v.h);
      var ox = (r.width - v.w * s) / 2 + (p.x - v.x) * s, oy = (r.height - v.h * s) / 2 + (p.y - v.y) * s;
      var ta = UA.h('textarea', { class: 'input cad-te-input', rows: '3', dir: 'auto', 'aria-label': UA.t('cad.te.label') });
      ta.value = text || '';
      var box;
      function finish(ok) { var val = ta.value; closeTextEditor(); if (ok) done(val.replace(/\r/g, '')); focusCanvas(); }
      box = UA.h('div', { class: 'cad-te', style: 'left:' + Math.max(0, Math.min(r.width - 260, ox)) + 'px;top:' + Math.max(0, Math.min(r.height - 120, oy - 10)) + 'px' },
        ta, UA.h('div', { class: 'row' },
          UA.h('button', { type: 'button', class: 'btn btn-primary cad-te-ok', onclick: function () { finish(true); } }, UA.t('cad.te.ok')),
          UA.h('button', { type: 'button', class: 'btn btn-ghost cad-te-cancel', onclick: function () { finish(false); } }, UA.t('cad.cmd.esc')),
          UA.h('span', { class: 'note' }, UA.t(single ? 'cad.te.hint1' : 'cad.te.hint'))));
      ta.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey || single)) { ev.preventDefault(); ev.stopPropagation(); finish(true); }
        else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(false); }
        ev.stopPropagation();
      });
      st.canvasWrap.appendChild(box);
      st.textEd = box;
      // the click that opened the editor would give focus back to the canvas: focus the editor after it
      var focusTa = function () { if (st.textEd === box) { try { ta.focus({ preventScroll: true }); } catch (err) { ta.focus(); } } };
      focusTa(); setTimeout(focusTa, 0); setTimeout(focusTa, 60);
    }
    function closeTextEditor() { if (st.textEd && st.textEd.parentNode) st.textEd.parentNode.removeChild(st.textEd); st.textEd = null; }

    // Clipboard inside the app: Ctrl+C copies the selection, Ctrl+V pastes at a picked point.
    function copyClip() {
      var doc = present(), ents = st.sel.map(function (id) { return M.findEntity(doc, id); }).filter(Boolean);
      if (!ents.length) { UA.toast(UA.t('cad.nothingSelected')); return; }
      var bb = null;
      ents.forEach(function (e) { var b = M.entityBounds(doc, e); if (b) bb = bb ? { minX: Math.min(bb.minX, b.minX), minY: Math.min(bb.minY, b.minY) } : b; });
      st.clip = { ents: ents.map(function (e) { var c = JSON.parse(JSON.stringify(e)); delete c.id; delete c.group; return c; }), base: bb ? { x: bb.minX, y: bb.minY } : { x: 0, y: 0 } };
      UA.toast(UA.t('cad.msg.copied', { n: ents.length }));
    }
    function selectAll() {
      var doc = present();
      st.sel = doc.entities.filter(function (e) { return M.isSelectable(doc, e); }).map(function (e) { return e.id; });
      renderSelection(); renderCanvas(); renderHint();
    }

    function startCmd(name) {
      closeTextEditor();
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
      if (st.cmd && CT[st.cmd.name] && !CT[st.cmd.name].sel && st.cmd.step !== 'select') { st.sel = []; renderSelection(); }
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
      if (CT[c.name]) {
        var def = CT[c.name];
        if (c.step === 'select') {
          if (!st.sel.length) { UA.toast(UA.t('cad.nothingSelected')); return; }
          def.selected(c, ctx);
        } else if (!(def.enter && def.enter(c, ctx))) {
          st.cmd = newCmd(c.name);
        }
        renderAll();
        return;
      }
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
          st.openStep = null;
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
      if (CT[n]) {
        if (CT[n].point && c.step !== 'select') CT[n].point(c, ctx, p.raw ? p : { x: p.x, y: p.y, raw: { x: p.x, y: p.y } });
        renderAll();
        return;
      }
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
      log(text);
      UA.toast(text);
    }

    // move / copy / rotate / mirror / scale of the selection, as one undo step
    function transformSel(kind, a, b, value, copy) {
      selFilter();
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
        var parts = e ? D.explodeAny(doc, e) : null;
        if (parts && parts.length) { remove.push(id); adds = adds.concat(parts); }
      });
      if (!remove.length) { UA.toast(UA.t('cad.err.nothingExplode')); return; }
      st.sel = [];
      edit(remove, adds);
      UA.toast(UA.t('cad.msg.exploded', { n: remove.length }));
    }

    // Typed input from the command line.
    function feedText(raw) {
      var c = st.cmd;
      st.cmdMsg.textContent = '';
      var tdef = c && CT[c.name];
      if (tdef && tdef.rawText && tdef.rawText(c) && String(raw).trim() !== '') {
        log('› ' + raw); tdef.text(c, ctx, raw); renderAll(); return;
      }
      var parsed = D.parseInput(raw);
      if (parsed.kind === 'word' && CA[parsed.w]) parsed.cmd = CA[parsed.w];
      if (parsed.kind !== 'enter') log('› ' + String(raw).trim());
      if (parsed.kind === 'enter') { finishCmd(); return; }
      if (parsed.kind === 'bad') { UA.toast(UA.t('cad.err.badInput', { t: raw })); return; }
      if (parsed.kind === 'word') {
        var chain = c && ['line', 'wall', 'pline', 'spline'].indexOf(c.name) >= 0 && c.pts.length;
        if (chain && parsed.w === 'C') { if (!closeShape()) UA.toast(UA.t('cad.err.close3')); return; }
        if (chain && parsed.w === 'U') { undoVertex(); return; }
        if (tdef && tdef.word && tdef.word(c, ctx, parsed.w)) { renderAll(); return; }
        if (parsed.cmd) { startCmd(parsed.cmd); return; }
        UA.toast(UA.t('cad.err.unknownCmd', { t: raw }));
        return;
      }
      if (!c) { UA.toast(UA.t('cad.err.needBase')); return; }
      // numbers that are not points in this step
      if ((parsed.kind === 'num' || parsed.kind === 'diam') && tdef && tdef.value && c.step !== 'select' && tdef.value(c, ctx, parsed.v, parsed.kind)) { renderAll(); return; }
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
      if (c.step === 'select' || c.step === 'pick' || c.step === 'side' || (tdef && !tdef.point)) { UA.toast(UA.t('cad.err.badInput', { t: raw })); return; }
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
        var s = D.findSnap(doc, raw, 12 / raw.s, undefined, st.cmd && (st.cmd.pts.length || st.cmd.base) ? basePoint() : null, st.aids.grid);
        if (s) { st.snapHit = s; return { x: s.x, y: s.y, s: raw.s, raw: raw }; }
      }
      var p = st.aids.grid ? M.snapPoint(raw.x, raw.y, doc.grid) : { x: raw.x, y: raw.y };
      var b = basePoint();
      st.polarHit = null;
      if (st.aids.ortho && b && st.cmd && (st.cmd.pts.length || st.cmd.base)) p = D.orthoPoint(b, p);
      else if (st.aids.polar && b && st.cmd && (st.cmd.pts.length || st.cmd.base)) {
        var pt2 = D.polarTrack(b, { x: raw.x, y: raw.y }, st.set.polarInc || 15, 3);
        if (pt2) { st.polarHit = { base: b, angle: pt2.angle }; p = { x: pt2.x, y: pt2.y }; }
      }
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
      viewChanged();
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

    /* ---------- canvas rendering (UA.cad.canvas keeps one node per entity; overlay is redrawn alone) ---------- */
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
      if (st.dragMove && (st.dragMove.dx || st.dragMove.dy)) {
        st.dragMove.ids.slice(0, 400).forEach(function (id) {
          var e0 = M.findEntity(doc, id), op = D.transformOp('move', { x: 0, y: 0 }, { x: st.dragMove.dx, y: st.dragMove.dy });
          var t0 = e0 ? D.transformEntity(e0, op.T, op.info) : null;
          if (t0) out.push(t0);
        });
      }
      if (st.gripDrag && q) {
        var ge = M.findEntity(doc, st.gripDrag.id), gn = ge ? D.applyGrip(ge, st.gripDrag.key, q) : null;
        if (gn) out.push(gn);
      }
      if (!c || !q) return out;
      if (CT[c.name]) return out.concat(CT[c.name].preview ? CT[c.name].preview(c, ctx, q) : []);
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

    function renderOverlay() {
      var R = st.R;
      if (!R) return;
      var svg = R.gOv, doc = present();
      R.clear(svg);
      var px = pxToMm();
      var gh = ghostEntity();
      if (gh) R.ghost(doc, [gh], 0.5);
      R.ghost(doc, previewEntities(), 0.55);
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
        else if (s.kind === 'perp') node = svgNode('path', { d: 'M' + (s.x - h) + ' ' + (s.y - h) + 'V' + (s.y + h) + 'H' + (s.x + h) + 'M' + (s.x - h) + ' ' + s.y + 'H' + s.x + 'V' + (s.y + h) });
        else if (s.kind === 'tan') node = svgNode('path', { d: 'M' + (s.x - h) + ' ' + (s.y - h) + 'H' + (s.x + h) + 'M' + (s.x + h * 0.8) + ' ' + s.y + 'A' + h * 0.8 + ' ' + h * 0.8 + ' 0 1 1 ' + (s.x + h * 0.79) + ' ' + (s.y - 0.01) });
        else if (s.kind === 'near') node = svgNode('path', { d: 'M' + (s.x - h) + ' ' + (s.y - h) + 'L' + (s.x + h) + ' ' + (s.y + h) + 'H' + (s.x - h) + 'L' + (s.x + h) + ' ' + (s.y - h) + 'Z' });
        else if (s.kind === 'int') node = svgNode('path', { d: 'M' + (s.x - h) + ' ' + (s.y - h) + 'L' + (s.x + h) + ' ' + (s.y + h) + 'M' + (s.x + h) + ' ' + (s.y - h) + 'L' + (s.x - h) + ' ' + (s.y + h) });
        else node = svgNode('rect', { x: s.x - h, y: s.y - h, width: 2 * h, height: 2 * h });
        Object.keys(st2).forEach(function (k2) { node.setAttribute(k2, st2[k2]); });
        svg.appendChild(node);
        readout(svg, s.x + 10 * px, s.y + 22 * px, UA.t('cad.snap.' + s.kind), '#d97706');
      }
      // dynamic readout: length and angle from the base point (radius for circles)
      if (c && q && b && (isPointCmd(c.name) || (CT[c.name] && CT[c.name].readout) || (c.base && (c.step === 'dest' || c.step === 'angle')))) {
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

    // Selection: dashed bounds and blue grips (grips for up to 60 selected objects).
    function renderSelLayer() {
      var R = st.R;
      if (!R) return;
      var g = R.gSel, doc = present(), px = pxToMm(), pad = px * 6, h = px * 4;
      R.clear(g);
      if (st.sel.length > 300) {
        var all = null;
        st.sel.forEach(function (id) {
          var e0 = M.findEntity(doc, id), b0 = e0 ? M.entityBounds(doc, e0) : null;
          if (b0) all = all ? { minX: Math.min(all.minX, b0.minX), minY: Math.min(all.minY, b0.minY), maxX: Math.max(all.maxX, b0.maxX), maxY: Math.max(all.maxY, b0.maxY) } : b0;
        });
        if (all) g.appendChild(svgNode('rect', { x: all.minX - pad, y: all.minY - pad, width: all.maxX - all.minX + 2 * pad, height: all.maxY - all.minY + 2 * pad,
          fill: 'rgba(11,110,105,0.04)', stroke: '#0b6e69', 'stroke-width': 1.2, 'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke' }));
        return;
      }
      st.sel.forEach(function (id, i) {
        var e = M.findEntity(doc, id);
        var bb = e ? M.entityBounds(doc, e) : null;
        if (!bb) return;
        g.appendChild(svgNode('rect', {
          x: bb.minX - pad, y: bb.minY - pad, width: bb.maxX - bb.minX + 2 * pad, height: bb.maxY - bb.minY + 2 * pad,
          fill: 'none', stroke: '#0b6e69', 'stroke-width': 1.2, 'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke'
        }));
        if (i >= 60 || st.cmd) return;
        D.gripsOf(e).forEach(function (gp) {
          var hot = st.hotGrip && st.hotGrip.id === id && st.hotGrip.key === gp.key;
          g.appendChild(svgNode('rect', { x: gp.x - h, y: gp.y - h, width: 2 * h, height: 2 * h, class: 'cad-grip',
            fill: hot ? '#d32f2f' : '#1e5aa8', stroke: '#ffffff', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
        });
      });
    }
    var rafOv = 0;
    function scheduleOverlay() {
      if (rafOv) return;
      rafOv = requestAnimationFrame(function () { rafOv = 0; renderOverlay(); renderHint(); });
    }
    // pan: only the viewBox moves (selection marks are in model units); zoom: marks are rebuilt at the new pixel size
    function viewChanged(panOnly) {
      if (!st.R) return;
      st.R.setView(st.view, present().grid);
      if (!panOnly) renderSelLayer();
      renderOverlay();
    }
    function renderCanvas() {
      if (!st.R) return;
      var doc = currentDoc();
      st.R.setView(st.view, doc.grid);
      st.lastRebuilt = st.R.drawDoc(doc);
      renderSelLayer();
      renderOverlay();
    }

    /* ---------- side panels and sheet preview ---------- */
    // Properties palette: layer, colour, linetype and lineweight (ByLayer or an override) for the selection,
    // plus the fields of one selected object.
    function renderSelection() {
      var box = st.selBox;
      if (!box) return;
      box.innerHTML = '';
      var doc = present();
      var ents = st.sel.map(function (id) { return M.findEntity(doc, id); }).filter(Boolean);
      if (!ents.length) { box.appendChild(UA.h('p', { class: 'note' }, UA.t('cad.sel.none'))); return; }
      box.appendChild(UA.h('p', { class: 'note' }, UA.t('cad.sel.count', { n: ents.length })));
      function same(k) { var v = ents[0][k]; return ents.every(function (e) { return e[k] === v; }) ? v : undefined; }
      function setAll(patch) {
        var next = M.cloneDoc(present()), ids = {};
        st.sel.forEach(function (id) { ids[String(id)] = true; });
        next.entities.forEach(function (e) {
          if (!ids[String(e.id)]) return;
          Object.keys(patch).forEach(function (k) { if (patch[k] === null) delete e[k]; else e[k] = patch[k]; });
        });
        apply(next);
      }
      function sel(label, cls, opts, value, onChange) {
        var s2 = UA.h('select', { class: 'input ' + cls, 'aria-label': label }, opts.map(function (o) { return UA.h('option', { value: o[0] }, o[1]); }));
        s2.value = value;
        s2.addEventListener('change', function () { onChange(s2.value); });
        return UA.h('label', { class: 'field cad-prop' }, UA.h('span', { class: 'field-label' }, label), s2);
      }
      var lay = same('layer');
      box.appendChild(sel(UA.t('cad.prop.layer'), 'cad-prop-layer',
        (lay === undefined ? [['', '—']] : []).concat(M.layerIds(doc).map(function (id) { return [id, layerLabel(id)]; })), lay === undefined ? '' : lay,
        function (v) { if (v) setAll({ layer: v }); }));
      var colV = same('color');
      var colMode = sel(UA.t('cad.prop.colour'), 'cad-prop-colmode', [['BYLAYER', UA.t('cad.prop.byLayer')], ['CUSTOM', UA.t('cad.prop.custom')]],
        colV ? 'CUSTOM' : 'BYLAYER', function (v) { setAll({ color: v === 'BYLAYER' ? null : (colV || '#d32f2f') }); });
      box.appendChild(colMode);
      if (colV) {
        var ci = UA.h('input', { type: 'color', class: 'cad-prop-col', value: colV, 'aria-label': UA.t('cad.prop.colour') });
        ci.addEventListener('change', function () { setAll({ color: ci.value }); });
        box.appendChild(ci);
      }
      var ltV = same('linetype');
      box.appendChild(sel(UA.t('cad.prop.lt'), 'cad-prop-lt', [['BYLAYER', UA.t('cad.prop.byLayer')]].concat(Object.keys(M.LINETYPES).map(function (k) { return [k, ltLabel(k)]; })),
        ltV || 'BYLAYER', function (v) { setAll({ linetype: v === 'BYLAYER' ? null : v }); }));
      var lwV = same('lw');
      box.appendChild(sel(UA.t('cad.prop.lw'), 'cad-prop-lw', [['BYLAYER', UA.t('cad.prop.byLayer')]].concat(M.LINEWEIGHTS.map(function (w) { return [String(w), UA.fmt(w, 2) + ' mm']; })),
        lwV === undefined || lwV === null ? 'BYLAYER' : String(lwV), function (v) { setAll({ lw: v === 'BYLAYER' ? null : Number(v) }); }));
      var grp = same('group');
      if (grp) box.appendChild(UA.h('p', { class: 'note' }, UA.t('cad.lst.group') + ': ' + grp));
      var actions = UA.h('div', { class: 'row' },
        UA.button(UA.t('cad.deleteSelected'), doDeleteSel, 'danger'),
        ents.length === 1 && ents[0].type === 'sym' ? UA.button(UA.t('cad.rotate'), doRotate) : null);
      if (ents.length !== 1) { box.appendChild(actions); return; }
      var e = ents[0];
      box.appendChild(UA.h('p', { class: 'mono' }, UA.t('cad.type.' + e.type)));
      function upd(patch) { apply(M.updateEntity(present(), e.id, patch)); }
      if (e.type === 'sym' || e.type === 'insert') {
        var tagF = textField(UA.t('cad.prop.tag'), e.tag || '', function (v) { upd({ tag: v.trim() || undefined }); });
        tagF.input.classList.add('cad-prop-tag'); tagF.input.setAttribute('dir', 'auto');
        var noteF = textField(UA.t('cad.prop.note'), e.note || '', function (v) { upd({ note: v.trim() || undefined }); });
        noteF.input.classList.add('cad-prop-note'); noteF.input.setAttribute('dir', 'auto');
        box.appendChild(tagF.node); box.appendChild(noteF.node);
      }
      if (e.type === 'wall') {
        box.appendChild(numField(UA.t('cad.set.wallT'), 'mm', e.t === undefined ? 200 : e.t, function (v) { upd({ t: v }); }));
      } else if (e.type === 'text' || e.type === 'leader') {
        var ta = UA.h('textarea', { class: 'input cad-prop-text', rows: '3', dir: 'auto', 'aria-label': UA.t('cad.set.text') });
        ta.value = e.text || '';
        ta.addEventListener('change', function () { upd({ text: ta.value || (e.type === 'text' ? 'Text' : '') }); });
        box.appendChild(UA.h('label', { class: 'field' }, UA.h('span', { class: 'field-label' }, UA.t('cad.set.text')), ta));
        box.appendChild(numField(UA.t('cad.set.textH'), 'mm', e.h || 3, function (v) { upd({ h: v }); }));
      } else if (e.type === 'sym') {
        var def = SYM.get(e.sym);
        if (def) {
          box.appendChild(UA.h('p', { class: 'note' }, nameOf(def)));
          def.params.forEach(function (pp) {
            var cur = e.props && e.props[pp.key] !== undefined ? e.props[pp.key] : def.defaults[pp.key];
            box.appendChild(numField(UA.lang === 'en' ? pp.en : pp.ar, 'mm', cur, function (v) {
              var props = {};
              Object.keys(e.props || {}).forEach(function (k) { props[k] = e.props[k]; });
              props[pp.key] = v;
              upd({ props: props });
            }));
          });
        }
      } else if (e.type === 'insert') {
        box.appendChild(UA.h('p', { class: 'mono' }, e.block));
        box.appendChild(numField(UA.t('cad.set.insScale'), '', e.scale || 1, function (v) { upd({ scale: v }); }));
      } else if (e.type === 'hatch') {
        box.appendChild(sel(UA.t('cad.set.hatchPat'), 'cad-prop-hpat', HATCH_PATS.map(function (h) { return [h, h]; }), e.pattern || 'ANSI31', function (v) { upd({ pattern: v }); }));
        box.appendChild(numField(UA.t('cad.set.hatchScale'), '', e.scale || 1, function (v) { upd({ scale: v }); }));
      } else if (e.type === 'circle' || e.type === 'arc') {
        box.appendChild(numField(UA.t('cad.prop.radius'), 'mm', Math.round(e.r * 100) / 100, function (v) { upd({ r: v }); }));
      } else if (e.type === 'dim') {
        box.appendChild(UA.h('p', { class: 'mono' }, M.dimensionInfo(e.x1, e.y1, e.x2, e.y2).text));
      }
      var props = D.properties(e);
      if (props.length) box.appendChild(UA.resultTable(props.map(function (x) {
        return { label: UA.t(x.key), value: x.value, unit: x.unit, digits: x.digits };
      })));
      var ar = D.areaOf(e);
      if (ar !== null && ar !== undefined) box.appendChild(UA.h('p', { class: 'mono' }, UA.t('cad.lst.area') + ': ' + UA.fmt(Math.abs(ar) / 1e6, 3) + ' m²'));
      box.appendChild(actions);
    }

    /* ---------- image underlay (trace a site plan or a photo of a drawing) ---------- */
    function validUnderlay(u) {
      if (!u || typeof u.src !== 'string' || !/^data:image\//.test(u.src)) return null;
      var n = ['x', 'y', 'w', 'h', 'opacity'].every(function (k) { return typeof u[k] === 'number' && isFinite(u[k]); });
      return n && u.w > 0 && u.h > 0 ? { src: u.src, x: u.x, y: u.y, w: u.w, h: u.h, opacity: Math.max(0.1, Math.min(1, u.opacity)) } : null;
    }
    function setUnderlay(u) {
      st.underlay = u;
      if (st.R) st.R.setUnderlay(u);
      if (u) { if (!UA.storage.set('cad.underlay', u)) { UA.storage.set('cad.underlay', null); UA.toast(UA.t('cad.under.noKeep')); } }
      else UA.storage.set('cad.underlay', null);
      if (st.underRemove) st.underRemove.disabled = !u;
      if (st.underOpacity) { st.underOpacity.disabled = !u; if (u) st.underOpacity.value = String(Math.round(u.opacity * 10) / 10); }
    }
    function importUnderlay(f) {
      if (!f) return;
      if (!/^image\//.test(f.type)) { showErrors([UA.t('cad.under.bad')]); return; }
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () {
          var v = st.view, w = v.w * 0.8, h = w * img.naturalHeight / Math.max(1, img.naturalWidth);
          if (h > v.h * 0.8) { h = v.h * 0.8; w = h * img.naturalWidth / Math.max(1, img.naturalHeight); }
          setUnderlay({ src: String(rd.result), x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w: w, h: h, opacity: 0.5 });
          log(UA.t('cad.under.done'));
          UA.toast(UA.t('cad.under.done'));
        };
        img.onerror = function () { showErrors([UA.t('cad.under.bad')]); };
        img.src = String(rd.result);
      };
      rd.readAsDataURL(f);
    }

    /* ---------- open a drawing file: DXF, PDF (objects or image), image; DWG explained ---------- */
    function openDrawingFile(f) {
      if (!f) return;
      var ext = (String(f.name).match(/\.([a-z0-9]+)$/i) || [])[1];
      ext = ext ? ext.toLowerCase() : '';
      if (ext === 'dxf') { importDxfFile(f); return; }
      if (ext === 'dwg') { showErrors([UA.t('cad.open.dwg')]); log('! ' + UA.t('cad.open.dwg')); return; }
      if (ext === 'pdf' || f.type === 'application/pdf') { openPdf(f); return; }
      if (/^image\//.test(f.type) || /^(png|jpe?g|webp|gif|bmp)$/.test(ext)) { importUnderlay(f); return; }
      showErrors([UA.t('cad.open.unknown', { name: f.name })]);
    }
    function closePdfDialog() { if (st.pdfBox && st.pdfBox.parentNode) st.pdfBox.parentNode.removeChild(st.pdfBox); st.pdfBox = null; }
    function openPdf(f) {
      closePdfDialog();
      var status = UA.h('p', { class: 'note cad-pdf-status', role: 'status' }, UA.t('cad.pdf.loading'));
      var box = UA.h('div', { class: 'cad-pdf', role: 'dialog', 'aria-label': UA.t('cad.pdf.title') },
        UA.h('strong', null, UA.t('cad.pdf.title')), UA.h('p', { class: 'mono cad-pdf-name' }, f.name), status);
      st.pdfBox = box;
      st.canvasWrap.appendChild(box);
      var rd = new FileReader();
      rd.onerror = function () { status.textContent = UA.t('cad.pdf.bad'); };
      rd.onload = function () {
        UA.cad.pdfimp.open(rd.result).then(function (pdf) {
          if (st.pdfBox !== box) return;
          box.removeChild(status);
          var pageSel = UA.h('select', { class: 'input cad-pdf-page', 'aria-label': UA.t('cad.pdf.page') });
          for (var i = 1; i <= pdf.numPages; i++) pageSel.appendChild(UA.h('option', { value: String(i) }, String(i)));
          var scaleIn = UA.h('input', { type: 'text', inputmode: 'numeric', class: 'input cad-pdf-scale', value: String(present().sheet.scale), 'aria-label': UA.t('cad.pdf.scale') });
          var msg = UA.h('p', { class: 'note cad-pdf-status', role: 'status' }, UA.t('cad.pdf.hint', { n: pdf.numPages }));
          function opts() {
            var n = Math.round(UA.num(scaleIn.value));
            if (!isFinite(n) || n < 1) { msg.textContent = UA.t('cad.invalidScale'); return null; }
            return { page: Number(pageSel.value), n: n };
          }
          function busy(on) { Array.prototype.forEach.call(box.querySelectorAll('button,select,input'), function (b) { b.disabled = on; }); }
          var bObj = UA.h('button', { type: 'button', class: 'btn btn-primary cad-pdf-objects', onclick: function () {
            var o = opts(); if (!o) return;
            busy(true); msg.textContent = UA.t('cad.pdf.reading');
            var base = String(f.name).replace(/\.pdf$/i, '').slice(0, 30), lname = 'PDF ' + base + (pdf.numPages > 1 ? ' p' + o.page : '');
            var d0 = present(), k = 1;
            while (M.addLayer(d0, k === 1 ? lname : lname + ' (' + k + ')', {}).error) k++;
            var la = M.addLayer(d0, k === 1 ? lname : lname + ' (' + k + ')', { color: '#2b2b2b' });
            UA.cad.pdfimp.pageObjects(pdf, o.page, o.n, la.id).then(function (r) {
              busy(false);
              if (!r.ents.length) { msg.textContent = UA.t(r.stats.images ? 'cad.pdf.scanned' : 'cad.pdf.empty'); return; }
              st.sel = [];
              apply(la.doc);
              edit(null, r.ents, null, true);
              closePdfDialog();
              fitView();
              var note = UA.t('cad.pdf.done', { n: r.ents.length, p: r.stats.paths, f: r.stats.fills, t: r.stats.texts, layer: lname, s: o.n });
              log(note); UA.toast(note);
              var warn = [];
              if (r.stats.capped) warn.push(UA.t('cad.pdf.capped', { n: r.ents.length }));
              if (r.stats.images) warn.push(UA.t('cad.pdf.hasImages', { n: r.stats.images }));
              if (warn.length) showWarnings(warn);
            }).catch(function () { busy(false); msg.textContent = UA.t('cad.pdf.bad'); });
          } }, UA.t('cad.pdf.asObjects'));
          var bImg = UA.h('button', { type: 'button', class: 'btn cad-pdf-image', onclick: function () {
            var o = opts(); if (!o) return;
            busy(true); msg.textContent = UA.t('cad.pdf.reading');
            UA.cad.pdfimp.pageImage(pdf, o.page, o.n, 3600).then(function (r) {
              closePdfDialog();
              setUnderlay({ src: r.src, x: 0, y: 0, w: r.wMm, h: r.hMm, opacity: 0.6 });
              zoomBox({ x: 0, y: 0 }, { x: r.wMm, y: r.hMm });
              log(UA.t('cad.pdf.imgDone', { s: o.n })); UA.toast(UA.t('cad.pdf.imgDone', { s: o.n }));
            }).catch(function () { busy(false); msg.textContent = UA.t('cad.pdf.bad'); });
          } }, UA.t('cad.pdf.asImage'));
          box.appendChild(UA.h('div', { class: 'cad-pdf-row' },
            UA.h('label', { class: 'field' }, UA.h('span', { class: 'field-label' }, UA.t('cad.pdf.page')), pageSel),
            UA.h('label', { class: 'field' }, UA.h('span', { class: 'field-label' }, UA.t('cad.pdf.scale')),
              UA.h('span', { class: 'field-row' }, UA.h('span', { class: 'unit' }, '1:'), scaleIn))));
          box.appendChild(UA.h('div', { class: 'row' }, bObj, bImg,
            UA.h('button', { type: 'button', class: 'btn btn-ghost cad-pdf-cancel', onclick: closePdfDialog }, UA.t('cad.cmd.esc'))));
          box.appendChild(msg);
        }).catch(function (err) {
          status.textContent = UA.t(/missing|load/.test(String(err && err.message)) ? 'cad.pdf.noLib' : 'cad.pdf.bad');
          box.appendChild(UA.h('button', { type: 'button', class: 'btn btn-ghost cad-pdf-cancel', onclick: closePdfDialog }, UA.t('cad.cmd.esc')));
        });
      };
      rd.readAsArrayBuffer(f);
    }

    /* ---------- DXF and utilities reports ---------- */
    function exportDxf() {
      var doc = present();
      UA.download(fileBase(doc) + '.dxf', UA.cad.dxf.exportDxf(doc), 'application/dxf');
      UA.toast(UA.t('cad.exported', { name: fileBase(doc) + '.dxf' }));
    }
    function importDxfFile(f) {
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var imp;
        try { imp = UA.cad.dxf.importDxf(String(rd.result), { scale: present().sheet.scale }); } catch (err) { showErrors([UA.t('cad.dxf.bad')]); return; }
        var m = UA.cad.dxf.mergeImport(present(), imp);
        if (!m.added) { showErrors([UA.t('cad.dxf.empty')]); return; }
        st.sel = [];
        apply(m.doc);
        fitView();
        var unk = Object.keys(imp.report.unknown).map(function (k) { return k + ' × ' + imp.report.unknown[k]; });
        var msg = UA.t('cad.dxf.done', { n: m.added, u: imp.report.units });
        log(msg);
        UA.toast(msg);
        var notes = [];
        if (unk.length) notes.push(UA.t('cad.dxf.skipped', { list: unk.join(', ') }));
        if (m.renamedBlocks) notes.push(UA.t('cad.dxf.renamed', { n: m.renamedBlocks }));
        if (m.errors) notes.push(UA.t('cad.dxf.rejected', { n: m.errors }));
        showWarnings(notes);
      };
      rd.onerror = function () { showErrors([UA.t('cad.dxf.bad')]); };
      rd.readAsText(f);
    }
    function addServiceLayers() {
      var r = UA.cad.report.serviceLayers(present());
      if (!r.added) { UA.toast(UA.t('cad.util.layersNone')); return; }
      apply(r.doc);
      UA.toast(UA.t('cad.util.layersDone', { n: r.added }));
    }
    function exportBom() {
      var rows = UA.cad.report.bom(present(), UA.lang), runs = UA.cad.report.runLengths(present());
      if (!rows.length && !runs.length) { UA.toast(UA.t('cad.util.bomNone')); return; }
      var table = [[UA.t('cad.csv.item'), UA.t('cad.csv.code'), UA.t('cad.csv.cat'), UA.t('cad.csv.size'), UA.t('cad.csv.layer'), UA.t('cad.csv.qty'), UA.t('cad.csv.tags')]]
        .concat(rows.map(function (r) { return [r.item, r.code, r.category, r.size, r.layer, r.count, (r.tags || []).join('; ')]; }));
      if (runs.length) table = table.concat([[]], [[UA.t('cad.csv.runs'), '', '', '', UA.t('cad.csv.layer'), UA.t('cad.csv.lenM')]],
        runs.map(function (r) { return [UA.t('cad.csv.run'), '', '', '', r.layer, r.length.toFixed(2)]; }));
      var csv = UA.cad.report.toCsv(table);
      UA.download(fileBase(present()) + '-bom.csv', csv, 'text/csv');
      UA.toast(UA.t('cad.exported', { name: 'BOM CSV' }));
    }
    function exportRooms() {
      var rows = UA.cad.report.rooms(present());
      if (!rows.length) { UA.toast(UA.t('cad.util.roomsNone')); return; }
      var total = rows.reduce(function (a, r) { return a + r.area; }, 0);
      var csv = UA.cad.report.toCsv([[UA.t('cad.csv.room'), UA.t('cad.csv.area'), UA.t('cad.csv.perim')]]
        .concat(rows.map(function (r) { return [r.name, r.area.toFixed(2), r.perimeter.toFixed(2)]; }))
        .concat([[UA.t('cad.csv.total'), total.toFixed(2), '']]));
      UA.download(fileBase(present()) + '-rooms.csv', csv, 'text/csv');
      UA.toast(UA.t('cad.exported', { name: 'CSV' }));
    }

    function renderSheet() {
      var doc = present();
      var sheet = M.buildSheet(doc, { labels: labelsFor(UA.lang) });
      var svgText = M.sheetToSvg(sheet).replace(/^<\?xml[^>]*\?>\s*/, '');
      st.sheetBox.innerHTML = svgText;
      st.warnBox.innerHTML = '';
      var list = msgs(sheet.warnings).concat(st.stickyWarn || []);
      if (st.stickyErr && st.stickyErr.length) st.warnBox.appendChild(UA.warnings(st.stickyErr, 'error'));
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
      st.hotGrip = null;
      st.cmd = (isPointCmd(t) || isSelCmd(t) || t === 'offset' || t === 'trim' || CT[t]) ? newCmd(t) : null;
      if (st.cmd && CT[t] && CT[t].sel && st.sel.length) { log(UA.t('cad.cmd.word', { c: t.toUpperCase() })); CT[t].selected(st.cmd, ctx); }
      else if (CT[t]) log(UA.t('cad.cmd.word', { c: t.toUpperCase() }));
      if (isPointCmd(t) || t === 'sketch' || t === 'offset' || t === 'trim' || CT[t]) st.snapHit = null;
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
      clearTimeout(st.sheetTimer);
      st.sheetTimer = setTimeout(renderSheet, 350);
      renderScaleLine();
      renderStatusLayer();
      renderHint();
    }

    /* ---------- actions ---------- */
    function doUndo() {
      if (!st.hist.past.length) { UA.toast(UA.t('cad.nothingUndo')); return; }
      st.hist = M.undo(st.hist);
      st.openStep = null;
      st.sel = [];
      persist();
      renderAll();
    }
    function doRedo() {
      if (!st.hist.future.length) { UA.toast(UA.t('cad.nothingRedo')); return; }
      st.hist = M.redo(st.hist);
      st.openStep = null;
      st.sel = [];
      persist();
      renderAll();
    }
    function doDeleteSel() {
      selFilter();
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
      var out = M.serialize(present());
      if (st.underlay) { var o = JSON.parse(out); o.underlay = st.underlay; out = JSON.stringify(o, null, 1); }
      UA.download(fileBase(present()) + '-project.json', out, 'application/json');
      UA.toast(UA.t('cad.exported', { name: 'JSON' }));
    }
    // messages from the last action (export, import); they stay until the next change to the drawing
    function showWarnings(list) {
      st.stickyWarn = list.slice();
      list.forEach(function (m) { log('! ' + m); });
      st.warnBox.innerHTML = '';
      if (list.length) st.warnBox.appendChild(UA.warnings(list, 'warn'));
    }
    function showErrors(list) {
      st.stickyErr = list.slice();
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
    // Object under the pointer. With a filter, the topmost object that passes it (e.g. only circles for DIMRADIUS).
    function hitAt(p, filter) {
      var raw = p.raw || p, doc = present(), tol = 10 / (p.s || 1);
      if (!filter) return M.hitTest(doc, raw.x, raw.y, tol);
      var order = M.drawOrder(doc);
      for (var i = order.length - 1; i >= 0; i--) {
        var e = order[i];
        if (filter(e) && M.isSelectable(doc, e) && M.hitEntity(doc, e, raw.x, raw.y, tol)) return e.id;
      }
      return null;
    }
    // add or remove an object (and the rest of its group) from the selection
    function toggleSel(hit) {
      var grp = M.expandSelection(present(), [hit]);
      if (st.sel.indexOf(hit) >= 0) return st.sel.filter(function (x) { return grp.indexOf(x) < 0; });
      return st.sel.concat(grp.filter(function (x) { return st.sel.indexOf(x) < 0; }));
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
      if (t === 'text') {
        var tp = { x: p.x, y: p.y };
        openTextEditor(tp, '', function (v) {
          if (v && v.trim()) { st.set.text = v; addEnt({ type: 'text', x: tp.x, y: tp.y, text: v, h: st.set.textH }); }
        }, true);
        return;
      }
      if (t === 'sym') { if (st.sym) placeSym(st.sym, p); return; }
      if (t === 'sketch') { st.sketch = [[p.x, p.y]]; st.drag = { mode: 'sketch' }; return; }
      if (c && isPointCmd(c.name)) { feedPoint({ x: p.x, y: p.y }); st.drag = { mode: 'draw' }; return; }

      if (c && CT[c.name] && c.step !== 'select') { feedPoint(p); return; }
      if (c && c.name === 'trim') {
        var tid = hitAt(p);
        if (tid === null) { UA.toast(UA.t('cad.nothingSelected')); return; }
        var r = D.trimEntity(doc, M.findEntity(doc, tid), p.raw);
        if (r.err) { UA.toast(UA.t(r.err)); return; }
        edit([tid], r.ents);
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

      // grips (select tool, no command): a hot grip takes this click as its new place; pressing a grip drags it
      if (!c && t === 'select' && st.hotGrip) { applyGripAt(st.hotGrip.id, st.hotGrip.key, { x: p.x, y: p.y }); return; }
      if (!c && t === 'select' && st.sel.length && st.sel.length <= 60) {
        var gpx = 7 / p.s, gHit = null;
        st.sel.some(function (sid) {
          var se = M.findEntity(doc, sid);
          if (!se || !M.isSelectable(doc, se)) return false;
          return D.gripsOf(se).some(function (gp) {
            if (Math.abs(gp.x - p.raw.x) <= gpx && Math.abs(gp.y - p.raw.y) <= gpx) { gHit = { id: sid, key: gp.key }; return true; }
            return false;
          });
        });
        if (gHit) { st.drag = { mode: 'grip', id: gHit.id, key: gHit.key }; st.gripDrag = gHit; return; }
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
          st.sel = M.expandSelection(doc, [hit]);
          st.drag = { mode: 'item', start: { x: p.x, y: p.y }, ids: st.sel.slice(), tapBase: true };
        } else {
          st.sel = toggleSel(hit);
        }
        renderSelection(); renderCanvas(); renderHint();
        return;
      }
      // mouse on an object that is not selected: a click selects it, a drag opens a selection window (as in AutoCAD);
      // dragging an object that is already selected moves it. Touch keeps press-and-drag to move.
      if (st.downAt.mouse && !ev.shiftKey && st.sel.indexOf(hit) < 0) {
        st.drag = { mode: 'box', a: p.raw, ax: ev.clientX, tapHit: hit };
        return;
      }
      if (ev.shiftKey) {
        st.sel = toggleSel(hit);
      } else if (st.sel.indexOf(hit) < 0) {
        st.sel = M.expandSelection(doc, [hit]);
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
        viewChanged(true);
        return;
      }
      if (d && d.mode === 'sketch') {
        var lastS = st.sketch[st.sketch.length - 1];
        var rp = p.raw;
        if (Math.hypot(rp.x - lastS[0], rp.y - lastS[1]) * p.s >= 2) st.sketch.push([rp.x, rp.y]);
        scheduleOverlay();
        return;
      }
      if (d && d.mode === 'box') { st.box = { a: d.a, b: p.raw, crossing: ev.clientX < d.ax }; scheduleOverlay(); return; }
      if (d && d.mode === 'item') {
        if (st.downAt && st.downAt.moved && d.ids.length) st.dragMove = { ids: d.ids, dx: p.x - d.start.x, dy: p.y - d.start.y };
        scheduleOverlay();
        return;
      }
      scheduleOverlay();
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
          var ids = M.expandSelection(present(), D.entitiesInBox(present(), box.a, box.b, box.crossing));
          st.sel = ev.shiftKey || st.cmd ? st.sel.concat(ids.filter(function (id) { return st.sel.indexOf(id) < 0; })) : ids;
        } else if (d.tapHit !== undefined) {
          st.sel = M.expandSelection(present(), [d.tapHit]);
        } else if (!st.cmd && !ev.shiftKey) {
          st.sel = [];
        }
        renderSelection(); renderCanvas(); renderHint();
        return;
      }
      if (d && d.mode === 'grip') {
        var gq = p ? { x: p.x, y: p.y } : null;
        st.gripDrag = null;
        if (down && down.moved && gq) { applyGripAt(d.id, d.key, gq); return; }
        st.hotGrip = { id: d.id, key: d.key };   // click on a grip: it turns hot, the next click places it
        renderCanvas(); renderHint();
        return;
      }
      if (d && d.mode === 'item') {
        var mv = st.dragMove;
        st.dragMove = null;
        if (mv && (mv.dx || mv.dy)) { apply(M.moveEntities(present(), mv.ids, mv.dx, mv.dy)); if (st.cmd) st.cmd = newCmd(st.cmd.name); renderHint(); return; }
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

    function applyGripAt(id, key, q) {
      var e = M.findEntity(present(), id), n2 = e ? D.applyGrip(e, key, q) : null;
      st.hotGrip = null;
      if (!n2) { renderCanvas(); return; }
      var r = {}; r[String(id)] = n2;
      edit(null, null, r);
    }
    function onCancel() {
      st.drag = null;
      st.dragMove = null; st.gripDrag = null;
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

    /* ---------- build the page: workspace (ribbon, canvas, command history and line, status bar, palettes) ---------- */
    root.appendChild(UA.h('div', { class: 'page-head cad-head' },
      UA.h('h1', null, UA.t('cad.title')),
      UA.h('p', null, UA.t('cad.intro'))));

    function toolBtn(id) {
      var info = TOOL_INFO[id] || ['cad.tool.' + id, ''];
      var b = UA.h('button', {
        type: 'button', class: 'btn cad-tool', 'aria-pressed': 'false', 'data-tool': id,
        title: info[1] ? UA.t(info[0]) + ' (' + info[1] + ')' : UA.t(info[0]),
        onclick: function () { startCmd(id); focusCanvas(); }
      }, UA.t(info[0]), info[1] ? UA.h('span', { class: 'cad-key' }, info[1]) : null);
      st.toolBtns[id] = b;
      return b;
    }
    function aidBtn(key) {
      var b = UA.h('button', {
        type: 'button', class: 'btn cad-tool cad-aid', 'aria-pressed': st.aids[key] ? 'true' : 'false', 'data-aid': key,
        title: UA.t('cad.aid.' + key), onclick: function () { toggleAid(key); focusCanvas(); }
      }, UA.t('cad.aidS.' + key));
      b.classList.toggle('is-active', !!st.aids[key]);
      st.aidBtns[key] = (st.aidBtns[key] || []).concat([b]);
      return b;
    }
    // After a toolbar click, keys (Enter, typed values) go to the drawing, not back to the button.
    function focusCanvas() { try { st.svg.focus({ preventScroll: true }); } catch (err) { /* optional */ } }
    function toggleAid(key) {
      st.aids[key] = !st.aids[key];
      if (key === 'ortho' && st.aids.ortho) st.aids.polar = false;
      if (key === 'polar' && st.aids.polar) st.aids.ortho = false;
      aidsSave();
      Object.keys(st.aidBtns).forEach(function (k) {
        st.aidBtns[k].forEach(function (b) { b.setAttribute('aria-pressed', st.aids[k] ? 'true' : 'false'); b.classList.toggle('is-active', !!st.aids[k]); });
      });
      UA.toast(UA.t(st.aids[key] ? 'cad.aid.on' : 'cad.aid.off', { name: UA.t('cad.aid.' + key) }));
      st.snapHit = null;
      renderOverlay();
    }
    // size written in the service-line tag (DN100, 4x95 mm², ...) and the flow arrows switch
    function pipeSizeField() {
      var i = UA.h('input', { type: 'text', class: 'input cad-pipe-size', value: st.set.pipeSize, 'aria-label': UA.t('cad.set.pipeSize'), title: UA.t('cad.set.pipeSize'), dir: 'ltr' });
      i.addEventListener('change', function () { st.set.pipeSize = i.value.trim(); saveSettings(); renderHint(); });
      var cb = UA.h('input', { type: 'checkbox', class: 'cad-pipe-arrows' });
      cb.checked = !!st.set.pipeArrows;
      cb.addEventListener('change', function () { st.set.pipeArrows = cb.checked; saveSettings(); });
      return UA.h('span', { class: 'cad-pipe-opts' }, i, UA.h('label', { class: 'cad-check' }, cb, UA.h('span', null, UA.t('cad.set.pipeArrows'))));
    }
    function group(nameKey, ids, extra) {
      return UA.h('div', { class: 'cad-tgroup' }, UA.h('span', { class: 'cad-tgroup-name' }, UA.t(nameKey)), ids.map(toolBtn), extra || null);
    }
    st.undoBtn = UA.button(UA.t('cad.undo'), doUndo, 'ghost');
    st.redoBtn = UA.button(UA.t('cad.redo'), doRedo, 'ghost');
    st.undoBtn.classList.add('cad-tool'); st.redoBtn.classList.add('cad-tool');
    st.undoBtn.title = UA.t('cad.undo') + ' (Ctrl+Z)'; st.redoBtn.title = UA.t('cad.redo') + ' (Ctrl+Y)';

    // symbols (Utilities tab): drag onto the drawing, or click then click
    function symStrip(cat) {
      var strip = UA.h('div', { class: 'cad-pal-strip' });
      SYM.list.filter(function (e) { return e.category === cat; }).forEach(function (e) {
        var btn = UA.h('button', {
          type: 'button', class: 'cad-sym', 'data-sym': e.id, title: UA.t('cad.footprintNote'),
          onclick: function () { if (st.justDragged) { st.justDragged = false; return; } armSym(e.id); }
        }, UA.h('span', { class: 'cad-sym-name' }, nameOf(e)),
          UA.h('span', { class: 'cad-sym-size mono' }, e.width + ' x ' + e.depth + ' mm'));
        bindPaletteDrag(btn, e.id);
        strip.appendChild(btn);
      });
      return UA.h('div', { class: 'cad-pal-group' }, UA.h('h3', null, UA.t('cad.palette.' + cat)), strip);
    }
    st.openInput = UA.h('input', { type: 'file', accept: '.dxf,.dwg,.pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp', class: 'cad-file-hidden cad-open-file', 'aria-label': UA.t('cad.open.btn') });
    st.openInput.addEventListener('change', function () { openDrawingFile(st.openInput.files && st.openInput.files[0]); st.openInput.value = ''; });
    st.underInput = UA.h('input', { type: 'file', accept: 'image/*', class: 'cad-file-hidden', 'aria-label': UA.t('cad.under.add') });
    st.underInput.addEventListener('change', function () { importUnderlay(st.underInput.files && st.underInput.files[0]); st.underInput.value = ''; });
    st.dxfInput = UA.h('input', { type: 'file', accept: '.dxf', class: 'cad-file-hidden', 'aria-label': UA.t('cad.dxf.import') });
    st.dxfInput.addEventListener('change', function () { importDxfFile(st.dxfInput.files && st.dxfInput.files[0]); st.dxfInput.value = ''; });
    var RIBBON = {
      home: [group('cad.grp.draw', ['line', 'pline', 'rect', 'circle', 'arc', 'ellipse', 'spline', 'polygon', 'sketch', 'wall', 'room', 'door', 'window']),
        group('cad.grp.modify', ['select', 'move', 'copy', 'rotate', 'mirror', 'scale', 'stretch', 'offset', 'trim', 'extend',
          'fillet', 'chamfer', 'break', 'join', 'array', 'explode', 'matchprop', 'delete'])],
      annotate: [group('cad.grp.text', ['text', 'mtext', 'leader']), group('cad.grp.dims', ['dim', 'dimlin', 'dimang', 'dimrad', 'dimdia']),
        group('cad.grp.hatch', ['hatch']), group('cad.grp.inquiry', ['measure', 'area', 'list', 'id'])],
      insert: [UA.h('div', { class: 'cad-tgroup' }, UA.h('span', { class: 'cad-tgroup-name' }, UA.t('cad.grp.open')),
          UA.h('button', { type: 'button', class: 'btn btn-primary cad-tool', 'data-act': 'open-drawing', title: UA.t('cad.open.title'), onclick: function () { st.openInput.click(); } }, UA.t('cad.open.btn')),
          st.openInput),
        group('cad.grp.blocks', ['block', 'insert', 'group', 'ungroup']),
        UA.h('div', { class: 'cad-tgroup' }, UA.h('span', { class: 'cad-tgroup-name' }, UA.t('cad.grp.dxf')),
          UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'dxf-import', onclick: function () { st.dxfInput.click(); } }, UA.t('cad.dxf.import')),
          UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'dxf-export', 'data-selftest-skip': true, onclick: exportDxf }, UA.t('cad.dxf.export')),
          st.dxfInput),
        UA.h('div', { class: 'cad-tgroup' }, UA.h('span', { class: 'cad-tgroup-name' }, UA.t('cad.grp.under')),
          UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'under-add', onclick: function () { st.underInput.click(); } }, UA.t('cad.under.add')),
          toolBtn('ucal'), toolBtn('umove'),
          st.underOpacity = UA.h('select', { class: 'input cad-under-op', 'aria-label': UA.t('cad.under.opacity'), title: UA.t('cad.under.opacity'),
            onchange: function () { if (st.underlay) setUnderlay(Object.assign({}, st.underlay, { opacity: Number(st.underOpacity.value) })); } },
            [1, 0.7, 0.5, 0.3, 0.15].map(function (o) { return UA.h('option', { value: String(o) }, Math.round(o * 100) + ' %'); })),
          st.underRemove = UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'under-remove', onclick: function () { setUnderlay(null); } }, UA.t('cad.under.remove')),
          st.underInput)],
      util: [UA.h('div', { class: 'cad-tgroup' }, UA.h('span', { class: 'cad-tgroup-name' }, UA.t('cad.grp.util')),
          toolBtn('pipe'), pipeSizeField(),
          UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'service-layers', onclick: addServiceLayers }, UA.t('cad.util.layers')),
          UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'bom', 'data-selftest-skip': true, onclick: exportBom }, UA.t('cad.util.bom')),
          UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'rooms', 'data-selftest-skip': true, onclick: exportRooms }, UA.t('cad.util.rooms'))),
        UA.h('div', { class: 'cad-syms' }, symStrip('equipment'), symStrip('piping'), symStrip('landscape'),
          UA.h('p', { class: 'note cad-pal-note' }, UA.t('cad.footprintNote')))],
      view: [group('cad.grp.view', ['fit', 'zoomw', 'pan'],
          [UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'zoom-in', onclick: function () { zoomAt(viewCentre(), 1 / 1.25); } }, '+'),
            UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'zoom-out', onclick: function () { zoomAt(viewCentre(), 1.25); } }, '−'),
            UA.h('button', { type: 'button', class: 'btn cad-tool', 'data-act': 'focus', onclick: toggleFocus }, UA.t('cad.focus'))]),
        UA.h('div', { class: 'cad-tgroup' }, UA.h('span', { class: 'cad-tgroup-name' }, UA.t('cad.grp.aids')),
          aidBtn('grid'), aidBtn('ortho'), aidBtn('polar'), aidBtn('osnap'))]
    };
    var tabBtns = {}, tabPanels = {};
    var curTab = UA.storage.get('cad.tab', 'home');
    if (!RIBBON[curTab]) curTab = 'home';
    function showTab(k) {
      curTab = k; UA.storage.set('cad.tab', k);
      Object.keys(RIBBON).forEach(function (t) {
        tabBtns[t].setAttribute('aria-selected', t === k ? 'true' : 'false');
        tabBtns[t].classList.toggle('is-active', t === k);
        tabPanels[t].hidden = t !== k;
      });
    }
    var tabRow = UA.h('div', { class: 'cad-rtabs', role: 'tablist' });
    var ribbon = UA.h('div', { class: 'cad-ribbon cad-toolbar', role: 'toolbar', 'aria-label': UA.t('cad.toolbar') });
    var quick = UA.h('div', { class: 'cad-quick' }, st.undoBtn, st.redoBtn);
    ribbon.appendChild(UA.h('div', { class: 'cad-rhead' }, quick, tabRow));
    Object.keys(RIBBON).forEach(function (k) {
      tabBtns[k] = UA.h('button', { type: 'button', role: 'tab', class: 'cad-rtab', 'data-tab': k, onclick: function () { showTab(k); } }, UA.t('cad.tab.' + k));
      tabRow.appendChild(tabBtns[k]);
      tabPanels[k] = UA.h('div', { class: 'cad-rpanel', role: 'tabpanel', 'data-tab': k }, RIBBON[k]);
      ribbon.appendChild(tabPanels[k]);
    });
    showTab(curTab);

    // canvas
    st.svg = svgNode('svg', { class: 'cad-svg', role: 'img', tabindex: '0', 'aria-label': UA.t('cad.title') });
    st.svg.style.direction = 'ltr';
    st.R = UA.cad.canvas.create(st.svg, uid);
    st.underlay = validUnderlay(UA.storage.get('cad.underlay', null));
    st.R.setUnderlay(st.underlay);
    setTimeout(function () { if (st.underRemove) st.underRemove.disabled = !st.underlay; if (st.underOpacity) st.underOpacity.disabled = !st.underlay; }, 0);
    st.canvasWrap = UA.h('div', { class: 'cad-canvas-wrap' }, st.svg);
    st.statusCursor = UA.h('span', { class: 'mono cad-cursor' });
    st.statusHint = UA.h('span', { class: 'cad-hint', role: 'status' });
    st.scaleLine = UA.h('span', { class: 'cad-scale-line' });
    st.statusLayer = UA.h('span', { class: 'cad-status-layer' });
    // command line: history, prompt, input, Enter and Esc (Enter/Esc buttons also serve touch screens)
    st.histBox = UA.h('div', { class: 'cad-hist mono', 'aria-live': 'off' });
    st.histLines = [];
    st.cmdPrompt = UA.h('div', { class: 'cad-cmd-prompt', role: 'status', 'aria-live': 'polite' });
    st.cmdInput = UA.h('input', { type: 'text', class: 'input cad-cmd-input mono', id: uid + '-cmd', autocomplete: 'off',
      autocapitalize: 'characters', spellcheck: 'false', inputmode: 'text', placeholder: UA.t('cad.cmd.placeholder'),
      'aria-label': UA.t('cad.cmd.label') });
    st.cmdMsg = UA.h('div', { class: 'cad-cmd-msg mono' });
    function submitCmd() { var v = st.cmdInput.value; st.cmdInput.value = ''; feedText(v); }
    // Ctrl+Z/Y/A/C/V and Delete: the same on the canvas and in an empty command line (focus moves there as you type)
    function shortcut(ev) {
      var k = (ev.code || '').replace('Key', '');
      if (k === 'Z' || ev.key === 'z' || ev.key === 'Z') { ev.preventDefault(); doUndo(); return true; }
      if (k === 'Y' || ev.key === 'y' || ev.key === 'Y') { ev.preventDefault(); doRedo(); return true; }
      if (k === 'C') { ev.preventDefault(); copyClip(); return true; }
      if (k === 'V') { ev.preventDefault(); if (!st.clip) UA.toast(UA.t('cad.err.clipEmpty')); else setTool('paste'); return true; }
      if (k === 'A') { ev.preventDefault(); selectAll(); return true; }
      return false;
    }
    st.cmdInput.addEventListener('keydown', function (ev) {
      if (st.cmdInput.value === '') {
        if (ev.ctrlKey || ev.metaKey) { if (shortcut(ev)) { ev.stopPropagation(); return; } }
        else if (ev.key === 'Delete' && st.sel.length && !st.cmd) { ev.preventDefault(); ev.stopPropagation(); doDeleteSel(); return; }
      }
      var tdef = st.cmd && CT[st.cmd.name];
      var spaceIsText = tdef && tdef.rawText && tdef.rawText(st.cmd);
      if (ev.key === 'Enter' || (ev.key === ' ' && !ev.isComposing && !spaceIsText)) { ev.preventDefault(); ev.stopPropagation(); submitCmd(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); st.cmdInput.value = ''; cancelCmd(); }
    });
    var cmdBar = UA.h('div', { class: 'cad-cmd' },
      st.histBox,
      st.cmdPrompt,
      UA.h('div', { class: 'cad-cmd-row' },
        UA.h('span', { class: 'cad-cmd-caret mono', 'aria-hidden': 'true' }, UA.t('cad.cmd.caret')),
        st.cmdInput,
        UA.h('button', { type: 'button', class: 'btn btn-primary cad-cmd-btn', onclick: function () { submitCmd(); } }, UA.t('cad.cmd.enter')),
        UA.h('button', { type: 'button', class: 'btn btn-ghost cad-cmd-btn', onclick: function () { st.cmdInput.value = ''; cancelCmd(); } }, UA.t('cad.cmd.esc'))),
      st.cmdMsg,
      UA.h('details', { class: 'cad-cmd-keys note' }, UA.h('summary', null, UA.t('cad.cmd.label')), UA.h('p', null, UA.t('cad.cmd.keys'))));
    var statusBar = UA.h('div', { class: 'cad-statusbar' },
      st.statusCursor,
      UA.h('span', { class: 'cad-aids' }, aidBtn('grid'), aidBtn('ortho'), aidBtn('polar'), aidBtn('osnap')),
      st.statusLayer,
      UA.h('span', { class: 'cad-zoom' },
        UA.h('button', { type: 'button', class: 'btn btn-ghost cad-tool', onclick: function () { zoomAt(viewCentre(), 1 / 1.25); }, 'aria-label': UA.t('cad.zoomIn') }, '+'),
        UA.h('button', { type: 'button', class: 'btn btn-ghost cad-tool', onclick: function () { zoomAt(viewCentre(), 1.25); }, 'aria-label': UA.t('cad.zoomOut') }, '−'),
        UA.h('button', { type: 'button', class: 'btn btn-ghost cad-tool', onclick: fitView }, UA.t('cad.fit')),
        UA.h('button', { type: 'button', class: 'btn btn-ghost cad-tool cad-focus-btn', onclick: toggleFocus }, UA.t('cad.focus'))));
    function side(titleKey, body, open, cls) {
      var d = UA.h('details', { class: 'cad-panel cad-pal ' + (cls || '') }, UA.h('summary', { class: 'cad-panel-title' }, UA.t(titleKey)), body);
      var k = 'cad.pal.' + titleKey;
      var saved = UA.storage.get(k, null);
      d.open = saved === null ? !!open : !!saved;
      d.addEventListener('toggle', function () { UA.storage.set(k, d.open); });
      return d;
    }
    st.selBox = UA.h('div', { class: 'cad-props' });
    root.appendChild(ribbon);
    root.appendChild(UA.h('section', { class: 'cad-work cad-ws' },
      UA.h('div', { class: 'cad-canvas' }, st.canvasWrap, cmdBar,
        UA.h('div', { class: 'cad-status' }, st.statusHint, st.scaleLine), statusBar),
      UA.h('div', { class: 'cad-side' },
        side('cad.pal.props', st.selBox, true, 'cad-pal-props'),
        side('cad.layers', panelLayers(), true, 'cad-pal-layers'),
        side('cad.pal.blocks', panelBlocks(), false, 'cad-pal-blocks'),
        side('cad.set.title', panelSettings(), false),
        side('cad.sheet', panelSheet(), false),
        side('cad.file', panelFile(), false))));

    // sheet preview
    st.warnBox = UA.h('div', { class: 'cad-warn', role: 'alert' });
    st.sheetBox = UA.h('div', { class: 'cad-sheet' });
    root.appendChild(UA.h('section', { class: 'cad-panel cad-preview' },
      UA.h('h2', { class: 'cad-panel-title' }, UA.t('cad.preview')),
      st.sheetBox, st.warnBox));

    function viewCentre() { return { x: st.view.x + st.view.w / 2, y: st.view.y + st.view.h / 2 }; }
    function toggleFocus() {
      var on = !document.body.classList.contains('cad-focus');
      if (on) setTimeout(function () { window.scrollTo(0, 0); }, 0);
      document.body.classList.toggle('cad-focus', on);
      Array.prototype.forEach.call(root.querySelectorAll('[data-act="focus"], .cad-focus-btn'), function (b) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      setTimeout(function () { viewChanged(); }, 30);
    }

    // keep the view's shape equal to the canvas shape (window resize, focus mode, palettes folding)
    if (window.ResizeObserver) {
      var lastAsp = 0;
      new ResizeObserver(function () {
        var asp = svgAspect();
        if (!asp || Math.abs(asp - lastAsp) < 1e-3) return;
        lastAsp = asp;
        var v = st.view, cy = v.y + v.h / 2;
        v.h = v.w / asp; v.y = cy - v.h / 2;
        viewChanged();
      }).observe(st.svg);
    }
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
    // F3, F8, F9 and F10 work wherever focus is while the drawing section is on screen (F3 would open the browser's
    // find bar, F10 its menu). One page-level listener for the module; it serves the mount that is attached to the page.
    var FKEYS = { F3: 'osnap', F8: 'ortho', F9: 'grid', F10: 'polar' };
    if (root.isConnected) CAD_ACTIVE.inst = { root: root, toggle: toggleAid };
    if (!CAD_ACTIVE.bound) {
      CAD_ACTIVE.bound = true;
      document.addEventListener('keydown', function (ev) {
        if (!FKEYS[ev.key]) return;
        var a = CAD_ACTIVE.inst;
        if (!a || !a.root.isConnected || !a.root.querySelector('.cad-svg')) return;
        ev.preventDefault();
        a.toggle(FKEYS[ev.key]);
      });
    }

    // Right-click = Enter (finish), as in AutoCAD.
    st.svg.addEventListener('contextmenu', function (ev) { ev.preventDefault(); finishCmd(); });
    st.svg.addEventListener('auxclick', function (ev) { if (ev.button === 1) ev.preventDefault(); });
    st.svg.addEventListener('pointerleave', function () { if (!st.drag) { st.snapHit = null; renderOverlay(); } });

    // Keyboard on the whole section (not document: the self-test mounts this module more than once).
    // Typing a letter or number on the canvas or a toolbar button goes to the command line.
    var CODE_KEYS = { Comma: ',', Period: '.', Minus: '-', Digit2: '2' };
    root.addEventListener('keydown', function (ev) {
      var tg = ev.target;
      var inField = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
      if (FKEYS[ev.key]) return;   // page-level handler
      if (inField || tg === st.cmdInput) return;
      if (ev.ctrlKey || ev.metaKey) { shortcut(ev); return; }
      if (ev.altKey) return;
      if (ev.key === 'Escape') {
        ev.preventDefault(); st.sym = null; closeTextEditor();
        if (st.hotGrip) { st.hotGrip = null; renderCanvas(); return; }
        if (st.tool === 'select' && !st.cmd && !st.sel.length && document.body.classList.contains('cad-focus')) { toggleFocus(); return; }
        if (st.tool === 'sym') setTool('select'); else cancelCmd();
        return;
      }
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

    function saveSettings() {
      var o = {};
      SAVED_SET.forEach(function (k) { o[k] = st.set[k]; });
      UA.storage.set('cad.set', o);
    }
    function loadSettings() {
      var saved = UA.storage.get('cad.set', null);
      if (!saved || typeof saved !== 'object') return;
      SAVED_SET.forEach(function (k) {
        var v = saved[k];
        if (v === undefined || v === null) return;
        if (typeof st.set[k] === 'number' && !(typeof v === 'number' && isFinite(v))) return;
        st.set[k] = v;
      });
      st.set.sides = Math.max(3, Math.min(64, Math.round(st.set.sides)));
      if (HATCH_PATS.indexOf(st.set.hatchPat) < 0) st.set.hatchPat = 'ANSI31';
    }

    function panelSettings() {
      var doc = present();
      var grid = UA.select({
        id: uid + '-grid', label: UA.t('cad.set.grid'), value: doc.grid,
        options: M.GRID_CHOICES.map(function (g) { return { value: g, label: g + ' mm' }; }),
        onChange: function (v) { apply(M.setGrid(present(), Number(v))); }
      });
      st.refresh.push(function (d) {
        var s2 = grid.querySelector('select');
        if (s2) s2.value = String(d.grid);
      });
      function nf(key, label, unit, opts) {
        return numField(UA.t(label), unit, st.set[key], function (v) {
          if (opts && opts.int) v = Math.max(opts.min || 1, Math.min(opts.max || 500, Math.round(v)));
          st.set[key] = v; saveSettings(); renderHint(); renderOverlay();
        });
      }
      var hatchSel = UA.select({
        id: uid + '-hpat', label: UA.t('cad.set.hatchPat'), value: st.set.hatchPat,
        options: HATCH_PATS.map(function (h) { return { value: h, label: h }; }),
        onChange: function (v) { st.set.hatchPat = v; saveSettings(); renderHint(); }
      });
      return UA.h('div', { class: 'stack' },
        grid,
        UA.h('div', { class: 'grid-2' }, nf('sides', 'cad.set.sides', '', { int: true, min: 3, max: 64 }), nf('offset', 'cad.set.offset', 'mm')),
        UA.h('div', { class: 'grid-2' }, nf('filletR', 'cad.set.filletR', 'mm'), nf('chamD', 'cad.set.chamD', 'mm')),
        UA.h('div', { class: 'grid-2' }, nf('chamD2', 'cad.set.chamD2', 'mm'), UA.h('span')),
        UA.h('div', { class: 'grid-2' }, nf('polarInc', 'cad.set.polarInc', '°'), nf('textH', 'cad.set.textH', 'mm')),
        hatchSel,
        UA.h('div', { class: 'grid-2' }, nf('hatchScale', 'cad.set.hatchScale', ''), nf('hatchAng', 'cad.set.hatchAng', '°')),
        UA.h('h3', null, UA.t('cad.set.arrayH')),
        UA.h('div', { class: 'grid-2' }, nf('arRows', 'cad.set.arRows', '', { int: true }), nf('arCols', 'cad.set.arCols', '', { int: true })),
        UA.h('div', { class: 'grid-2' }, nf('arDx', 'cad.set.arDx', 'mm'), nf('arDy', 'cad.set.arDy', 'mm')),
        UA.h('div', { class: 'grid-2' }, nf('arN', 'cad.set.arN', '', { int: true }), nf('arAng', 'cad.set.arAng', '°')),
        UA.h('h3', null, UA.t('cad.set.archH')),
        nf('t', 'cad.set.wallT', 'mm'),
        UA.h('div', { class: 'grid-2' }, nf('doorW', 'cad.set.doorW', 'mm'), nf('winW', 'cad.set.winW', 'mm')));
    }

    // Layer manager: current layer, name, on/off, lock, colour, linetype, lineweight; add and delete.
    function panelLayers() {
      var list = UA.h('div', { class: 'cad-layers' });
      var nameIn = UA.h('input', { type: 'text', class: 'input cad-layer-new', placeholder: UA.t('cad.layer.newName'), 'aria-label': UA.t('cad.layer.newName') });
      function addIt() {
        if (labelTaken(nameIn.value)) { UA.toast(UA.t('cad.err.layerExists', { name: nameIn.value })); return; }
        var r = M.addLayer(present(), nameIn.value, {});
        if (r.error) { UA.toast(UA.t(r.error, { name: nameIn.value })); return; }
        nameIn.value = '';
        st.set.layer = r.id; saveSettings();
        apply(r.doc);
      }
      nameIn.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); addIt(); } });
      function build(d) {
        list.innerHTML = '';
        var used = {};
        d.entities.forEach(function (e) { used[e.layer] = (used[e.layer] || 0) + 1; });
        M.layerIds(d).forEach(function (id) {
          var L = d.layers[id], label = layerLabel(id, L);
          var cur = UA.h('input', { type: 'radio', name: uid + '-curlayer', 'aria-label': label + ' ' + UA.t('cad.layer.current') });
          cur.checked = curLayer() === id;
          cur.addEventListener('change', function () { st.set.layer = id; saveSettings(); renderStatusLayer(); });
          var vis = UA.h('input', { type: 'checkbox', 'aria-label': label + ' ' + UA.t('cad.layer.visible') });
          var lock = UA.h('input', { type: 'checkbox', 'aria-label': label + ' ' + UA.t('cad.layer.locked') });
          vis.checked = !!L.visible; lock.checked = !!L.locked;
          vis.addEventListener('change', function () { apply(M.setLayer(present(), id, { visible: vis.checked })); });
          lock.addEventListener('change', function () { apply(M.setLayer(present(), id, { locked: lock.checked })); });
          var col = UA.h('input', { type: 'color', class: 'cad-layer-col', value: L.color, 'aria-label': label + ' ' + UA.t('cad.prop.colour') });
          col.addEventListener('change', function () { apply(M.setLayer(present(), id, { color: col.value })); });
          var lt = UA.h('select', { class: 'input cad-layer-lt', 'aria-label': label + ' ' + UA.t('cad.prop.lt') },
            Object.keys(M.LINETYPES).map(function (k) { return UA.h('option', { value: k }, ltLabel(k)); }));
          lt.value = L.linetype;
          lt.addEventListener('change', function () { apply(M.setLayer(present(), id, { linetype: lt.value })); });
          var lw = UA.h('select', { class: 'input cad-layer-lw', 'aria-label': label + ' ' + UA.t('cad.prop.lw') },
            M.LINEWEIGHTS.map(function (w) { return UA.h('option', { value: String(w) }, UA.fmt(w, 2)); }));
          lw.value = String(L.lw);
          lw.addEventListener('change', function () { apply(M.setLayer(present(), id, { lw: Number(lw.value) })); });
          var nm = UA.h('input', { type: 'text', class: 'input cad-layer-nm', value: label, 'aria-label': UA.t('cad.layer.name') });
          nm.addEventListener('change', function () {
            var v = nm.value.trim();
            if (!v || v === label) { nm.value = label; return; }
            if (labelTaken(v, id)) { nm.value = label; UA.toast(UA.t('cad.err.layerExists', { name: v })); return; }
            var r = M.setLayer(present(), id, { name: v });
            if (r === present()) { nm.value = label; UA.toast(UA.t('cad.err.layerName', { name: v })); return; }
            apply(r);
          });
          var del = UA.h('button', { type: 'button', class: 'btn btn-ghost cad-layer-del', 'aria-label': UA.t('cad.layer.delete') + ' ' + label, title: UA.t('cad.layer.delete') }, '×');
          del.disabled = M.LAYERS.indexOf(id) >= 0 || !!used[id];
          del.addEventListener('click', function () {
            var r = M.deleteLayer(present(), id);
            if (r.error) { UA.toast(UA.t(r.error, { name: label })); return; }
            if (st.set.layer === id) st.set.layer = 'draft';
            apply(r.doc);
          });
          list.appendChild(UA.h('div', { class: 'cad-layer-row' + (cur.checked ? ' is-current' : ''), 'data-layer': id },
            cur, col, nm,
            UA.h('label', { class: 'cad-check', title: UA.t('cad.layer.visible') }, vis, UA.h('span', null, UA.t('cad.layer.on'))),
            UA.h('label', { class: 'cad-check', title: UA.t('cad.layer.locked') }, lock, UA.h('span', null, UA.t('cad.layer.lock'))),
            lt, lw, UA.h('span', { class: 'cad-layer-n mono' }, String(used[id] || 0)), del));
        });
      }
      st.refresh.push(function (d) {
        if (st.layerSig === JSON.stringify(d.layers) + curLayer() + d.entities.length) return;
        st.layerSig = JSON.stringify(d.layers) + curLayer() + d.entities.length;
        build(d);
      });
      return UA.h('div', { class: 'stack' }, list,
        UA.h('div', { class: 'cad-layer-add' }, nameIn, UA.button(UA.t('cad.layer.add'), addIt, 'ghost')));
    }

    // Blocks palette: each block with its use count; insert, delete when unused.
    function panelBlocks() {
      var box = UA.h('div', { class: 'cad-blocks' });
      st.refresh.push(function (d) {
        var sig = JSON.stringify(Object.keys(d.blocks || {})) + JSON.stringify(D.blockUsage(d));
        if (st.blockSig === sig) return;
        st.blockSig = sig;
        box.innerHTML = '';
        var names = Object.keys(d.blocks || {}), used = D.blockUsage(d);
        if (!names.length) { box.appendChild(UA.h('p', { class: 'note' }, UA.t('cad.blk.none'))); return; }
        names.forEach(function (nm) {
          var del = UA.button('×', function () {
            var next = M.cloneDoc(present());
            delete next.blocks[nm];
            apply(next);
          }, 'ghost');
          del.disabled = !!used[nm];
          del.setAttribute('aria-label', UA.t('cad.blk.delete') + ' ' + nm);
          var nmIn = UA.h('input', { type: 'text', class: 'input cad-block-name mono', value: nm, 'aria-label': UA.t('cad.blk.rename') });
          nmIn.addEventListener('change', function () {
            var to = D.cleanBlockName ? D.cleanBlockName(nmIn.value) : nmIn.value.trim();
            var cur = present();
            if (!to || to === nm) { nmIn.value = nm; return; }
            if (cur.blocks[to]) { nmIn.value = nm; UA.toast(UA.t('cad.err.blockExists', { name: to })); return; }
            var next = M.cloneDoc(cur), fix = function (e) { if (e.type === 'insert' && e.block === nm) e.block = to; };
            next.blocks[to] = next.blocks[nm]; delete next.blocks[nm];
            next.entities.forEach(fix);
            Object.keys(next.blocks).forEach(function (b) { next.blocks[b].entities.forEach(fix); });
            if (st.set.lastBlock === nm) st.set.lastBlock = to;
            apply(next);
          });
          box.appendChild(UA.h('div', { class: 'cad-block-row', 'data-block': nm },
            nmIn,
            UA.h('span', { class: 'note' }, UA.t('cad.blk.count', { n: used[nm] || 0, k: d.blocks[nm].entities.length })),
            UA.button(UA.t('cad.tool.insert'), function () { st.set.insertName = nm; st.set.insertDirect = true; startCmd('insert'); focusCanvas(); }, 'ghost'),
            del));
        });
      });
      return UA.h('div', { class: 'stack' }, box,
        UA.h('div', { class: 'grid-2' },
          numField(UA.t('cad.set.insScale'), '', st.set.insScale, function (v) { st.set.insScale = v; saveSettings(); }),
          UA.h('label', { class: 'field' }, UA.h('span', { class: 'field-label' }, UA.t('cad.set.insRot')),
            (function () {
              var i = UA.h('input', { type: 'text', inputmode: 'decimal', class: 'input', value: String(st.set.insRot) });
              i.addEventListener('change', function () { var v = UA.num(i.value); if (isFinite(v)) { st.set.insRot = v; saveSettings(); } else i.value = String(st.set.insRot); });
              return i;
            })())),
        UA.h('p', { class: 'note' }, UA.t('cad.blk.note')));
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
          try { var raw0 = JSON.parse(String(rd.result)); setUnderlay(validUnderlay(raw0.underlay)); } catch (err) { setUnderlay(null); }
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
          UA.h('button', { type: 'button', class: 'btn', 'data-act': 'open-drawing-2', onclick: function () { st.openInput.click(); } }, UA.t('cad.open.btn') + ' (DXF / PDF / ' + UA.t('cad.open.img') + ')'),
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
