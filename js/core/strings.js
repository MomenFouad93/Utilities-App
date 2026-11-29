/* Shell strings. Module strings are added by each module with UA.addStrings(lang, {...}). */
(function () {
  'use strict';
  var UA = window.UA;
  UA.addStrings('ar', {
    appName: 'تطبيق المرافق الهندسية',
    noModules: 'لا توجد أقسام مسجلة.',
    moduleError: 'خطأ في تشغيل القسم {id}:',
    disclaimer: 'الحسابات إرشادية للتصميم الأولي. راجعها مهندس مختص قبل الاعتماد عليها في الشراء أو التركيب.',
    selftestNote: 'وضع الاختبار الذاتي',
    'examples.load': 'مثال محمّل',
    'examples.apply': 'حمّل المثال',
    'examples.loaded': 'تم تحميل المثال'
  });
  UA.addStrings('en', {
    appName: 'Utilities Engineering App',
    noModules: 'No sections registered.',
    moduleError: 'Error while running section {id}:',
    disclaimer: 'Results are preliminary design estimates. A qualified engineer must review them before purchase or installation.',
    selftestNote: 'Self-test mode',
    'examples.load': 'Worked example',
    'examples.apply': 'Load example',
    'examples.loaded': 'Example loaded'
  });
})();
