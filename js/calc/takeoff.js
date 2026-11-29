/* Panel room material take-off (SPEC section 2.8, v1.2). Owner: calc-thermal.
 * Attaches to UA.calc.takeoff. Pure functions, no DOM.
 *
 * Assumptions (all stated in the result so the engineer can check them):
 *   - Panel width pw is an input (common widths are supplier options; enter the one you order).
 *   - Wall panels run full height H (one piece per column). If H exceeds the longest single panel
 *     your supplier makes, split the walls and recount.
 *   - Ceiling and floor panels run the full length L, stacked across the width W.
 *   - Wall panel count counts the full perimeter; door openings are NOT deducted from the panel count
 *     (door panels are usually cut from the same stock). Gross areas are shown for the same reason.
 *
 * panels(input)  input: L, W, H (m), pw (m, panel width), doorW, doorH (m)
 *   walls      n_w = 2·ceil(L/pw) + 2·ceil(W/pw) (each wall counted on its own), area_w = n_w · pw · H
 *   ceiling    n_c = ceil(W / pw),       area_c = n_c · pw · L
 *   floor      n_f = ceil(W / pw),       area_f = n_f · pw · L   (same layout as ceiling)
 *   U-profile  floor track = 2(L+W) − doorW
 *   junction   wall-to-ceiling line = 2(L+W)
 *   door       area = doorW · doorH
 * Returns {ok, value (total panel area m2), steps, warnings} or {ok:false, errors}.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.calc = UA.calc || {};
  var takeoff = {};

  function isNum(x) { return typeof x === 'number' && isFinite(x); }

  function panels(v) {
    var errors = [];
    ['L', 'W', 'H', 'pw', 'doorW', 'doorH'].forEach(function (k) {
      if (!isNum(v[k]) || v[k] <= 0) errors.push({ key: 'takeoff.err.num', vars: { field: k } });
    });
    if (!errors.length && v.doorW >= 2 * (v.L + v.W)) errors.push({ key: 'takeoff.err.door', vars: {} });
    if (errors.length) return { ok: false, errors: errors };

    var perim = 2 * (v.L + v.W);
    // Panels do not bend around corners: count each wall on its own.
    var nW = 2 * Math.ceil(v.L / v.pw) + 2 * Math.ceil(v.W / v.pw);
    var nC = Math.ceil(v.W / v.pw);
    var nF = nC;
    var areaW = nW * v.pw * v.H;
    var areaC = nC * v.pw * v.L;
    var areaF = nF * v.pw * v.L;
    var track = perim - v.doorW;
    var doorA = v.doorW * v.doorH;
    var total = areaW + areaC + areaF;

    return {
      ok: true,
      value: total,
      unit: 'm2',
      counts: { walls: nW, ceiling: nC, floor: nF },
      areas: { walls: areaW, ceiling: areaC, floor: areaF },
      uProfile: track,
      junction: perim,
      doorArea: doorA,
      steps: [
        { label: 'takeoff.s.walls', formula: 'n_w = 2·ceil(L / pw) + 2·ceil(W / pw)', value: nW, unit: 'pcs', digits: 0 },
        { label: 'takeoff.s.ceil', formula: 'n_c = ceil(W / pw)', value: nC, unit: 'pcs', digits: 0 },
        { label: 'takeoff.s.track', formula: 'U-profile = 2(L+W) − door width', value: track, unit: 'm', digits: 2 },
        { label: 'takeoff.s.junction', formula: 'Junction = 2(L+W)', value: perim, unit: 'm', digits: 2 },
        { label: 'takeoff.s.total', formula: 'Σ panel area (gross)', value: total, unit: 'm2', digits: 1 }
      ],
      warnings: [{ key: 'takeoff.warn.assume', vars: {} }]
    };
  }

  takeoff.panels = panels;
  UA.calc.takeoff = takeoff;
})();
