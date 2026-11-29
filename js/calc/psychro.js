/* Psychrometrics (SPEC section 1). Owner: calc-thermal.
 * Attaches to UA.calc.psychro. Pure functions, no DOM.
 * Units: T in degC, RH in %, P in Pa (default 101325 when omitted), W in kg/kg dry air.
 *
 *   pws(T)              saturation vapour pressure [Pa]; water at T >= 0 degC, ice below
 *   wFromRH(T, RH, P)   humidity ratio [kg/kg]
 *   rhFromW(T, W, P)    relative humidity [%]
 *   dewPoint(T, W, P)   dew point [degC]; NaN when there is no solution in -60..60 degC.
 *                       T is accepted for a uniform signature but not used.
 *   enthalpy(T, W)      specific enthalpy [kJ/kg dry air]
 *   density(T, W, P)    moist-air density [kg/m3]
 *   state(T, RH, P)     {ok, value:{RH, W, Tdp, h, rho, pws}, unit, steps, warnings}
 *                       or {ok:false, errors:[{key, vars}]}. Step labels are i18n keys.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.calc = UA.calc || {};

  var P_STD = 101325;        // Pa, default pressure
  var MW_RATIO = 0.621945;   // molecular mass ratio water / dry air
  var TDP_LO = -60;          // degC, dew point search range (see report: SPEC text says 0 to 60)
  var TDP_HI = 60;

  function pick(P) { return (P === undefined || P === null) ? P_STD : P; }

  // Hyland and Wexler (ASHRAE Fundamentals), T in K inside the formula.
  function pws(T) {
    if (typeof T !== 'number' || !isFinite(T)) return NaN;
    var TK = T + 273.15;
    var lnP;
    if (T >= 0) {
      // over water: C8..C13
      lnP = -5.8002206e3 / TK + 1.3914993 - 4.8640239e-2 * TK + 4.1764768e-5 * TK * TK
          - 1.4452093e-8 * TK * TK * TK + 6.5459673 * Math.log(TK);
    } else {
      // over ice: C1..C7
      lnP = -5.6745359e3 / TK + 6.3925247 - 9.677843e-3 * TK + 6.2215701e-7 * TK * TK
          + 2.0747825e-9 * TK * TK * TK - 9.484024e-13 * TK * TK * TK * TK
          + 4.1635019 * Math.log(TK);
    }
    return Math.exp(lnP);
  }

  function pwFromW(W, P) { return W * P / (MW_RATIO + W); }

  function wFromRH(T, RH, P) {
    P = pick(P);
    var pw = RH / 100 * pws(T);
    return MW_RATIO * pw / (P - pw);
  }

  function rhFromW(T, W, P) {
    P = pick(P);
    return pwFromW(W, P) / pws(T) * 100;
  }

  function dewPoint(T, W, P) {
    P = pick(P);
    var pw = pwFromW(W, P);
    if (!(pw > 0) || !isFinite(pw)) return NaN;
    if (pw < pws(TDP_LO) || pw > pws(TDP_HI)) return NaN;
    var lo = TDP_LO, hi = TDP_HI;
    for (var i = 0; i < 100; i++) {
      var mid = (lo + hi) / 2;
      if (pws(mid) < pw) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  function enthalpy(T, W) {
    return 1.006 * T + W * (2501 + 1.86 * T);
  }

  function density(T, W, P) {
    P = pick(P);
    var pw = pwFromW(W, P);
    var TK = T + 273.15;
    return (P - pw) / (287.042 * TK) + pw / (461.495 * TK);
  }

  function checkNum(errors, field, v, min, max) {
    if (typeof v !== 'number' || !isFinite(v)) {
      errors.push({ key: 'psychro.err.number', vars: { field: field } });
      return;
    }
    if (v < min || v > max) {
      errors.push({ key: 'psychro.err.range', vars: { field: field, min: min, max: max } });
    }
  }

  function state(T, RH, P) {
    P = pick(P);
    var errors = [];
    checkNum(errors, 'T', T, -60, 100);
    checkNum(errors, 'RH', RH, 0, 100);
    checkNum(errors, 'P', P, 50000, 150000);
    if (errors.length) return { ok: false, errors: errors };

    var pwsV = pws(T);
    var pw = RH / 100 * pwsV;
    var W = wFromRH(T, RH, P);
    var Tdp = dewPoint(T, W, P);
    var h = enthalpy(T, W);
    var rho = density(T, W, P);

    // v1.1: basis of the dew/frost point and of RH (over water or over ice)
    var basis = isFinite(Tdp) ? (Tdp < 0 ? 'frost' : 'dew') : null;
    var rhBasis = T < 0 ? 'ice' : 'water';

    var steps = [
      { label: 'psychro.step.pws', formula: T >= 0 ? 'p_ws(T) over water, Hyland-Wexler' : 'p_ws(T) over ice, Hyland-Wexler',
        value: pwsV, unit: 'Pa', digits: 1 },
      { label: 'psychro.step.pw', formula: 'p_w = RH/100 · p_ws (RH over ' + rhBasis + ')', value: pw, unit: 'Pa', digits: 1 },
      { label: 'psychro.step.W', formula: 'W = 0.621945 · p_w / (P − p_w)', value: W, unit: 'kg/kg', digits: 6 },
      { label: 'psychro.step.Tdp', formula: 'p_ws(Tdp) = p_w, bisection -60 to 60 degC, tol 0.01 degC', value: Tdp, unit: 'degC', digits: 2 },
      { label: 'psychro.step.h', formula: 'h = 1.006·T + W·(2501 + 1.86·T)', value: h, unit: 'kJ/kg', digits: 2 },
      { label: 'psychro.step.rho', formula: 'rho = (P − p_w)/(287.042·T_K) + p_w/(461.495·T_K)', value: rho, unit: 'kg/m3', digits: 4 }
    ];

    var warnings = [];
    if (!isFinite(Tdp)) warnings.push({ key: 'psychro.warn.noDewPoint', vars: {} });
    if (T < 0) warnings.push({ key: 'psychro.warn.frost', vars: {} });

    return {
      ok: true,
      value: { RH: RH, W: W, Tdp: Tdp, h: h, rho: rho, pws: pwsV, basis: basis, rhBasis: rhBasis },
      unit: null,
      steps: steps,
      warnings: warnings
    };
  }

  UA.calc.psychro = {
    pws: pws,
    wFromRH: wFromRH,
    rhFromW: rhFromW,
    dewPoint: dewPoint,
    enthalpy: enthalpy,
    density: density,
    state: state
  };
})();
