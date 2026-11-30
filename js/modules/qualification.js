/* Qualification (IQ/OQ/PQ) protocol templates. Owner: lead.
 * Test names are templates. Acceptance criteria are left to the user (per URS), no numeric limits are invented.
 */
(function () {
  'use strict';
  var UA = window.UA;

  var SYSTEMS = [
    { id: 'coldroom', ar: 'غرفة تبريد', en: 'Cold room', basis: 'coldroom' },
    { id: 'hvac', ar: 'تكييف / AHU', en: 'HVAC / AHU', basis: 'hvac' },
    { id: 'electrical', ar: 'كهرباء ومحول', en: 'Electrical and transformer', basis: 'electrical' },
    { id: 'bms', ar: 'نظام BMS', en: 'BMS', basis: 'bms' },
    { id: 'refrig', ar: 'دائرة تبريد / ضاغط', en: 'Refrigeration circuit / compressor', basis: 'refrig' }
  ];
  var PHASES = ['IQ', 'OQ', 'PQ'];

  // Template catalogue. [id, Arabic name, English name]
  var TESTS = {
    coldroom: {
      IQ: [
        ['CR-IQ-01', 'مراجعة بيانات الألواح: السمك ومعامل التوصيل مقارنة بكتالوج المورد', 'Panel data: thickness and k value against supplier datasheet'],
        ['CR-IQ-02', 'بيانات لوحة الضاغط مقارنة بسجل الاختيار (الموديل والجهد والسعة)', 'Compressor nameplate vs selection record (model, voltage, capacity)'],
        ['CR-IQ-03', 'تركيب المبخر والمكثف مطابق للرسومات (الموقع، الصرف، السخان)', 'Evaporator and condenser installed per drawings (position, drain, heater)'],
        ['CR-IQ-04', 'حساسات الحرارة وشهادات المعايرة سارية', 'Temperature sensors and calibration certificates in date'],
        ['CR-IQ-05', 'الباب والجوان والسخان مركبين، وإنذار الباب موصّل', 'Door, gasket and heater installed; door alarm wired'],
        ['CR-IQ-06', 'التوصيلات الكهربائية والتأريض مطابقة للرسومات', 'Electrical connections and earthing checked against drawings']
      ],
      OQ: [
        ['CR-OQ-01', 'زمن الوصول لدرجة التشغيل (Pull-down) مقارنة بالتصميم', 'Pull-down time to set point vs design'],
        ['CR-OQ-02', 'توزيع الحرارة (Temperature mapping) في عدد النقاط المحدد بالـ URS', 'Temperature mapping at the number of points set in the URS'],
        ['CR-OQ-03', 'اختبار إنذار الحرارة العالية والمنخفضة واستجابة الإنذار', 'High and low temperature alarm challenge and response'],
        ['CR-OQ-04', 'اختبار فتح الباب: زمن الاسترجاع بعد عدد فتحات محدد', 'Door-open test: recovery time after a set number of openings'],
        ['CR-OQ-05', 'دورة الإذابة (Defrost): الانحراف الحراري والصرف', 'Defrost cycle: temperature excursion and drainage'],
        ['CR-OQ-06', 'سلوك النظام عند انقطاع الكهرباء وإعادة التشغيل', 'Power failure and restart behaviour']
      ],
      PQ: [
        ['CR-PQ-01', 'تشغيل روتيني بالحمل التصميمي لفترة متفق عليها، والحرارة ضمن الحدود', 'Routine operation at design load for the agreed period, temperature within limits'],
        ['CR-PQ-02', 'مراجعة بيانات المراقبة (الاتجاهات، الانحرافات، الإنذارات)', 'Review of monitoring data (trends, excursions, alarms)'],
        ['CR-PQ-03', 'سجلات تدريب المشغلين والصيانة مراجعة', 'Operator and maintenance training records reviewed']
      ]
    },
    hvac: {
      IQ: [
        ['HV-IQ-01', 'وحدة المناولة والمجاري مركبة مطابقة للرسومات', 'AHU and ductwork installed per drawings'],
        ['HV-IQ-02', 'الفلاتر مركبة، ودرجتها مطابقة للمواصفة', 'Filters installed; grade matches specification'],
        ['HV-IQ-03', 'حساسات الحرارة والرطوبة معايرة وسارية', 'Temperature and RH sensors calibrated and in date'],
        ['HV-IQ-04', 'نقاط التحكم (I/O) مطابقة لقائمة النقاط', 'Control I/O checked against point list'],
        ['HV-IQ-05', 'تقرير موازنة الهواء مستلم', 'Air balancing report received']
      ],
      OQ: [
        ['HV-OQ-01', 'معدل الهواء عند التصميم مقارنة بالتسجيل', 'Airflow at design vs recorded'],
        ['HV-OQ-02', 'فرق الضغط بين الغرف حسب المواصفة', 'Differential pressure between rooms per URS'],
        ['HV-OQ-03', 'الحرارة والرطوبة عند نقاط الضبط', 'Temperature and RH control at set points'],
        ['HV-OQ-04', 'اختبار الإنذارات', 'Alarm test'],
        ['HV-OQ-05', 'اختبار تتابع الضغط (فتح وغلق الأبواب)', 'Pressure cascade test (doors open and closed)']
      ],
      PQ: [
        ['HV-PQ-01', 'أداء روتيني لفترة متفق عليها', 'Routine performance over the agreed period'],
        ['HV-PQ-02', 'مراجعة اتجاهات الحرارة والرطوبة', 'Review of temperature and RH trends'],
        ['HV-PQ-03', 'سجلات تغيير الفلاتر مراجعة', 'Filter change records reviewed']
      ]
    },
    electrical: {
      IQ: [
        ['EL-IQ-01', 'لوحة بيانات المحول مقارنة بالتصميم', 'Transformer nameplate vs design rating'],
        ['EL-IQ-02', 'مقاسات الكابلات مقارنة بالحسابات', 'Cable sizes vs calculation'],
        ['EL-IQ-03', 'إعدادات الحماية مقارنة بدراسة الحماية', 'Protection settings vs protection study'],
        ['EL-IQ-04', 'استمرارية التأريض', 'Earth continuity'],
        ['EL-IQ-05', 'بنك تصحيح معامل القدرة مركب', 'Power factor correction bank installed']
      ],
      OQ: [
        ['EL-OQ-01', 'الجهد عند الحمل ضمن المواصفة', 'Voltage under load within URS'],
        ['EL-OQ-02', 'قياس الحمل مقارنة بالحمل المحسوب', 'Measured demand vs calculated demand'],
        ['EL-OQ-03', 'اختبار مصدر الطاقة الاحتياطي والتحويل', 'Standby supply and transfer test']
      ],
      PQ: [
        ['EL-PQ-01', 'تسجيل الحمل لفترة متفق عليها مقارنة بالحساب', 'Demand logging over the agreed period vs calculation']
      ]
    },
    bms: {
      IQ: [
        ['BMS-IQ-01', 'قائمة النقاط (I/O) مطابقة', 'I/O points list verified'],
        ['BMS-IQ-02', 'معايرة الحساسات', 'Sensor calibration'],
        ['BMS-IQ-03', 'رقم إصدار البرنامج مسجل', 'Software version recorded'],
        ['BMS-IQ-04', 'نسخة احتياطية من إعدادات التحكم محفوظة', 'Control configuration backup saved']
      ],
      OQ: [
        ['BMS-OQ-01', 'نقاط الضبط وحدود الإنذار حسب المواصفة', 'Set points and alarm limits per URS'],
        ['BMS-OQ-02', 'اختبار الإنذارات والإشعارات', 'Alarm and notification test'],
        ['BMS-OQ-03', 'مراجعة ضبط حلقات التحكم مقابل المحاكاة', 'Control loop tuning checked against simulation'],
        ['BMS-OQ-04', 'سلوك النظام عند انقطاع الكهرباء', 'Behaviour after power failure']
      ],
      PQ: [
        ['BMS-PQ-01', 'مراجعة سجلات الاستجابة للإنذارات', 'Review of alarm response records'],
        ['BMS-PQ-02', 'مراجعة سجل التدقيق (Audit trail)', 'Audit trail review']
      ]
    },
    refrig: {
      IQ: [
        ['RF-IQ-01', 'لوحة بيانات الضاغط مقارنة بسجل الاختيار (الموديل، الفريون، الجهد)', 'Compressor nameplate vs selection record (model, refrigerant, voltage)'],
        ['RF-IQ-02', 'اختبار الضغط والتسريب للدائرة مسجل', 'Circuit pressure and leak test recorded'],
        ['RF-IQ-03', 'التفريغ (Vacuum) وشحنة الفريون مسجلين', 'Evacuation and refrigerant charge recorded'],
        ['RF-IQ-04', 'صمام التمدد وأجهزة الحماية (ضغط عالي/منخفض) مركبة', 'Expansion valve and HP/LP safety devices installed'],
        ['RF-IQ-05', 'عزل خط السحب وصرف المبخر مطابقين للرسومات', 'Suction line insulation and evaporator drain per drawings']
      ],
      OQ: [
        ['RF-OQ-01', 'التسخين والتبريد الزائد عند التشغيل ضمن الأهداف المعتمدة', 'Superheat and subcooling at run within approved targets'],
        ['RF-OQ-02', 'اختبار مفاتيح الضغط العالي والمنخفض', 'High and low pressure switch challenge'],
        ['RF-OQ-03', 'تيار الضاغط مقارنة بلوحة البيانات', 'Compressor current vs nameplate'],
        ['RF-OQ-04', 'دورة الإذابة والتحكم في المراوح', 'Defrost cycle and fan control']
      ],
      PQ: [
        ['RF-PQ-01', 'تشغيل بالحمل التصميمي لفترة متفق عليها مع تسجيل الضغوط والحرارة', 'Operation at design load for the agreed period with pressures and temperatures logged'],
        ['RF-PQ-02', 'مراجعة سجلات التسريب وإضافة الفريون', 'Review of leak and refrigerant top-up records']
      ]
    }
  };

  UA.addStrings('ar', {
    'qual.title': 'الكواليفيكيشن',
    'qual.intro': 'قوالب بروتوكولات IQ وOQ وPQ. معايير القبول تكتبها أنت حسب الـ URS، والتطبيق لا يضع أرقام قبول بدلاً منك.',
    'qual.project': 'اسم المشروع',
    'qual.system': 'رقم النظام / الاسم',
    'qual.urs': 'مرجع الـ URS',
    'qual.type': 'نوع النظام',
    'qual.phase': 'المرحلة',
    'qual.basis': 'قيم التصميم من الأقسام الحسابية',
    'qual.basisMissing': 'لم تُحسب بعد. افتح القسم',
    'qual.basisNull': '— (آخر حساب لم يُنتج قيمة لهذا البند: مدخل لازم غير موجود، أو في BMS لم يُبلغ النطاق)',
    'qual.test': 'الاختبار',
    'qual.criterion': 'معيار القبول (حسب الـ URS)',
    'qual.result': 'النتيجة الفعلية',
    'qual.verdict': 'الحكم',
    'qual.by': 'الموقّع',
    'qual.date': 'التاريخ',
    'qual.pass': 'مطابق',
    'qual.fail': 'غير مطابق',
    'qual.open': 'مفتوح',
    'qual.csv': 'تحميل CSV',
    'qual.print': 'طباعة / حفظ PDF',
    'qual.reset': 'مسح النموذج',
    'qual.confirmReset': 'اضغط مرة أخرى للتأكيد',
    'qual.note': 'البروتوكول قالب للعمل الداخلي، وليس شهادة امتثال. الاعتماد على الجهة المختصة بالجودة.',
    'qual.saved': 'تم الحفظ'
  });
  UA.addStrings('en', {
    'qual.title': 'Qualification',
    'qual.intro': 'IQ, OQ and PQ protocol templates. You write the acceptance criteria per URS. The app does not invent acceptance numbers.',
    'qual.project': 'Project name',
    'qual.system': 'System tag / name',
    'qual.urs': 'URS reference',
    'qual.type': 'System type',
    'qual.phase': 'Phase',
    'qual.basis': 'Design values from calc sections',
    'qual.basisMissing': 'Not calculated yet. Open section',
    'qual.basisNull': '— (the last run gave no value for this item: a required input was missing, or for BMS the band was not reached)',
    'qual.test': 'Test',
    'qual.criterion': 'Acceptance criterion (per URS)',
    'qual.result': 'Actual result',
    'qual.verdict': 'Verdict',
    'qual.by': 'Signed by',
    'qual.date': 'Date',
    'qual.pass': 'Complies',
    'qual.fail': 'Does not comply',
    'qual.open': 'Open',
    'qual.csv': 'Download CSV',
    'qual.print': 'Print / save as PDF',
    'qual.reset': 'Clear form',
    'qual.confirmReset': 'Tap again to confirm',
    'qual.note': 'This protocol is an internal working template, not a compliance certificate. Quality approval rests with the responsible QA function.',
    'qual.saved': 'Saved'
  });

  // [stored key in last.<section>.values, label key, unit]. Keys must match what each section stores.
  var BASIS_LABELS = {
    coldroom: [['Q0', 'qual.b.Q0', 'kW'], ['Qdesign', 'qual.b.Qdesign', 'kW'], ['Qtrans', 'qual.b.Qtrans', 'kW']],
    hvac: [['Qtotal', 'qual.b.Qtotal', 'kW'], ['Vsup', 'qual.b.Vsup', 'm³/s'], ['ACH', 'qual.b.ACH', '1/h']],
    electrical: [['S_total', 'qual.b.S_total', 'kVA'], ['S_rating', 'qual.b.S_rating', 'kVA']],
    bms: [['T_final', 'qual.b.T_final', '°C'], ['maxExcursion_K', 'qual.b.maxExc', 'K']],
    refrig: [['Q0', 'qual.b.Q0', 'kW'], ['P_kW', 'qual.b.P_kW', 'kW'], ['Vb', 'qual.b.Vb', 'm³/h'], ['Qk', 'qual.b.Qk', 'kW']]
  };
  UA.addStrings('ar', {
    'qual.b.Q0': 'حمل التبريد Q0', 'qual.b.Qdesign': 'الحمل التصميمي', 'qual.b.Qtrans': 'حمل الغلاف',
    'qual.b.Qtotal': 'الحمل الكلي', 'qual.b.Vsup': 'هواء الإمداد', 'qual.b.ACH': 'تغيّرات الهواء',
    'qual.b.S_total': 'القدرة المطلوبة', 'qual.b.S_rating': 'قدرة المحول',
    'qual.b.T_final': 'الحرارة النهائية بالمحاكاة', 'qual.b.maxExc': 'أقصى تجاوز بعد دخول النطاق',
    'qual.b.P_kW': 'قدرة الضاغط', 'qual.b.Vb': 'الحجم المسوح', 'qual.b.Qk': 'حرارة المكثف'
  });
  UA.addStrings('en', {
    'qual.b.Q0': 'Refrigeration load Q0', 'qual.b.Qdesign': 'Design load', 'qual.b.Qtrans': 'Envelope load',
    'qual.b.Qtotal': 'Total load', 'qual.b.Vsup': 'Supply air', 'qual.b.ACH': 'Air changes',
    'qual.b.S_total': 'Demand', 'qual.b.S_rating': 'Transformer rating',
    'qual.b.T_final': 'Final simulated temperature', 'qual.b.maxExc': 'Largest excursion after band entry',
    'qual.b.P_kW': 'Compressor power', 'qual.b.Vb': 'Swept volume', 'qual.b.Qk': 'Condenser heat'
  });
  UA.qualBasis = BASIS_LABELS;   // exposed for the key-consistency test

  function state() {
    var s = UA.storage.get('qual.state', null);
    if (!s || typeof s !== 'object') s = { project: '', system: '', urs: '', type: 'coldroom', phase: 'IQ', rows: {} };
    if (!s.rows) s.rows = {};
    return s;
  }
  function save(s) { UA.storage.set('qual.state', s); }

  function nameOf(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }

  UA.registerModule({
    id: 'qualification',
    titleKey: 'qual.title',
    icon: '✓',
    order: 70,
    mount: function (el) {
      var t = UA.t;
      var s = state();
      var lang = UA.lang;
      var tableBox = UA.h('div', { class: 'table-wrap' });
      // v1.6: V-model picture beside the header and design values (above them on a phone)
      var viz = UA.viz.qualification.create(t);
      function refreshViz() {
        var sysDef = nameOf(SYSTEMS, s.type);
        viz.update(s, TESTS[s.type], BASIS_LABELS[sysDef.basis] || [], UA.storage.get('last.' + sysDef.basis, null),
          { systemName: lang === 'ar' ? sysDef.ar : sysDef.en });
      }

      function rowsFor() {
        var list = TESTS[s.type][s.phase];
        return list;
      }

      function renderTable() {
        tableBox.innerHTML = '';
        var list = rowsFor();
        tableBox.appendChild(UA.h('table', { class: 'data-table', style: 'min-width:720px' },
          UA.h('thead', null, UA.h('tr', null,
            UA.h('th', null, 'ID'),
            UA.h('th', null, t('qual.test')),
            UA.h('th', null, t('qual.criterion')),
            UA.h('th', null, t('qual.result')),
            UA.h('th', null, t('qual.verdict')),
            UA.h('th', null, t('qual.by')),
            UA.h('th', null, t('qual.date')))),
          UA.h('tbody', null, list.map(function (r) {
            var key = s.type + '.' + s.phase + '.' + r[0];
            var row = s.rows[key] || {};
            function upd(patch) {
              s.rows[key] = Object.assign({}, row, patch);
              row = s.rows[key];
              save(s);
              if (patch.verdict !== undefined) refreshViz();
            }
            var critIn = UA.h('input', { class: 'input', value: row.criterion || '', 'aria-label': t('qual.criterion'),
              oninput: function (e) { upd({ criterion: e.target.value }); } });
            var resIn = UA.h('input', { class: 'input', value: row.result || '', 'aria-label': t('qual.result'),
              oninput: function (e) { upd({ result: e.target.value }); } });
            var verdict = UA.select({
              id: 'v-' + key, label: '', value: row.verdict || 'open',
              options: [{ value: 'open', label: t('qual.open') }, { value: 'pass', label: t('qual.pass') }, { value: 'fail', label: t('qual.fail') }],
              onChange: function (v) { upd({ verdict: v }); }
            });
            verdict.querySelector('.field-label').remove();
            var byIn = UA.h('input', { class: 'input', value: row.by || '', 'aria-label': t('qual.by'),
              oninput: function (e) { upd({ by: e.target.value }); } });
            var dateIn = UA.h('input', { class: 'input', type: 'date', value: row.date || '', 'aria-label': t('qual.date'),
              onchange: function (e) { upd({ date: e.target.value }); } });
            return UA.h('tr', { class: row.verdict === 'fail' ? 'is-fail' : '' },
              UA.h('td', { class: 'mono' }, r[0]),
              UA.h('td', { style: 'white-space:normal;min-width:220px' }, lang === 'ar' ? r[1] : r[2]),
              UA.h('td', { style: 'min-width:180px' }, critIn),
              UA.h('td', { style: 'min-width:160px' }, resIn),
              UA.h('td', { style: 'min-width:150px' }, verdict),
              UA.h('td', { style: 'min-width:120px' }, byIn),
              UA.h('td', { style: 'min-width:150px' }, dateIn));
          }))));
      }

      function basisBlock() {
        var sysDef = nameOf(SYSTEMS, s.type);
        var stored = UA.storage.get('last.' + sysDef.basis, null);
        var rows = BASIS_LABELS[sysDef.basis] || [];
        var lines = rows.map(function (b) {
          var v = stored && stored.values ? stored.values[b[0]] : undefined;
          return UA.resultTable([{ label: t(b[1]), value: typeof v === 'number' ? v : (v === null ? t('qual.basisNull') : t('qual.basisMissing')), unit: b[2] }]);
        });
        var head = stored ? (stored.when ? UA.h('p', { class: 'note' }, stored.when.slice(0, 16).replace('T', ' ')) : null) : null;
        var openLink = UA.h('a', { href: '#' + sysDef.basis }, UA.lang === 'ar' ? sysDef.ar : sysDef.en);
        return UA.card(t('qual.basis'),
          stored ? head : UA.h('p', null, t('qual.basisMissing') + ' ', openLink),
          stored ? lines : null);
      }

      function setField(key, value) { s[key] = value; save(s); refreshViz(); }

      var sysSel = UA.select({
        id: 'q-type', label: t('qual.type'), value: s.type,
        options: SYSTEMS.map(function (x) { return { value: x.id, label: lang === 'ar' ? x.ar : x.en }; }),
        onChange: function (v) { setField('type', v); render(); }
      });
      var phaseSel = UA.select({
        id: 'q-phase', label: t('qual.phase'), value: s.phase,
        options: PHASES.map(function (p) { return { value: p, label: p }; }),
        onChange: function (v) { setField('phase', v); render(); }
      });

      var root = UA.h('div');
      function render() {
        root.innerHTML = '';
        s = state();
        // Keep the type and phase pickers in step with the stored state (e.g. after loading an example).
        sysSel.querySelector('select').value = s.type;
        phaseSel.querySelector('select').value = s.phase;
        renderTable();
        root.appendChild(UA.viz.layout(UA.h('div', null, UA.card(null,
          UA.h('div', { class: 'grid-2' },
            UA.field({ id: 'q-project', label: t('qual.project'), value: s.project, text: true, onChange: function () {} }),
            UA.field({ id: 'q-system', label: t('qual.system'), value: s.system, text: true, onChange: function () {} }),
            UA.field({ id: 'q-urs', label: t('qual.urs'), value: s.urs, text: true, onChange: function () {} })),
          UA.h('div', { class: 'grid-2' }, sysSel, phaseSel)),
          basisBlock()), viz.node));
        refreshViz();
        root.appendChild(UA.card(null, tableBox));
        root.appendChild(UA.h('div', { class: 'row' },
          UA.button(t('qual.csv'), function () { downloadCsv(); }, 'primary'),
          UA.h('button', { type: 'button', class: 'btn', 'data-selftest-skip': true, onclick: function () { window.print(); } }, t('qual.print')),
          // Two-step clear instead of window.confirm(): dialogs block the browser and the self-test.
          (function () {
            var armed = false;
            var b = UA.h('button', { type: 'button', class: 'btn btn-danger', 'data-selftest-skip': true }, t('qual.reset'));
            b.addEventListener('click', function () {
              if (!armed) { armed = true; b.textContent = t('qual.confirmReset'); return; }
              s.rows = {}; save(s); render();
            });
            return b;
          })()));
        root.appendChild(UA.warnings([t('qual.note')], 'info'));
        // Text fields (project, system, URS) save on each keystroke.
        ['q-project', 'q-system', 'q-urs'].forEach(function (id) {
          var inp = root.querySelector('#' + id);
          if (!inp) return;
          var key = id === 'q-project' ? 'project' : id === 'q-system' ? 'system' : 'urs';
          inp.addEventListener('input', function (e) { setField(key, e.target.value); });
        });
      }

      var exList = UA.getExamples('qualification');
      var exSel = UA.select({
        id: 'q-example', label: t('examples.load'), value: exList.length ? exList[0].id : '',
        options: exList.map(function (x) { return { value: x.id, label: typeof x.name === 'object' ? x.name[lang] : x.name }; })
      });
      var exApply;
      var exBar = exList.length ? UA.h('div', { class: 'row' }, exSel,
        exApply = UA.button(t('examples.apply'), function () {
          var id = exSel.querySelector('select').value;
          var ex = exList.filter(function (x) { return x.id === id; })[0];
          if (!ex) return;
          var st = state();
          Object.keys(ex.data).forEach(function (k) { st[k] = ex.data[k]; });
          save(st);
          UA.toast(t('examples.loaded'));
          s = st;
          render();
        })) : null;
      if (exApply) exApply.setAttribute('data-example-apply', '');

      function downloadCsv() {
        var st = state();
        var list = TESTS[st.type][st.phase];
        var q = function (v) { return '"' + String(v == null ? '' : v).split('"').join('""') + '"'; };
        var lines = [];
        lines.push([t('qual.project'), st.project].map(q).join(','));
        lines.push([t('qual.system'), st.system].map(q).join(','));
        lines.push([t('qual.urs'), st.urs].map(q).join(','));
        lines.push([t('qual.type'), st.type, t('qual.phase'), st.phase].map(q).join(','));
        lines.push('');
        lines.push(['ID', t('qual.test'), t('qual.criterion'), t('qual.result'), t('qual.verdict'), t('qual.by'), t('qual.date')].map(q).join(','));
        list.forEach(function (r) {
          var row = st.rows[st.type + '.' + st.phase + '.' + r[0]] || {};
          lines.push([r[0], lang === 'ar' ? r[1] : r[2], row.criterion, row.result, row.verdict || 'open', row.by, row.date].map(q).join(','));
        });
        UA.download('protocol-' + st.type + '-' + st.phase + '.csv', '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
        UA.toast(t('qual.saved'));
      }

      el.appendChild(UA.h('div', { class: 'page-head' },
        UA.h('h1', null, t('qual.title')),
        UA.h('p', null, t('qual.intro'))));
      if (exBar) el.appendChild(UA.card(null, exBar));
      el.appendChild(root);
      render();
    }
  });
})();
