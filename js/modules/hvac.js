/* HVAC section (SPEC 3 block load and SPEC 3.2 cleanroom ACH). Owner: calc-thermal.
 * Two tabs: 'block' (UA.calc.loads.hvac) and 'clean' (UA.calc.loads.cleanroom).
 * Form field names = engine input names. The cleanroom tab uses cleanVolume, mapped to the engine's roomVolume.
 * Example B belongs to tab 'block' and example C to tab 'clean' (examples carry a tab property).
 */
(function () {
  'use strict';
  var UA = window.UA;
  var FORM_KEY = 'form.hvac';

  var BLOCK_GROUPS = [
    { g: 'conditions', f: [
      { k: 'tOut', unit: '°C' },
      { k: 'rhOut', unit: '%' },
      { k: 'tIn', unit: '°C' },
      { k: 'rhIn', unit: '%' }
    ] },
    { g: 'envelope', f: [
      { k: 'wallU', unit: 'W/(m²·K)' },
      { k: 'wallArea', unit: 'm²' },
      { k: 'roofU', unit: 'W/(m²·K)' },
      { k: 'roofArea', unit: 'm²' },
      { k: 'roofDeltaT', unit: 'K', help: 'hvac.h.roofDeltaT' },
      { k: 'glazeU', unit: 'W/(m²·K)' },
      { k: 'glazeArea', unit: 'm²' },
      { k: 'solarGain', unit: 'kW', help: 'hvac.h.solar' }
    ] },
    { g: 'vent', f: [
      { k: 'oaFlow', unit: 'm³/s', help: 'hvac.h.oaFlow' }
    ] },
    { g: 'internal', f: [
      { k: 'people', unit: '-' },
      { k: 'peopleSensible', unit: 'kW', help: 'hvac.h.people' },
      { k: 'peopleLatent', unit: 'kW', help: 'hvac.h.people' },
      { k: 'lightWm2', unit: 'W/m²' },
      { k: 'floorArea', unit: 'm²' },
      { k: 'equipmentKw', unit: 'kW' }
    ] },
    { g: 'design', f: [
      { k: 'sf', unit: '-', help: 'hvac.h.sf' },
      { k: 'dTs', unit: 'K', help: 'hvac.h.dTs' },
      { k: 'roomHeight', unit: 'm', help: 'hvac.h.roomHeight' }
    ] }
  ];
  var CLEAN_GROUPS = [
    { g: 'clean', f: [
      { k: 'cleanVolume', unit: 'm³' },
      { k: 'supplyFlow', unit: 'm³/s' }
    ] }
  ];
  var BLOCK_FIELDS = [];
  BLOCK_GROUPS.forEach(function (grp) { grp.f.forEach(function (f) { BLOCK_FIELDS.push(f); }); });
  var CLEAN_FIELDS = CLEAN_GROUPS[0].f;

  var S = {
    ar: {
      'hvac.title': 'أحمال التكييف',
      'hvac.intro': 'حمل الكتلة للتكييف (حساس وكامن)، وهواء الإمداد، وتغيّر الهواء في الغرف النظيفة وزمن الاسترجاع.',
      'hvac.tab.block': 'حمل الكتلة',
      'hvac.tab.clean': 'تغيّر الهواء بالغرف النظيفة',
      'hvac.inputs': 'المدخلات',
      'hvac.calc': 'احسب',
      'hvac.res': 'النتائج',
      'hvac.steps': 'خطوات الحساب',
      'hvac.checkFields': 'راجع الحقول المعلّمة باللون الأحمر',
      'hvac.g.conditions': 'ظروف التصميم',
      'hvac.g.envelope': 'الغلاف (حرارة محسوسة)',
      'hvac.g.vent': 'الهواء الخارجي',
      'hvac.g.internal': 'الأحمال الداخلية',
      'hvac.g.design': 'عوامل التصميم والهواء',
      'hvac.g.clean': 'الغرفة النظيفة',
      'hvac.f.tOut': 'درجة الحرارة الخارجية (T_o)',
      'hvac.f.rhOut': 'الرطوبة النسبية الخارجية (RH_o)',
      'hvac.f.tIn': 'درجة حرارة الداخل (T_i)',
      'hvac.f.rhIn': 'الرطوبة النسبية الداخلية (RH_i)',
      'hvac.f.wallU': 'معامل الجدران (U)',
      'hvac.f.wallArea': 'مساحة الجدران',
      'hvac.f.roofU': 'معامل السقف (U)',
      'hvac.f.roofArea': 'مساحة السقف',
      'hvac.f.roofDeltaT': 'حرارة السقف فوق الخارجية',
      'hvac.f.glazeU': 'معامل الزجاج (U)',
      'hvac.f.glazeArea': 'مساحة الزجاج',
      'hvac.f.solarGain': 'الكسب الشمسي عبر الزجاج',
      'hvac.f.oaFlow': 'تدفق الهواء الخارجي (V_oa)',
      'hvac.f.people': 'عدد الأشخاص',
      'hvac.f.peopleSensible': 'حرارة محسوسة للشخص',
      'hvac.f.peopleLatent': 'حرارة كامنة للشخص',
      'hvac.f.lightWm2': 'الإضاءة',
      'hvac.f.floorArea': 'مساحة الأرضية',
      'hvac.f.equipmentKw': 'أحمال المعدات (محسوسة)',
      'hvac.f.sf': 'معامل الأمان (SF)',
      'hvac.f.dTs': 'فرق حرارة الإمداد عن الغرفة (ΔT_s)',
      'hvac.f.roomHeight': 'ارتفاع الغرفة (H)',
      'hvac.f.cleanVolume': 'حجم الغرفة النظيفة (V_room)',
      'hvac.f.supplyFlow': 'تدفق هواء الإمداد (V_sup)',
      'hvac.h.roofDeltaT': 'تبسيط sol-air: إدخال المستخدم، مثال 10 K.',
      'hvac.h.solar': 'إدخال خارجي من حساب CLTD/SHGC. لا يُحسب هنا.',
      'hvac.r.Qroom': 'حمل الغرفة المحسوس (Q_room_s، لتحديد الهواء)',
      'hvac.r.Qcoil': 'حمل ملف المعالجة المحسوس (Q_coil_s)',
      'hvac.step.room': 'حمل الغرفة المحسوس',
      'hvac.step.coil': 'حمل ملف المعالجة المحسوس',
      'hvac.step.vol': 'حجم الغرفة',
      'hvac.warn.roofSolAir': 'فرق حرارة السقف إدخال خارجي (sol-air) وليس قيمة محسوبة هنا.',
      'hvac.h.oaFlow': 'من حسابات التهوية الخاصة بالمشروع.',
      'hvac.h.people': 'تقدير لنشاط جلوس مكتبي. تحقق من نشاطك.',
      'hvac.h.sf': 'هامش هندسي، قابل للتعديل.',
      'hvac.h.dTs': 'افتراض: 10 K. غيّرها حسب تصميم الإمداد.',
      'hvac.h.roomHeight': 'V_room = مساحة الأرضية × H. إذا كانت 0 لا يُحسب ACH. مثال B: 3.0 م.',
      'hvac.r.env': 'الحمل المحسوس من الغلاف (جدران، سقف، زجاج)',
      'hvac.r.solar': 'الكسب الشمسي (إدخال)',
      'hvac.r.oaS': 'هواء خارجي محسوس',
      'hvac.r.oaL': 'هواء خارجي كامن',
      'hvac.r.intS': 'أحمال داخلية محسوسة',
      'hvac.r.intL': 'أحمال داخلية كامنة',
      'hvac.r.Qs': 'الحمل المحسوس الكلي (Q_s)',
      'hvac.r.Ql': 'الحمل الكامن الكلي (Q_l)',
      'hvac.r.Qt': 'الحمل الكلي قبل معامل الأمان',
      'hvac.r.Qtotal': 'الحمل الكلي للتصميم (بعد SF)',
      'hvac.r.shr': 'نسبة الحرارة المحسوسة (SHR)',
      'hvac.r.Vsup': 'هواء الإمداد (V_sup)',
      'hvac.r.ach': 'تغيّر الهواء بالساعة (ACH)',
      'hvac.r.achNote': 'أدخل حجم الغرفة لحساب ACH',
      'hvac.r.cach': 'تغيّر الهواء بالساعة (ACH)',
      'hvac.r.trec': 'زمن الاسترجاع t_rec',
      'hvac.r.trecMin': 'زمن الاسترجاع بالدقائق',
      'hvac.basis': 'النموذج: مزج مثالي (well-mixed)، ولا يغني عن طرق الاختبار في ISO 14644-3.',
      'hvac.disclaimer': 'حسابات إرشادية للتصميم الأولي. راجعها مهندس مختص قبل الشراء أو التركيب.',
      'hvac.step.env': 'حمل الغلاف المحسوس',
      'hvac.step.oa': 'حمل الهواء الخارجي الكلي',
      'hvac.step.oas': 'الهواء الخارجي المحسوس',
      'hvac.step.oal': 'الهواء الخارجي الكامن',
      'hvac.step.ints': 'الأحمال الداخلية المحسوسة',
      'hvac.step.intl': 'الأحمال الداخلية الكامنة',
      'hvac.step.solar': 'الكسب الشمسي',
      'hvac.step.qs': 'الحمل المحسوس الكلي',
      'hvac.step.ql': 'الحمل الكامن الكلي',
      'hvac.step.qt': 'الحمل الكلي',
      'hvac.step.shr': 'نسبة الحرارة المحسوسة',
      'hvac.step.qtd': 'الحمل الكلي للتصميم',
      'hvac.step.vsup': 'هواء الإمداد',
      'hvac.step.ach': 'تغيّر الهواء (ACH)',
      'hvac.step.cach': 'تغيّر الهواء (ACH)',
      'hvac.step.trec': 'زمن الاسترجاع',
      'hvac.step.trecmin': 'زمن الاسترجاع بالدقائق',
      'hvac.err.missing': '{field}: الحقل مطلوب',
      'hvac.err.number': '{field}: أدخل رقماً صحيحاً',
      'hvac.err.gt': '{field}: يجب أن تكون أكبر من {min}',
      'hvac.err.min': '{field}: يجب ألا تقل عن {min}',
      'hvac.err.max': '{field}: يجب ألا تزيد عن {max}',
      'hvac.warn.shrUndefined': 'نسبة SHR غير معرّفة لأن الحمل الكلي غير موجب. راجع المدخلات.',
      'hvac.warn.shr': 'SHR = {shr} خارج النطاق 0.5 إلى 0.95: تحقق من مصادر الحرارة الكامنة.',
      'hvac.warn.oaExceeds': 'هواء الخارج {oa} m³/s أكبر من هواء الإمداد {sup} m³/s.',
      'hvac.warn.solar': 'الكسب الشمسي يجب أن يأتي من حساب CLTD/SHGC، ولا يُحسب هنا.',
      'hvac.warn.noSensible': 'الحمل المحسوس غير موجب، لذلك حجم هواء الإمداد غير ذي معنى.'
    },
    en: {
      'hvac.title': 'HVAC loads',
      'hvac.intro': 'HVAC block load (sensible and latent), supply air volume, and cleanroom air changes and recovery time.',
      'hvac.tab.block': 'Block load',
      'hvac.tab.clean': 'Cleanroom ACH',
      'hvac.inputs': 'Inputs',
      'hvac.calc': 'Calculate',
      'hvac.res': 'Results',
      'hvac.steps': 'Calculation steps',
      'hvac.checkFields': 'Check the fields marked in red',
      'hvac.g.conditions': 'Design conditions',
      'hvac.g.envelope': 'Envelope (sensible)',
      'hvac.g.vent': 'Outdoor air',
      'hvac.g.internal': 'Internal gains',
      'hvac.g.design': 'Design and air',
      'hvac.g.clean': 'Cleanroom',
      'hvac.f.tOut': 'Outdoor dry bulb (T_o)',
      'hvac.f.rhOut': 'Outdoor RH (RH_o)',
      'hvac.f.tIn': 'Indoor dry bulb (T_i)',
      'hvac.f.rhIn': 'Indoor RH (RH_i)',
      'hvac.f.wallU': 'Wall U',
      'hvac.f.wallArea': 'Wall area',
      'hvac.f.roofU': 'Roof U',
      'hvac.f.roofArea': 'Roof area',
      'hvac.f.roofDeltaT': 'Roof exterior temperature above T_o',
      'hvac.f.glazeU': 'Glazing U',
      'hvac.f.glazeArea': 'Glazing area',
      'hvac.f.solarGain': 'Solar gain through glazing',
      'hvac.f.oaFlow': 'Outdoor air flow (V_oa)',
      'hvac.f.people': 'Number of people',
      'hvac.f.peopleSensible': 'Sensible heat per person',
      'hvac.f.peopleLatent': 'Latent heat per person',
      'hvac.f.lightWm2': 'Lighting',
      'hvac.f.floorArea': 'Floor area',
      'hvac.f.equipmentKw': 'Equipment load (sensible)',
      'hvac.f.sf': 'Safety factor (SF)',
      'hvac.f.dTs': 'Supply-to-room temperature difference (ΔT_s)',
      'hvac.f.roomHeight': 'Room height (H)',
      'hvac.f.cleanVolume': 'Cleanroom volume (V_room)',
      'hvac.f.supplyFlow': 'Supply air flow (V_sup)',
      'hvac.h.roofDeltaT': 'Sol-air simplification, user input. Example 10 K.',
      'hvac.h.solar': 'External input from a CLTD/SHGC calculation. Not calculated here.',
      'hvac.r.Qroom': 'Room sensible load (Q_room_s, sizes the air)',
      'hvac.r.Qcoil': 'Coil sensible load (Q_coil_s)',
      'hvac.step.room': 'Room sensible load',
      'hvac.step.coil': 'Coil sensible load',
      'hvac.step.vol': 'Room volume',
      'hvac.warn.roofSolAir': 'Roof excess temperature is a user input (sol-air), not a calculated value here.',
      'hvac.h.oaFlow': 'From the project ventilation design.',
      'hvac.h.people': 'Estimate for seated office activity. Verify for your activity.',
      'hvac.h.sf': 'Engineering margin, editable.',
      'hvac.h.dTs': 'Assumption: 10 K default. Change it for your supply design.',
      'hvac.h.roomHeight': 'V_room = floor area × H. If 0, ACH is not calculated. Example B: 3.0 m.',
      'hvac.r.env': 'Envelope sensible (walls, roof, glazing)',
      'hvac.r.solar': 'Solar gain (input)',
      'hvac.r.oaS': 'Outdoor air sensible',
      'hvac.r.oaL': 'Outdoor air latent',
      'hvac.r.intS': 'Internal sensible',
      'hvac.r.intL': 'Internal latent',
      'hvac.r.Qs': 'Sensible total (Q_s)',
      'hvac.r.Ql': 'Latent total (Q_l)',
      'hvac.r.Qt': 'Total before safety factor',
      'hvac.r.Qtotal': 'Design total load (after SF)',
      'hvac.r.shr': 'Sensible heat ratio (SHR)',
      'hvac.r.Vsup': 'Supply air volume (V_sup)',
      'hvac.r.ach': 'Air changes per hour (ACH)',
      'hvac.r.achNote': 'Enter the room volume to calculate ACH',
      'hvac.r.cach': 'Air changes per hour (ACH)',
      'hvac.r.trec': 'Recovery time t_rec',
      'hvac.r.trecMin': 'Recovery time in minutes',
      'hvac.basis': 'Model: ideal well-mixed. Not a substitute for ISO 14644-3 test methods.',
      'hvac.disclaimer': 'Preliminary design estimates. A qualified engineer must review them before purchase or installation.',
      'hvac.step.env': 'Envelope sensible load',
      'hvac.step.oa': 'Outdoor air total load',
      'hvac.step.oas': 'Outdoor air sensible',
      'hvac.step.oal': 'Outdoor air latent',
      'hvac.step.ints': 'Internal sensible',
      'hvac.step.intl': 'Internal latent',
      'hvac.step.solar': 'Solar gain',
      'hvac.step.qs': 'Sensible total',
      'hvac.step.ql': 'Latent total',
      'hvac.step.qt': 'Total load',
      'hvac.step.shr': 'Sensible heat ratio',
      'hvac.step.qtd': 'Design total load',
      'hvac.step.vsup': 'Supply air',
      'hvac.step.ach': 'Air changes (ACH)',
      'hvac.step.cach': 'Air changes (ACH)',
      'hvac.step.trec': 'Recovery time',
      'hvac.step.trecmin': 'Recovery time in minutes',
      'hvac.err.missing': '{field}: required',
      'hvac.err.number': '{field}: enter a valid number',
      'hvac.err.gt': '{field}: must be greater than {min}',
      'hvac.err.min': '{field}: must be at least {min}',
      'hvac.err.max': '{field}: must not exceed {max}',
      'hvac.warn.shrUndefined': 'SHR is undefined because the total load is not positive. Check the inputs.',
      'hvac.warn.shr': 'Unusual SHR {shr}: outside 0.5 to 0.95. Check latent sources.',
      'hvac.warn.oaExceeds': 'Outdoor air {oa} m³/s exceeds supply air {sup} m³/s.',
      'hvac.warn.solar': 'Solar gain must come from a CLTD/SHGC calculation. It is not calculated here.',
      'hvac.warn.noSensible': 'Sensible load is not positive, so supply air sizing is not meaningful.'
    }
  };
  UA.addStrings('ar', S.ar);
  UA.addStrings('en', S.en);

  function exName(x) { return typeof x.name === 'object' ? x.name[UA.lang] : x.name; }

  // Translate an engine message. On the cleanroom tab the engine field roomVolume is labelled cleanVolume.
  function msg(item, tabId) {
    var vars = {};
    Object.keys(item.vars || {}).forEach(function (k) { vars[k] = item.vars[k]; });
    if (vars.field) {
      var fk = vars.field;
      if (tabId === 'clean' && fk === 'roomVolume') fk = 'cleanVolume';
      vars.field = UA.t('hvac.f.' + fk);
    }
    return UA.t(item.key, vars);
  }

  function fmtNum(x, d) { return (typeof x === 'number' && isFinite(x)) ? UA.fmt(x, d) : '—'; }

  UA.registerModule({
    id: 'hvac',
    order: 40,
    titleKey: 'hvac.title',
    mount: function (el) {
      var st = UA.storage.get(FORM_KEY, null);
      if (!st || typeof st !== 'object') {
        // seed both tabs from their worked examples
        st = {};
        UA.getExamples('hvac').forEach(function (x) { Object.assign(st, x.data); });
      }
      var tab = 'block';
      var checks = {};
      var out = UA.h('div', { 'aria-live': 'polite' });
      var body = UA.h('div');
      var tabBar = UA.h('div', { class: 'tabs', role: 'tablist' });

      function save() { UA.storage.set(FORM_KEY, st); live(); }
      // v1.6 live drawing: both engine calls (block load and cleanroom), the same as Calculate, on every change
      var viz = null, liveTimer = 0;
      function live() {
        clearTimeout(liveTimer);
        liveTimer = setTimeout(function () {
          if (!viz) return;
          var input = {};
          BLOCK_FIELDS.forEach(function (f) { input[f.k] = UA.num(st[f.k]); });
          var cInput = { roomVolume: UA.num(st.cleanVolume), supplyFlow: UA.num(st.supplyFlow) };
          var res = null, cRes = null;
          try { res = UA.calc.loads.hvac(input); } catch (err) { res = null; }
          try { cRes = UA.calc.loads.cleanroom(cInput); } catch (err) { cRes = null; }
          viz.update(input, res && res.ok ? res : null, cInput, cRes && cRes.ok ? cRes : null);
        }, 80);
      }

      function numField(f) {
        var errEl = UA.h('span', { class: 'field-error', id: 'hv-err-' + f.k, role: 'alert' });
        var label;
        function check(raw) {
          var bad = !isFinite(UA.num(raw));
          errEl.textContent = bad ? UA.t('hvac.err.number', { field: UA.t('hvac.f.' + f.k) }) : '';
          if (label) label.classList.toggle('is-invalid', bad);
          return bad;
        }
        checks[f.k] = check;
        label = UA.field({
          id: 'hv-' + f.k,
          label: UA.t('hvac.f.' + f.k),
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

      // Read fields of a tab into a plain object of numbers. Returns {vals, bad}.
      function collect(fields) {
        var vals = {};
        var bad = [];
        fields.forEach(function (f) {
          if (checks[f.k] && checks[f.k](st[f.k])) bad.push(f.k);
          vals[f.k] = UA.num(st[f.k]);
        });
        return { vals: vals, bad: bad };
      }

      function calcBlock() {
        out.innerHTML = '';
        var c = collect(BLOCK_FIELDS);
        if (c.bad.length) { out.appendChild(UA.warnings([UA.t('hvac.checkFields')], 'error')); return; }
        var res = UA.calc.loads.hvac(c.vals);
        if (!res.ok) { out.appendChild(UA.warnings(res.errors.map(function (e) { return msg(e, 'block'); }), 'error')); return; }
        renderBlock(res);
        var prev = UA.storage.get('last.hvac', null);
        var values = Object.assign({}, prev && prev.values, { Qtotal: res.Qtotal, Vsup: res.Vsup, Qs: res.Qs, Ql: res.Ql, ACH: res.ach });
        var units = Object.assign({}, prev && prev.units, { Qtotal: 'kW', Vsup: 'm3/s', Qs: 'kW', Ql: 'kW' });
        if (typeof res.ach === 'number') { values.ACH = res.ach; units.ACH = '1/h'; }
        UA.storage.set('last.hvac', { label: UA.t('hvac.title'), values: values, units: units, when: new Date().toISOString() });
      }

      function calcClean() {
        out.innerHTML = '';
        var c = collect(CLEAN_FIELDS);
        if (c.bad.length) { out.appendChild(UA.warnings([UA.t('hvac.checkFields')], 'error')); return; }
        var res = UA.calc.loads.cleanroom({ roomVolume: c.vals.cleanVolume, supplyFlow: c.vals.supplyFlow });
        if (!res.ok) { out.appendChild(UA.warnings(res.errors.map(function (e) { return msg(e, 'clean'); }), 'error')); return; }
        renderClean(res);
        var prev = UA.storage.get('last.hvac', null);
        // cleanroom keys are separate from the block-load keys (Vsup, ACH) in last.hvac
        var values = Object.assign({}, prev && prev.values, { ACHcleanroom: res.ach, TrecMin: res.trecMin });
        var units = Object.assign({}, prev && prev.units, { ACHcleanroom: '1/h', TrecMin: 'min' });
        UA.storage.set('last.hvac', { label: UA.t('hvac.title'), values: values, units: units, when: new Date().toISOString() });
      }

      function renderBlock(res) {
        out.appendChild(UA.warnings([UA.t('hvac.disclaimer')], 'info'));
        var steps = res.steps.map(function (s) { return Object.assign({}, s, { label: UA.t(s.label) }); });
        var rows = [
          { label: UA.t('hvac.r.env'), value: res.qEnv, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.solar'), value: res.qSolar, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.oaS'), value: res.qOaS, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.intS'), value: res.qPeS + res.qLight + res.qEq, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.Qs'), value: res.Qs, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.Qroom'), value: res.Qroom, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.Qcoil'), value: res.Qcoil_s, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.oaL'), value: res.qOaL, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.intL'), value: res.qPeL, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.Ql'), value: res.Ql, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.Qt'), value: res.Qt, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.Qtotal'), value: res.Qtotal, unit: 'kW', digits: 2 },
          { label: UA.t('hvac.r.shr'), value: res.shr, digits: 3 },
          { label: UA.t('hvac.r.Vsup'), value: res.Vsup, unit: 'm³/s', digits: 3 },
          { label: UA.t('hvac.r.ach'), value: res.ach, unit: '1/h', digits: 1,
            note: res.ach === null ? UA.t('hvac.r.achNote') : '' }
        ];
        out.appendChild(UA.card(UA.t('hvac.res'),
          UA.warnings(res.warnings.map(function (w) { return msg(w, 'block'); }), 'warn'),
          UA.resultTable(rows)));
        out.appendChild(UA.card(UA.t('hvac.steps'), UA.stepsBlock(steps)));
      }

      function renderClean(res) {
        var steps = res.steps.map(function (s) { return Object.assign({}, s, { label: UA.t(s.label) }); });
        out.appendChild(UA.card(UA.t('hvac.res'),
          UA.warnings([UA.t('hvac.basis')], 'info'),
          UA.resultTable([
            { label: UA.t('hvac.r.cach'), value: res.ach, unit: '1/h', digits: 1 },
            { label: UA.t('hvac.r.trec'), value: res.trecH, unit: 'h', digits: 4 },
            { label: UA.t('hvac.r.trecMin'), value: res.trecMin, unit: 'min', digits: 2 }
          ])));
        out.appendChild(UA.card(UA.t('hvac.steps'), UA.stepsBlock(steps)));
      }

      function fieldGroups(groups) {
        return groups.map(function (grp) {
          return UA.h('fieldset', { class: 'calc-fieldset' },
            UA.h('legend', null, UA.t('hvac.g.' + grp.g)),
            UA.h('div', { class: 'grid-3' }, grp.f.map(numField)));
        });
      }

      function exampleBar(list) {
        if (!list.length) return null;
        var sel = UA.select({
          id: 'hv-example', label: UA.t('examples.load'), value: list[0].id,
          options: list.map(function (x) { return { value: x.id, label: exName(x) }; })
        });
        return UA.card(null, UA.h('div', { class: 'row' }, sel,
          UA.button(UA.t('examples.apply'), function () {
            var id = sel.querySelector('select').value;
            var ex = list.filter(function (x) { return x.id === id; })[0];
            if (!ex) return;
            Object.keys(ex.data).forEach(function (k) { st[k] = ex.data[k]; });
            save();
            UA.toast(UA.t('examples.loaded'));
            drawBody();
            live();
          })));
      }

      function drawTabs() {
        tabBar.innerHTML = '';
        [['block', 'hvac.tab.block'], ['clean', 'hvac.tab.clean']].forEach(function (t) {
          tabBar.appendChild(UA.h('button', {
            type: 'button', class: 'tab', role: 'tab',
            'aria-selected': tab === t[0] ? 'true' : 'false',
            onclick: function () { tab = t[0]; drawTabs(); drawBody(); if (viz) viz.showMode(tab); }
          }, UA.t(t[1])));
        });
      }

      function drawBody() {
        body.innerHTML = '';
        checks = {};
        out = UA.h('div', { 'aria-live': 'polite' });
        var list = UA.getExamples('hvac').filter(function (x) { return x.tab === tab; });
        var bar = exampleBar(list);
        var groups = tab === 'block' ? BLOCK_GROUPS : CLEAN_GROUPS;
        var run = tab === 'block' ? calcBlock : calcClean;
        if (bar) body.appendChild(bar);
        body.appendChild(UA.card(UA.t('hvac.inputs'),
          fieldGroups(groups),
          UA.h('div', { class: 'row calc-actions' }, UA.button(UA.t('hvac.calc'), run, 'primary'))));
        body.appendChild(out);
      }

      el.appendChild(UA.h('div', { class: 'page-head' },
        UA.h('h1', null, UA.t('hvac.title')),
        UA.h('p', null, UA.t('hvac.intro'))));
      el.appendChild(tabBar);
      // v1.6: the drawings beside the form (above it on a phone); they follow the inputs live
      viz = UA.viz.hvac.create(UA.t);
      el.appendChild(UA.viz.layout(body, viz.node));
      drawTabs();
      drawBody();
      live();
    }
  });
})();
