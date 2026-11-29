/* Worked examples: psychrometrics. Owner: calc-thermal.
 * data keys = form field names (dryBulb, rh, pressure). Reference point from SPEC 1.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.registerExample('psychro', {
    id: 'R20',
    name: { ar: 'مثال: 20 °C و50 % رطوبة نسبية', en: 'Example: 20 °C, 50 % RH' },
    data: { dryBulb: 20, rh: 50, pressure: 101325 }
  });
})();
