/* Cold room load section (SPEC 2, v1.1). Owner: calc-thermal.
 * Form field names = engine input names in js/calc/loads.js (coldroom). Example keys match them.
 * Optional fields (uDoor, uFloor, copEst) may be left blank: uDoor and uFloor then use U_panel
 * (placeholder); blank copEst means P_elec is not calculated.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var FORM_KEY = 'form.coldroom';
  var THICKNESS_ROWS = [100, 150, 200];

  // groups of fields: { g: group key, f: [{k, unit, help?, optional?}] }
  var GROUPS = [
    { g: 'geometry', f: [
      { k: 'roomLength', unit: 'm' },
      { k: 'roomWidth', unit: 'm' },
      { k: 'roomHeight', unit: 'm' }
    ] },
    { g: 'envelope', f: [
      { k: 'panelThicknessMm', unit: 'mm' },
      { k: 'coreK', unit: 'W/(m·K)', help: 'coldroom.h.coreK' },
      { k: 'hIn', unit: 'W/(m²·K)', help: 'coldroom.h.hIn' },
      { k: 'hOut', unit: 'W/(m²·K)', help: 'coldroom.h.hOut' },
      { k: 'doorWidth', unit: 'm', help: 'coldroom.h.door' },
      { k: 'doorHeight', unit: 'm', help: 'coldroom.h.door' },
      { k: 'uDoor', unit: 'W/(m²·K)', help: 'coldroom.h.uOpt', optional: true },
      { k: 'uFloor', unit: 'W/(m²·K)', help: 'coldroom.h.uFloor', optional: true },
      { k: 'tOut', unit: '°C', help: 'coldroom.h.tOut' },
      { k: 'tRoof', unit: '°C', help: 'coldroom.h.roof' },
      { k: 'tGround', unit: '°C', help: 'coldroom.h.ground' }
    ] },
    { g: 'air', f: [
      { k: 'tRoom', unit: '°C' },
      { k: 'rhOut', unit: '%' },
      { k: 'rhRoom', unit: '%', help: 'coldroom.h.rhRoom' },
      { k: 'nDay', unit: '1/day', help: 'coldroom.h.nDay' }
    ] },
    { g: 'product', f: [
      { k: 'mDay', unit: 'kg/day' },
      { k: 'tIn', unit: '°C' },
      { k: 'tFp', unit: '°C' },
      { k: 'cpAbove', unit: 'kJ/(kg·K)' },
      { k: 'cpBelow', unit: 'kJ/(kg·K)' },
      { k: 'latentHeat', unit: 'kJ/kg' },
      { k: 'tHours', unit: 'h' }
    ] },
    { g: 'internal', f: [
      { k: 'nFan', unit: '-' },
      { k: 'pFan', unit: 'kW' },
      { k: 'dutyFan', unit: '-', help: 'coldroom.h.duty' },
      { k: 'pLight', unit: 'W/m²' },
      { k: 'nPeople', unit: '-' },
      { k: 'qPeople', unit: 'kW', help: 'coldroom.h.qPeople' },
      { k: 'tPeopleH', unit: 'h/day' },
      { k: 'eDefrost', unit: 'kW', help: 'coldroom.h.defrost' },
      { k: 'tDefrostH', unit: 'h/day' }
    ] },
    { g: 'design', f: [
      { k: 'sf', unit: '-', help: 'coldroom.h.sf' },
      { k: 'tRun', unit: 'h/day', help: 'coldroom.h.tRun' },
      { k: 'copEst', unit: '-', help: 'coldroom.h.cop', optional: true }
    ] }
  ];
  var ALL_FIELDS = [];
  GROUPS.forEach(function (grp) { grp.f.forEach(function (f) { ALL_FIELDS.push(f); }); });

  var S = {
    ar: {
      'coldroom.title': 'غرفة التبريد',
      'coldroom.intro': 'حمل غرفة التبريد: انتقال الحرارة عبر الألواح والباب والأرضية، تسريب فتح الباب، حمل تبريد المنتج، الأحمال الداخلية، ثم السعة المطلوبة Q0. القيم المعلّمة بتقدير أو افتراض أو placeholder قابلة للتعديل.',
      'coldroom.calc': 'احسب',
      'coldroom.export': 'تحميل النتائج CSV',
      'coldroom.res': 'النتائج',
      'coldroom.breakdown': 'تفصيل الأحمال',
      'coldroom.steps': 'خطوات الحساب',
      'coldroom.thick': 'Q0 عند سماكات عزل أخرى (بنفس المدخلات)',
      'coldroom.inputsTitle': 'المدخلات',
      'coldroom.checkFields': 'راجع الحقول المعلّمة باللون الأحمر',
      'coldroom.g.geometry': 'الأبعاد',
      'coldroom.g.envelope': 'الغلاف الحراري',
      'coldroom.g.air': 'الهواء والتسريب',
      'coldroom.g.product': 'المنتج',
      'coldroom.g.internal': 'الأحمال الداخلية',
      'coldroom.g.design': 'عوامل التصميم',
      'coldroom.f.roomLength': 'الطول الداخلي (L)',
      'coldroom.f.roomWidth': 'العرض الداخلي (W)',
      'coldroom.f.roomHeight': 'الارتفاع الداخلي (H)',
      'coldroom.f.panelThicknessMm': 'سماكة اللوح (t)',
      'coldroom.f.coreK': 'توصيل مادة العزل (k)',
      'coldroom.f.hIn': 'معامل الانتقال الداخلي (h_in)',
      'coldroom.f.hOut': 'معامل الانتقال الخارجي (h_out)',
      'coldroom.f.doorWidth': 'عرض الباب',
      'coldroom.f.doorHeight': 'ارتفاع الباب',
      'coldroom.f.uDoor': 'معامل انتقال الباب (U_door)',
      'coldroom.f.uFloor': 'معامل انتقال الأرضية (U_floor)',
      'coldroom.f.tOut': 'درجة الحرارة الخارجية (T_out)',
      'coldroom.f.tRoof': 'حرارة السقف (T_roof)',
      'coldroom.f.tGround': 'حرارة الأرض (T_ground)',
      'coldroom.f.tRoom': 'درجة حرارة الغرفة (T_room)',
      'coldroom.f.rhOut': 'الرطوبة النسبية الخارجية (RH_out)',
      'coldroom.f.rhRoom': 'الرطوبة النسبية بالغرفة (RH_room)',
      'coldroom.f.nDay': 'تبادل الهواء باليوم (N_day)',
      'coldroom.f.mDay': 'كمية المنتج اليومية (m_day)',
      'coldroom.f.tIn': 'حرارة المنتج الداخل (T_in)',
      'coldroom.f.tFp': 'نقطة تجمد المنتج (T_fp)',
      'coldroom.f.cpAbove': 'الحرارة النوعية فوق التجمد (cp_above)',
      'coldroom.f.cpBelow': 'الحرارة النوعية تحت التجمد (cp_below)',
      'coldroom.f.latentHeat': 'الحرارة الكامنة للتجمد (L_f)',
      'coldroom.f.tHours': 'ساعات تبريد المنتج (t_h)',
      'coldroom.f.nFan': 'عدد مراوح المبخر (N_fan)',
      'coldroom.f.pFan': 'قدرة المروحة الواحدة (P_fan)',
      'coldroom.f.dutyFan': 'نسبة تشغيل المروحة (duty)',
      'coldroom.f.pLight': 'الإضاءة (P_light)',
      'coldroom.f.nPeople': 'عدد الأشخاص (N_ppl)',
      'coldroom.f.qPeople': 'حرارة الشخص الواحد (q_ppl)',
      'coldroom.f.tPeopleH': 'ساعات وجود الأشخاص باليوم (t_ppl)',
      'coldroom.f.eDefrost': 'متوسط قدرة الإذابة (E_def)',
      'coldroom.f.tDefrostH': 'ساعات الإذابة باليوم (t_def)',
      'coldroom.f.sf': 'معامل الأمان (SF)',
      'coldroom.f.tRun': 'ساعات تشغيل الضاغط باليوم (t_run)',
      'coldroom.f.copEst': 'معامل الأداء COP_est (اختياري)',
      'coldroom.h.coreK': 'تقدير: عزل بولي يوريثان نموذجي. تحقق من كتالوج اللوح.',
      'coldroom.h.hIn': 'تقدير: سطح داخلي بهواء ساكن.',
      'coldroom.h.hOut': 'تقدير: الغلاف الخارجي النموذجي.',
      'coldroom.h.door': 'الباب سطح منفصل. مثال: 1.2 × 2.1 م = 2.52 م². يُطرح من الجدار.',
      'coldroom.h.uOpt': 'فارغ = U_panel (placeholder).',
      'coldroom.h.uFloor': 'فارغ = U_panel (placeholder). مثال A: 0.2219.',
      'coldroom.h.tOut': 'استخدم درجة التصميم الجافة للموقع من بيانات المناخ المحلية.',
      'coldroom.h.roof': 'افتراضياً نفس الحرارة الخارجية. أدخل قيمة السقف إن اختلفت.',
      'coldroom.h.ground': 'افتراض: أكّده في الموقع.',
      'coldroom.h.rhRoom': 'افتراض: نقطة تشغيل متوقعة. غيّرها إن عرفت القيمة.',
      'coldroom.h.nDay': 'تقدير: يعتمد على استخدام الباب ومدة فتحه.',
      'coldroom.h.duty': 'كسر من 0 إلى 1 (1 = يعمل دائماً).',
      'coldroom.h.qPeople': 'تقدير: تحقق عند درجة حرارة الغرفة.',
      'coldroom.h.defrost': 'صفر يعني عدم إدخال حمل إذابة.',
      'coldroom.h.sf': 'هامش هندسي، قابل للتعديل.',
      'coldroom.h.tRun': 'ممارسة تصميم شائعة: 12 إلى 20 ساعة.',
      'coldroom.h.cop': 'placeholder: فارغ يعني عدم حساب P_elec. استخدم تصنيف الوحدة المختارة.',
      'coldroom.res.Q0': 'السعة المطلوبة عند ساعات التشغيل (Q0)',
      'coldroom.res.Qdesign': 'حمل التصميم بعد معامل الأمان',
      'coldroom.res.pelec': 'الدخل الكهربائي التقديري (placeholder COP)',
      'coldroom.res.pelecNote': 'COP_est مؤقت وليس بيانات تصميم',
      'coldroom.res.pelecMissing': 'أدخل COP_est لحساب الدخل الكهربائي',
      'coldroom.res.U': 'معامل انتقال اللوح (U)',
      'coldroom.res.note': 'الحمل مبسّط: لا يشمل وجوه اللوح ووصلاته.',
      'coldroom.c.trans': 'انتقال الحرارة عبر الغلاف (جدران، باب، سقف، أرضية)',
      'coldroom.c.inf': 'التسريب من فتح الباب',
      'coldroom.c.prod': 'حمل تبريد المنتج',
      'coldroom.c.fan': 'مراوح المبخر',
      'coldroom.c.light': 'الإضاءة',
      'coldroom.c.ppl': 'الأشخاص',
      'coldroom.c.def': 'الإذابة',
      'coldroom.c.sub': 'المجموع الفرعي',
      'coldroom.c.design': 'حمل التصميم (بعد SF)',
      'coldroom.col.comp': 'البند',
      'coldroom.col.kw': 'kW',
      'coldroom.col.share': 'النسبة %',
      'coldroom.col.thk': 'السماكة',
      'coldroom.col.U': 'U (W/m²K)',
      'coldroom.col.Q0': 'Q0 (kW)',
      'coldroom.csv.item': 'البند',
      'coldroom.csv.value': 'القيمة',
      'coldroom.csv.unit': 'الوحدة',
      'coldroom.csv.input': 'مدخلات',
      'coldroom.csv.result': 'نتائج',
      'coldroom.err.missing': '{field}: الحقل مطلوب',
      'coldroom.err.number': '{field}: أدخل رقماً صحيحاً',
      'coldroom.err.gt': '{field}: يجب أن تكون أكبر من {min}',
      'coldroom.err.min': '{field}: يجب ألا تقل عن {min}',
      'coldroom.err.max': '{field}: يجب ألا تزيد عن {max}',
      'coldroom.err.doorArea': 'مساحة الباب أكبر من مساحة الجدران الإجمالية',
      'coldroom.warn.runtime': 'ساعات التشغيل {tRun} h خارج النطاق المعتاد من 12 إلى 20 h.',
      'coldroom.warn.envelope': 'الغلاف يسيطر على الحمل ({share} %): تحقق من العزل.',
      'coldroom.warn.noProduct': 'لم يُدخل حمل منتج (كتلة المنتج صفر أو الحمل صفر).',
      'coldroom.warn.roomWarmer': 'حرارة الغرفة ({tRoom} °C) ليست أقل من الحرارة الخارجية ({tOut} °C): الغلاف يكسب حرارة سالبة، وهذه ليست غرفة تبريد. راجع المدخلات.',
      'coldroom.warn.productColder': 'حرارة المنتج أقل من حرارة الغرفة: تحقق من T_in. حمل المنتج = صفر.',
      'coldroom.warn.noDefrost': 'E_def = 0: لم يُدخل حمل إذابة. الغرفة ذات المبخر الذي يُذاب عادة لها حمل إذابة.',
      'coldroom.warn.siteDesign': 'T_out: استخدم درجة التصميم الجافة للموقع من بيانات المناخ المحلية.',
      'coldroom.warn.infiltration': 'N_day تقدير ويعتمد على عدد مرات فتح الباب ومدة فتحه.',
      'coldroom.warn.panel': 'لا يشمل الحمل وجوه اللوح ولا وصلاته ولا أركانه، لذلك الحمل الحقيقي أعلى عادة.',
      'coldroom.warn.frost': 'الغرفة تحت 0 °C: تحقق من رفع الأرضية بسبب الصقيع، وتسخين الأرضية، وعزلها.',
      'coldroom.warn.joint': 'السطح الخارجي للوح ({ts} °C) أبرد من نقطة الندى للهواء الخارجي ({tf} °C): خطر تكثف على الألواح. الوصلات والأركان أبرد من السطح ولم تُحسب.',
      'coldroom.warn.copMissing': 'COP_est غير مُدخل، لذلك لم يُحسب P_elec.',
      'coldroom.warn.copPlaceholder': 'P_elec يعتمد على COP المُدخل. يجب أن يكون تقييم الجهاز عند ظروف التصميم، وليس قيمة عامة.',
      'coldroom.warn.uPlaceholder': 'U_door أو U_floor غير مُدخل: استُخدم U_panel = {u} W/m²K كقيمة مؤقتة. أدخل القيمة الفعلية للباب والأرضية.',
      'coldroom.disclaimer': 'حسابات إرشادية للتصميم الأولي. راجعها مهندس مختص قبل الشراء أو التركيب.',
      'coldroom.step.U': 'معامل انتقال اللوح',
      'coldroom.step.wall': 'صافي مساحة الجدران',
      'coldroom.step.door': 'حمل الباب',
      'coldroom.step.floor': 'حمل الأرضية',
      'coldroom.step.trans': 'انتقال الحرارة عبر الغلاف',
      'coldroom.step.vinf': 'حجم تدفق الهواء المتسرب',
      'coldroom.step.hout': 'إنثالبي الهواء الخارجي',
      'coldroom.step.hin': 'إنثالبي هواء الغرفة',
      'coldroom.step.rhoin': 'كثافة هواء الغرفة',
      'coldroom.step.inf': 'حمل التسريب من الباب',
      'coldroom.step.prodkg': 'حرارة المنتج لكل كجم',
      'coldroom.step.prod': 'حمل تبريد المنتج',
      'coldroom.step.fan': 'حمل المراوح',
      'coldroom.step.light': 'حمل الإضاءة',
      'coldroom.step.ppl': 'حمل الأشخاص',
      'coldroom.step.def': 'حمل الإذابة',
      'coldroom.step.sub': 'المجموع الفرعي',
      'coldroom.step.design': 'حمل التصميم',
      'coldroom.step.Q0': 'السعة المطلوبة Q0',
      'coldroom.step.pelec': 'الدخل الكهربائي التقديري'
    },
    en: {
      'coldroom.title': 'Cold room load',
      'coldroom.intro': 'Cold room load: envelope transmission through panels, door and floor, door infiltration, product pull-down, internal loads, then the required capacity Q0. Values marked as estimate, assumption or placeholder can be changed.',
      'coldroom.calc': 'Calculate',
      'coldroom.export': 'Download results (CSV)',
      'coldroom.res': 'Results',
      'coldroom.breakdown': 'Load breakdown',
      'coldroom.steps': 'Calculation steps',
      'coldroom.thick': 'Q0 at other insulation thicknesses (same inputs)',
      'coldroom.inputsTitle': 'Inputs',
      'coldroom.checkFields': 'Check the fields marked in red',
      'coldroom.g.geometry': 'Geometry',
      'coldroom.g.envelope': 'Envelope',
      'coldroom.g.air': 'Air and infiltration',
      'coldroom.g.product': 'Product',
      'coldroom.g.internal': 'Internal loads',
      'coldroom.g.design': 'Design factors',
      'coldroom.f.roomLength': 'Internal length (L)',
      'coldroom.f.roomWidth': 'Internal width (W)',
      'coldroom.f.roomHeight': 'Internal height (H)',
      'coldroom.f.panelThicknessMm': 'Panel thickness (t)',
      'coldroom.f.coreK': 'Core conductivity (k)',
      'coldroom.f.hIn': 'Inside film coefficient (h_in)',
      'coldroom.f.hOut': 'Outside film coefficient (h_out)',
      'coldroom.f.doorWidth': 'Door width',
      'coldroom.f.doorHeight': 'Door height',
      'coldroom.f.uDoor': 'Door U-value (U_door)',
      'coldroom.f.uFloor': 'Floor U-value (U_floor)',
      'coldroom.f.tOut': 'Outdoor temperature (T_out)',
      'coldroom.f.tRoof': 'Roof temperature (T_roof)',
      'coldroom.f.tGround': 'Ground temperature (T_ground)',
      'coldroom.f.tRoom': 'Room temperature (T_room)',
      'coldroom.f.rhOut': 'Outdoor RH (RH_out)',
      'coldroom.f.rhRoom': 'Room RH (RH_room)',
      'coldroom.f.nDay': 'Air exchanges per day (N_day)',
      'coldroom.f.mDay': 'Product mass per day (m_day)',
      'coldroom.f.tIn': 'Product inlet temperature (T_in)',
      'coldroom.f.tFp': 'Product freezing point (T_fp)',
      'coldroom.f.cpAbove': 'Specific heat above freezing (cp_above)',
      'coldroom.f.cpBelow': 'Specific heat below freezing (cp_below)',
      'coldroom.f.latentHeat': 'Latent heat of freezing (L_f)',
      'coldroom.f.tHours': 'Hours to remove product load (t_h)',
      'coldroom.f.nFan': 'Evaporator fans (N_fan)',
      'coldroom.f.pFan': 'Power per fan (P_fan)',
      'coldroom.f.dutyFan': 'Fan duty (duty)',
      'coldroom.f.pLight': 'Lighting (P_light)',
      'coldroom.f.nPeople': 'People (N_ppl)',
      'coldroom.f.qPeople': 'Heat per person (q_ppl)',
      'coldroom.f.tPeopleH': 'Hours occupied per day (t_ppl)',
      'coldroom.f.eDefrost': 'Average defrost power (E_def)',
      'coldroom.f.tDefrostH': 'Defrost hours per day (t_def)',
      'coldroom.f.sf': 'Safety factor (SF)',
      'coldroom.f.tRun': 'Compressor run time per day (t_run)',
      'coldroom.f.copEst': 'COP_est (optional)',
      'coldroom.h.coreK': 'Estimate: typical polyurethane core. Check the panel datasheet.',
      'coldroom.h.hIn': 'Estimate: still air, interior surface.',
      'coldroom.h.hOut': 'Estimate: typical outside film.',
      'coldroom.h.door': 'The door is its own surface. Example: 1.2 × 2.1 m = 2.52 m². Subtracted from the wall.',
      'coldroom.h.uOpt': 'Blank = U_panel (placeholder).',
      'coldroom.h.uFloor': 'Blank = U_panel (placeholder). Example A: 0.2219.',
      'coldroom.h.tOut': 'Use the site design dry-bulb from local climate data.',
      'coldroom.h.roof': 'Defaults to the outdoor temperature. Enter the roof value if different.',
      'coldroom.h.ground': 'Assumed: confirm on site.',
      'coldroom.h.rhRoom': 'Assumed setpoint. Change if known.',
      'coldroom.h.nDay': 'Estimate: depends on door-opening frequency and time open.',
      'coldroom.h.duty': 'Fraction 0 to 1 (1 = runs all day).',
      'coldroom.h.qPeople': 'Estimate: verify at the room temperature.',
      'coldroom.h.defrost': 'Zero means no defrost load entered.',
      'coldroom.h.sf': 'Engineering margin, editable.',
      'coldroom.h.tRun': 'Common design practice: 12 to 20 h.',
      'coldroom.h.cop': 'Placeholder: blank means P_elec is not calculated. Use the rating of the selected unit.',
      'coldroom.res.Q0': 'Required capacity at run time (Q0)',
      'coldroom.res.Qdesign': 'Design load incl. safety factor',
      'coldroom.res.pelec': 'Electrical input estimate (placeholder COP)',
      'coldroom.res.pelecNote': 'COP_est is a placeholder, not design data',
      'coldroom.res.pelecMissing': 'Enter COP_est to calculate electrical input',
      'coldroom.res.U': 'Panel U-value (U)',
      'coldroom.res.note': 'Simplified load: panel facings and joint bridging are not included.',
      'coldroom.c.trans': 'Envelope transmission (walls, door, roof, floor)',
      'coldroom.c.inf': 'Door infiltration',
      'coldroom.c.prod': 'Product pull-down',
      'coldroom.c.fan': 'Evaporator fans',
      'coldroom.c.light': 'Lighting',
      'coldroom.c.ppl': 'People',
      'coldroom.c.def': 'Defrost',
      'coldroom.c.sub': 'Subtotal',
      'coldroom.c.design': 'Design load (after SF)',
      'coldroom.col.comp': 'Component',
      'coldroom.col.kw': 'kW',
      'coldroom.col.share': 'Share %',
      'coldroom.col.thk': 'Thickness',
      'coldroom.col.U': 'U (W/m²K)',
      'coldroom.col.Q0': 'Q0 (kW)',
      'coldroom.csv.item': 'Item',
      'coldroom.csv.value': 'Value',
      'coldroom.csv.unit': 'Unit',
      'coldroom.csv.input': 'Input',
      'coldroom.csv.result': 'Result',
      'coldroom.err.missing': '{field}: required',
      'coldroom.err.number': '{field}: enter a valid number',
      'coldroom.err.gt': '{field}: must be greater than {min}',
      'coldroom.err.min': '{field}: must be at least {min}',
      'coldroom.err.max': '{field}: must not exceed {max}',
      'coldroom.err.doorArea': 'Door area is larger than the total wall area',
      'coldroom.warn.runtime': 'Run time {tRun} h is outside the typical design range of 12 to 20 h.',
      'coldroom.warn.envelope': 'Envelope dominated load ({share} %): check insulation.',
      'coldroom.warn.noProduct': 'No product load entered (product mass or load is zero).',
      'coldroom.warn.roomWarmer': 'Room temperature ({tRoom} °C) is not below outside ({tOut} °C): the envelope load turns negative and this is not a cold room. Check the inputs.',
      'coldroom.warn.productColder': 'Product is colder than the room: check T_in. Product load set to zero.',
      'coldroom.warn.noDefrost': 'E_def = 0: no defrost load entered. A cold room with evaporator defrost has one.',
      'coldroom.warn.siteDesign': 'T_out: use the site design dry-bulb from local climate data.',
      'coldroom.warn.infiltration': 'N_day is an estimate that depends on door-opening frequency and time open.',
      'coldroom.warn.panel': 'Panel facings, door frames, corners and joint bridging are not included, so the real load is usually higher.',
      'coldroom.warn.frost': 'Room below 0 °C: check floor frost heave, and whether floor heating or floor insulation is needed.',
      'coldroom.warn.joint': 'Outside panel face ({ts} °C) is colder than the outdoor dew point ({tf} °C): condensation risk on the panels. Joints and corners run colder than the face and are not calculated.',
      'coldroom.warn.copMissing': 'COP_est not entered, so P_elec is not calculated.',
      'coldroom.warn.copPlaceholder': 'P_elec uses the COP you entered. It must be the rating at design conditions, not a generic value.',
      'coldroom.warn.uPlaceholder': 'U_door or U_floor not entered: U_panel = {u} W/(m²·K) is used as a placeholder. Enter the actual door and floor values.',
      'coldroom.disclaimer': 'Preliminary design estimates. A qualified engineer must review them before purchase or installation.',
      'coldroom.step.U': 'Panel U-value',
      'coldroom.step.wall': 'Net wall area',
      'coldroom.step.door': 'Door load',
      'coldroom.step.floor': 'Floor load',
      'coldroom.step.trans': 'Envelope transmission',
      'coldroom.step.vinf': 'Infiltrated air volume flow',
      'coldroom.step.hout': 'Outside air enthalpy',
      'coldroom.step.hin': 'Room air enthalpy',
      'coldroom.step.rhoin': 'Room air density',
      'coldroom.step.inf': 'Door infiltration load',
      'coldroom.step.prodkg': 'Product heat per kg',
      'coldroom.step.prod': 'Product pull-down load',
      'coldroom.step.fan': 'Fan load',
      'coldroom.step.light': 'Lighting load',
      'coldroom.step.ppl': 'People load',
      'coldroom.step.def': 'Defrost load',
      'coldroom.step.sub': 'Subtotal',
      'coldroom.step.design': 'Design load',
      'coldroom.step.Q0': 'Required capacity Q0',
      'coldroom.step.pelec': 'Electrical input estimate'
    }
  };
  UA.addStrings('ar', S.ar);
  UA.addStrings('en', S.en);

  function exName(x) { return typeof x.name === 'object' ? x.name[UA.lang] : x.name; }
  function isBlank(v) { return v === '' || v === null || v === undefined; }

  // Translate an engine message {key, vars}; a field name in vars becomes its form label.
  function msg(item) {
    var vars = {};
    Object.keys(item.vars || {}).forEach(function (k) { vars[k] = item.vars[k]; });
    if (vars.field) vars.field = UA.t('coldroom.f.' + vars.field);
    return UA.t(item.key, vars);
  }

  function fmtNum(x, d) { return (typeof x === 'number' && isFinite(x)) ? UA.fmt(x, d) : '—'; }

  function csvEscape(v) { return '"' + String(v === null || v === undefined ? '' : v).split('"').join('""') + '"'; }

  // Take-off and negative-room notes (SPEC 2.8 and 2.9, v1.2). Strings for the take-off card.
  UA.addStrings('ar', {
    'coldroom.neg.title': 'ملاحظات الغرف السالبة (تحقق للمهندس، ليست قيماً محسوبة)',
    'coldroom.neg.1': 'تحقق من وجود سخانات لإطار الباب وحوافه لمنع تكوّن الجليد عليها.',
    'coldroom.neg.2': 'تحقق من عزل الأرضية أو تسخينها ضد رفع الصقيع، حسب تصميم الأساس.',
    'coldroom.neg.3': 'إذا كان المنتج يتجمد داخل الغرفة (T_fp أعلى من T_room)، تحقق من إدخال الحرارة الكامنة وcp تحت التجمد، ومن أن حمل إزالة الثلج (defrost) داخل في الحمل.',
    'coldroom.to.title': 'حصر الألواح (Take-off)',
    'coldroom.to.pw': 'عرض اللوح المطلوب (pw)',
    'coldroom.to.need': 'أدخل عرض اللوح لحساب الحصر.',
    'coldroom.to.exHelp': 'مثال H: غرفة المثال A (10 × 10 × 3 م) بعرض لوح 1.15 م: 36 لوح جدار، 9 سقف، 9 أرضية.',
    'coldroom.to.exBtn': 'مثال H: عرض لوح 1.15 م',
    'takeoff.f.L': 'الطول L', 'takeoff.f.W': 'العرض W', 'takeoff.f.H': 'الارتفاع H',
    'takeoff.f.pw': 'عرض اللوح', 'takeoff.f.doorW': 'عرض الباب', 'takeoff.f.doorH': 'ارتفاع الباب',
    'takeoff.err.num': 'قيمة غير صالحة أو غير موجبة: {field}',
    'takeoff.err.door': 'عرض الباب أكبر من محيط الغرفة.',
    'takeoff.warn.assume': 'افتراضات الحصر: الجدران بارتفاع الغرفة كاملاً (لوح واحد لكل عمود)، فتحة الباب لا تُخصم من عدد الألواح، والسقف والأرضية بطول L. تحقق من الطول المتاح عند المورد.',
    'takeoff.s.walls': 'عدد ألواح الجدران',
    'takeoff.s.ceil': 'عدد ألواح السقف (= الأرضية)',
    'takeoff.s.track': 'طول U-profile للأرضية',
    'takeoff.s.junction': 'طول خط الوصلة',
    'takeoff.s.total': 'إجمالي مساحة الألواح (إجمالي، قبل خصم الفتحات)',
    'takeoff.r.walls': 'ألواح الجدران (عدد)', 'takeoff.r.ceil': 'ألواح السقف (عدد)',
    'takeoff.r.floor': 'ألواح الأرضية (عدد)', 'takeoff.r.area': 'إجمالي المساحة',
    'takeoff.r.track': 'U-profile للأرضية', 'takeoff.r.junction': 'خط الوصلة',
    'takeoff.r.door': 'مساحة الباب'
  });
  UA.addStrings('en', {
    'coldroom.neg.title': 'Negative room notes (checks for the engineer, not computed values)',
    'coldroom.neg.1': 'Check for door frame and edge heaters to prevent ice forming on them.',
    'coldroom.neg.2': 'Check floor insulation or floor heating against frost heave, per the foundation design.',
    'coldroom.neg.3': 'If the product freezes in the room (T_fp above T_room), check that the latent heat and below-freezing cp are entered, and that the defrost load is included.',
    'coldroom.to.title': 'Panel take-off',
    'coldroom.to.pw': 'Panel width ordered (pw)',
    'coldroom.to.need': 'Enter the panel width to compute the take-off.',
    'coldroom.to.exHelp': 'Example H: the Example A room (10 × 10 × 3 m) with 1.15 m panels gives 36 wall, 9 ceiling and 9 floor panels.',
    'coldroom.to.exBtn': 'Example H: 1.15 m panels',
    'takeoff.f.L': 'Length L', 'takeoff.f.W': 'Width W', 'takeoff.f.H': 'Height H',
    'takeoff.f.pw': 'Panel width', 'takeoff.f.doorW': 'Door width', 'takeoff.f.doorH': 'Door height',
    'takeoff.err.num': 'Invalid or non-positive value: {field}',
    'takeoff.err.door': 'Door width is larger than the room perimeter.',
    'takeoff.warn.assume': 'Take-off assumptions: walls run full room height (one panel per column), the door opening is not deducted from the panel count, and ceiling and floor run the full length L. Check the maximum length your supplier makes.',
    'takeoff.s.walls': 'Wall panel count',
    'takeoff.s.ceil': 'Ceiling panel count (= floor)',
    'takeoff.s.track': 'Floor U-profile length',
    'takeoff.s.junction': 'Wall-to-ceiling junction length',
    'takeoff.s.total': 'Total panel area (gross, before openings)',
    'takeoff.r.walls': 'Wall panels (count)', 'takeoff.r.ceil': 'Ceiling panels (count)',
    'takeoff.r.floor': 'Floor panels (count)', 'takeoff.r.area': 'Total gross area',
    'takeoff.r.track': 'Floor U-profile', 'takeoff.r.junction': 'Junction length',
    'takeoff.r.door': 'Door area'
  });

  UA.registerModule({
    id: 'coldroom',
    order: 30,
    titleKey: 'coldroom.title',
    mount: function (el) {
      var st = UA.storage.get(FORM_KEY, null);
      if (!st || typeof st !== 'object') {
        var ex = UA.getExamples('coldroom');
        st = ex.length ? Object.assign({}, ex[0].data) : {};
      }
      var checks = {};       // field key -> function(raw) returns true when invalid
      var lastRun = null;    // { input, res } of the last successful calculation
      var form = UA.h('div');
      var out = UA.h('div', { 'aria-live': 'polite' });

      function save() { UA.storage.set(FORM_KEY, st); if (typeof live === 'function') live(); }
      // live drawing: geometry always; loads when every field is valid (same engine call as Calculate)
      var liveTimer = 0;
      function live() {
        clearTimeout(liveTimer);
        liveTimer = setTimeout(function () {
          if (!viz) return;
          var input = {};
          ALL_FIELDS.forEach(function (f) { input[f.k] = f.optional && isBlank(st[f.k]) ? null : UA.num(st[f.k]); });
          var res = null;
          try { res = UA.calc.loads.coldroom(input); } catch (err) { res = null; }
          viz.update(input, res && res.ok ? res : null);
        }, 120);
      }
      var viz = null;

      function numField(f) {
        var errEl = UA.h('span', { class: 'field-error', id: 'cr-err-' + f.k, role: 'alert' });
        var label;
        function check(raw) {
          var bad = !(f.optional && isBlank(raw)) && !isFinite(UA.num(raw));
          errEl.textContent = bad ? UA.t('coldroom.err.number', { field: UA.t('coldroom.f.' + f.k) }) : '';
          if (label) label.classList.toggle('is-invalid', bad);
          return bad;
        }
        checks[f.k] = check;
        label = UA.field({
          id: 'cr-' + f.k,
          label: UA.t('coldroom.f.' + f.k),
          value: st[f.k],
          unit: f.unit,
          help: f.help ? UA.t(f.help) : undefined,
          onChange: function (n, raw) { st[f.k] = raw; check(raw); save(); }
        });
        label.appendChild(errEl);
        var input = label.querySelector('input');
        if (input) input.setAttribute('aria-describedby', errEl.id);
        return label;
      }

      function buildForm() {
        form.innerHTML = '';
        checks = {};
        GROUPS.forEach(function (grp) {
          form.appendChild(UA.h('fieldset', { class: 'calc-fieldset' },
            UA.h('legend', null, UA.t('coldroom.g.' + grp.g)),
            UA.h('div', { class: 'grid-3' }, grp.f.map(numField))));
        });
        form.appendChild(UA.h('div', { class: 'row calc-actions' },
          UA.button(UA.t('coldroom.calc'), calc, 'primary')));
      }

      // Collect the form into a plain engine input. Blank optional fields become null.
      function collect() {
        var input = {};
        var bad = [];
        ALL_FIELDS.forEach(function (f) {
          if (f.optional && isBlank(st[f.k])) { input[f.k] = null; return; }
          if (checks[f.k] && checks[f.k](st[f.k])) bad.push(f.k);
          input[f.k] = UA.num(st[f.k]);
        });
        return { input: input, bad: bad };
      }

      function calc() {
        out.innerHTML = '';
        var c = collect();
        if (c.bad.length) {
          out.appendChild(UA.warnings([UA.t('coldroom.checkFields')], 'error'));
          return;
        }
        var res = UA.calc.loads.coldroom(c.input);
        if (!res.ok) {
          lastRun = null;
          out.appendChild(UA.warnings(res.errors.map(msg), 'error'));
          return;
        }
        lastRun = { input: c.input, res: res };
        render(c.input, res);
        UA.storage.set('last.coldroom', {
          label: UA.t('coldroom.title'),
          values: {
            Q0: res.Q0, Qdesign: res.qDesign, Qtrans: res.qTrans, Qsub: res.qSub, Pelec: res.pElec, U: res.U,
            // Electrical items for the load schedule import (rated, not duty-weighted)
            fans_kW: c.input.nFan * c.input.pFan,
            lights_kW: c.input.pLight * c.input.roomLength * c.input.roomWidth / 1000,
            defrost_kW: c.input.eDefrost
          },
          units: { Q0: 'kW', Qdesign: 'kW', Qtrans: 'kW', Qsub: 'kW', Pelec: 'kW', U: 'W/(m²·K)', fans_kW: 'kW', lights_kW: 'kW', defrost_kW: 'kW' },
          when: new Date().toISOString()
        });
      }

      function breakdownTable(res) {
        var sub = res.qSub;
        var parts = [
          ['coldroom.c.trans', res.qTrans], ['coldroom.c.inf', res.qInf], ['coldroom.c.prod', res.qProd],
          ['coldroom.c.fan', res.qFan], ['coldroom.c.light', res.qLight], ['coldroom.c.ppl', res.qPpl],
          ['coldroom.c.def', res.qDef]
        ];
        function share(x) { return sub > 0 ? fmtNum(x / sub * 100, 1) : '—'; }
        var rows = parts.map(function (p) {
          return UA.h('tr', null,
            UA.h('th', { scope: 'row' }, UA.t(p[0])),
            UA.h('td', { class: 'mono' }, fmtNum(p[1], 3)),
            UA.h('td', { class: 'mono' }, share(p[1])));
        });
        rows.push(UA.h('tr', { class: 'total' },
          UA.h('th', { scope: 'row' }, UA.t('coldroom.c.sub')),
          UA.h('td', { class: 'mono' }, fmtNum(sub, 3)),
          UA.h('td', { class: 'mono' }, sub > 0 ? '100.0' : '—')));
        rows.push(UA.h('tr', null,
          UA.h('th', { scope: 'row' }, UA.t('coldroom.c.design')),
          UA.h('td', { class: 'mono' }, fmtNum(res.qDesign, 3)),
          UA.h('td', { class: 'mono' }, '—')));
        return UA.h('div', { class: 'table-wrap' },
          UA.h('table', { class: 'result-table calc-breakdown' },
            UA.h('thead', null, UA.h('tr', null,
              UA.h('th', { scope: 'col' }, UA.t('coldroom.col.comp')),
              UA.h('th', { scope: 'col' }, UA.t('coldroom.col.kw')),
              UA.h('th', { scope: 'col' }, UA.t('coldroom.col.share')))),
            UA.h('tbody', null, rows)));
      }

      function thicknessTable(input) {
        var rows = THICKNESS_ROWS.map(function (t) {
          var r = UA.calc.loads.coldroom(Object.assign({}, input, { panelThicknessMm: t }));
          var u = UA.calc.loads.puU(t, input.coreK, input.hIn, input.hOut);
          return UA.h('tr', null,
            UA.h('th', { scope: 'row' }, t + ' mm'),
            UA.h('td', { class: 'mono' }, fmtNum(u, 3)),
            UA.h('td', { class: 'mono' }, r.ok ? fmtNum(r.Q0, 2) : '—'));
        });
        return UA.h('div', { class: 'table-wrap' },
          UA.h('table', { class: 'data-table' },
            UA.h('thead', null, UA.h('tr', null,
              UA.h('th', { scope: 'col' }, UA.t('coldroom.col.thk')),
              UA.h('th', { scope: 'col' }, UA.t('coldroom.col.U')),
              UA.h('th', { scope: 'col' }, UA.t('coldroom.col.Q0')))),
            UA.h('tbody', null, rows)));
      }

      function csvText(input, res) {
        var lines = [];
        lines.push([UA.t('coldroom.csv.item'), UA.t('coldroom.csv.value'), UA.t('coldroom.csv.unit')].map(csvEscape).join(','));
        ALL_FIELDS.forEach(function (f) {
          lines.push([UA.t('coldroom.csv.input') + ': ' + UA.t('coldroom.f.' + f.k), input[f.k], f.unit].map(csvEscape).join(','));
        });
        var results = [
          ['coldroom.res.Q0', res.Q0, 'kW'], ['coldroom.res.Qdesign', res.qDesign, 'kW'],
          ['coldroom.res.pelec', res.pElec, 'kW'], ['coldroom.res.U', res.U, 'W/(m²·K)'],
          ['coldroom.c.trans', res.qTrans, 'kW'], ['coldroom.c.inf', res.qInf, 'kW'],
          ['coldroom.c.prod', res.qProd, 'kW'], ['coldroom.c.fan', res.qFan, 'kW'],
          ['coldroom.c.light', res.qLight, 'kW'], ['coldroom.c.ppl', res.qPpl, 'kW'],
          ['coldroom.c.def', res.qDef, 'kW'], ['coldroom.c.sub', res.qSub, 'kW']
        ];
        results.forEach(function (r) {
          if (r[1] === null) return; // P_elec not calculated without COP_est
          lines.push([UA.t('coldroom.csv.result') + ': ' + UA.t(r[0]), r[1], r[2]].map(csvEscape).join(','));
        });
        THICKNESS_ROWS.forEach(function (t) {
          var r = UA.calc.loads.coldroom(Object.assign({}, input, { panelThicknessMm: t }));
          lines.push([UA.t('coldroom.csv.result') + ': ' + UA.t('coldroom.col.Q0') + ' @ ' + t + ' mm',
            r.ok ? r.Q0 : '', 'kW'].map(csvEscape).join(','));
        });
        return '﻿' + lines.join('\r\n');
      }

      // Take-off card. Uses the room geometry from the form. Panel width is entered here, not in the engine.
      function takeoffCard(input) {
        var pw = UA.num(UA.storage.get('form.coldroom.pw', ''));
        var body = UA.h('div', { class: 'stack' });
        var out2 = UA.h('div', { class: 'stack' });
        function redraw() {
          var body = out2;
          body.innerHTML = '';
          if (!(typeof pw === 'number' && isFinite(pw) && pw > 0)) {
            body.appendChild(UA.warnings([UA.t('coldroom.to.need')], 'info'));
            return;
          }
          var r = UA.calc.takeoff.panels({
            L: input.roomLength, W: input.roomWidth, H: input.roomHeight, pw: pw,
            doorW: input.doorWidth, doorH: input.doorHeight
          });
          if (!r.ok) {
            body.appendChild(UA.warnings(r.errors.map(function (e) {
              var vars = Object.assign({}, e.vars || {});
              if (vars.field) vars.field = UA.t('takeoff.f.' + vars.field);
              return UA.t(e.key, vars);
            }), 'error'));
            return;
          }
          body.appendChild(UA.resultTable([
            { label: UA.t('takeoff.r.walls'), value: r.counts.walls, digits: 0 },
            { label: UA.t('takeoff.r.ceil'), value: r.counts.ceiling, digits: 0 },
            { label: UA.t('takeoff.r.floor'), value: r.counts.floor, digits: 0 },
            { label: UA.t('takeoff.r.area'), value: r.value, unit: 'm²', digits: 2 },
            { label: UA.t('takeoff.r.track'), value: r.uProfile, unit: 'm', digits: 2 },
            { label: UA.t('takeoff.r.junction'), value: r.junction, unit: 'm', digits: 2 },
            { label: UA.t('takeoff.r.door'), value: r.doorArea, unit: 'm²', digits: 2 }
          ]));
          body.appendChild(UA.warnings([UA.t('takeoff.warn.assume')], 'info'));
          body.appendChild(UA.stepsBlock(r.steps.map(function (s) {
            return Object.assign({}, s, { label: UA.t(s.label) });
          })));
        }
        var pwField = UA.field({
          id: 'cr-pw', label: UA.t('coldroom.to.pw'), value: isFinite(pw) ? pw : '', unit: 'm',
          help: UA.t('coldroom.to.exHelp'),
          onChange: function (n, raw) { pw = n; UA.storage.set('form.coldroom.pw', raw); redraw(); }
        });
        body.appendChild(pwField);
        body.appendChild(UA.h('div', { class: 'row' }, UA.button(UA.t('coldroom.to.exBtn'), function () {
          pw = 1.15; UA.storage.set('form.coldroom.pw', '1.15');
          var inp = pwField.querySelector('input'); if (inp) inp.value = '1.15';
          redraw();
        }, 'ghost')));
        body.appendChild(out2);
        redraw();
        return UA.card(UA.t('coldroom.to.title'), body);
      }

      function render(input, res) {
        out.innerHTML = '';
        out.appendChild(UA.warnings([UA.t('coldroom.disclaimer')], 'info'));
        if (res.warnings.length) out.appendChild(UA.warnings(res.warnings.map(msg), 'warn'));
        out.appendChild(UA.card(UA.t('coldroom.res'),
          UA.resultTable([
            { label: UA.t('coldroom.res.Q0'), value: res.Q0, unit: 'kW', digits: 2 },
            { label: UA.t('coldroom.res.Qdesign'), value: res.qDesign, unit: 'kW', digits: 2 },
            { label: UA.t('coldroom.res.pelec'), value: res.pElec, unit: 'kW', digits: 2,
              note: res.pElec === null ? UA.t('coldroom.res.pelecMissing') : UA.t('coldroom.res.pelecNote') },
            { label: UA.t('coldroom.res.U'), value: res.U, unit: 'W/(m²·K)', digits: 3, note: UA.t('coldroom.res.note') }
          ]),
          UA.h('div', { class: 'row' },
            UA.button(UA.t('coldroom.export'), function () {
              if (!lastRun) return;
              UA.download('cold-room-results.csv', csvText(lastRun.input, lastRun.res), 'text/csv;charset=utf-8');
            }, 'ghost'))));
        out.appendChild(UA.card(UA.t('coldroom.breakdown'), breakdownTable(res)));
        out.appendChild(UA.card(UA.t('coldroom.thick'), thicknessTable(input)));
        if (typeof input.tRoom === 'number' && input.tRoom < 0) {
          out.appendChild(UA.card(UA.t('coldroom.neg.title'),
            UA.warnings([UA.t('coldroom.neg.1'), UA.t('coldroom.neg.2'), UA.t('coldroom.neg.3')], 'info')));
        }
        out.appendChild(takeoffCard(input));
        var steps = res.steps.map(function (s) {
          return Object.assign({}, s, { label: UA.t(s.label) });
        });
        out.appendChild(UA.card(UA.t('coldroom.steps'), UA.stepsBlock(steps)));
      }

      function exampleBar() {
        var list = UA.getExamples('coldroom');
        if (!list.length) return null;
        var sel = UA.select({
          id: 'cr-example', label: UA.t('examples.load'), value: list[0].id,
          options: list.map(function (x) { return { value: x.id, label: exName(x) }; })
        });
        var applyBtn = UA.button(UA.t('examples.apply'), function () {
            var id = sel.querySelector('select').value;
            var ex = list.filter(function (x) { return x.id === id; })[0];
            if (!ex) return;
            // Optional fields the example leaves out are cleared, so earlier typing does not leak into the example.
            GROUPS.forEach(function (g) { g.f.forEach(function (f) { if (f.optional) st[f.k] = ''; }); });
            Object.keys(ex.data).forEach(function (k) { st[k] = ex.data[k] === null ? '' : ex.data[k]; });
            save();
            out.innerHTML = '';
            lastRun = null;
            buildForm();
            live();
            UA.toast(UA.t('examples.loaded'));
          });
        applyBtn.setAttribute('data-example-apply', '');
        return UA.card(null, UA.h('div', { class: 'row' }, sel, applyBtn));
      }

      el.appendChild(UA.h('div', { class: 'page-head' },
        UA.h('h1', null, UA.t('coldroom.title')),
        UA.h('p', null, UA.t('coldroom.intro'))));
      var bar = exampleBar();
      if (bar) el.appendChild(bar);
      // v1.6: the drawing beside the form (above it on a phone); it follows the inputs live
      viz = UA.viz.coldroom.create(UA.t);
      el.appendChild(UA.viz.layout(UA.h('div', null, UA.card(UA.t('coldroom.inputsTitle'), form), out), viz.node));
      buildForm();
      live();
    }
  });
})();
