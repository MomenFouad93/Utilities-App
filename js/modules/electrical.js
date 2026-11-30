/* Electrical loads and transformer module. Owner: calc-power.
 * Uses UA.calc.electrical (SPEC section 4). Form state is kept at module level so a language
 * switch keeps the inputs. Row handlers key on a row uid, so removing or editing rows is safe.
 */
(function () {
  'use strict';
  var UA = window.UA;
  function T(key, vars) { return UA.t(key, vars); }

  UA.addStrings('ar', {
    'electrical.title': 'الأحمال الكهربائية والمحول',
    'electrical.nav': 'الكهرباء',
    'electrical.intro': 'جدول الأحمال، حجم المحول، تيار الحمل، هبوط الجهد، وتصحيح معامل القدرة. كل نتيجة لها خطوات حساب.',
    'electrical.disclaimer': 'قيم تصميم أولية. راجع المحول والكابل ومعايير التركيب المعتمدة في موقعك قبل الشراء أو التركيب.',
    'electrical.example': 'تحميل مثال',
    'electrical.exPick': 'اختر مثالاً',
    'electrical.schedule': 'جدول الأحمال',
    'electrical.col.name': 'الحمل',
    'electrical.col.kw': 'kW_out (kW)',
    'electrical.col.eta': 'η (–)',
    'electrical.col.pf': 'PF (–)',
    'electrical.col.df': 'DF (–)',
    'electrical.col.qty': 'qty (عدد)',
    'electrical.remove': 'حذف',
    'electrical.addRow': 'إضافة حمل',
    'electrical.import': 'استيراد أحمال غرفة التبريد والتبريد',
    'electrical.import.none': 'لا توجد نتائج محفوظة من غرفة التبريد أو قسم التبريد. احسبهم أولاً.',
    'electrical.import.done': 'أُضيف {n} حمل. معاملات القدرة والكفاءة تقديرية: راجعها من بيانات المعدات.',
    'electrical.import.same': 'الأحمال المستوردة موجودة بالفعل في الجدول.',
    'electrical.imp.comp': 'ضاغط التبريد{m}',
    'electrical.imp.fans': 'مراوح المبخر (غرفة التبريد)',
    'electrical.imp.lights': 'إنارة غرفة التبريد',
    'electrical.imp.defrost': 'سخانات إزالة الثلج',
    'electrical.col.i': 'I عند الحمل الكامل',
    'electrical.h.i': 'تيار كل بند عند الحمل الكامل (كل الكمية، بدون معامل الطلب)، ثلاثي الأوجه: I = P_in / (√3 · V · PF).',
    'electrical.noRows': 'لا توجد أحمال. أضف حملاً أو حمّل مثالاً.',
    'electrical.basisNote': 'الصف الجديد يبدأ بقيم تقديرية: η = 0.90 و PF = 0.85 و DF = 1.0 و qty = 1. استبدلها بقيم اللوحة الاسمية.',
    'electrical.params': 'بيانات الموقع والكابل',
    'electrical.p.V_LL': 'V_LL: جهد الخط',
    'electrical.p.LF': 'LF: نسبة التحميل المستهدفة',
    'electrical.p.R': 'R: مقاومة الكابل',
    'electrical.p.X': 'X: مفاعلة الكابل',
    'electrical.p.L': 'L: طول الكابل',
    'electrical.p.PFt': 'PF الهدف للتصحيح',
    'electrical.h.LF': 'افتراض تصميم قابل للتعديل',
    'electrical.h.R': 'من بيانات المورد. لا يوجد جدول كابلات في هذا الإصدار.',
    'electrical.h.PFt': 'الافتراضي 0.95',
    'electrical.totals': 'الإجماليات',
    'electrical.transformer': 'المحول',
    'electrical.vdrop': 'هبوط الجهد',
    'electrical.pfc': 'تصحيح معامل القدرة',
    'electrical.steps': 'خطوات الحساب',
    'electrical.pass': 'مقبول',
    'electrical.fail': 'غير مقبول',
    'electrical.limit': 'فحص حد الفرع {limit} % (ليس حداً معيارياً)',
        'electrical.vdrop.loadNote': 'تيار الحمل من S_total، و φ من PF_total',
    'electrical.vdrop.corrNote': 'حالة منفصلة: التيار بعد التصحيح، و φ من PF الهدف',
    'electrical.rating.basis': 'قائمة الأحجام افتراض شائع، وليست معياراً منشوراً. المعيار المعتمد لدى المورد أو الشبكة هو المرجع.',
    'electrical.nc.title': 'غير مفحوص في هذا الإصدار (ملاحظات، وليست نتائج)',
    'electrical.nc.start': 'بدء المحرك وهبوط الجهد أثناء البدء: البدء المباشر لمحرك الضاغط 11 kW يسحب عدة أضعاف تيار الحمل الكامل',
    'electrical.nc.sc': 'تيار القصر وتنسيق الحماية',
    'electrical.nc.harm': 'التوافقيات الناتجة من محركات التردد المتغير',
    'electrical.nc.earth': 'التأريض',
    'electrical.nc.arc': 'قوس الكهرباء (Arc flash)',
    'electrical.r.ptot': 'إجمالي القدرة الفعالة (P_total)',
    'electrical.r.qtot': 'إجمالي القدرة المتفاعلة (Q_total)',
    'electrical.r.stot': 'إجمالي القدرة الظاهرية (S_total)',
    'electrical.r.pftot': 'معامل القدرة الكلي (PF_total)',
    'electrical.r.sreq': 'القدرة المطلوبة للمحول (S_req)',
    'electrical.r.rating': 'حجم المحول القياسي',
    'electrical.r.loading': 'نسبة التحميل الفعلية',
    'electrical.r.iload': 'تيار الحمل (I_load)',
    'electrical.r.irated': 'التيار المقنن للمحول (I_rated)',
    'electrical.r.dvrated': 'هبوط الجهد عند تيار الحمل (ΔV)',
    'electrical.r.dvcorr': 'هبوط الجهد بعد التصحيح إلى PF الهدف (ΔV %)',
    'electrical.r.dvpct': 'هبوط الجهد بالنسبة المئوية (ΔV %)',
    'electrical.r.dvload': 'هبوط الجهد عند تيار الحمل (ΔV %)',
    'electrical.r.qbefore': 'القدرة المتفاعلة قبل التصحيح (Q_before)',
    'electrical.r.qc': 'سعة التعويض المطلوبة (Q_c)',
    'electrical.r.qafter': 'القدرة المتفاعلة بعد التصحيح (Q_after)',
    'electrical.r.safter': 'القدرة الظاهرية بعد التصحيح (S_after)',
    'electrical.s.pin': 'قدرة الدخل للحمل {name}',
    'electrical.s.pdem': 'القدرة المطلوبة للحمل {name}',
    'electrical.s.qdem': 'القدرة المتفاعلة للحمل {name}',
    'electrical.s.ptot': 'مجموع القدرة الفعالة',
    'electrical.s.qtot': 'مجموع القدرة المتفاعلة',
    'electrical.s.stot': 'القدرة الظاهرية الكلية',
    'electrical.s.pftot': 'معامل القدرة الكلي',
    'electrical.s.sreq': 'القدرة المطلوبة للمحول',
    'electrical.s.rating': 'أصغر حجم قياسي لا يقل عن S_req',
    'electrical.s.loading': 'نسبة التحميل',
    'electrical.s.iload': 'تيار الحمل',
    'electrical.s.iafter': 'تيار الحمل بعد التصحيح',
    'electrical.s.irated': 'التيار المقنن للمحول',
    'electrical.s.cosphi': 'معامل الجيب تمام',
    'electrical.s.sinphi': 'معامل الجيب',
    'electrical.s.dv': 'هبوط الجهد',
    'electrical.s.dvpct': 'هبوط الجهد بالنسبة المئوية',
    'electrical.s.qbefore': 'القدرة المتفاعلة قبل التصحيح',
    'electrical.s.qc': 'سعة التعويض المطلوبة',
    'electrical.s.qafter': 'القدرة المتفاعلة بعد التصحيح',
    'electrical.s.safter': 'القدرة الظاهرية بعد التصحيح',
    'electrical.warn.pfLow': 'معامل القدرة الكلي {pf} أقل من {limit}. يُنصح بالتصحيح.',
    'electrical.warn.vdrop': 'هبوط الجهد أعلى من فحص حد الفرع {limit} %. تحقق من حد التركيب المعتمد لديك.',
    'electrical.warn.pfOk': 'معامل القدرة الحالي يساوي الهدف أو يتجاوزه، لا حاجة للتعويض.',
    'electrical.err.noItems': 'أضف حملاً واحداً على الأقل.',
    'electrical.err.kw': 'الصف {row}: kW_out يجب أن يكون رقماً صفراً أو أكبر.',
    'electrical.err.eta': 'الصف {row}: η يجب أن يكون أكبر من 0 وأقل من أو يساوي 1.',
    'electrical.err.pf': 'الصف {row}: PF يجب أن يكون أكبر من 0 وأقل من أو يساوي 1.',
    'electrical.err.df': 'الصف {row}: DF يجب أن يكون رقماً صفراً أو أكبر.',
    'electrical.err.qty': 'الصف {row}: qty يجب أن يكون عدداً صحيحاً صفراً أو أكبر.',
    'electrical.err.zeroLoad': 'مجموع الأحمال صفر، لا يمكن حساب معامل القدرة.',
    'electrical.err.bad': 'القيمة {sym} غير صالحة أو خارج الحدود.',
    'electrical.err.tooLarge': 'S_req = {req} kVA أكبر من أكبر حجم قياسي ({max} kVA).'
  });
  UA.addStrings('en', {
    'electrical.title': 'Electrical loads and transformer',
    'electrical.nav': 'Electrical',
    'electrical.intro': 'Load schedule, transformer rating, current, voltage drop and power factor correction. Every result has a calculation trail.',
    'electrical.disclaimer': 'Preliminary design values. Check the transformer, cable and installation standard that applies at your site before buying or installing.',
    'electrical.example': 'Load example',
    'electrical.exPick': 'Choose an example',
    'electrical.schedule': 'Load schedule',
    'electrical.col.name': 'Load',
    'electrical.col.kw': 'kW_out (kW)',
    'electrical.col.eta': 'η (–)',
    'electrical.col.pf': 'PF (–)',
    'electrical.col.df': 'DF (–)',
    'electrical.col.qty': 'qty (count)',
    'electrical.remove': 'Remove',
    'electrical.addRow': 'Add load',
    'electrical.import': 'Import cold room and refrigeration loads',
    'electrical.import.none': 'No saved results from the cold room or refrigeration sections. Calculate them first.',
    'electrical.import.done': '{n} loads added. Their PF and efficiency are estimates: check them against the equipment data.',
    'electrical.import.same': 'The imported loads are already in the schedule.',
    'electrical.imp.comp': 'Refrigeration compressor{m}',
    'electrical.imp.fans': 'Evaporator fans (cold room)',
    'electrical.imp.lights': 'Cold room lighting',
    'electrical.imp.defrost': 'Defrost heaters',
    'electrical.col.i': 'I at full load',
    'electrical.h.i': 'Current per item at full load (whole quantity, no demand factor), three-phase: I = P_in / (√3 · V · PF).',
    'electrical.noRows': 'No loads. Add a load or load an example.',
    'electrical.basisNote': 'A new row starts with estimates: η = 0.90, PF = 0.85, DF = 1.0, qty = 1. Replace them with nameplate values.',
    'electrical.params': 'Site and cable data',
    'electrical.p.V_LL': 'V_LL: line voltage',
    'electrical.p.LF': 'LF: target loading',
    'electrical.p.R': 'R: cable resistance',
    'electrical.p.X': 'X: cable reactance',
    'electrical.p.L': 'L: cable length',
    'electrical.p.PFt': 'Target PF for correction',
    'electrical.h.LF': 'Design assumption, editable',
    'electrical.h.R': 'Take from supplier data. This version has no cable table.',
    'electrical.h.PFt': 'Default 0.95',
    'electrical.totals': 'Totals',
    'electrical.transformer': 'Transformer',
    'electrical.vdrop': 'Voltage drop',
    'electrical.pfc': 'Power factor correction',
    'electrical.steps': 'Calculation steps',
    'electrical.pass': 'Pass',
    'electrical.fail': 'Fail',
    'electrical.limit': 'Branch-limit check {limit} % (not a standard limit)',
        'electrical.vdrop.loadNote': 'Current = load current from S_total, phi from PF_total',
    'electrical.vdrop.corrNote': 'Separate case: current after correction, phi from target PF',
    'electrical.rating.basis': 'The rating list is a common assumption, not a cited standard. The procurement or utility standard in use governs.',
    'electrical.nc.title': 'Not checked in this version (notes, not results)',
    'electrical.nc.start': 'Motor starting and voltage dip: a direct-on-line start of the 11 kW compressor draws several times full-load current',
    'electrical.nc.sc': 'Short-circuit current and protection coordination',
    'electrical.nc.harm': 'Harmonics from variable-speed drives',
    'electrical.nc.earth': 'Earthing',
    'electrical.nc.arc': 'Arc flash',
    'electrical.r.ptot': 'Total active power (P_total)',
    'electrical.r.qtot': 'Total reactive power (Q_total)',
    'electrical.r.stot': 'Total apparent power (S_total)',
    'electrical.r.pftot': 'Total power factor (PF_total)',
    'electrical.r.sreq': 'Required transformer capacity (S_req)',
    'electrical.r.rating': 'Standard transformer rating',
    'electrical.r.loading': 'Actual loading',
    'electrical.r.iload': 'Load current (I_load)',
    'electrical.r.irated': 'Rated full-load current (I_rated)',
    'electrical.r.dvrated': 'Voltage drop at load current (ΔV)',
    'electrical.r.dvcorr': 'Voltage drop with PF corrected to target (ΔV %)',
    'electrical.r.dvpct': 'Voltage drop in percent (ΔV %)',
    'electrical.r.dvload': 'Voltage drop at load current (ΔV %)',
    'electrical.r.qbefore': 'Reactive power before correction (Q_before)',
    'electrical.r.qc': 'Required compensation (Q_c)',
    'electrical.r.qafter': 'Reactive power after correction (Q_after)',
    'electrical.r.safter': 'Apparent power after correction (S_after)',
    'electrical.s.pin': 'Input power, load {name}',
    'electrical.s.pdem': 'Demand power, load {name}',
    'electrical.s.qdem': 'Reactive demand, load {name}',
    'electrical.s.ptot': 'Total active power',
    'electrical.s.qtot': 'Total reactive power',
    'electrical.s.stot': 'Total apparent power',
    'electrical.s.pftot': 'Total power factor',
    'electrical.s.sreq': 'Required transformer capacity',
    'electrical.s.rating': 'Smallest standard rating not below S_req',
    'electrical.s.loading': 'Loading',
    'electrical.s.iload': 'Load current',
    'electrical.s.iafter': 'Load current after correction',
    'electrical.s.irated': 'Rated full-load current',
    'electrical.s.cosphi': 'Cosine of phi',
    'electrical.s.sinphi': 'Sine of phi',
    'electrical.s.dv': 'Voltage drop',
    'electrical.s.dvpct': 'Voltage drop in percent',
    'electrical.s.qbefore': 'Reactive power before correction',
    'electrical.s.qc': 'Required compensation',
    'electrical.s.qafter': 'Reactive power after correction',
    'electrical.s.safter': 'Apparent power after correction',
    'electrical.warn.pfLow': 'Total PF {pf} is below {limit}: consider power factor correction.',
    'electrical.warn.vdrop': 'Voltage drop is above the {limit} % branch-limit check. Check against your installation limit.',
    'electrical.warn.pfOk': 'Power factor already meets or exceeds the target. No correction needed.',
    'electrical.err.noItems': 'Add at least one load.',
    'electrical.err.kw': 'Row {row}: kW_out must be a number, 0 or more.',
    'electrical.err.eta': 'Row {row}: η must be greater than 0 and at most 1.',
    'electrical.err.pf': 'Row {row}: PF must be greater than 0 and at most 1.',
    'electrical.err.df': 'Row {row}: DF must be a number, 0 or more.',
    'electrical.err.qty': 'Row {row}: qty must be a whole number, 0 or more.',
    'electrical.err.zeroLoad': 'Total load is zero, so PF cannot be computed.',
    'electrical.err.bad': '{sym} is not valid or out of range.',
    'electrical.err.tooLarge': 'S_req = {req} kVA is above the largest standard rating ({max} kVA).'
  });

  var EL = function () { return UA.calc.electrical; };

  // Module-level state: survives language switches and re-mounts.
  var uidSeq = 1;
  var form = null;
  var FORM_KEY = 'form.electrical';
  function saveForm() {
    if (!form) return;
    UA.storage.set(FORM_KEY, {
      items: form.items.map(function (r) { return { name: r.name, kW_out: r.kW_out, eta: r.eta, PF: r.PF, DF: r.DF, qty: r.qty, src: r.src || null }; }),
      V_LL: form.V_LL, LF: form.LF, R_ohm_km: form.R_ohm_km, X_ohm_km: form.X_ohm_km, L_m: form.L_m, PF_target: form.PF_target
    });
  }

  // Rows built from the cold room and refrigeration results (last.coldroom, last.refrig).
  // Electrical input is entered as kW_out with η = 1, so P_in equals the input power. PF values are estimates.
  function linkedRows() {
    var lc = UA.storage.get('last.coldroom', null), lr = UA.storage.get('last.refrig', null);
    var cv = lc && lc.values ? lc.values : {}, rv = lr && lr.values ? lr.values : {};
    function pos(x) { return typeof x === 'number' && isFinite(x) && x > 0; }
    var rows = [];
    var pComp = pos(rv.P_kW) ? rv.P_kW : (pos(cv.Pelec) ? cv.Pelec : null);
    if (pComp) rows.push({ src: 'link:comp', name: T('electrical.imp.comp', { m: rv.model ? ' (' + rv.model + ')' : '' }), kW_out: round3(pComp), eta: 1, PF: 0.85, DF: 1, qty: 1 });
    if (pos(cv.fans_kW)) rows.push({ src: 'link:fans', name: T('electrical.imp.fans'), kW_out: round3(cv.fans_kW), eta: 1, PF: 0.8, DF: 1, qty: 1 });
    if (pos(cv.lights_kW)) rows.push({ src: 'link:lights', name: T('electrical.imp.lights'), kW_out: round3(cv.lights_kW), eta: 1, PF: 0.9, DF: 1, qty: 1 });
    if (pos(cv.defrost_kW)) rows.push({ src: 'link:defrost', name: T('electrical.imp.defrost'), kW_out: round3(cv.defrost_kW), eta: 1, PF: 1, DF: 1, qty: 1 });
    return rows;
  }
  function round3(x) { return Math.round(x * 1000) / 1000; }

  function rowFrom(src) {
    var s = src || {};
    return {
      uid: uidSeq++,
      name: s.name === undefined || s.name === null ? '' : String(s.name),
      kW_out: s.kW_out, eta: s.eta, PF: s.PF, DF: s.DF, qty: s.qty,
      src: s.src || null      // 'link:comp' etc. for imported rows: language-independent duplicate check
    };
  }
  function formFrom(data) {
    var d = data || {};
    return {
      items: (d.items || []).map(rowFrom),
      V_LL: d.V_LL, LF: d.LF, R_ohm_km: d.R_ohm_km, X_ohm_km: d.X_ohm_km, L_m: d.L_m, PF_target: d.PF_target
    };
  }
  function exampleData(id) {
    var list = UA.getExamples('electrical');
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].data;
    return null;
  }
  function blankRow() {
    // kW 0 keeps the totals valid until the user types the load.
    return rowFrom({ name: '', kW_out: 0, eta: 0.9, PF: 0.85, DF: 1, qty: 1 });
  }
  function shown(v) { return v === undefined || v === null ? '' : String(v); }

  // Engine symbols in messages are shown with their on-screen labels.
  var SYM_LABEL = { V_LL: 'electrical.p.V_LL', LF: 'electrical.p.LF', R: 'electrical.p.R', X: 'electrical.p.X', L: 'electrical.p.L', PF2: 'electrical.p.PFt' };
  function messages(list) {
    var seen = {};
    return (list || []).map(function (w) {
      var vars = Object.assign({}, w.vars || {});
      if (vars.sym && SYM_LABEL[vars.sym]) vars.sym = T(SYM_LABEL[vars.sym]);
      return T(w.key, vars);
    }).filter(function (m) {
      if (seen[m]) return false;
      seen[m] = true;
      return true;
    });
  }
  function stepsDetails(steps) {
    return UA.h('details', { class: 'elx-steps' },
      UA.h('summary', null, T('electrical.steps')),
      UA.stepsBlock((steps || []).map(function (s) {
        return { label: T(s.label, s.vars), formula: s.formula, value: s.value, unit: s.unit, digits: 3 };
      })));
  }

  UA.registerModule({
    id: 'electrical',
    titleKey: 'electrical.title',
    navKey: 'electrical.nav',
    order: 50,
    mount: function (el, ctx) {
      if (!form) {
        var saved = UA.storage.get(FORM_KEY, null);
        form = saved && Array.isArray(saved.items) ? formFrom(saved) : formFrom(exampleData('D'));
      }
      var rerender = ctx && typeof ctx.rerender === 'function' ? ctx.rerender : function () {};
      var tbody = UA.h('tbody');
      var resBox = UA.h('div', { class: 'stack', 'aria-live': 'polite' });
      var viz = null;   // v1.6 drawing; fed from the same engine results as the tables, on every input
      function toViz(items, res) {
        if (!viz) return;
        try {
          viz.update({ items: items, V_LL: UA.num(form.V_LL), LF: UA.num(form.LF), L_m: UA.num(form.L_m), PF_target: UA.num(form.PF_target) }, res);
        } catch (e) { /* the drawing never blocks the tables */ }
      }

      function calcAndShow() {
        resBox.textContent = '';
        var items = form.items.map(function (r) {
          return {
            name: r.name, kW_out: UA.num(r.kW_out), eta: UA.num(r.eta),
            PF: UA.num(r.PF), DF: UA.num(r.DF), qty: UA.num(r.qty), src: r.src || null
          };
        });
        saveForm();
        form.items.forEach(function (r) { if (r._iCell) r._iCell.textContent = '—'; });
        var ls = EL().loadSchedule(items, {});
        if (!ls.ok) { resBox.appendChild(UA.warnings(messages(ls.errors), 'error')); toViz(items, null); return; }
        var Vrow = UA.num(form.V_LL);
        ls.rows.forEach(function (row, i) {
          var r = form.items[i];
          if (!r || !r._iCell) return;
          var I = Vrow > 0 ? row.P_in / row.PF * 1000 / (Math.sqrt(3) * Vrow) : NaN;
          r._iCell.textContent = UA.fmt(I, 1) + ' A';
        });

        var V = UA.num(form.V_LL), LF = UA.num(form.LF), R = UA.num(form.R_ohm_km);
        var X = UA.num(form.X_ohm_km), L = UA.num(form.L_m), PFt = UA.num(form.PF_target);
        var tr = EL().transformer(ls.S_total, { LF: LF, V_LL: V });
        var pfc = EL().pfCorrection({ P_kW: ls.P_total, PF1: ls.PF_total, PF2: PFt, V_LL: V });
        var vdL = null, vdC = null;
        if (tr.ok) {
          // SPEC 4.3 v1.1: current = load current from S_total, phi from PF_total
          vdL = EL().voltageDrop({ I_A: tr.I_load_A, L_m: L, R_ohm_km: R, X_ohm_km: X, PF: ls.PF_total, V_LL: V });
        }
        if (pfc.ok) {
          // Separate corrected-PF case: current after correction, phi from the target PF
          vdC = EL().voltageDrop({ I_A: pfc.I_after_A, L_m: L, R_ohm_km: R, X_ohm_km: X, PF: PFt, V_LL: V });
        }

        var errs = [];
        [tr, vdL, vdC, pfc].forEach(function (x) { if (x && !x.ok) errs = errs.concat(x.errors); });
        toViz(items, { ls: ls, tr: tr, vd: vdL, pfc: pfc });
        if (errs.length) { resBox.appendChild(UA.warnings(messages(errs), 'error')); return; }

        resBox.appendChild(UA.card(T('electrical.totals'),
          UA.resultTable([
            { label: T('electrical.r.ptot'), value: ls.P_total, unit: 'kW', digits: 2 },
            { label: T('electrical.r.qtot'), value: ls.Q_total, unit: 'kvar', digits: 2 },
            { label: T('electrical.r.stot'), value: ls.S_total, unit: 'kVA', digits: 2 },
            { label: T('electrical.r.pftot'), value: ls.PF_total, unit: '', digits: 3 }
          ]),
          UA.warnings(messages(ls.warnings), 'warn'),
          stepsDetails(ls.steps)));

        resBox.appendChild(UA.card(T('electrical.transformer'),
          UA.resultTable([
            { label: T('electrical.r.sreq'), value: tr.S_req, unit: 'kVA', digits: 2 },
            { label: T('electrical.r.rating'), value: tr.rating, unit: 'kVA', digits: 0 },
            { label: T('electrical.r.loading'), value: tr.loading_pct, unit: '%', digits: 1 },
            { label: T('electrical.r.iload'), value: tr.I_load_A, unit: 'A', digits: 1 },
            { label: T('electrical.r.irated'), value: tr.I_rated_A, unit: 'A', digits: 1 }
          ]),
          UA.h('p', { class: 'note' }, T('electrical.rating.basis')),
          stepsDetails(tr.steps)));

        resBox.appendChild(UA.card(T('electrical.vdrop'),
          UA.resultTable([
            { label: T('electrical.r.dvrated'), value: vdL.dV_V, unit: 'V', digits: 2 },
            { label: T('electrical.r.dvpct'), value: vdL.dV_pct, unit: '%', digits: 2 },
            { label: T('electrical.r.dvcorr'), value: vdC.dV_pct, unit: '%', digits: 2, note: T('electrical.vdrop.corrNote') }
          ]),
          UA.h('div', { class: 'row', style: 'margin-bottom:10px' },
            UA.h('span', { class: 'badge' + (vdL.pass ? '' : ' badge-error') },
              vdL.pass ? T('electrical.pass') : T('electrical.fail')),
            UA.h('span', { class: 'note' }, T('electrical.limit', { limit: vdL.limit_pct }))),
          UA.h('p', { class: 'note' }, T('electrical.vdrop.loadNote')),
          UA.warnings(messages(vdL.warnings), 'warn'),
          UA.h('div', { class: 'elx-notes' },
            UA.h('h3', null, T('electrical.nc.title')),
            UA.h('ul', { class: 'note' }, ['nc.start', 'nc.sc', 'nc.harm', 'nc.earth', 'nc.arc'].map(function (k) {
              return UA.h('li', null, T('electrical.' + k));
            }))),
          stepsDetails(vdL.steps)));

        resBox.appendChild(UA.card(T('electrical.pfc'),
          UA.resultTable([
            { label: T('electrical.r.qbefore'), value: pfc.Q_before, unit: 'kvar', digits: 2 },
            { label: T('electrical.r.qc'), value: pfc.Q_c, unit: 'kvar', digits: 2 },
            { label: T('electrical.r.qafter'), value: pfc.Q_after, unit: 'kvar', digits: 2 },
            { label: T('electrical.r.safter'), value: pfc.S_after, unit: 'kVA', digits: 2 }
          ]),
          UA.warnings(messages(pfc.warnings), 'warn'),
          stepsDetails(pfc.steps)));

        UA.storage.set('last.electrical', {
          label: T('electrical.title'),
          values: {
            P_total: ls.P_total, Q_total: ls.Q_total, S_total: ls.S_total, PF_total: ls.PF_total,
            S_rating: tr.rating, loading_pct: tr.loading_pct, I_load_A: tr.I_load_A,
            I_rated_A: tr.I_rated_A, dV_pct: vdL.dV_pct, dV_corr_pct: vdC.dV_pct, Q_c: pfc.Q_c
          },
          units: {
            P_total: 'kW', Q_total: 'kvar', S_total: 'kVA', PF_total: '', S_rating: 'kVA',
            loading_pct: '%', I_load_A: 'A', I_rated_A: 'A', dV_pct: '%', dV_corr_pct: '%', Q_c: 'kvar'
          },
          when: new Date().toISOString()
        });
      }

      function cellInput(r, field, label, cls) {
        return UA.h('td', null, UA.h('input', {
          type: 'text', inputmode: field === 'name' ? null : 'decimal',
          class: 'input cell' + (cls ? ' ' + cls : ''),
          'aria-label': label, value: shown(r[field]),
          oninput: function (e) { r[field] = e.target.value; calcAndShow(); }
        }));
      }

      function rowEl(r, i) {
        var n = i + 1;
        return UA.h('tr', null,
          cellInput(r, 'name', T('electrical.col.name') + ' ' + n, 'cell-name'),
          cellInput(r, 'kW_out', T('electrical.col.kw') + ' ' + n),
          cellInput(r, 'eta', T('electrical.col.eta') + ' ' + n),
          cellInput(r, 'PF', T('electrical.col.pf') + ' ' + n),
          cellInput(r, 'DF', T('electrical.col.df') + ' ' + n),
          cellInput(r, 'qty', T('electrical.col.qty') + ' ' + n),
          UA.h('td', { class: 'mono' }, r._iCell = UA.h('span', null, '—')),
          UA.h('td', null, UA.button(T('electrical.remove'), function () {
            form.items = form.items.filter(function (x) { return x !== r; });
            renderRows();
            calcAndShow();
          }, 'danger')));
      }

      function renderRows() {
        tbody.textContent = '';
        if (!form.items.length) {
          tbody.appendChild(UA.h('tr', null, UA.h('td', { colspan: 8, class: 'note' }, T('electrical.noRows'))));
          return;
        }
        form.items.forEach(function (r, i) { tbody.appendChild(rowEl(r, i)); });
      }

      function paramField(key, labelKey, unit, helpKey) {
        return UA.field({
          id: 'elx-' + key, label: T(labelKey), value: form[key], unit: unit,
          help: helpKey ? T(helpKey) : undefined,
          onChange: function (n, raw) { form[key] = raw; calcAndShow(); }
        });
      }

      var exOptions = [{ value: '', label: T('electrical.exPick') }].concat(
        UA.getExamples('electrical').map(function (ex) { return { value: ex.id, label: (typeof ex.name === 'object' ? ex.name[UA.lang] : ex.name) }; }));
      var exSelect = UA.select({
        id: 'elx-example', label: T('electrical.example'), options: exOptions, value: '',
        onChange: function (v) {
          var data = exampleData(v);
          if (!data) return;
          form = formFrom(data);
          rerender();
        }
      });

      var table = UA.h('table', { class: 'data-table elx-table' },
        UA.h('thead', null, UA.h('tr', null,
          UA.h('th', null, T('electrical.col.name')),
          UA.h('th', null, T('electrical.col.kw')),
          UA.h('th', null, T('electrical.col.eta')),
          UA.h('th', null, T('electrical.col.pf')),
          UA.h('th', null, T('electrical.col.df')),
          UA.h('th', null, T('electrical.col.qty')),
          UA.h('th', { title: T('electrical.h.i') }, T('electrical.col.i')),
          UA.h('th', null, '')
        )),
        tbody);

      el.appendChild(UA.h('div', { class: 'page-head' },
        UA.h('h1', null, T('electrical.title')),
        UA.h('p', null, T('electrical.intro'))));
      el.appendChild(UA.warnings([T('electrical.disclaimer')], 'info'));
      var formCol = UA.h('div');
      formCol.appendChild(UA.card(T('electrical.schedule'),
        UA.h('div', { class: 'stack' },
          exSelect,
          UA.h('div', { class: 'table-wrap' }, table),
          UA.h('div', { class: 'row' }, UA.button(T('electrical.addRow'), function () {
            form.items.push(blankRow());
            renderRows();
            calcAndShow();
          }), UA.button(T('electrical.import'), function () {
            var add = linkedRows();
            if (!add.length) { UA.toast(T('electrical.import.none')); return; }
            // Duplicate check on the source tag, not the (translated) name.
            var have = {};
            var names = {};
            form.items.forEach(function (r) { if (r.src) have[r.src] = true; names[r.name] = true; });
            // rows saved before source tags existed are matched by name
            var fresh = add.filter(function (x) { return !have[x.src] && !names[x.name]; });
            if (!fresh.length) { UA.toast(T('electrical.import.same')); return; }
            form.items = form.items.concat(fresh.map(rowFrom));
            renderRows();
            calcAndShow();
            UA.toast(T('electrical.import.done', { n: fresh.length }));
          }, 'ghost')),
          UA.h('p', { class: 'note' }, T('electrical.h.i')),
          UA.h('p', { class: 'note' }, T('electrical.basisNote')))));
      formCol.appendChild(UA.card(T('electrical.params'),
        UA.h('div', { class: 'grid-2' },
          paramField('V_LL', 'electrical.p.V_LL', 'V'),
          paramField('LF', 'electrical.p.LF', '–', 'electrical.h.LF'),
          paramField('R_ohm_km', 'electrical.p.R', 'Ω/km', 'electrical.h.R'),
          paramField('X_ohm_km', 'electrical.p.X', 'Ω/km'),
          paramField('L_m', 'electrical.p.L', 'm'),
          paramField('PF_target', 'electrical.p.PFt', '–', 'electrical.h.PFt'))));
      formCol.appendChild(resBox);
      // v1.6: the single-line diagram beside the form (above it on a phone); it follows every edit
      if (UA.viz && UA.viz.electrical) {
        viz = UA.viz.electrical.create(T);
        el.appendChild(UA.viz.layout(formCol, viz.node));
      } else el.appendChild(formCol);

      renderRows();
      calcAndShow();
    }
  });
})();
