/* BMS simulation module. Owner: calc-power.
 * Uses UA.calc.bms (SPEC section 5). Form state is kept at module level so a language switch
 * keeps the inputs. The chart is an inline SVG built with createElementNS (no libraries).
 * Simplified model: moisture is removed or added directly (no coil model); this is not a real control sequence.
 */
(function () {
  'use strict';
  var UA = window.UA;
  function T(key, vars) { return UA.t(key, vars); }

  // Form fields: group, form key (= engine parameter name, except duration_h), unit.
  var FIELDS = [
    { g: 'thermal', key: 'V', unit: 'm³' },
    { g: 'thermal', key: 'C_th', unit: 'kJ/K' },
    { g: 'thermal', key: 'UA', unit: 'kW/K' },
    { g: 'thermal', key: 'T_out', unit: '°C' },
    { g: 'thermal', key: 'Q_gain', unit: 'kW' },
    { g: 'thermal', key: 'T_init', unit: '°C' },
    { g: 'set', key: 'T_sp_c', unit: '°C' },
    { g: 'set', key: 'T_sp_h', unit: '°C' },
    { g: 'set', key: 'band_T', unit: 'K' },
    { g: 'set', key: 't_alarm', unit: 's' },
    { g: 'ctrl', key: 'Kp_c', unit: 'kW/K' },
    { g: 'ctrl', key: 'Ki_c', unit: 'kW/(K·s)' },
    { g: 'ctrl', key: 'Q_cool_max', unit: 'kW' },
    { g: 'ctrl', key: 'Kp_h', unit: 'kW/K' },
    { g: 'ctrl', key: 'Ki_h', unit: 'kW/(K·s)' },
    { g: 'ctrl', key: 'Q_heat_max', unit: 'kW' },
    { g: 'hum', key: 'RH_init', unit: '%' },
    { g: 'hum', key: 'RH_sp', unit: '%' },
    { g: 'hum', key: 'band_RH', unit: '%' },
    { g: 'hum', key: 'RH_out', unit: '%' },
    { g: 'hum', key: 'Vdot_vent', unit: 'm³/s' },
    { g: 'hum', key: 'P', unit: 'Pa' },
    { g: 'hum', key: 'Kd', unit: 'kg/s per %' },
    { g: 'hum', key: 'mdot_dehum_max', unit: 'kg/s' },
    { g: 'hum', key: 'mdot_hum_max', unit: 'kg/s' },
    { g: 'sim', key: 'dt', unit: 's' },
    { g: 'sim', key: 'duration_h', unit: 'h' }
  ];
  var GROUPS = ['thermal', 'set', 'ctrl', 'hum', 'sim'];

  UA.addStrings('ar', {
    'bms.title': 'محاكاة BMS',
    'bms.intro': 'محاكاة غرفة بمعادلة طاقة مبسطة، وتحكم PI في الحرارة، وتحكم تناسبي في الرطوبة. استخدمها لفهم سلوك الحلقة، وليس لضبط معاملات الموقع.',
    'bms.disclaimer': 'نموذج مبسط: الرطوبة تُزال أو تُضاف مباشرة بدون نموذج لملف التبريد، ولا يوجد تأخير للحساس أو المشغّل. السعة الحرارية الافتراضية للهواء فقط، فالغرفة الحقيقية أبطأ بكثير. معاملات PI من هنا لا تنتقل للموقع كما هي.',
    'bms.hint': 'الإعدادات الافتراضية هي مثال E. قيم الرطوبة تقديرية وليست بيانات مورد.',
    'bms.example': 'تحميل مثال',
    'bms.exPick': 'اختر مثالاً',
    'bms.setup': 'الإعدادات',
    'bms.g.thermal': 'الغرفة والحرارة',
    'bms.g.set': 'نقاط الضبط والإنذار',
    'bms.g.ctrl': 'المتحكمات (PI)',
    'bms.g.hum': 'الرطوبة (تقديري)',
    'bms.g.sim': 'المحاكاة',
    'bms.run': 'تشغيل المحاكاة',
    'bms.results': 'النتائج',
    'bms.summary': 'الملخص',
    'bms.alarms': 'الإنذارات',
    'bms.badgeAlarm': 'عدد الإنذارات: {n}',
    'bms.badgeOk': 'لا توجد إنذارات',
    'bms.never': 'لم يتحقق',
    'bms.r.N': 'عدد الخطوات (N)',
    'bms.r.Tfinal': 'الحرارة النهائية (T_final)',
    'bms.r.Ttail': 'متوسط الحرارة، آخر 10 دقائق',
    'bms.r.RHfinal': 'الرطوبة النهائية (RH_final)',
    'bms.r.Qctail': 'متوسط Q_cool، آخر 10 دقائق',
    'bms.r.Qhtail': 'متوسط Q_heat، آخر 10 دقائق',
    'bms.r.Qcmax': 'أقصى Q_cool',
    'bms.r.Qhmax': 'أقصى Q_heat',
    'bms.r.sat': 'زمن التشبع عند حد التبريد',
    'bms.r.tband': 'زمن الدخول إلى نطاق إنذار الحرارة (band_T)',
    'bms.r.exc': 'أقصى تجاوز بعد دخول النطاق',
    'bms.r.Ec': 'طاقة التبريد',
    'bms.r.Eh': 'طاقة التسخين',
    'bms.r.minW': 'أدنى W',
    'bms.r.alarms': 'عدد أحداث الإنذار',
    'bms.r.alarmsT': 'إنذارات الحرارة',
    'bms.r.alarmsRH': 'إنذارات الرطوبة',
    'bms.r.alarmTime': 'زمن الإنذار الكلي',
    'bms.chart.title': 'المخطط',
    'bms.chart.label': 'مخطط الحرارة والرطوبة والقدرة عبر الزمن',
    'bms.chart.legend': 'الخط الكامل: القيمة. الخط المتقطع: نقاط الضبط. Q_cool باللون الأزرق، Q_heat باللون البرتقالي.',
    'bms.steps': 'خطوات الحساب',
    'bms.f.V': 'V: حجم الغرفة',
    'bms.f.C_th': 'C_th: السعة الحرارية (الافتراضي: الهواء فقط)',
    'bms.f.UA': 'UA: معامل الفقد عبر الغلاف',
    'bms.f.T_out': 'T_out: حرارة الخارج',
    'bms.f.Q_gain': 'Q_gain: حمل داخلي ثابت',
    'bms.f.T_init': 'T_init: الحرارة الابتدائية',
    'bms.f.T_sp_c': 'T_sp_c: نقطة ضبط التبريد',
    'bms.f.T_sp_h': 'T_sp_h: نقطة ضبط التسخين',
    'bms.f.band_T': 'band_T: نطاق إنذار الحرارة',
    'bms.f.t_alarm': 't_alarm: مدة قبل الإنذار',
    'bms.f.Kp_c': 'Kp_c: تناسبي التبريد',
    'bms.f.Ki_c': 'Ki_c: تكاملي التبريد',
    'bms.f.Q_cool_max': 'Q_cool_max: أقصى تبريد',
    'bms.f.Kp_h': 'Kp_h: تناسبي التسخين',
    'bms.f.Ki_h': 'Ki_h: تكاملي التسخين',
    'bms.f.Q_heat_max': 'Q_heat_max: أقصى تسخين',
    'bms.f.RH_init': 'RH_init: الرطوبة الابتدائية',
    'bms.f.RH_sp': 'RH_sp: نقطة ضبط الرطوبة',
    'bms.f.band_RH': 'band_RH: نطاق إنذار الرطوبة',
    'bms.f.RH_out': 'RH_out: رطوبة الخارج',
    'bms.f.Vdot_vent': 'Vdot_vent: التهوية',
    'bms.f.P': 'P: الضغط الجوي',
    'bms.f.Kd': 'Kd: كسب الرطوبة التناسبي',
    'bms.f.mdot_dehum_max': 'mdot_dehum_max: أقصى إزالة رطوبة',
    'bms.f.mdot_hum_max': 'mdot_hum_max: أقصى ترطيب',
    'bms.f.dt': 'dt: خطوة الحساب',
    'bms.f.duration_h': 'duration: مدة المحاكاة',
    'bms.err.noPsychro': 'وحدة السايكرومتري غير محمّلة.',
    'bms.err.psy': 'حسابات الرطوبة غير صالحة لهذه القيم.',
    'bms.err.dtUnstable': 'المحاكاة تباعدت: dt = {dt} s أكبر من حد الاستقرار التقريبي {limit} s (2·C_th / (Kp + UA)). قلّل dt.',
    'bms.err.pos': '{sym} يجب أن تكون أكبر من 0.',
    'bms.err.nonneg': '{sym} يجب أن تكون صفراً أو أكبر.',
    'bms.err.pct': '{sym} يجب أن تكون بين 0 و 100 %.',
    'bms.err.num': '{sym} يجب أن تكون رقماً صالحاً.',
    'bms.err.order': 'T_sp_h يجب ألا يتجاوز T_sp_c.',
    'bms.err.dtDur': 'مدة المحاكاة يجب أن تكون على الأقل خطوة واحدة dt.',
    'bms.err.steps': 'عدد الخطوات يتجاوز الحد ({max}). زد dt أو قلّل المدة.',
    'bms.warn.dt': 'dt = {dt} s ليست أصغر من حد الاستقرار التقريبي {limit} s (2·C_th / (Kp + UA)). قلّل dt.',
    'bms.r.dtLimit': 'حد dt التقريبي للاستقرار: 2·C_th / (Kp + UA)',
    'bms.warn.coil': 'حدثت إزالة رطوبة في هذه المحاكاة. النموذج يتجاهل الحمل المحسوس لملف التبريد في تلك الخطوات.',
    'bms.warn.wZero': 'وصلت الرطوبة المطلقة W إلى الصفر في بعض الخطوات، وتم تثبيتها عند 0.'
  });
  UA.addStrings('en', {
    'bms.title': 'BMS simulation',
    'bms.intro': 'Lumped room simulation with an energy balance, PI temperature control and proportional humidity control. Use it to see how the loop behaves, not to tune site gains.',
    'bms.disclaimer': 'Simplified model: moisture is removed or added directly with no coil model, and there is no sensor or actuator lag. The default thermal capacity is air only, so a real room responds much more slowly. PI gains from here do not transfer to site as they are.',
    'bms.hint': 'Default settings are Example E. Humidity values are estimates, not supplier data.',
    'bms.example': 'Load example',
    'bms.exPick': 'Choose an example',
    'bms.setup': 'Settings',
    'bms.g.thermal': 'Room and temperature',
    'bms.g.set': 'Setpoints and alarm',
    'bms.g.ctrl': 'Controllers (PI)',
    'bms.g.hum': 'Humidity (estimate)',
    'bms.g.sim': 'Simulation',
    'bms.run': 'Run simulation',
    'bms.results': 'Results',
    'bms.summary': 'Summary',
    'bms.alarms': 'Alarms',
    'bms.badgeAlarm': 'Alarm events: {n}',
    'bms.badgeOk': 'No alarms',
    'bms.never': 'Not reached',
    'bms.r.N': 'Steps (N)',
    'bms.r.Tfinal': 'Final temperature (T_final)',
    'bms.r.Ttail': 'Mean T, last 10 min',
    'bms.r.RHfinal': 'Final RH (RH_final)',
    'bms.r.Qctail': 'Mean Q_cool, last 10 min',
    'bms.r.Qhtail': 'Mean Q_heat, last 10 min',
    'bms.r.Qcmax': 'Peak Q_cool',
    'bms.r.Qhmax': 'Peak Q_heat',
    'bms.r.sat': 'Time at cooling cap',
    'bms.r.tband': 'Time to enter the temperature alarm band (band_T)',
    'bms.r.exc': 'Largest excursion after band entry',
    'bms.r.Ec': 'Cooling energy',
    'bms.r.Eh': 'Heating energy',
    'bms.r.minW': 'Lowest W',
    'bms.r.alarms': 'Alarm events',
    'bms.r.alarmsT': 'Temperature alarms',
    'bms.r.alarmsRH': 'Humidity alarms',
    'bms.r.alarmTime': 'Total time in alarm',
    'bms.chart.title': 'Chart',
    'bms.chart.label': 'Chart of temperature, humidity and power over time',
    'bms.chart.legend': 'Solid line: value. Dashed: setpoints. Q_cool in blue, Q_heat in orange.',
    'bms.steps': 'Calculation steps',
    'bms.f.V': 'V: room volume',
    'bms.f.C_th': 'C_th: thermal capacity (default: air only)',
    'bms.f.UA': 'UA: envelope heat loss coefficient',
    'bms.f.T_out': 'T_out: outdoor temperature',
    'bms.f.Q_gain': 'Q_gain: constant internal gain',
    'bms.f.T_init': 'T_init: initial temperature',
    'bms.f.T_sp_c': 'T_sp_c: cooling setpoint',
    'bms.f.T_sp_h': 'T_sp_h: heating setpoint',
    'bms.f.band_T': 'band_T: temperature alarm band',
    'bms.f.t_alarm': 't_alarm: delay before alarm',
    'bms.f.Kp_c': 'Kp_c: cooling proportional gain',
    'bms.f.Ki_c': 'Ki_c: cooling integral gain',
    'bms.f.Q_cool_max': 'Q_cool_max: cooling cap',
    'bms.f.Kp_h': 'Kp_h: heating proportional gain',
    'bms.f.Ki_h': 'Ki_h: heating integral gain',
    'bms.f.Q_heat_max': 'Q_heat_max: heating cap',
    'bms.f.RH_init': 'RH_init: initial RH',
    'bms.f.RH_sp': 'RH_sp: humidity setpoint',
    'bms.f.band_RH': 'band_RH: humidity alarm band',
    'bms.f.RH_out': 'RH_out: outdoor RH',
    'bms.f.Vdot_vent': 'Vdot_vent: ventilation flow',
    'bms.f.P': 'P: air pressure',
    'bms.f.Kd': 'Kd: humidity proportional gain',
    'bms.f.mdot_dehum_max': 'mdot_dehum_max: dehumidification cap',
    'bms.f.mdot_hum_max': 'mdot_hum_max: humidification cap',
    'bms.f.dt': 'dt: time step',
    'bms.f.duration_h': 'duration: simulated time',
    'bms.err.noPsychro': 'The psychrometric module is not loaded.',
    'bms.err.psy': 'Humidity calculation is not valid for these values.',
    'bms.err.dtUnstable': 'The simulation diverged: dt = {dt} s is above the approximate stability limit {limit} s (2·C_th / (Kp + UA)). Reduce dt.',
    'bms.err.pos': '{sym} must be greater than 0.',
    'bms.err.nonneg': '{sym} must be 0 or more.',
    'bms.err.pct': '{sym} must be between 0 and 100 %.',
    'bms.err.num': '{sym} must be a valid number.',
    'bms.err.order': 'T_sp_h must not exceed T_sp_c.',
    'bms.err.dtDur': 'Duration must be at least one time step dt.',
    'bms.err.steps': 'Too many steps (limit {max}). Increase dt or shorten the duration.',
    'bms.warn.dt': 'dt = {dt} s is not below the approximate stability limit {limit} s (2·C_th / (Kp + UA)). Reduce dt.',
    'bms.r.dtLimit': 'Approximate dt stability limit: 2·C_th / (Kp + UA)',
    'bms.warn.coil': 'Dehumidification occurred. The model ignores the coil sensible load in those steps.',
    'bms.warn.wZero': 'The humidity ratio W reached zero in some steps and was held at 0.'
  });

  var BMS = function () { return UA.calc.bms; };
  var NS = 'http://www.w3.org/2000/svg';

  // Module-level state: survives language switches and re-mounts.
  var form = null;

  function exampleData(id) {
    var list = UA.getExamples('bms');
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].data;
    return null;
  }
  function copyData(d) { return JSON.parse(JSON.stringify(d)); }

  function messages(list) {
    var seen = {};
    return (list || []).map(function (w) { return T(w.key, w.vars); }).filter(function (m) {
      if (seen[m]) return false;
      seen[m] = true;
      return true;
    });
  }
  function stepsDetails(steps) {
    return UA.h('details', { class: 'elx-steps' },
      UA.h('summary', null, T('bms.steps')),
      UA.stepsBlock((steps || []).map(function (s) {
        return { label: T(s.label, s.vars), formula: s.formula, value: s.value, unit: s.unit, digits: 3 };
      })));
  }

  // SVG helper: createElementNS, because UA.h would create HTML elements.
  function sv(tag, attrs, text) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
    if (text !== undefined) n.textContent = text;
    return n;
  }

  // Three stacked panels: T with setpoints, RH with setpoint, Q_cool and Q_heat.
  function chartSvg(tr, p) {
    var VW = 640, VH = 430, X0 = 64, X1 = 624;
    var tEnd = tr.t[tr.t.length - 1] || 1;
    function xOf(t) { return X0 + t / tEnd * (X1 - X0); }
    var svg = sv('svg', { viewBox: '0 0 ' + VW + ' ' + VH, class: 'bms-svg', role: 'img', 'aria-label': T('bms.chart.label') });
    var panels = [
      { title: 'T (°C)', y: 26, h: 110, series: [{ arr: tr.T, cls: 'bms-line-t' }],
        sp: [{ v: p.T_sp_c, cls: 'bms-sp' }, { v: p.T_sp_h, cls: 'bms-sp' }] },
      { title: 'RH (%)', y: 168, h: 110, series: [{ arr: tr.RH, cls: 'bms-line-rh' }],
        sp: [{ v: p.RH_sp, cls: 'bms-sp' }] },
      { title: 'Q (kW)', y: 310, h: 110, series: [{ arr: tr.Qcool, cls: 'bms-line-qc' }, { arr: tr.Qheat, cls: 'bms-line-qh' }],
        sp: [] }
    ];
    panels.forEach(function (pn) {
      var all = [];
      pn.series.forEach(function (s) { all = all.concat(s.arr); });
      pn.sp.forEach(function (s) { all.push(s.v); });
      var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
      if (pn.title.indexOf('Q') === 0) { lo = 0; if (!(hi > 0)) hi = 1; }
      else if (!(hi - lo > 1e-9)) { lo -= 1; hi += 1; }
      else { var pad = (hi - lo) * 0.08; lo -= pad; hi += pad; }
      function yOf(v) { return pn.y + pn.h - (v - lo) / (hi - lo) * pn.h; }

      svg.appendChild(sv('text', { x: X0, y: pn.y - 8, class: 'bms-title' }, pn.title));
      svg.appendChild(sv('rect', { x: X0, y: pn.y, width: X1 - X0, height: pn.h, class: 'bms-frame' }));
      svg.appendChild(sv('text', { x: X0 - 6, y: pn.y + 10, 'text-anchor': 'end', class: 'bms-tick' }, UA.fmt(hi, 1)));
      svg.appendChild(sv('text', { x: X0 - 6, y: pn.y + pn.h, 'text-anchor': 'end', class: 'bms-tick' }, UA.fmt(lo, 1)));
      pn.sp.forEach(function (s) {
        var y = yOf(s.v).toFixed(1);
        svg.appendChild(sv('line', { x1: X0, x2: X1, y1: y, y2: y, class: s.cls }));
      });
      pn.series.forEach(function (s) {
        var pts = [];
        for (var i = 0; i < tr.t.length; i++) {
          pts.push(xOf(tr.t[i]).toFixed(1) + ',' + yOf(s.arr[i]).toFixed(1));
        }
        svg.appendChild(sv('polyline', { points: pts.join(' '), fill: 'none', class: s.cls }));
      });
    });
    svg.appendChild(sv('text', { x: X0, y: VH - 4, class: 'bms-tick' }, '0 h'));
    svg.appendChild(sv('text', { x: X1, y: VH - 4, 'text-anchor': 'end', class: 'bms-tick' }, UA.fmt(tEnd / 3600, 2) + ' h'));
    return svg;
  }

  UA.registerModule({
    id: 'bms',
    titleKey: 'bms.title',
    order: 60,
    mount: function (el, ctx) {
      if (!form) {
        var saved = UA.storage.get('form.bms', null);
        form = saved && typeof saved === 'object' ? saved : copyData(exampleData('E') || {});
      }
      var rerender = ctx && typeof ctx.rerender === 'function' ? ctx.rerender : function () {};
      var resBox = UA.h('div', { class: 'stack', 'aria-live': 'polite' });

      function runSim() {
        resBox.textContent = '';
        var p = {};
        FIELDS.forEach(function (f) {
          if (f.key !== 'duration_h') p[f.key] = UA.num(form[f.key]);
        });
        p.duration = UA.num(form.duration_h) * 3600;
        var sim = BMS().simulate(p);
        if (!sim.ok) { resBox.appendChild(UA.warnings(messages(sim.errors), 'error')); return; }

        var s = sim.summary;
        var alarmBadge = s.alarm_events > 0
          ? UA.h('span', { class: 'badge badge-warn' }, T('bms.badgeAlarm', { n: s.alarm_events }))
          : UA.h('span', { class: 'badge' }, T('bms.badgeOk'));
        var notReached = T('bms.never');

        resBox.appendChild(UA.card(T('bms.results'),
          UA.warnings(messages(sim.warnings), 'warn'),
          UA.h('h3', null, T('bms.summary')),
          UA.resultTable([
            { label: T('bms.r.N'), value: s.N, unit: '', digits: 0 },
            { label: T('bms.r.Tfinal'), value: s.T_final, unit: '°C', digits: 3 },
            { label: T('bms.r.Ttail'), value: s.T_tail_mean, unit: '°C', digits: 3 },
            { label: T('bms.r.RHfinal'), value: s.RH_final, unit: '%', digits: 1 },
            { label: T('bms.r.Qctail'), value: s.Qcool_tail_mean, unit: 'kW', digits: 2 },
            { label: T('bms.r.Qhtail'), value: s.Qheat_tail_mean, unit: 'kW', digits: 2 },
            { label: T('bms.r.Qcmax'), value: s.Qcool_max, unit: 'kW', digits: 2 },
            { label: T('bms.r.Qhmax'), value: s.Qheat_max, unit: 'kW', digits: 2 },
            { label: T('bms.r.sat'), value: s.satCool_s / 3600, unit: 'h', digits: 2 },
            { label: T('bms.r.tband'), value: s.t_band_s === null ? notReached : s.t_band_s / 3600,
              unit: s.t_band_s === null ? '' : 'h', digits: 2 },
            { label: T('bms.r.exc'), value: s.maxExcursion_K === null ? notReached : s.maxExcursion_K,
              unit: s.maxExcursion_K === null ? '' : 'K', digits: 2 },
            { label: T('bms.r.Ec'), value: s.energy_cool_kWh, unit: 'kWh', digits: 2 },
            { label: T('bms.r.Eh'), value: s.energy_heat_kWh, unit: 'kWh', digits: 2 },
            { label: T('bms.r.minW'), value: s.minW, unit: 'kg/kg', digits: 5 },
            { label: T('bms.r.dtLimit'), value: s.dt_limit_s, unit: 's', digits: 1 }
          ]),
          UA.h('h3', null, T('bms.alarms')),
          UA.h('div', { class: 'row', style: 'margin-bottom:10px' }, alarmBadge),
          UA.resultTable([
            { label: T('bms.r.alarms'), value: s.alarm_events, unit: '', digits: 0 },
            { label: T('bms.r.alarmsT'), value: s.alarm_events_T, unit: '', digits: 0 },
            { label: T('bms.r.alarmsRH'), value: s.alarm_events_RH, unit: '', digits: 0 },
            { label: T('bms.r.alarmTime'), value: s.alarm_time_s / 3600, unit: 'h', digits: 2 }
          ]),
          UA.h('h3', null, T('bms.chart.title')),
          UA.h('p', { class: 'note' }, T('bms.chart.legend')),
          UA.h('div', { class: 'bms-chart' }, chartSvg(sim.trace, p)),
          stepsDetails(sim.steps)));

        UA.storage.set('last.bms', {
          label: T('bms.title'),
          values: {
            T_final: s.T_final, Qcool_tail_mean: s.Qcool_tail_mean, Qheat_tail_mean: s.Qheat_tail_mean,
            Qcool_max: s.Qcool_max, energy_cool_kWh: s.energy_cool_kWh, alarm_events: s.alarm_events,
            maxExcursion_K: s.maxExcursion_K
          },
          units: {
            T_final: '°C', Qcool_tail_mean: 'kW', Qheat_tail_mean: 'kW', Qcool_max: 'kW',
            energy_cool_kWh: 'kWh', alarm_events: '', maxExcursion_K: 'K'
          },
          when: new Date().toISOString()
        });
      }

      function field(f) {
        var key = f.key;
        return UA.field({
          id: 'bms-' + key, label: T('bms.f.' + key), value: form[key], unit: f.unit,
          onChange: function (n, raw) { form[key] = raw; UA.storage.set('form.bms', form); }
        });
      }

      var exOptions = [{ value: '', label: T('bms.exPick') }].concat(
        UA.getExamples('bms').map(function (ex) { return { value: ex.id, label: (typeof ex.name === 'object' ? ex.name[UA.lang] : ex.name) }; }));
      var exSelect = UA.select({
        id: 'bms-example', label: T('bms.example'), options: exOptions, value: '',
        onChange: function (v) {
          var data = exampleData(v);
          if (!data) return;
          form = copyData(data);
          UA.storage.set('form.bms', form);
          rerender();
        }
      });

      var groupBlocks = GROUPS.map(function (g) {
        return UA.h('div', { class: 'stack' },
          UA.h('h3', null, T('bms.g.' + g)),
          UA.h('div', { class: 'grid-2' }, FIELDS.filter(function (f) { return f.g === g; }).map(field)));
      });

      el.appendChild(UA.h('div', { class: 'page-head' },
        UA.h('h1', null, T('bms.title')),
        UA.h('p', null, T('bms.intro'))));
      el.appendChild(UA.warnings([T('bms.disclaimer')], 'warn'));
      el.appendChild(UA.card(T('bms.setup'),
        UA.h('div', { class: 'stack' },
          exSelect,
          groupBlocks,
          UA.h('div', { class: 'row' }, UA.button(T('bms.run'), runSim, 'primary')),
          UA.h('p', { class: 'note' }, T('bms.hint')))));
      el.appendChild(resBox);

      runSim();
    }
  });
})();

// Step labels emitted by js/calc/bms.js (lead fix: these keys had no translations and showed raw in the UI).
(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    'bms.s.dt': 'خطوة الحساب الزمنية',
    'bms.s.n': 'عدد الخطوات',
    'bms.s.mair': 'كتلة الهواء في الغرفة',
    'bms.s.wout': 'رطوبة الهواء الخارجي المطلقة',
    'bms.s.cont': 'منطق التحكم (PI مع تجميد التكامل عند الحد)',
    'bms.s.decim': 'أخذ العينات للرسم: كل خطوة k، مع الاحتفاظ بالنقطة الأخيرة'
  });
  UA.addStrings('en', {
    'bms.s.dt': 'Time step',
    'bms.s.n': 'Number of steps',
    'bms.s.mair': 'Air mass in room',
    'bms.s.wout': 'Outdoor humidity ratio',
    'bms.s.cont': 'Control law (PI with integration frozen at a limit)',
    'bms.s.decim': 'Chart sampling: every k-th step, last point kept'
  });
})();
