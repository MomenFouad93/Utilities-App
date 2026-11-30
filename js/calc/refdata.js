/* Utilities App - refrigerant saturation pressure data with sources (v1.6). Namespace: UA.calc.refdata.
 * Pure data and pure functions, no DOM. Every table below is copied from the published source named next to it,
 * in the units of that source (converted in code, never by hand). Sources, dates and second-source checks:
 * docs/refdata-sources.md and tests/refdata.test.js.
 *
 *   sat(ref, tC, kind)      -> saturation pressure, bar absolute, or null (unknown refrigerant / outside the table)
 *   tsat(ref, pBarAbs, kind) -> saturation temperature, °C, or null
 *   kind: 'bubble' (liquid line, condensing, subcooling reference) or 'dew' (suction, evaporating, superheat
 *         reference). Pure fluids and azeotropes ignore it.
 *   gauge(pAbs) = pAbs − 1.01325 (standard atmosphere), bar g
 *   find(text) -> refrigerant id ('R404A') from free text ("r-404a", "404A") or null
 *
 * Interpolation: ln P is linear in 1/T (T in kelvin) between two neighbouring table points (Clausius-Clapeyron
 * form). No extrapolation: outside the first and last row the answer is null. R744 ends at its critical point.
 * Accessed 2026-11-30.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.calc = UA.calc || {};

  var ATM = 1.01325;           // bar, standard atmosphere (gauge = abs − ATM)
  var PSI = 0.0689475729;      // bar per psi
  var UNIT = { bar: 1, kPa: 0.01, psia: PSI };

  // NIST Chemistry WebBook, SRD 69, Thermophysical Properties of Fluid Systems, saturation properties,
  // temperature increments of 10 °C, pressure in bar (absolute). https://webbook.nist.gov/chemistry/fluid/
  var NIST_T = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50, 60, 70];
  function nist(cas) {
    return 'https://webbook.nist.gov/cgi/fluid.cgi?TLow=-50&THigh=70&TInc=10&Digits=5&ID=' + cas +
      '&Action=Load&Type=SatP&TUnit=C&PUnit=bar&DUnit=kg%2Fm3&HUnit=kJ%2Fkg&WUnit=m%2Fs&VisUnit=uPa*s&STUnit=N%2Fm&RefState=DEF';
  }
  function zip(T, P) { return T.map(function (t, i) { return [t, P[i]]; }); }

  // Table shapes:
  //  pure:   rows [T °C, P]                      one curve (bubble = dew)
  //  blendT: rows [T °C, P bubble, P dew]        temperature table
  //  blendP: rows [P, T bubble °C, T dew °C]     pressure table
  var DATA = {
    R134a: {
      name: 'R134a', type: 'pure', unit: 'bar',
      src: { title: 'NIST Chemistry WebBook SRD 69 — Saturation Properties for Ethane, 1,1,1,2-tetrafluoro- (R134a); EOS Tillner-Roth & Baehr (1994)', url: nist('C811972') },
      rows: zip(NIST_T, [0.29450, 0.51209, 0.84378, 1.3273, 2.0060, 2.9280, 4.1461, 5.7171, 7.7020, 10.166, 13.179, 16.818, 21.168])
    },
    R290: {
      name: 'R290', type: 'pure', unit: 'bar', note: 'propane',
      src: { title: 'NIST Chemistry WebBook SRD 69 — Saturation Properties for Propane; EOS Lemmon, McLinden & Wagner (2009)', url: nist('C74986') },
      rows: zip(NIST_T, [0.70568, 1.1112, 1.6783, 2.4452, 3.4528, 4.7446, 6.3660, 8.3646, 10.790, 13.694, 17.133, 21.167, 25.868])
    },
    R600a: {
      name: 'R600a', type: 'pure', unit: 'bar', note: 'isobutane',
      src: { title: 'NIST Chemistry WebBook SRD 69 — Saturation Properties for Isobutane; EOS Bücker & Wagner (2006)', url: nist('C75285') },
      rows: zip(NIST_T, [0.16797, 0.28702, 0.46622, 0.72477, 1.0845, 1.5696, 2.2061, 3.0222, 4.0472, 5.3121, 6.8490, 8.6916, 10.875])
    },
    R717: {
      name: 'R717', type: 'pure', unit: 'bar', note: 'ammonia',
      src: { title: 'NIST Chemistry WebBook SRD 69 — Saturation Properties for Ammonia; EOS Gao, Wu, Bell & Lemmon (2018)', url: nist('C7664417') },
      rows: zip(NIST_T, [0.40776, 0.71633, 1.1938, 1.9003, 2.9064, 4.2925, 6.1479, 8.5704, 11.665, 15.545, 20.330, 26.145, 33.125])
    },
    R744: {
      name: 'R744', type: 'pure', unit: 'bar', note: 'CO₂', tc: 30.9782, pc: 73.773,
      src: { title: 'NIST Chemistry WebBook SRD 69 — Saturation Properties for Carbon dioxide; EOS Span & Wagner (1996). Last row = critical point (Tc 30.9782 °C, Pc 73.773 bar)', url: nist('C124389').replace('THigh=70', 'THigh=30') },
      rows: zip([-50, -40, -30, -20, -10, 0, 10, 20, 30, 30.9782], [6.8234, 10.045, 14.278, 19.696, 26.487, 34.851, 45.022, 57.291, 72.137, 73.773])
    },
    // Chemours, Freon™ 404A Refrigerant (R-404A) Thermodynamic Properties (SI Units), C-11766 (7/19), Table 1,
    // liquid pf and vapor pg, kPa (abs)
    R404A: {
      name: 'R404A', type: 'blendT', unit: 'kPa',
      src: { title: 'Chemours — Freon™ 404A Thermodynamic Properties (SI Units), C-11766 (7/19), Table 1 Saturation Properties', url: 'https://www.freon.com/en/-/media/files/freon/freon-404a--thermodynamic-properties-si.pdf' },
      rows: [[-50, 85.2, 82.1], [-40, 136.7, 132.5], [-30, 209.5, 204.1], [-20, 308.7, 301.8], [-10, 440.4, 432.1], [0, 611.1, 601.3],
        [10, 827.8, 816.5], [20, 1097.7, 1085.1], [30, 1428.7, 1415.0], [40, 1829.2, 1814.8], [50, 2308.2, 2294.0], [60, 2875.1, 2862.6]]
    },
    // Arkema, Forane® 407C Thermodynamic Properties (Saturation) - SI, pressure liquid / vapor, kPa
    R407C: {
      name: 'R407C', type: 'blendT', unit: 'kPa',
      src: { title: 'Arkema — Forane® 407C Thermodynamic Properties (Saturation) - SI', url: 'https://www.Arkema.com/files/live/sites/shared_arkema/files/downloads/products/fluorochemicals/Forane-407C-Thermodynamic-properties-Si.pdf' },
      rows: [[-50, 73.8, 50.2], [-40, 120.3, 85.7], [-30, 187.1, 138.7], [-20, 279.9, 214.7], [-10, 404.7, 319.8], [0, 567.9, 460.7],
        [10, 776.4, 644.9], [20, 1037.6, 880.3], [30, 1359.1, 1175.9], [40, 1749.0, 1541.3], [50, 2216.0, 1987.8], [60, 2769.2, 2528.7]]
    },
    // Chemours, Freon™ 410A Refrigerant (R-410A) Thermodynamic Properties (SI Units), C-11747 (2/23), Table 1, kPa (abs)
    R410A: {
      name: 'R410A', type: 'blendT', unit: 'kPa',
      src: { title: 'Chemours — Freon™ 410A Thermodynamic Properties (SI Units), C-11747 (2/23), Table 1 Saturation Properties', url: 'https://www.freon.com/en/-/media/files/freon/freon-410a-si-thermodynamic-properties.pdf' },
      rows: [[-50, 109.7, 109.4], [-40, 176.2, 175.8], [-30, 270.8, 270.1], [-20, 400.7, 399.5], [-10, 573.9, 572.1], [0, 799.0, 796.5],
        [10, 1085.5, 1082.0], [20, 1443.6, 1438.8], [30, 1884.2, 1877.9], [40, 2419.3, 2411.1], [50, 3061.3, 3051.5], [60, 3823.3, 3813.6]]
    },
    // Arkema, Forane® 507A Thermodynamic Properties (Saturation) - SI, kPa
    R507A: {
      name: 'R507A', type: 'blendT', unit: 'kPa',
      src: { title: 'Arkema — Forane® 507A Thermodynamic Properties (Saturation) - SI', url: 'https://www.Arkema.com/files/live/sites/shared_arkema/files/downloads/products/fluorochemicals/Forane-507A-Thermodynamic-properties-Si.pdf' },
      rows: [[-50, 86.4, 86.4], [-40, 138.7, 138.7], [-30, 212.9, 212.8], [-20, 314.5, 314.4], [-10, 449.5, 449.3], [0, 624.4, 624.0],
        [10, 846.0, 845.3], [20, 1121.8, 1120.9], [30, 1460.0, 1458.7], [40, 1869.6, 1868.0], [50, 2361.2, 2359.3], [60, 2948.6, 2946.7]]
    },
    // Honeywell, Solstice® N40 (R-448A) technical data sheet (© 2014), "Pressure and temperature":
    // pressure (absolute) kPa, liquid (bubble) temperature °C, vapour (dew) temperature °C
    R448A: {
      name: 'R448A', type: 'blendP', unit: 'kPa',
      src: { title: 'Honeywell — Solstice® N40 (R-448A) Technical Data Sheet (© 2014), table "Pressure and temperature"', url: 'https://www.honeywell-refrigerants.com/europe/wp-content/uploads/2015/03/Solstice-N40-TDS-141216-vF.pdf' },
      rows: [[100, -46.2, -40.0], [150, -37.5, -31.4], [200, -30.8, -24.8], [250, -25.3, -19.4], [300, -20.6, -14.7], [350, -16.5, -10.6],
        [400, -12.8, -7.0], [450, -9.4, -3.7], [500, -6.4, -0.6], [550, -3.5, 2.2], [600, -0.8, 4.8], [650, 1.7, 7.3], [700, 4.1, 9.6],
        [750, 6.3, 11.8], [800, 8.5, 13.9], [850, 10.5, 15.9], [900, 12.4, 17.8], [950, 14.3, 19.7], [1000, 16.1, 21.4], [1050, 17.9, 23.1],
        [1100, 19.5, 24.8], [1150, 21.2, 26.4], [1200, 22.7, 27.9], [1250, 24.2, 29.4], [1300, 25.7, 30.8], [1350, 27.2, 32.2],
        [1400, 28.6, 33.6], [1450, 29.9, 34.9], [1500, 31.2, 36.2], [1550, 32.5, 37.4], [1600, 33.8, 38.6], [1650, 35.0, 39.8],
        [1700, 36.2, 41.0], [1750, 37.4, 42.1], [1800, 38.6, 43.2], [1850, 39.7, 44.3], [1900, 40.8, 45.4], [1950, 41.9, 46.5],
        [2000, 43.0, 47.5], [2050, 44.0, 48.5], [2100, 45.1, 49.5], [2200, 47.1, 51.4], [2300, 49.0, 53.2], [2400, 50.9, 55.0],
        [2500, 52.7, 56.8], [2600, 54.5, 58.4], [2700, 56.2, 60.1], [2800, 57.9, 61.6], [2900, 59.5, 63.2]]
    },
    // DuPont (now Chemours), Thermodynamic Properties Opteon® XP40 (R-449A) (© 2014), saturation temperature table,
    // liquid pf and vapour pg, kPa (abs)
    R449A: {
      name: 'R449A', type: 'blendT', unit: 'kPa',
      src: { title: 'DuPont/Chemours — Thermodynamic Properties Opteon® XP40 (R-449A) (© 2014), saturation table', url: 'https://schiessl.pl/Dokumentacja%20techniczna/Oleje%2C%20czynniki%2C%20ch%C5%82odziwa/Czynniki%20III/R449A/W%C5%82a%C5%9Bciwo%C5%9Bci%20termodynamiczne%20R449A%20EN.pdf' },
      rows: [[-50, 83.137, 60.314], [-40, 134.175, 100.945], [-30, 207.078, 160.690], [-20, 307.495, 245.066], [-10, 441.584, 360.238],
        [0, 615.942, 512.986], [10, 837.558, 710.719], [20, 1113.783, 961.536], [30, 1452.326, 1274.375], [40, 1861.299, 1659.303],
        [50, 2349.297, 2128.113], [60, 2925.507, 2695.661]]
    }
  };
  // Asked for but not shipped: no two published tables could be read and cross-checked (see docs/refdata-sources.md).
  var LEFT_OUT = ['R1234yf'];

  // curves[kind] = [[T °C, P bar abs] ...] sorted by T
  function build(d) {
    var f = UNIT[d.unit];
    var b = [], w = [];
    d.rows.forEach(function (r) {
      if (d.type === 'pure') { b.push([r[0], r[1] * f]); w.push([r[0], r[1] * f]); }
      else if (d.type === 'blendT') { b.push([r[0], r[1] * f]); w.push([r[0], r[2] * f]); }
      else { b.push([r[1], r[0] * f]); w.push([r[2], r[0] * f]); }
    });
    var by = function (a, c) { return a[0] - c[0]; };
    return { bubble: b.sort(by), dew: w.sort(by) };
  }
  var CURVES = {};
  Object.keys(DATA).forEach(function (k) { CURVES[k] = build(DATA[k]); });

  function fin(x) { return typeof x === 'number' && isFinite(x); }
  function curve(ref, kind) {
    var c = CURVES[ref];
    if (!c) return null;
    return kind === 'bubble' ? c.bubble : c.dew;   // default dew (pure: identical)
  }
  var EPS = 1e-9;
  function sat(ref, tC, kind) {
    var c = curve(ref, kind);
    if (!c || !fin(tC)) return null;
    if (tC < c[0][0] - EPS || tC > c[c.length - 1][0] + EPS) return null;
    for (var i = 0; i < c.length - 1; i++) {
      var a = c[i], b = c[i + 1];
      if (tC <= b[0] + EPS) {
        if (Math.abs(tC - a[0]) < EPS) return a[1];
        if (Math.abs(tC - b[0]) < EPS) return b[1];
        var x = 1 / (tC + 273.15), xa = 1 / (a[0] + 273.15), xb = 1 / (b[0] + 273.15);
        return Math.exp(Math.log(a[1]) + (x - xa) / (xb - xa) * (Math.log(b[1]) - Math.log(a[1])));
      }
    }
    return c[c.length - 1][1];
  }
  function tsat(ref, p, kind) {
    var c = curve(ref, kind);
    if (!c || !fin(p) || p <= 0) return null;
    if (p < c[0][1] * (1 - EPS) || p > c[c.length - 1][1] * (1 + EPS)) return null;
    for (var i = 0; i < c.length - 1; i++) {
      var a = c[i], b = c[i + 1];
      if (p <= b[1] * (1 + EPS)) {
        var xa = 1 / (a[0] + 273.15), xb = 1 / (b[0] + 273.15);
        var x = xa + (Math.log(p) - Math.log(a[1])) / (Math.log(b[1]) - Math.log(a[1])) * (xb - xa);
        return 1 / x - 273.15;
      }
    }
    return c[c.length - 1][0];
  }
  function range(ref, kind) {
    var c = curve(ref, kind);
    return c ? [c[0][0], c[c.length - 1][0]] : null;
  }
  function find(text) {
    var s = String(text || '').toUpperCase().replace(/[\s\-_]/g, '');
    if (!s) return null;
    if (!/^R/.test(s)) s = 'R' + s;
    if (s === 'R507') s = 'R507A';
    var hit = null;
    Object.keys(DATA).forEach(function (k) { if (k.toUpperCase() === s) hit = k; });
    return hit;
  }

  UA.calc.refdata = {
    list: Object.keys(DATA),
    leftOut: LEFT_OUT,
    info: function (ref) { var d = DATA[ref]; return d ? { name: d.name, type: d.type, glide: d.type !== 'pure', note: d.note || '', src: d.src, tc: d.tc || null } : null; },
    rows: function (ref) { return DATA[ref] ? DATA[ref].rows.map(function (r) { return r.slice(); }) : null; },
    unit: function (ref) { return DATA[ref] ? DATA[ref].unit : null; },
    curve: function (ref, kind) { var c = curve(ref, kind); return c ? c.map(function (r) { return r.slice(); }) : null; },
    sat: sat, tsat: tsat, range: range, find: find,
    gauge: function (pAbs) { return fin(pAbs) ? pAbs - ATM : null; },
    ATM: ATM, PSI: PSI
  };
})();
