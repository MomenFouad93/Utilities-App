/* Worked examples for the electrical module. Owner: calc-power.
 * Data keys match the module form fields exactly (see js/modules/electrical.js).
 * SPEC 4.5, Example D. Values are examples for testing, not design data.
 */
(function () {
  'use strict';
  var UA = window.UA;

  UA.registerExample('electrical', {
    id: 'D',
    name: { ar: 'مثال D: جدول أحمال، محول، هبوط جهد، معامل قدرة', en: 'Example D: load schedule, transformer, voltage drop, PF' },
    data: {
      items: [
        { name: 'Cold room compressor', kW_out: 11.0, eta: 0.92, PF: 0.85, DF: 1.0, qty: 1 },
        { name: 'Cold room evaporator fans', kW_out: 0.75, eta: 0.85, PF: 0.80, DF: 1.0, qty: 2 },
        { name: 'AHU fan', kW_out: 7.5, eta: 0.92, PF: 0.85, DF: 0.8, qty: 1 },
        { name: 'Lighting', kW_out: 3.0, eta: 1.0, PF: 0.95, DF: 1.0, qty: 1 },
        { name: 'Heater (electric)', kW_out: 6.0, eta: 1.0, PF: 1.0, DF: 0.5, qty: 1 }
      ],
      V_LL: 400,
      LF: 0.8,
      R_ohm_km: 0.5,
      X_ohm_km: 0.08,
      L_m: 80,
      PF_target: 0.95
    }
  });
})();
