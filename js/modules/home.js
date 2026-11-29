/* Home: section index and reading notes. Owner: lead. */
(function () {
  'use strict';
  var UA = window.UA;

  UA.addStrings('ar', {
    'home.title': 'الرئيسية',
    'home.intro': 'أدوات هندسية للمرافق في مصانع الأدوية: رسم المخطط، أحمال التبريد والتكييف، الكهرباء والمحول، السايكرومتري، ومحاكاة التحكم. كل قسم فيه مثال محمّل جاهز.',
    'home.sections': 'الأقسام',
    'home.howto': 'طريقة الاستخدام',
    'home.howto1': 'كل قيمة فيزيائية لها وحدة. القيم الافتراضية المبنية على تقدير تُعلَّم كتقدير، وتظهر معها ملاحظة الأساس عند توفرها.',
    'home.howto2': 'كل نتيجة تعرض خطوات الحساب والمعادلة، فتقدر تتحقق منها يدوياً.',
    'home.howto3': 'بيانات الكتالوج والمنتج والكابلات لازم تدخلها من بيانات المورد. التطبيق لا يحمّل أرقاماً لشركة بعينها.',
    'home.selftest': 'وضع الاختبار الذاتي: أضف ?selftest=1 للرابط.',
    'home.dl': 'تحميل الكود وسجل التغييرات من GitHub',
    'home.examples.one': 'مثال واحد محمّل',
    'home.examples.many': '{n} أمثلة محمّلة'
  });
  UA.addStrings('en', {
    'home.title': 'Home',
    'home.intro': 'Engineering tools for pharma utilities: layout drawing, cold room and HVAC loads, electrical loads and transformer sizing, psychrometrics, and control simulation. Each section has a loaded worked example.',
    'home.sections': 'Sections',
    'home.howto': 'How to use it',
    'home.howto1': 'Every physical value has a unit. Defaults based on an estimate are marked as estimates, with a basis note where one applies.',
    'home.howto2': 'Every result shows the calculation steps and formulas, so you can check it by hand.',
    'home.howto3': 'Equipment, product and cable data must come from supplier data. The app does not load any manufacturer figures.',
    'home.selftest': 'Self-test mode: add ?selftest=1 to the address.',
    'home.dl': 'Source code and change history on GitHub',
    'home.examples.one': '1 worked example',
    'home.examples.many': '{n} worked examples'
  });

  var SECTIONS = [
    { id: 'cad', ar: 'الرسم والمخطط', en: 'Drawing and layout', d: { ar: 'رسم المسقط والغرف والمعدات بالمليمتر، ومساحات الخضرة، وتصدير PDF بالمقياس الصحيح.', en: 'Plan drawing in mm, equipment and landscape symbols, scale-true PDF export.' } },
    { id: 'psychro', ar: 'السايكرومتري', en: 'Psychrometrics', d: { ar: 'حالة الهواء من درجة الحرارة والرطوبة: نقطة الندى والإنثالبي والكثافة.', en: 'Air state from temperature and RH: dew point, enthalpy, density.' } },
    { id: 'coldroom', ar: 'غرفة التبريد', en: 'Cold room load', d: { ar: 'انتقال الحرارة عبر العزل، التسريب من الأبواب، حمل المنتج، والحمل الداخلي والسعة المطلوبة.', en: 'Envelope transmission, door infiltration, product load, internal loads and required capacity.' } },
    { id: 'hvac', ar: 'أحمال التكييف', en: 'HVAC loads', d: { ar: 'حمل الكتلة للتكييف، وهواء الإمداد، وحساب تغيّرات الهواء في الغرف النظيفة.', en: 'Block load, supply air volume, cleanroom air changes and recovery time.' } },
    { id: 'electrical', ar: 'الأحمال الكهربائية والمحول', en: 'Electrical loads and transformer', d: { ar: 'جدول الأحمال، حجم المحول، تيار الحمل، هبوط الجهد، وتصحيح معامل القدرة.', en: 'Load schedule, transformer rating, current, voltage drop, power factor correction.' } },
    { id: 'bms', ar: 'محاكاة BMS', en: 'BMS simulation', d: { ar: 'محاكاة غرفة بتحكم PI في الحرارة والرطوبة لاختبار الإعدادات قبل التشغيل.', en: 'Room simulation with PI control of temperature and humidity to test settings before commissioning.' } },
    { id: 'refrig', ar: 'التبريد: الضاغط والمبخر والتدقيق', en: 'Refrigeration: compressor, coils, audit', d: { ar: 'حجم مسوح الضاغط واختياره من كتالوج تستورده، المبخر والمكثف والهواء، وتدقيق التسخين والتبريد الزائد.', en: 'Swept volume and compressor selection from an imported catalog, evaporator and condenser sizing, superheat and subcooling audit.' } },
    { id: 'qualification', ar: 'الكواليفيكيشن', en: 'Qualification', d: { ar: 'قوالب بروتوكولات IQ/OQ/PQ مع قيم التصميم من الأقسام السابقة.', en: 'IQ/OQ/PQ protocol templates filled with design values from the calc sections.' } }
  ];

  UA.registerModule({
    id: 'home',
    titleKey: 'home.title',
    icon: '▦',
    order: 0,
    mount: function (el) {
      var t = UA.t;
      el.appendChild(UA.h('div', { class: 'page-head' },
        UA.h('h1', null, t('appName')),
        UA.h('p', null, t('home.intro'))));
      el.appendChild(UA.warnings([t('disclaimer')], 'info'));

      el.appendChild(UA.card(t('home.sections'),
        UA.h('ul', { class: 'stack', style: 'list-style:none;padding:0;margin:0' },
          SECTIONS.map(function (s) {
            var count = UA.getExamples(s.id).length;
            return UA.h('li', { style: 'padding:10px 0;border-bottom:1px solid var(--rule)' },
              UA.h('a', { href: '#' + s.id, style: 'font-weight:650;font-size:16px' }, UA.lang === 'ar' ? s.ar : s.en),
              UA.h('div', { class: 'note' }, UA.lang === 'ar' ? s.d.ar : s.d.en),
              count ? UA.h('span', { class: 'badge' }, t(count === 1 ? 'home.examples.one' : 'home.examples.many', { n: count })) : null);
          }))));

      el.appendChild(UA.card(t('home.howto'),
        UA.h('ol', { class: 'stack' },
          UA.h('li', null, t('home.howto1')),
          UA.h('li', null, t('home.howto2')),
          UA.h('li', null, t('home.howto3')),
          UA.h('li', null, t('home.selftest')))));

      el.appendChild(UA.h('p', { class: 'note' },
        UA.h('a', { href: 'https://github.com/MomenFouad93/Utilities-App', target: '_blank', rel: 'noopener', 'data-selftest-skip': true }, t('home.dl'))));
    }
  });
})();
