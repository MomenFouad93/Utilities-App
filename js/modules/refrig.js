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
  function msg(w) { return T(w.key, w.vars || {}); }

  UA.addStrings('ar', {
    'refrig.title': 'التبريد: اختيار الضاغط والمبخر والمكثف والتدقيق',
    'refrig.intro': 'خواص الفريون (q, v_s) وكتالوج الضواغط تُدخلها أنت من جداولك ومن بيانات المصنّع. التطبيق لا يحمل أي بيانات مصنّع.',
    'refrig.example': 'مثال محمّل',
    'refrig.exPick': 'اختر مثالاً',
    'refrig.sec.sel': '1. الضاغط: الحجم المسوح والاختيار من الكتالوج',
    'refrig.sec.coil': '2. المبخر والمكثف والهواء',
    'refrig.sec.audit': '3. التدقيق الميداني (التسخين والتبريد الزائد)',
    'refrig.sec.report': '4. بيانات التقرير والطباعة',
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
    'refrig.intro': 'Refrigerant properties (q, v_s) and catalog rows are entered by you from your tables and manufacturer data. The app ships no manufacturer data.',
    'refrig.example': 'Loaded example',
    'refrig.exPick': 'Pick an example',
    'refrig.sec.sel': '1. Compressor: swept volume and catalog selection',
    'refrig.sec.coil': '2. Evaporator, condenser and air',
    'refrig.sec.audit': '3. Field audit (superheat and subcooling)',
    'refrig.sec.report': '4. Report details and print',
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
      Pelec: NaN, condK: NaN, condDT: NaN, condDTair: NaN,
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

  function renderResult(r, title) {
    var box = UA.h('div', { class: 'stack' });
    if (!r.ok) {
      box.appendChild(UA.warnings(r.errors.map(msg), 'error'));
      return box;
    }
    if (r.warnings && r.warnings.length) box.appendChild(UA.warnings(r.warnings.map(msg), 'warn'));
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

  function csvOf(rows) {
    var head = ['model', 'brand', 'coverage_pct', 'Q_kW', 'P_kW', 'Vb_m3h', 'status'];
    var lines = [head.join(',')].concat(rows.map(function (r) {
      return [r.model, r.brand, (r.cover * 100).toFixed(1), r.Q_kW, r.P_kW, r.Vb_m3h, r.status]
        .map(function (c) { return '"' + String(c).split('"').join('""') + '"'; }).join(',');
    }));
    return '﻿' + lines.join('\r\n');
  }

  UA.registerModule({
    id: 'refrig',
    order: 35,
    titleKey: 'refrig.title',
    mount: function (el) {
      var st = UA.storage.get(FORM_KEY, null);
      if (!st || typeof st !== 'object') st = defaults();
      var last = { sel: null, swept: null, evap: null, cond: null, audit: null };

      function save() { UA.storage.set(FORM_KEY, st); }
      function resetLast() { last = { sel: null, swept: null, evap: null, cond: null, audit: null }; }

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
        if (!sel.ok) { selOut.appendChild(renderResult(sel)); return; }
        last.sel = sel;

        var box = UA.h('div', { class: 'stack' });
        if (sel.best) {
          box.appendChild(UA.card(T('refrig.res.best'), UA.resultTable([
            { label: sel.best.brand + ' ' + sel.best.model, value: sel.best.P_kW, unit: 'kW', digits: 2 },
            { label: T('refrig.col.cover'), value: sel.best.cover * 100, unit: '%', digits: 0 }
          ])));
        }
        box.appendChild(UA.card(T('refrig.col.model'), selectionTable(sel.rows)));
        if (sel.warnings.length) box.appendChild(UA.warnings(sel.warnings.map(msg), 'warn'));

        var sw = R.swept({ Q0: st.Q0, q: st.q, vs: st.vs, etaV: isNum(st.etaV) ? st.etaV / 100 : NaN });
        if (sw.ok) {
          last.swept = sw;
          box.appendChild(renderResult(sw, T('refrig.res.vb')));
          var tol = isNum(st.crossTol) ? st.crossTol / 100 : 0.05;
          var cr = R.crossRef(cat.rows, sw.value, tol);
          var crossRows = (cr.rows || []).map(function (r) {
            var cover = r.Q_kW / st.Q0;
            var status = cover < 1 ? 'under' : (cover <= maxCover ? 'ok' : 'over');
            return Object.assign({}, r, { cover: cover, status: status });
          });
          box.appendChild(UA.card(T('refrig.res.cross'), selectionTable(crossRows)));
        } else if (isNum(st.q) || isNum(st.vs) || isNum(st.etaV)) {
          box.appendChild(renderResult(sw));
        }
        box.appendChild(UA.warnings([T('refrig.res.rating')], 'info'));
        selOut.appendChild(box);
      }

      function runCoil(coilOut) {
        coilOut.innerHTML = '';
        var evap = R.coil({ Q: st.Q0, K: st.coilK, dT: st.coilDT, dTair: st.coilDTair, vol: isNum(st.roomVol) ? st.roomVol : null });
        last.evap = evap;
        var P = isNum(st.Pelec) ? st.Pelec : (last.sel && last.sel.best ? last.sel.best.P_kW : NaN);
        var qk = R.condenserHeat(st.Q0, P);
        var cond = qk.ok ? R.coil({ Q: qk.value, K: st.condK, dT: st.condDT, dTair: st.condDTair, vol: null }) : qk;
        last.cond = cond.ok ? { qk: qk.value, area: cond.value } : null;

        var box = UA.h('div', { class: 'stack' });
        box.appendChild(UA.card(T('refrig.res.evap'), renderResult(evap)));
        box.appendChild(UA.card(T('refrig.res.cond'), renderResult(qk.ok ? cond : qk)));
        if (!isNum(st.Pelec) && !(last.sel && last.sel.best)) {
          box.appendChild(UA.warnings([T('refrig.res.rating')], 'info'));
        }
        coilOut.appendChild(box);
      }

      function runAudit(auditOut) {
        auditOut.innerHTML = '';
        var a = R.audit({
          T0: st.T0, Tk: st.Tk, Ts: st.Ts, Tl: st.Tl,
          shMin: st.shMin, shMax: st.shMax, scMin: st.scMin, scMax: st.scMax
        });
        last.audit = a.ok ? { sh: a.superheat, sc: a.subcooling } : null;
        auditOut.appendChild(UA.card(T('refrig.res.audit'), renderResult(a)));
      }

      function reportBlock(repOut) {
        repOut.innerHTML = '';
        var lines = [];
        if (last.sel && last.sel.best) lines.push(T('refrig.res.best') + ': ' + last.sel.best.brand + ' ' + last.sel.best.model);
        if (last.swept && last.swept.ok) lines.push(T('refrig.res.vb') + ': ' + UA.fmt(last.swept.value, 2) + ' m³/h');
        if (last.evap && last.evap.ok) lines.push(T('refrig.res.evap') + ': ' + UA.fmt(last.evap.value, 2) + ' m²');
        if (last.cond) lines.push(T('refrig.res.cond') + ': ' + UA.fmt(last.cond.area, 2) + ' m², Qk ' + UA.fmt(last.cond.qk, 2) + ' kW');
        if (last.audit) lines.push(T('refrig.res.audit') + ': SH ' + UA.fmt(last.audit.sh, 1) + ' K, SC ' + UA.fmt(last.audit.sc, 1) + ' K');
        repOut.appendChild(UA.card(T('refrig.rep.sum'),
          lines.length ? UA.h('ul', { class: 'plain' }, lines.map(function (l) { return UA.h('li', null, l); }))
            : UA.h('p', { class: 'muted' }, T('refrig.rep.none'))));
        repOut.appendChild(UA.card(T('refrig.rep.date'), UA.h('p', { class: 'mono' }, new Date().toISOString().slice(0, 10))));
      }

      function build() {
        el.innerHTML = '';
        var selOut = UA.h('div', { class: 'stack', 'aria-live': 'polite' });
        var coilOut = UA.h('div', { class: 'stack', 'aria-live': 'polite' });
        var auditOut = UA.h('div', { class: 'stack', 'aria-live': 'polite' });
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
          if (!last.sel) runSelection(selOut);
          UA.download('refrig-selection.csv', csvOf(last.sel ? last.sel.rows : []), 'text/csv');
        }, 'ghost');

        el.appendChild(UA.h('p', { class: 'muted' }, T('refrig.intro')));
        el.appendChild(UA.card(T('refrig.example'), exSel));

        el.appendChild(UA.card(T('refrig.sec.sel'),
          UA.h('div', { class: 'grid-2' }, numField('Q0', 'kW'), numField('maxCover', '%')),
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

        el.appendChild(UA.card(T('refrig.sec.coil'),
          UA.h('div', { class: 'grid-2' }, numField('coilK', 'W/m²K'), numField('coilDT', 'K')),
          UA.h('div', { class: 'grid-2' }, numField('coilDTair', 'K'), numField('roomVol', 'm³')),
          UA.h('div', { class: 'grid-2' }, numField('Pelec', 'kW'), numField('condK', 'W/m²K')),
          UA.h('div', { class: 'grid-2' }, numField('condDT', 'K'), numField('condDTair', 'K')),
          UA.button(T('refrig.btn.coil'), function () { runCoil(coilOut); }, 'primary'),
          coilOut));

        el.appendChild(UA.card(T('refrig.sec.audit'),
          UA.h('div', { class: 'grid-2' }, numField('T0', '°C'), numField('Tk', '°C')),
          UA.h('div', { class: 'grid-2' }, numField('Ts', '°C'), numField('Tl', '°C')),
          UA.h('div', { class: 'grid-2' }, numField('shMin', 'K'), numField('shMax', 'K')),
          UA.h('div', { class: 'grid-2' }, numField('scMin', 'K'), numField('scMax', 'K')),
          UA.button(T('refrig.btn.audit'), function () { runAudit(auditOut); }, 'primary'),
          auditOut));

        el.appendChild(UA.card(T('refrig.sec.report'),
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
      }

      build();
    }
  });
})();
