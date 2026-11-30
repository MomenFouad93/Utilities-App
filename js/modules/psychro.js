/* Psychrometrics section (SPEC 1). Owner: calc-thermal.
 * Form fields: dryBulb (degC), rh (%), pressure (Pa). Engine: UA.calc.psychro.state(T, RH, P).
 * Form state lives in a closure and in UA.storage 'form.psychro'. Example data keys match the field names.
 */
(function () {
  'use strict';
  var UA = window.UA;
  var FORM_KEY = 'form.psychro';

  var FIELDS = [
    { k: 'dryBulb', unit: '°C', help: 'psychro.h.dryBulb' },
    { k: 'rh', unit: '%', help: 'psychro.h.rh' },
    { k: 'pressure', unit: 'Pa', help: 'psychro.h.pressure' }
  ];
  // engine error field names -> form field names
  var ENGINE_FIELD = { T: 'dryBulb', RH: 'rh', P: 'pressure' };

  UA.addStrings('ar', {
    'psychro.title': 'السايكرومتري',
    'psychro.intro': 'حالة الهواء الرطب من درجة الحرارة الجافة والرطوبة النسبية: الرطوبة المطلقة W، نقطة الندى، الإنثالبي والكثافة.',
    'psychro.inputs': 'المدخلات',
    'psychro.calc': 'احسب',
    'psychro.res': 'النتائج',
    'psychro.steps': 'خطوات الحساب',
    'psychro.f.dryBulb': 'درجة الحرارة الجافة (T)',
    'psychro.f.rh': 'الرطوبة النسبية (RH)',
    'psychro.f.pressure': 'الضغط الكلي (P)',
    'psychro.h.dryBulb': 'من -60 إلى 100 °C',
    'psychro.h.rh': 'من 0 إلى 100 %',
    'psychro.h.pressure': 'افتراضي 101325 Pa (الضغط الجوي القياسي)',
    'psychro.r.W': 'الرطوبة المطلقة (W)',
    'psychro.r.Wg': 'الرطوبة المطلقة بالجرام',
    'psychro.r.Tdp': 'نقطة الندى (Tdp)',
    'psychro.r.h': 'الإنثالبي (h)',
    'psychro.r.rho': 'كثافة الهواء الرطب (rho)',
    'psychro.r.pws': 'ضغط البخار المشبع (p_ws)',
    'psychro.r.basis': 'أساس نقطة الندى',
    'psychro.r.rhBasis': 'أساس الرطوبة النسبية',
    'psychro.basis.dew': 'نقطة ندى (فوق 0 °C)',
    'psychro.basis.frost': 'نقطة صقيع (تحت 0 °C)',
    'psychro.rhBasis.water': 'فوق الماء',
    'psychro.rhBasis.ice': 'فوق الجليد',
    'psychro.step.pws': 'ضغط البخار المشبع',
    'psychro.step.pw': 'ضغط بخار الماء الجزئي',
    'psychro.step.W': 'الرطوبة المطلقة',
    'psychro.step.Tdp': 'نقطة الندى',
    'psychro.step.h': 'الإنثالبي',
    'psychro.step.rho': 'كثافة الهواء الرطب',
    'psychro.err.number': '{field}: أدخل رقماً صحيحاً',
    'psychro.err.range': '{field}: يجب أن تكون بين {min} و{max}',
    'psychro.warn.noDewPoint': 'لا توجد نقطة ندى عند رطوبة صفرية، أو تقع خارج مدى البحث من -60 إلى 60 °C.',
    'psychro.warn.frost': 'تحت 0 °C تُستخدم معادلة الجليد، والقيمة هنا نقطة صقيع (frost point).'
  });
  UA.addStrings('en', {
    'psychro.title': 'Psychrometrics',
    'psychro.intro': 'Moist-air state from dry-bulb temperature and RH: humidity ratio W, dew point, enthalpy and density.',
    'psychro.inputs': 'Inputs',
    'psychro.calc': 'Calculate',
    'psychro.res': 'Results',
    'psychro.steps': 'Calculation steps',
    'psychro.f.dryBulb': 'Dry-bulb temperature (T)',
    'psychro.f.rh': 'Relative humidity (RH)',
    'psychro.f.pressure': 'Total pressure (P)',
    'psychro.h.dryBulb': 'Range -60 to 100 °C',
    'psychro.h.rh': 'Range 0 to 100 %',
    'psychro.h.pressure': 'Default 101325 Pa (standard atmosphere)',
    'psychro.r.W': 'Humidity ratio (W)',
    'psychro.r.Wg': 'Humidity ratio in grams',
    'psychro.r.Tdp': 'Dew point (Tdp)',
    'psychro.r.h': 'Enthalpy (h)',
    'psychro.r.rho': 'Moist-air density (rho)',
    'psychro.r.pws': 'Saturation pressure (p_ws)',
    'psychro.r.basis': 'Dew / frost point basis',
    'psychro.r.rhBasis': 'RH basis',
    'psychro.basis.dew': 'Dew point (above 0 °C)',
    'psychro.basis.frost': 'Frost point (below 0 °C)',
    'psychro.rhBasis.water': 'over water',
    'psychro.rhBasis.ice': 'over ice',
    'psychro.step.pws': 'Saturation pressure',
    'psychro.step.pw': 'Vapour partial pressure',
    'psychro.step.W': 'Humidity ratio',
    'psychro.step.Tdp': 'Dew point',
    'psychro.step.h': 'Enthalpy',
    'psychro.step.rho': 'Moist-air density',
    'psychro.err.number': '{field}: enter a valid number',
    'psychro.err.range': '{field}: must be between {min} and {max}',
    'psychro.warn.noDewPoint': 'No dew point exists at zero humidity, or it lies outside the -60 to 60 °C search range.',
    'psychro.warn.frost': 'Below 0 °C the ice formula is used, so the value is a frost point.'
  });

  function exName(x) { return typeof x.name === 'object' ? x.name[UA.lang] : x.name; }

  // Translate an engine message {key, vars}. Field names in vars are mapped to form labels.
  function msg(item) {
    var vars = {};
    Object.keys(item.vars || {}).forEach(function (k) { vars[k] = item.vars[k]; });
    if (vars.field) {
      var formField = ENGINE_FIELD[vars.field] || vars.field;
      vars.field = UA.t('psychro.f.' + formField);
    }
    return UA.t(item.key, vars);
  }

  UA.registerModule({
    id: 'psychro',
    order: 20,
    titleKey: 'psychro.title',
    mount: function (el) {
      var st = UA.storage.get(FORM_KEY, null);
      if (!st || typeof st !== 'object') {
        var ex = UA.getExamples('psychro');
        st = ex.length ? Object.assign({}, ex[0].data) : { dryBulb: '', rh: '', pressure: 101325 };
      }
      var checks = {};     // form field -> function(raw) returns true when invalid
      var form = UA.h('div');
      var out = UA.h('div', { 'aria-live': 'polite' });

      function save() { UA.storage.set(FORM_KEY, st); live(); }
      // v1.6 live drawing: same engine call as Calculate, on every input change (no Calculate press needed)
      var viz = null, liveTimer = 0;
      function live() {
        clearTimeout(liveTimer);
        liveTimer = setTimeout(function () {
          if (!viz) return;
          var input = { dryBulb: UA.num(st.dryBulb), rh: UA.num(st.rh), pressure: UA.num(st.pressure) };
          var res = null;
          if (isFinite(input.dryBulb) && isFinite(input.rh) && isFinite(input.pressure)) {
            try { res = UA.calc.psychro.state(input.dryBulb, input.rh, input.pressure); } catch (err) { res = null; }
          }
          viz.update(input, res && res.ok ? res : null);
        }, 80);
      }

      function fieldEl(f) {
        var errEl = UA.h('span', { class: 'field-error', id: 'psy-err-' + f.k, role: 'alert' });
        var label;
        function check(raw) {
          var n = UA.num(raw);
          var bad = !isFinite(n);
          errEl.textContent = bad ? UA.t('psychro.err.number', { field: UA.t('psychro.f.' + f.k) }) : '';
          if (label) label.classList.toggle('is-invalid', bad);
          return bad;
        }
        checks[f.k] = check;
        label = UA.field({
          id: 'psy-' + f.k,
          label: UA.t('psychro.f.' + f.k),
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

      function resultBlock(vals, res) {
        var W = res.value.W;
        var rows = [
          { label: UA.t('psychro.r.W'), value: W, unit: 'kg/kg', digits: 6 },
          { label: UA.t('psychro.r.Wg'), value: W * 1000, unit: 'g/kg', digits: 3 },
          { label: UA.t('psychro.r.Tdp'), value: res.value.Tdp, unit: '°C', digits: 2 },
          { label: UA.t('psychro.r.h'), value: res.value.h, unit: 'kJ/kg', digits: 2 },
          { label: UA.t('psychro.r.rho'), value: res.value.rho, unit: 'kg/m³', digits: 4 },
          { label: UA.t('psychro.r.pws'), value: res.value.pws, unit: 'Pa', digits: 1 },
          { label: UA.t('psychro.r.basis'), value: res.value.basis ? UA.t('psychro.basis.' + res.value.basis) : '—' },
          { label: UA.t('psychro.r.rhBasis'), value: UA.t('psychro.rhBasis.' + res.value.rhBasis) }
        ];
        var steps = res.steps.map(function (s) {
          return Object.assign({}, s, { label: UA.t(s.label) });
        });
        out.appendChild(UA.card(UA.t('psychro.res'),
          UA.warnings(res.warnings.map(msg), 'warn'),
          UA.resultTable(rows)));
        out.appendChild(UA.card(UA.t('psychro.steps'), UA.stepsBlock(steps)));
        UA.storage.set('last.psychro', {
          label: UA.t('psychro.title'),
          values: { W: W, Tdp: res.value.Tdp, h: res.value.h, rho: res.value.rho, pws: res.value.pws },
          units: { W: 'kg/kg', Tdp: 'degC', h: 'kJ/kg', rho: 'kg/m3', pws: 'Pa' },
          when: new Date().toISOString()
        });
      }

      function calc() {
        out.innerHTML = '';
        var bad = [];
        var vals = {};
        FIELDS.forEach(function (f) {
          if (checks[f.k] && checks[f.k](st[f.k])) bad.push(f.k);
          vals[f.k] = UA.num(st[f.k]);
        });
        if (bad.length) {
          out.appendChild(UA.warnings([UA.t('psychro.err.number', { field: UA.t('psychro.f.' + bad[0]) })], 'error'));
          return;
        }
        var res = UA.calc.psychro.state(vals.dryBulb, vals.rh, vals.pressure);
        if (!res.ok) {
          out.appendChild(UA.warnings(res.errors.map(msg), 'error'));
          return;
        }
        resultBlock(vals, res);
      }

      function buildForm() {
        form.innerHTML = '';
        checks = {};
        form.appendChild(UA.card(UA.t('psychro.inputs'),
          UA.h('div', { class: 'grid-3' }, FIELDS.map(fieldEl)),
          UA.h('div', { class: 'row' }, UA.button(UA.t('psychro.calc'), calc, 'primary'))));
      }

      function exampleBar() {
        var list = UA.getExamples('psychro');
        if (!list.length) return null;
        var sel = UA.select({
          id: 'psy-example', label: UA.t('examples.load'), value: list[0].id,
          options: list.map(function (x) { return { value: x.id, label: exName(x) }; })
        });
        return UA.card(null, UA.h('div', { class: 'row' }, sel,
          UA.button(UA.t('examples.apply'), function () {
            var id = sel.querySelector('select').value;
            var ex = list.filter(function (x) { return x.id === id; })[0];
            if (!ex) return;
            Object.keys(ex.data).forEach(function (k) { st[k] = ex.data[k]; });
            save();
            out.innerHTML = '';
            buildForm();
            live();
            UA.toast(UA.t('examples.loaded'));
          })));
      }

      el.appendChild(UA.h('div', { class: 'page-head' },
        UA.h('h1', null, UA.t('psychro.title')),
        UA.h('p', null, UA.t('psychro.intro'))));
      var bar = exampleBar();
      buildForm();
      // v1.6: the chart beside the form (above it on a phone); it follows the inputs live
      viz = UA.viz.psychro.create(UA.t);
      el.appendChild(UA.viz.layout(UA.h('div', null, bar, form, out), viz.node));
      live();
    }
  });
})();
