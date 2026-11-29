/* Worked examples for the BMS module. Owner: calc-power.
 * Data keys match the module form fields exactly (see js/modules/bms.js).
 * duration_h is the form field; the module converts it to seconds for the engine.
 * SPEC 5.1 (Example E), 5.1b (Example E2) and 5.2 (Example F). V_vent = 0 in all of them (SPEC 5 v1.1). Values are examples for testing, not design data.
 */
(function () {
  'use strict';
  var UA = window.UA;

  var E_DATA = {
    V: 50, C_th: 60, UA: 0.6, T_out: 32, Q_gain: 6, T_init: 28,
    T_sp_c: 22, T_sp_h: 20, band_T: 0.5, t_alarm: 300,
    Kp_c: 3, Ki_c: 0.02, Q_cool_max: 10,
    Kp_h: 3, Ki_h: 0.02, Q_heat_max: 5,
    RH_init: 50, RH_sp: 50, band_RH: 5, RH_out: 40, Vdot_vent: 0,
    P: 101325, Kd: 0.0005, mdot_dehum_max: 0.002, mdot_hum_max: 0.002,
    dt: 1, duration_h: 3
  };

  // Example F: same as E, with Q_gain = 2 kW and Q_cool_max = 20 kW.
  // Alarm bands are band_T = 0.5 K and band_RH = 5 %, as in E. The time-to-band result uses these values.
  var F_DATA = JSON.parse(JSON.stringify(E_DATA));
  F_DATA.Q_gain = 2;
  F_DATA.Q_cool_max = 20;

  // Example E2 (SPEC 5.1b): same as E, but Q_gain = 2 kW, Q_cool_max = 20 kW, Ki = 0 (P-only)
  var E2_DATA = JSON.parse(JSON.stringify(E_DATA));
  E2_DATA.Q_gain = 2;
  E2_DATA.Q_cool_max = 20;
  E2_DATA.Ki_c = 0;
  E2_DATA.Ki_h = 0;

  UA.registerExample('bms', {
    id: 'E',
    name: { ar: 'مثال E: تبريد مشبع، الحرارة تستقر عند 25.33 °C', en: 'Example E: saturated cooling, settles at 25.33 °C' },
    data: E_DATA
  });
  UA.registerExample('bms', {
    id: 'E2',
    name: { ar: 'مثال E2: تحكم P فقط، انحراف ثابت عند 24.22 °C', en: 'Example E2: P-only, steady offset at 24.22 °C' },
    data: E2_DATA
  });
  UA.registerExample('bms', {
    id: 'F',
    name: { ar: 'مثال F: غير مشبع، الحد التكاملي يصل إلى 22 °C', en: 'Example F: unsaturated, integral action reaches 22 °C' },
    data: F_DATA
  });
})();
