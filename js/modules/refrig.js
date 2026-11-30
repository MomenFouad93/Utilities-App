/* Refrigeration section (SPEC 6, v1.2): swept volume, catalog selection, cross-reference,
 * coil and condenser sizing, field audit, and a report block. Owner: calc-thermal.
 * Uses UA.calc.refrig (js/calc/refrig.js). Refrigerant properties and catalog rows are typed or
 * imported by the engineer. Nothing here is manufacturer data.
 * Examples live in js/examples/refrig.js. The sample catalog is UA.refrigSampleCatalog.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var R = UA.calc.refrig;
  var FORM_KEY = 'form.refrig';

  function T(key, vars) { return UA.t(key, vars); }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function numOrEmpty(x) { return isNum(x) ? x : ''; }
  // Engine messages name engine inputs (K, dT, P ...). FIELD_MAP turns them into the labels on screen.
  function msg(w, fieldMap) {
    var vars = Object.assign({}, w.vars || {});
    ['field', 'field2'].forEach(function (f) {
      if (vars[f] === undefined) return;
      var formKey = fieldMap && fieldMap[vars[f]] ? fieldMap[vars[f]] : vars[f];
      var label = T('refrig.f.' + formKey);
      vars[f] = label === 'refrig.f.' + formKey ? vars[f] : label;
    });
    return T(w.key, vars);
  }
  var MAP_SWEPT = { Q0: 'Q0', q: 'q', vs: 'vs', etaV: 'etaV' };
  var MAP_EVAP = { Q: 'Q0', K: 'coilK', dT: 'coilDT', dTair: 'coilDTair', vol: 'roomVol' };
  var MAP_COND = { Q: 'Q0', Q0: 'Q0', P: 'Pelec', K: 'condK', dT: 'condDT', dTair: 'condDTair' };
  var MAP_HP = { Q0: 'Q0', P: 'Pelec', T0: 'hpT0', Tk: 'hpTk' };

  UA.addStrings('ar', {
    'refrig.title': 'التبريد: اختيار الضاغط والمبخر والمكثف والتدقيق',
    'refrig.nav': 'التبريد والمضخة الحرارية',
    'refrig.intro': 'خواص الفريون (q, v_s) وكتالوج الضواغط تُدخلها أنت من جداولك ومن بيانات المصنّع. التطبيق لا يحمل كتالوجات مصنّعين؛ جدول ضغوط التشبع في الرسم فقط منقول من مصادر منشورة موثّقة (للعرض والمراجعة، لا يدخل في حساب الاختيار).',
    'refrig.example': 'مثال محمّل',
    'refrig.exPick': 'اختر مثالاً',
    'refrig.sec.sel': '1. الضاغط: الحجم المسوح والاختيار من الكتالوج',
    'refrig.sec.coil': '2. المبخر والمكثف والهواء',
    'refrig.sec.hp': '3. المضخة الحرارية وCOP (الحد النظري كارنو)',
    'refrig.sec.audit': '4. التدقيق الميداني (التسخين والتبريد الزائد)',
    'refrig.sec.report': '5. بيانات التقرير والطباعة',
    'refrig.hp.intro': 'نفس الدائرة تعمل كمضخة حرارية: الحرارة المفيدة عند المكثف Qh = Q0 + P. يُستخدم Q0 وP من القسمين 1 و2.',
    'refrig.f.hpT0': 'درجة التبخير التصميمية T0',
    'refrig.f.hpTk': 'درجة التكثيف التصميمية Tk',
    'refrig.f.hpHours': 'ساعات التشغيل في اليوم',
    'refrig.f.coilTair': 'حرارة الهواء الداخل للمبخر',
    'refrig.f.condTair': 'حرارة الهواء الداخل للمكثف',
    'refrig.btn.hp': 'احسب المضخة الحرارية',
    'refrig.btn.fromCold': 'خذ Q0 من غرفة التبريد',
    'refrig.fromCold.none': 'لا توجد نتيجة محفوظة من غرفة التبريد. احسب غرفة التبريد أولاً.',
    'refrig.fromCold.ok': 'تم أخذ Q0 = {q} kW من غرفة التبريد.',
    'refrig.res.hp': 'المضخة الحرارية',
    'refrig.res.hpNeedP': 'أدخل P_elec في القسم 2، أو احسب الضاغط في القسم 1 ليُستخدم P للموديل المختار.',
    'refrig.err.lift': 'درجة التكثيف يجب أن تكون أعلى من درجة التبخير.',
    'refrig.warn.aboveCarnot': 'COP أعلى من حد كارنو: البيانات المدخلة غير ممكنة فيزيائياً. راجع Q0 وP وT0 وTk.',
    'refrig.warn.highCarnot': 'COP يساوي {share} % من حد كارنو، وهذا مرتفع لضاغط حقيقي. راجع البيانات.',
    'refrig.warn.rhoDefault': 'كثافة الهواء 1.2 kg/m³ (هواء عند 20 °C). أدخل حرارة الهواء للمبخر والمكثف لحساب الكثافة الصحيحة.',
    'refrig.s.rho': 'كثافة الهواء',
    'refrig.s.qh': 'الحرارة المفيدة (تسخين)',
    'refrig.s.copc': 'COP التبريد',
    'refrig.s.coph': 'COP التسخين',
    'refrig.s.carh': 'حد كارنو للتسخين',
    'refrig.s.share': 'النسبة من حد كارنو',
    'refrig.s.eday': 'الطاقة الكهربائية في اليوم',
    'refrig.f.Q0': 'حمل التبريد Q0',
    'refrig.f.refrigerant': 'الفريون (فلتر اختياري)',
    'refrig.f.voltage': 'التغذية (فلتر اختياري)',
    'refrig.f.maxCover': 'أقصى تغطية مقبولة',
    'refrig.f.catalog': 'الكتالوج (CSV)',
    'refrig.f.q': 'تأثير التبريد q',
    'refrig.f.vs': 'الحجم النوعي عند السحب v_s',
    'refrig.f.etaV': 'المردود الحجمي η_v',
    'refrig.f.crossTol': 'تسامح المقارنة بالحجم المسوح',
    'refrig.f.coilK': 'معامل الانتقال K للمبخر',
    'refrig.f.coilDT': 'فرق الحرارة ΔT_m للمبخر',
    'refrig.f.coilDTair': 'فرق حرارة الهواء بالمبخر',
    'refrig.f.roomVol': 'حجم الغرفة (لحساب ACH)',
    'refrig.f.Pelec': 'قدرة الضاغط P_elec (إن وُجدت)',
    'refrig.f.condK': 'معامل الانتقال K للمكثف',
    'refrig.f.condDT': 'فرق الحرارة ΔT_k للمكثف',
    'refrig.f.condDTair': 'فرق حرارة الهواء بالمكثف',
    'refrig.f.T0': 'درجة التبخير T0 (من المانومتر)',
    'refrig.f.Tk': 'درجة التكثيف Tk (من المانومتر)',
    'refrig.f.Ts': 'حرارة خط السحب',
    'refrig.f.Tl': 'حرارة خط السائل',
    'refrig.f.shMin': 'التسخين: أدنى هدف',
    'refrig.f.shMax': 'التسخين: أقصى هدف',
    'refrig.f.scMin': 'التبريد الزائد: أدنى هدف',
    'refrig.f.scMax': 'التبريد الزائد: أقصى هدف',
    'refrig.f.proj_company': 'اسم الشركة / المؤسسة',
    'refrig.f.proj_name': 'اسم المشروع',
    'refrig.f.proj_site': 'الموقع',
    'refrig.f.proj_eng': 'المهندس / الفني المسؤول',
    'refrig.f.proj_sup': 'المهندس المشرف',
    'refrig.f.proj_notes': 'ملاحظات التقرير',
    'refrig.btn.calc': 'احسب الضاغط',
    'refrig.btn.coil': 'احسب المبخر والمكثف',
    'refrig.btn.audit': 'احسب التدقيق',
    'refrig.btn.sample': 'حمّل كتالوج العينة',
    'refrig.btn.csv': 'تنزيل النتائج CSV',
    'refrig.btn.print': 'طباعة / حفظ PDF',
    'refrig.res.best': 'الأنسب (أقل قدرة كهربائية ضمن التغطية المقبولة)',
    'refrig.res.none': 'لا يوجد موديل مقبول',
    'refrig.res.vb': 'الحجم المسوح المطلوب Vb',
    'refrig.res.cross': 'موديلات بحجم مسوح قريب',
    'refrig.res.evap': 'المبخر',
    'refrig.res.cond': 'المكثف',
    'refrig.res.audit': 'نتيجة التدقيق',
    'refrig.res.rating': 'أساس التقييم في الكتالوج يجب أن يطابق ظروف التصميم.',
    'refrig.col.model': 'الموديل',
    'refrig.col.brand': 'الشركة',
    'refrig.col.cover': 'التغطية',
    'refrig.col.Q': 'القدرة kW',
    'refrig.col.P': 'القدرة الكهربائية kW',
    'refrig.col.Vb': 'Vb m³/h',
    'refrig.col.status': 'الحالة',
    'refrig.status.ok': 'مقبول',
    'refrig.status.under': 'أقل من الحمل',
    'refrig.status.over': 'أكبر من اللازم',
    'refrig.rep.sum': 'ملخص النتائج المحسوبة في هذه الجلسة',
    'refrig.rep.none': 'احسب الأقسام أولاً لتظهر النتائج في التقرير.',
    'refrig.rep.date': 'التاريخ',
    'refrig.err.num': 'قيمة غير صالحة أو غير موجبة: {field}',
    'refrig.err.eta': 'المردود الحجمي يجب أن يكون بين 0 و 100 %',
    'refrig.err.temp': 'أدخل قيمة رقمية: {field}',
    'refrig.err.range': '{field} يجب ألا يكون أكبر من {field2}.',
    'refrig.err.maxCover': '{field} يجب أن يكون 100 % أو أكثر.',
    'refrig.csv.none': 'لا توجد نتائج للتصدير بعد. احسب قسماً واحداً على الأقل.',
    'refrig.err.catalogEmpty': 'الكتالوج فارغ أو ينقصه السطر الأول (العناوين).',
    'refrig.err.catalogCols': 'عناوين ناقصة في الكتالوج: {cols}',
    'refrig.err.catalogNum': 'السطر {line}: قيمة غير صالحة في {field}',
    'refrig.err.catalogModel': 'السطر {line}: اسم الموديل فارغ',
    'refrig.warn.coilModel': 'نموذج المبخر والمكثف مبسّط: معامل K ثابت وهواء بخصائص ثابتة. راجع المعامل من بيانات المصنّع.',
    'refrig.warn.negSh': 'التسخين سالب ({sh} K): خطر دخول سائل إلى الضاغط.',
    'refrig.warn.negSc': 'التبريد الزائد سالب ({sc} K): خطر تبخر جزئي قبل صمام التمدد.',
    'refrig.warn.sh': 'التسخين {sh} K خارج الهدف ({min} إلى {max} K).',
    'refrig.warn.sc': 'التبريد الزائد {sc} K خارج الهدف ({min} إلى {max} K).',
    'refrig.warn.noFit': 'لا يوجد موديل بتغطية بين 100 % و {max} %. راجع الكتالوج أو الحمل.',
    'refrig.warn.ratingBasis': 'قدرة الكتالوج تُقارن بالحمل مباشرة. تأكد أن أساس التقييم (T0 وTk) يطابق تصميمك.',
    'refrig.s.mdot': 'معدل سريان الفريون',
    'refrig.s.vs': 'الحجم النظري المسحوب',
    'refrig.s.vb': 'الحجم المسوح الفعلي',
    'refrig.s.area': 'مساحة التبادل الحراري',
    'refrig.s.airflow': 'تدفق الهواء',
    'refrig.s.ach': 'تغيّرات الهواء في الساعة',
    'refrig.s.qk': 'الحرارة المطرودة بالمكثف',
    'refrig.s.sh': 'التسخين',
    'refrig.s.sc': 'التبريد الزائد',
    'refrig.s.lift': 'فرق الضغط بالحرارة (lift)',
    'refrig.steps': 'خطوات الحساب',
    'refrig.s.sample': 'ملاحظة: الكتالوج أدناه عينة لتجربة الحساب فقط، وليس بيانات مصنّع.'
  });

  UA.addStrings('en', {
    'refrig.title': 'Refrigeration: compressor selection, coils, audit',
    'refrig.nav': 'Refrigeration',
    'refrig.intro': 'Refrigerant properties (q, v_s) and catalog rows are entered by you from your tables and manufacturer data. The app ships no manufacturer catalogs; only the saturation-pressure table in the drawing comes from cited published sources (for display and checking, not used in the selection calculation).',
    'refrig.example': 'Loaded example',
    'refrig.exPick': 'Pick an example',
    'refrig.sec.sel': '1. Compressor: swept volume and catalog selection',
    'refrig.sec.coil': '2. Evaporator, condenser and air',
    'refrig.sec.hp': '3. Heat pump and COP (Carnot limit)',
    'refrig.sec.audit': '4. Field audit (superheat and subcooling)',
    'refrig.sec.report': '5. Report details and print',
    'refrig.hp.intro': 'The same circuit works as a heat pump: useful heat at the condenser Qh = Q0 + P. Q0 and P come from sections 1 and 2.',
    'refrig.f.hpT0': 'Design evaporating temperature T0',
    'refrig.f.hpTk': 'Design condensing temperature Tk',
    'refrig.f.hpHours': 'Running hours per day',
    'refrig.f.coilTair': 'Air temperature entering the evaporator',
    'refrig.f.condTair': 'Air temperature entering the condenser',
    'refrig.btn.hp': 'Calculate heat pump',
    'refrig.btn.fromCold': 'Use Q0 from cold room',
    'refrig.fromCold.none': 'No saved cold room result. Calculate the cold room first.',
    'refrig.fromCold.ok': 'Q0 = {q} kW taken from the cold room.',
    'refrig.res.hp': 'Heat pump',
    'refrig.res.hpNeedP': 'Enter P_elec in section 2, or calculate the compressor in section 1 so the selected model power is used.',
    'refrig.err.lift': 'Condensing temperature must be above the evaporating temperature.',
    'refrig.warn.aboveCarnot': 'COP is above the Carnot limit: the inputs are physically impossible. Check Q0, P, T0 and Tk.',
    'refrig.warn.highCarnot': 'COP is {share} % of the Carnot limit, which is high for a real compressor. Check the inputs.',
    'refrig.warn.rhoDefault': 'Air density 1.2 kg/m³ (air at 20 °C). Enter the coil air temperatures to compute the actual density.',
    'refrig.s.rho': 'Air density',
    'refrig.s.qh': 'Useful heat (heating)',
    'refrig.s.copc': 'Cooling COP',
    'refrig.s.coph': 'Heating COP',
    'refrig.s.carh': 'Carnot limit, heating',
    'refrig.s.share': 'Share of the Carnot limit',
    'refrig.s.eday': 'Electrical energy per day',
    'refrig.f.Q0': 'Refrigeration load Q0',
    'refrig.f.refrigerant': 'Refrigerant (optional filter)',
    'refrig.f.voltage': 'Supply (optional filter)',
    'refrig.f.maxCover': 'Maximum accepted coverage',
    'refrig.f.catalog': 'Catalog (CSV)',
    'refrig.f.q': 'Refrigerating effect q',
    'refrig.f.vs': 'Suction specific volume v_s',
    'refrig.f.etaV': 'Volumetric efficiency η_v',
    'refrig.f.crossTol': 'Cross-reference tolerance on swept volume',
    'refrig.f.coilK': 'Evaporator heat transfer K',
    'refrig.f.coilDT': 'Evaporator mean temperature difference ΔT_m',
    'refrig.f.coilDTair': 'Air temperature change across evaporator',
    'refrig.f.roomVol': 'Room volume (for ACH)',
    'refrig.f.Pelec': 'Compressor power P_elec (if known)',
    'refrig.f.condK': 'Condenser heat transfer K',
    'refrig.f.condDT': 'Condenser temperature difference ΔT_k',
    'refrig.f.condDTair': 'Air temperature change across condenser',
    'refrig.f.T0': 'Evaporating temperature T0 (from gauge)',
    'refrig.f.Tk': 'Condensing temperature Tk (from gauge)',
    'refrig.f.Ts': 'Suction line temperature',
    'refrig.f.Tl': 'Liquid line temperature',
    'refrig.f.shMin': 'Superheat: lower target',
    'refrig.f.shMax': 'Superheat: upper target',
    'refrig.f.scMin': 'Subcooling: lower target',
    'refrig.f.scMax': 'Subcooling: upper target',
    'refrig.f.proj_company': 'Company / organisation',
    'refrig.f.proj_name': 'Project name',
    'refrig.f.proj_site': 'Site',
    'refrig.f.proj_eng': 'Responsible engineer / technician',
    'refrig.f.proj_sup': 'Supervising engineer',
    'refrig.f.proj_notes': 'Report notes',
    'refrig.btn.calc': 'Calculate compressor',
    'refrig.btn.coil': 'Calculate evaporator and condenser',
    'refrig.btn.audit': 'Calculate audit',
    'refrig.btn.sample': 'Load sample catalog',
    'refrig.btn.csv': 'Download results CSV',
    'refrig.btn.print': 'Print / save as PDF',
    'refrig.res.best': 'Best fit (lowest power within accepted coverage)',
    'refrig.res.none': 'No accepted model',
    'refrig.res.vb': 'Required swept volume Vb',
    'refrig.res.cross': 'Models with a close swept volume',
    'refrig.res.evap': 'Evaporator',
    'refrig.res.cond': 'Condenser',
    'refrig.res.audit': 'Audit result',
    'refrig.res.rating': 'Catalog rating basis must match the design conditions.',
    'refrig.col.model': 'Model',
    'refrig.col.brand': 'Brand',
    'refrig.col.cover': 'Coverage',
    'refrig.col.Q': 'Capacity kW',
    'refrig.col.P': 'Power kW',
    'refrig.col.Vb': 'Vb m³/h',
    'refrig.col.status': 'Status',
    'refrig.status.ok': 'Accepted',
    'refrig.status.under': 'Below load',
    'refrig.status.over': 'Oversized',
    'refrig.rep.sum': 'Results calculated in this session',
    'refrig.rep.none': 'Calculate the sections first. Results appear in the report.',
    'refrig.rep.date': 'Date',
    'refrig.err.num': 'Invalid or non-positive value: {field}',
    'refrig.err.eta': 'Volumetric efficiency must be between 0 and 100 %',
    'refrig.err.temp': 'Enter a number: {field}',
    'refrig.err.range': '{field} must not be greater than {field2}.',
    'refrig.err.maxCover': '{field} must be 100 % or more.',
    'refrig.csv.none': 'No results to export yet. Calculate at least one section.',
    'refrig.err.catalogEmpty': 'The catalog is empty or missing its header row.',
    'refrig.err.catalogCols': 'Missing catalog columns: {cols}',
    'refrig.err.catalogNum': 'Line {line}: invalid value in {field}',
    'refrig.err.catalogModel': 'Line {line}: model name is empty',
    'refrig.warn.coilModel': 'Coil and condenser model is simplified: K is constant and air properties are fixed. Take K from manufacturer data.',
    'refrig.warn.negSh': 'Negative superheat ({sh} K): risk of liquid entering the compressor.',
    'refrig.warn.negSc': 'Negative subcooling ({sc} K): risk of flash gas before the expansion valve.',
    'refrig.warn.sh': 'Superheat {sh} K is outside the target ({min} to {max} K).',
    'refrig.warn.sc': 'Subcooling {sc} K is outside the target ({min} to {max} K).',
    'refrig.warn.noFit': 'No model between 100 % and {max} % coverage. Check the catalog or the load.',
    'refrig.warn.ratingBasis': 'Catalog capacity is compared with the load directly. Confirm that the rating basis (T0 and Tk) matches your design.',
    'refrig.s.mdot': 'Refrigerant mass flow',
    'refrig.s.vs': 'Theoretical swept volume',
    'refrig.s.vb': 'Actual swept volume',
    'refrig.s.area': 'Heat transfer area',
    'refrig.s.airflow': 'Air flow',
    'refrig.s.ach': 'Air changes per hour',
    'refrig.s.qk': 'Heat rejected at the condenser',
    'refrig.s.sh': 'Superheat',
    'refrig.s.sc': 'Subcooling',
    'refrig.s.lift': 'Temperature lift',
    'refrig.steps': 'Calculation steps',
    'refrig.s.sample': 'Note: the catalog below is a sample for trying the calculation only. It is not manufacturer data.'
  });

  // Form state. Keys match the engine inputs or the report fields. NaN means empty.
  function defaults() {
    return {
      Q0: NaN, refrigerant: '', voltage: '', maxCover: 120, catalogText: '',
      q: NaN, vs: NaN, etaV: 82, crossTol: 5,
      coilK: NaN, coilDT: NaN, coilDTair: NaN, roomVol: NaN,
      Pelec: NaN, condK: NaN, condDT: NaN, condDTair: NaN, coilTair: NaN, condTair: NaN,
      hpT0: NaN, hpTk: NaN, hpHours: NaN,
      T0: NaN, Tk: NaN, Ts: NaN, Tl: NaN, shMin: NaN, shMax: NaN, scMin: NaN, scMax: NaN,
      proj_company: '', proj_name: '', proj_site: '', proj_eng: '', proj_sup: '', proj_notes: ''
    };
  }

  function exName(x) { return typeof x.name === 'object' ? x.name[UA.lang] : x.name; }

  function renderSteps(steps) {
    return UA.card(T('refrig.steps'), UA.stepsBlock((steps || []).map(function (s) {
      return Object.assign({}, s, { label: T(s.label) });
    })));
  }

  function renderResult(r, title, fieldMap) {
    var box = UA.h('div', { class: 'stack' });
    var m = function (w) { return msg(w, fieldMap); };
    if (!r.ok) {
      box.appendChild(UA.warnings(r.errors.map(m), 'error'));
      return box;
    }
    if (r.warnings && r.warnings.length) box.appendChild(UA.warnings(r.warnings.map(m), 'warn'));
    if (title) box.appendChild(UA.card(title, UA.resultTable([{ label: title, value: r.value, unit: r.unit }])));
    box.appendChild(renderSteps(r.steps));
    return box;
  }

  function selectionTable(rows) {
    if (!rows.length) return UA.h('p', { class: 'muted' }, T('refrig.res.none'));
    return UA.h('div', { class: 'table-wrap' },
      UA.h('table', { class: 'result-table data-table' },
        UA.h('thead', null, UA.h('tr', null,
          UA.h('th', { scope: 'col' }, T('refrig.col.model')),
          UA.h('th', { scope: 'col' }, T('refrig.col.brand')),
          UA.h('th', { scope: 'col' }, T('refrig.col.cover')),
          UA.h('th', { scope: 'col' }, T('refrig.col.Q')),
          UA.h('th', { scope: 'col' }, T('refrig.col.P')),
          UA.h('th', { scope: 'col' }, T('refrig.col.Vb')),
          UA.h('th', { scope: 'col' }, T('refrig.col.status')))),
        UA.h('tbody', null, rows.map(function (r) {
          return UA.h('tr', { class: r.status === 'ok' ? 'best-candidate' : '' },
            UA.h('th', { scope: 'row' }, r.model),
            UA.h('td', null, r.brand),
            UA.h('td', { class: 'mono' }, UA.fmt(r.cover * 100, 0) + ' %'),
            UA.h('td', { class: 'mono' }, UA.fmt(r.Q_kW, 2)),
            UA.h('td', { class: 'mono' }, UA.fmt(r.P_kW, 2)),
            UA.h('td', { class: 'mono' }, UA.fmt(r.Vb_m3h, 1)),
            UA.h('td', null, T('refrig.status.' + r.status)));
        }))));
  }

  function q(c) { return '"' + String(c === null || c === undefined ? '' : c).split('"').join('""') + '"'; }
  // One CSV with the project fields, every calculated result, and the catalog selection table.
  function csvOf(st, last) {
    var lines = [];
    function kv(label, value, unit) { lines.push([label, value, unit || ''].map(q).join(',')); }
    ['proj_company', 'proj_name', 'proj_site', 'proj_eng', 'proj_sup', 'proj_notes'].forEach(function (k) {
      if (st[k]) kv(T('refrig.f.' + k), st[k]);
    });
    kv(T('refrig.rep.date'), new Date().toISOString().slice(0, 10));
    lines.push('');
    if (isNum(st.Q0)) kv(T('refrig.f.Q0'), st.Q0, 'kW');
    if (last.sel && last.sel.best) kv(T('refrig.res.best'), last.sel.best.brand + ' ' + last.sel.best.model);
    if (last.swept && last.swept.ok) kv(T('refrig.res.vb'), last.swept.value.toFixed(3), 'm³/h');
    if (last.evap && last.evap.ok) {
      kv(T('refrig.res.evap') + ': A', last.evap.value.toFixed(2), 'm²');
      kv(T('refrig.res.evap') + ': ' + T('refrig.s.airflow'), last.evap.airflow.toFixed(0), 'm³/h');
    }
    if (last.cond) { kv(T('refrig.s.qk'), last.cond.qk.toFixed(2), 'kW'); kv(T('refrig.res.cond') + ': A', last.cond.area.toFixed(2), 'm²'); }
    if (last.hp) {
      kv(T('refrig.s.qh'), last.hp.Qh.toFixed(2), 'kW');
      kv(T('refrig.s.coph'), last.hp.copH.toFixed(2));
      kv(T('refrig.s.share'), (last.hp.shareH * 100).toFixed(1), '%');
      if (last.hp.eDay !== null) kv(T('refrig.s.eday'), last.hp.eDay.toFixed(1), 'kWh/day');
    }
    if (last.audit) { kv(T('refrig.s.sh'), last.audit.sh.toFixed(1), 'K'); kv(T('refrig.s.sc'), last.audit.sc.toFixed(1), 'K'); }
    var rows = last.sel ? last.sel.rows : [];
    if (rows.length) {
      lines.push('');
      lines.push(['model', 'brand', 'coverage_pct', 'Q_kW', 'P_kW', 'Vb_m3h', 'status'].map(q).join(','));
      rows.forEach(function (r) { lines.push([r.model, r.brand, (r.cover * 100).toFixed(1), r.Q_kW, r.P_kW, r.Vb_m3h, r.status].map(q).join(',')); });
    }
    return '﻿' + lines.join('\r\n');
  }
  function hasResults(last) {
    return !!(last.sel || (last.swept && last.swept.ok) || (last.evap && last.evap.ok) || last.cond || last.hp || last.audit);
  }

  UA.registerModule({
    id: 'refrig',
    order: 35,
    titleKey: 'refrig.title',
    navKey: 'refrig.nav',
    mount: function (el) {
      var st = UA.storage.get(FORM_KEY, null);
      if (!st || typeof st !== 'object') st = defaults();
      st = Object.assign(defaults(), st);
      var last = { sel: null, swept: null, evap: null, cond: null, audit: null, hp: null };

      function save() { UA.storage.set(FORM_KEY, st); live(); }
      // v1.6: the drawing beside the form (above it on a phone). It follows the inputs live through
      // UA.viz.refrig.compute(st), the same engine calls as the tables; nothing is written to last/publish.
      var viz = UA.viz && UA.viz.refrig ? UA.viz.refrig.create(UA.t) : null;
      var formBox = UA.h('div');
      var liveTimer = 0;
      function live() {
        if (!viz) return;
        clearTimeout(liveTimer);
        liveTimer = setTimeout(function () {
          var c = null;
          try { c = UA.viz.refrig.compute(st); } catch (err) { c = null; }
          if (c) viz.update(c.input, c.res);
        }, 120);
      }
      function resetLast() { last = { sel: null, swept: null, evap: null, cond: null, audit: null, hp: null }; }

      // Results other sections read (qualification basis, electrical import). CONTRACT section 3.
      function publish() {
        var best = last.sel && last.sel.best;
        var values = {
          Q0: isNum(st.Q0) ? st.Q0 : null,
          P_kW: isNum(st.Pelec) ? st.Pelec : (best ? best.P_kW : null),
          I_A: best && isNum(best.A) ? best.A : null,
          model: best ? (best.brand + ' ' + best.model) : null,
          Vb: last.swept && last.swept.ok ? last.swept.value : null,
          Qk: last.cond ? last.cond.qk : null,
          Qh: last.hp ? last.hp.Qh : null,
          COP_h: last.hp ? last.hp.copH : null
        };
        UA.storage.set('last.refrig', {
          label: T('refrig.title'), values: values,
          units: { Q0: 'kW', P_kW: 'kW', I_A: 'A', model: '', Vb: 'm3/h', Qk: 'kW', Qh: 'kW', COP_h: '' },
          when: new Date().toISOString()
        });
      }
      function airRho(T) {
        if (!isNum(T)) return null;
        var psy = UA.calc.psychro;
        return psy.density(T, 0);   // dry air at the coil air temperature
      }

      function numField(key, unit) {
        return UA.field({
          id: 'rf-' + key, label: T('refrig.f.' + key), value: numOrEmpty(st[key]), unit: unit,
          onChange: function (n) { st[key] = n; save(); }
        });
      }
      function textField(key) {
        var id = 'rf-' + key;
        var input = UA.h('input', {
          id: id, type: 'text', class: 'input', value: st[key] || '',
          oninput: function (e) { st[key] = e.target.value; save(); }
        });
        return UA.h('label', { class: 'field', for: id },
          UA.h('span', { class: 'field-label' }, T('refrig.f.' + key)),
          UA.h('span', { class: 'field-row' }, input));
      }

      function runSelection(selOut) {
        selOut.innerHTML = '';
        var maxCover = isNum(st.maxCover) ? st.maxCover / 100 : 1.2;
        var cat = R.parseCatalog(st.catalogText);
        if (!cat.ok) {
          selOut.appendChild(UA.warnings(cat.errors.map(function (e) {
            return T(e.key, Object.assign({ line: e.line }, e.vars || {}));
          }), 'error'));
          return;
        }
        var sel = R.select(cat.rows, {
          Q0: st.Q0, maxCover: maxCover,
          refrigerant: st.refrigerant || null, voltage: st.voltage || null
        });
        if (!sel.ok) { selOut.appendChild(renderResult(sel, null, MAP_SWEPT)); return; }
        last.sel = sel;

        var box = UA.h('div', { class: 'stack' });
        if (sel.best) {
          box.appendChild(UA.card(T('refrig.res.best'), UA.resultTable([
            { label: sel.best.brand + ' ' + sel.best.model, value: sel.best.P_kW, unit: 'kW', digits: 2 },
            { label: T('refrig.col.cover'), value: sel.best.cover * 100, unit: '%', digits: 0 }
          ])));
        }
        box.appendChild(UA.card(T('refrig.col.model'), selectionTable(sel.rows)));
        if (sel.warnings.length) box.appendChild(UA.warnings(sel.warnings.map(function (w) { return msg(w); }), 'warn'));

        var sw = R.swept({ Q0: st.Q0, q: st.q, vs: st.vs, etaV: isNum(st.etaV) ? st.etaV / 100 : NaN });
        if (sw.ok) {
          last.swept = sw;
          box.appendChild(renderResult(sw, T('refrig.res.vb'), MAP_SWEPT));
          var tol = isNum(st.crossTol) ? st.crossTol / 100 : 0.05;
          var cr = R.crossRef(cat.rows, sw.value, tol);
          var crossRows = (cr.rows || []).map(function (r) {
            var cover = r.Q_kW / st.Q0;
            var status = cover < 1 ? 'under' : (cover <= maxCover ? 'ok' : 'over');
            return Object.assign({}, r, { cover: cover, status: status });
          });
          box.appendChild(UA.card(T('refrig.res.cross'), selectionTable(crossRows)));
        } else if (isNum(st.q) || isNum(st.vs) || isNum(st.etaV)) {
          box.appendChild(renderResult(sw, null, MAP_SWEPT));
        }
        box.appendChild(UA.warnings([T('refrig.res.rating')], 'info'));
        selOut.appendChild(box);
        publish();
      }

      function runCoil(coilOut) {
        coilOut.innerHTML = '';
        var evap = R.coil({ Q: st.Q0, K: st.coilK, dT: st.coilDT, dTair: st.coilDTair, vol: isNum(st.roomVol) ? st.roomVol : null, rho: airRho(st.coilTair) });
        last.evap = evap;
        var P = isNum(st.Pelec) ? st.Pelec : (last.sel && last.sel.best ? last.sel.best.P_kW : NaN);
        var qk = R.condenserHeat(st.Q0, P);
        var cond = qk.ok ? R.coil({ Q: qk.value, K: st.condK, dT: st.condDT, dTair: st.condDTair, vol: null, rho: airRho(st.condTair) }) : qk;
        last.cond = cond.ok ? { qk: qk.value, area: cond.value } : null;

        var box = UA.h('div', { class: 'stack' });
        box.appendChild(UA.card(T('refrig.res.evap'), renderResult(evap, null, MAP_EVAP)));
        box.appendChild(UA.card(T('refrig.res.cond'),
          qk.ok ? UA.resultTable([{ label: T('refrig.s.qk'), value: qk.value, unit: 'kW', digits: 2 }]) : null,
          renderResult(qk.ok ? cond : qk, null, MAP_COND)));
        if (!isNum(st.Pelec) && !(last.sel && last.sel.best)) {
          box.appendChild(UA.warnings([T('refrig.res.rating')], 'info'));
        }
        coilOut.appendChild(box);
        publish();
      }

      function currentP() {
        return isNum(st.Pelec) ? st.Pelec : (last.sel && last.sel.best ? last.sel.best.P_kW : NaN);
      }

      function runHp(hpOut) {
        hpOut.innerHTML = '';
        var P = currentP();
        if (!isNum(P)) { hpOut.appendChild(UA.warnings([T('refrig.res.hpNeedP')], 'info')); }
        var r = R.heatPump({ Q0: st.Q0, P: P, T0: st.hpT0, Tk: st.hpTk, hours: st.hpHours });
        last.hp = r.ok ? r : null;
        hpOut.appendChild(UA.card(T('refrig.res.hp'), renderResult(r, r.ok ? T('refrig.s.qh') : null, MAP_HP)));
        if (r.ok) {
          hpOut.appendChild(UA.resultTable([
            { label: T('refrig.s.copc'), value: r.copC, unit: '', digits: 2 },
            { label: T('refrig.s.coph'), value: r.copH, unit: '', digits: 2 },
            { label: T('refrig.s.share'), value: r.shareH * 100, unit: '%', digits: 1 },
            { label: T('refrig.s.eday'), value: r.eDay, unit: 'kWh/day', digits: 1 }
          ]));
        }
        publish();
      }

      function runAudit(auditOut) {
        auditOut.innerHTML = '';
        var a = R.audit({
          T0: st.T0, Tk: st.Tk, Ts: st.Ts, Tl: st.Tl,
          shMin: st.shMin, shMax: st.shMax, scMin: st.scMin, scMax: st.scMax
        });
        last.audit = a.ok ? { sh: a.superheat, sc: a.subcooling } : null;
        auditOut.appendChild(UA.card(T('refrig.res.audit'), renderResult(a, null, {})));
      }

      function reportBlock(repOut) {
        repOut.innerHTML = '';
        var lines = [];
        if (last.sel && last.sel.best) lines.push(T('refrig.res.best') + ': ' + last.sel.best.brand + ' ' + last.sel.best.model);
        if (last.swept && last.swept.ok) lines.push(T('refrig.res.vb') + ': ' + UA.fmt(last.swept.value, 2) + ' m³/h');
        if (last.evap && last.evap.ok) lines.push(T('refrig.res.evap') + ': ' + UA.fmt(last.evap.value, 2) + ' m²');
        if (last.cond) lines.push(T('refrig.res.cond') + ': ' + UA.fmt(last.cond.area, 2) + ' m², Qk ' + UA.fmt(last.cond.qk, 2) + ' kW');
        if (last.hp) lines.push(T('refrig.res.hp') + ': Qh ' + UA.fmt(last.hp.Qh, 2) + ' kW, COP_h ' + UA.fmt(last.hp.copH, 2));
        if (last.audit) lines.push(T('refrig.res.audit') + ': SH ' + UA.fmt(last.audit.sh, 1) + ' K, SC ' + UA.fmt(last.audit.sc, 1) + ' K');
        repOut.appendChild(UA.card(T('refrig.rep.sum'),
          lines.length ? UA.h('ul', { class: 'plain' }, lines.map(function (l) { return UA.h('li', null, l); }))
            : UA.h('p', { class: 'muted' }, T('refrig.rep.none'))));
        repOut.appendChild(UA.card(T('refrig.rep.date'), UA.h('p', { class: 'mono' }, new Date().toISOString().slice(0, 10))));
      }

      function build() {
        formBox.innerHTML = '';
        var selOut = UA.h('div', { class: 'stack', 'aria-live': 'polite' });
        var coilOut = UA.h('div', { class: 'stack', 'aria-live': 'polite' });
        var auditOut = UA.h('div', { class: 'stack', 'aria-live': 'polite' });
        var hpOut = UA.h('div', { class: 'stack', 'aria-live': 'polite' });
        var fromColdMsg = UA.h('div');
        var repOut = UA.h('div', { class: 'stack' });

        var exList = UA.getExamples('refrig');
        var exSel = UA.select({
          id: 'rf-example', label: T('refrig.example'),
          options: [{ value: '', label: T('refrig.exPick') }].concat(exList.map(function (x) {
            return { value: x.id, label: exName(x) };
          })),
          value: '',
          onChange: function (v) {
            var ex = exList.filter(function (x) { return x.id === v; })[0];
            if (!ex) return;
            st = Object.assign(defaults(), JSON.parse(JSON.stringify(ex.data)));
            save(); resetLast(); build();
          }
        });

        var sampleBtn = UA.button(T('refrig.btn.sample'), function () {
          st.catalogText = UA.refrigSampleCatalog; save(); build();
        }, 'ghost');

        var printBtn = UA.h('button', {
          type: 'button', class: 'btn btn-primary', 'data-selftest-skip': true,
          onclick: function () { reportBlock(repOut); window.print(); }
        }, T('refrig.btn.print'));

        var csvBtn = UA.button(T('refrig.btn.csv'), function () {
          if (!hasResults(last)) { UA.toast(T('refrig.csv.none')); return; }
          UA.download('refrigeration-results.csv', csvOf(st, last), 'text/csv;charset=utf-8');
        }, 'ghost');

        var fromColdBtn = UA.button(T('refrig.btn.fromCold'), function () {
          var lc = UA.storage.get('last.coldroom', null);
          var q = lc && lc.values ? lc.values.Q0 : null;
          if (!isNum(q)) { fromColdMsg.textContent = ''; fromColdMsg.appendChild(UA.warnings([T('refrig.fromCold.none')], 'info')); return; }
          st.Q0 = Math.round(q * 1000) / 1000; save(); build();
          UA.toast(T('refrig.fromCold.ok', { q: UA.fmt(st.Q0, 2) }));
        }, 'ghost');
        formBox.appendChild(UA.card(T('refrig.example'), exSel));

        formBox.appendChild(UA.card(T('refrig.sec.sel'),
          UA.h('div', { class: 'grid-2' }, numField('Q0', 'kW'), numField('maxCover', '%')),
          UA.h('div', { class: 'row' }, fromColdBtn), fromColdMsg,
          UA.h('div', { class: 'grid-2' }, textField('refrigerant'), textField('voltage')),
          UA.h('p', { class: 'muted' }, T('refrig.s.sample')),
          UA.h('label', { class: 'field', for: 'rf-catalogText' },
            UA.h('span', { class: 'field-label' }, T('refrig.f.catalog')),
            UA.h('textarea', {
              id: 'rf-catalogText', class: 'input mono', rows: '6', spellcheck: 'false',
              oninput: function (e) { st.catalogText = e.target.value; save(); }
            }, st.catalogText)),
          UA.h('div', { class: 'grid-2' }, numField('q', 'kJ/kg'), numField('vs', 'm³/kg')),
          UA.h('div', { class: 'grid-2' }, numField('etaV', '%'), numField('crossTol', '%')),
          UA.h('div', { class: 'row' },
            UA.button(T('refrig.btn.calc'), function () { runSelection(selOut); }, 'primary'),
            sampleBtn, csvBtn),
          selOut));

        formBox.appendChild(UA.card(T('refrig.sec.coil'),
          UA.h('div', { class: 'grid-2' }, numField('coilK', 'W/m²K'), numField('coilDT', 'K')),
          UA.h('div', { class: 'grid-2' }, numField('coilDTair', 'K'), numField('roomVol', 'm³')),
          UA.h('div', { class: 'grid-2' }, numField('Pelec', 'kW'), numField('condK', 'W/m²K')),
          UA.h('div', { class: 'grid-2' }, numField('condDT', 'K'), numField('condDTair', 'K')),
          UA.h('div', { class: 'grid-2' }, numField('coilTair', '°C'), numField('condTair', '°C')),
          UA.button(T('refrig.btn.coil'), function () { runCoil(coilOut); }, 'primary'),
          coilOut));

        formBox.appendChild(UA.card(T('refrig.sec.hp'),
          UA.h('p', { class: 'muted' }, T('refrig.hp.intro')),
          UA.h('div', { class: 'grid-2' }, numField('hpT0', '°C'), numField('hpTk', '°C')),
          UA.h('div', { class: 'grid-2' }, numField('hpHours', 'h/day')),
          UA.button(T('refrig.btn.hp'), function () { runHp(hpOut); }, 'primary'),
          hpOut));

        formBox.appendChild(UA.card(T('refrig.sec.audit'),
          UA.h('div', { class: 'grid-2' }, numField('T0', '°C'), numField('Tk', '°C')),
          UA.h('div', { class: 'grid-2' }, numField('Ts', '°C'), numField('Tl', '°C')),
          UA.h('div', { class: 'grid-2' }, numField('shMin', 'K'), numField('shMax', 'K')),
          UA.h('div', { class: 'grid-2' }, numField('scMin', 'K'), numField('scMax', 'K')),
          UA.button(T('refrig.btn.audit'), function () { runAudit(auditOut); }, 'primary'),
          auditOut));

        formBox.appendChild(UA.card(T('refrig.sec.report'),
          textField('proj_company'), textField('proj_name'), textField('proj_site'),
          textField('proj_eng'), textField('proj_sup'),
          UA.h('label', { class: 'field', for: 'rf-proj_notes' },
            UA.h('span', { class: 'field-label' }, T('refrig.f.proj_notes')),
            UA.h('textarea', {
              id: 'rf-proj_notes', class: 'input', rows: '3',
              oninput: function (e) { st.proj_notes = e.target.value; save(); }
            }, st.proj_notes)),
          UA.h('div', { class: 'row' }, printBtn),
          repOut));
        reportBlock(repOut);
        live();
      }

      el.innerHTML = '';
      el.appendChild(UA.h('div', { class: 'page-head' },
        UA.h('h1', null, T('refrig.title')),
        UA.h('p', null, T('refrig.intro'))));
      el.appendChild(viz ? UA.viz.layout(formBox, viz.node) : formBox);
      build();
    }
  });
})();
