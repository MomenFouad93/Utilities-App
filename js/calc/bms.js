/* BMS: lumped room simulation, PI temperature control, proportional humidity control.
 * Owner: calc-power. Implements docs/SPEC.md section 5. Pure functions, no DOM, no Math.random.
 * Humidity uses UA.calc.psychro (Engineer 1). This is a simplified model, not a control sequence.
 * Labels and keys are message keys; the UI translates them with UA.t(key, vars).
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.calc = UA.calc || {};

  var MAX_STEPS = 1000000;   // guard against runaway step counts
  var MAX_TRACE = 1000;      // trace points, last point always kept
  var TAIL_S = 600;          // averaging window for steady-state values, s

  // Defaults: parameters of SPEC Example E. Humidity values are estimates (see UI basis text).
  var DEFAULTS = {
    V: 50, C_th: 60, UA: 0.6, T_out: 32, Q_gain: 6, T_init: 28,
    T_sp_c: 22, T_sp_h: 20, band_T: 0.5, t_alarm: 300,
    Kp_c: 3, Ki_c: 0.02, Q_cool_max: 10,
    Kp_h: 3, Ki_h: 0.02, Q_heat_max: 5,
    P: 101325, RH_init: 50, RH_sp: 50, band_RH: 5, RH_out: 40, Vdot_vent: 0,
    Kd: 0.0005, mdot_dehum_max: 0.002, mdot_hum_max: 0.002,
    dt: 1, duration: 10800
  };

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
  function err(key, vars) { return { key: key, vars: vars || {} }; }
  function step(label, vars, formula, value, unit) {
    return { label: label, vars: vars || {}, formula: formula, value: value, unit: unit };
  }

  function check(p) {
    var e = [];
    // Not a number (blank, letters, "1,000") gets bms.err.num; a number out of range gets the range message.
    function pos(s) { if (!isNum(p[s])) e.push(err('bms.err.num', { sym: s })); else if (p[s] <= 0) e.push(err('bms.err.pos', { sym: s })); }
    function nonneg(s) { if (!isNum(p[s])) e.push(err('bms.err.num', { sym: s })); else if (p[s] < 0) e.push(err('bms.err.nonneg', { sym: s })); }
    function pct(s) { if (!isNum(p[s])) e.push(err('bms.err.num', { sym: s })); else if (p[s] < 0 || p[s] > 100) e.push(err('bms.err.pct', { sym: s })); }
    function num(s) { if (!isNum(p[s])) e.push(err('bms.err.num', { sym: s })); }
    ['V', 'C_th', 'P', 'dt', 'duration'].forEach(pos);
    ['UA', 'Q_cool_max', 'Q_heat_max', 'Kp_c', 'Ki_c', 'Kp_h', 'Ki_h', 'band_T', 't_alarm',
      'Vdot_vent', 'Kd', 'mdot_dehum_max', 'mdot_hum_max', 'band_RH'].forEach(nonneg);
    ['RH_init', 'RH_sp', 'RH_out'].forEach(pct);
    ['T_out', 'Q_gain', 'T_init', 'T_sp_c', 'T_sp_h'].forEach(num);
    if (e.length === 0 && p.T_sp_h > p.T_sp_c) e.push(err('bms.err.order'));
    return e;
  }

  /* params: see DEFAULTS. Missing keys take the default. Returns {ok, trace, summary, steps, warnings}. */
  function simulate(params) {
    var ps = UA.calc.psychro;
    if (!ps || typeof ps.wFromRH !== 'function' || typeof ps.rhFromW !== 'function' ||
        typeof ps.density !== 'function') {
      return { ok: false, errors: [err('bms.err.noPsychro')] };
    }
    var src = params || {};
    var p = {};
    Object.keys(DEFAULTS).forEach(function (k) {
      p[k] = src[k] === undefined ? DEFAULTS[k] : src[k];
    });
    var errors = check(p);
    if (errors.length) return { ok: false, errors: errors };

    var dt = p.dt;
    var N = Math.round(p.duration / dt);
    if (!(N >= 1)) return { ok: false, errors: [err('bms.err.dtDur')] };
    if (N > MAX_STEPS) return { ok: false, errors: [err('bms.err.steps', { max: MAX_STEPS })] };

    var P = p.P, V = p.V, Cth = p.C_th, UAc = p.UA, T_out = p.T_out, Qg = p.Q_gain;
    var Tspc = p.T_sp_c, Tsph = p.T_sp_h, bandT = p.band_T, bandRH = p.band_RH, RHsp = p.RH_sp;
    var Qcmax = p.Q_cool_max, Qhmax = p.Q_heat_max;

    // Stability limit, known before the run, so a diverging run can say why (SPEC 5 v1.1).
    var dtLimitPre = (Math.max(p.Kp_c, p.Kp_h) + p.UA) > 0 ? 2 * p.C_th / (Math.max(p.Kp_c, p.Kp_h) + p.UA) : Infinity;
    function psyFail() {
      if (dt >= dtLimitPre) return { ok: false, errors: [err('bms.err.dtUnstable', { dt: dt, limit: dtLimitPre.toFixed(1) })] };
      return { ok: false, errors: [err('bms.err.psy')] };
    }

    var W_out = ps.wFromRH(T_out, p.RH_out, P);
    var T = p.T_init;
    var W = ps.wFromRH(T, p.RH_init, P);
    var rho0 = ps.density(T, W, P);
    if (!isNum(W_out) || !isNum(W) || !isNum(rho0)) return { ok: false, errors: [err('bms.err.psy')] };

    var Ic = 0, Ih = 0;          // integrators, K·s
    var tT = 0, tRH = 0;         // time out of band, s
    var prevAlarm = false, prevAlarmT = false, prevAlarmRH = false;
    var k = Math.max(1, Math.ceil((N + 1) / (MAX_TRACE - 1)));  // decimation stride
    var tailN = Math.max(1, Math.min(N, Math.round(TAIL_S / dt)));
    var trace = { t: [], T: [], RH: [], W: [], Qcool: [], Qheat: [], alarm: [] };

    var s = {
      Tmin: T, Tmax: T, Wmin: W, Qcmax: 0, Qhmax: 0,
      satSteps: 0, sumQc: 0, sumQh: 0, tailT: 0, tailQc: 0, tailQh: 0,
      tBand: -1, maxExc: null, alarmEv: 0, alarmEvT: 0, alarmEvRH: 0, alarmSteps: 0,
      dehumSteps: 0, wClamped: false
    };
    var RH = 0, rho = rho0;

    for (var i = 0; i <= N; i++) {
      rho = ps.density(T, W, P);
      RH = ps.rhFromW(T, W, P);
      if (!isNum(rho) || !isNum(RH)) return psyFail();

      var Mair = rho * V;                 // M_air = ρ·V
      var mvent = rho * p.Vdot_vent;      // ṁ_vent = ρ·V̇_vent

      // Temperature PI controllers, output clamped to [0, cap]
      var ec = T - Tspc, eh = Tsph - T;
      var rawC = p.Kp_c * ec + p.Ki_c * Ic;
      var rawH = p.Kp_h * eh + p.Ki_h * Ih;
      var Qc = clamp(rawC, 0, Qcmax);
      var Qh = clamp(rawH, 0, Qhmax);

      // Humidity proportional controller
      var erh = RH - RHsp, mdh = 0, mdd = 0;
      if (erh > 0) mdd = clamp(p.Kd * erh, 0, p.mdot_dehum_max);
      else mdh = clamp(-p.Kd * erh, 0, p.mdot_hum_max);

      // Alarms: sustained out-of-band for t_alarm
      var outT = T > Tspc + bandT || T < Tsph - bandT;
      var outRH = Math.abs(erh) > bandRH;
      var nT = outT ? tT + dt : 0;
      var nRH = outRH ? tRH + dt : 0;
      var alarmT = outT && nT + 1e-9 >= p.t_alarm;
      var alarmRH = outRH && nRH + 1e-9 >= p.t_alarm;
      var alarm = alarmT || alarmRH;
      tT = nT;
      tRH = nRH;

      if (i % k === 0 || i === N) {
        trace.t.push(i * dt);
        trace.T.push(T);
        trace.RH.push(RH);
        trace.W.push(W);
        trace.Qcool.push(Qc);
        trace.Qheat.push(Qh);
        trace.alarm.push(alarm ? 1 : 0);
      }

      // Summary over every step (not the decimated trace)
      if (T < s.Tmin) s.Tmin = T;
      if (T > s.Tmax) s.Tmax = T;
      if (W < s.Wmin) s.Wmin = W;
      if (Qc > s.Qcmax) s.Qcmax = Qc;
      if (Qh > s.Qhmax) s.Qhmax = Qh;
      if (s.tBand < 0 && T >= Tsph - bandT && T <= Tspc + bandT) s.tBand = i;
      if (s.tBand >= 0) {
        var exc = Math.max(0, T - Tspc, Tsph - T);
        if (s.maxExc === null || exc > s.maxExc) s.maxExc = exc;
      }
      if (alarm && !prevAlarm) s.alarmEv++;
      if (alarmT && !prevAlarmT) s.alarmEvT++;
      if (alarmRH && !prevAlarmRH) s.alarmEvRH++;
      prevAlarm = alarm; prevAlarmT = alarmT; prevAlarmRH = alarmRH;

      if (i === N) break;   // final state recorded above; no further update

      if (i >= N - tailN) { s.tailT += T; s.tailQc += Qc; s.tailQh += Qh; }
      if (rawC >= Qcmax && Qcmax > 0) s.satSteps++;
      s.sumQc += Qc * dt;   // kW·s
      s.sumQh += Qh * dt;
      if (alarm) s.alarmSteps++;
      if (mdd > 0) s.dehumSteps++;

      // Anti-windup is CONDITIONAL INTEGRATION (SPEC 5 v1.1): the integrator stops while the output
      // is saturated and the error would push it further into saturation. The output clamp alone
      // is only the physical limit, not anti-windup.
      if (!((rawC >= Qcmax && ec > 0) || (rawC <= 0 && ec < 0))) Ic += ec * dt;
      if (!((rawH >= Qhmax && eh > 0) || (rawH <= 0 && eh < 0))) Ih += eh * dt;

      // Euler step. Thermal (SPEC 5 v1.1, with ventilation sensible term):
      //   dT/dt = (Q_heat − Q_cool + Q_gain − UA·(T − T_out) + ṁ_vent·1.006·(T_out − T)) / C_th
      var dTdt = (Qh - Qc + Qg - UAc * (T - T_out) + mvent * 1.006 * (T_out - T)) / Cth;
      // Humidity: dW/dt = (ṁ_vent·(W_out − W) + ṁ_hum − ṁ_dehum) / M_air
      var dWdt = (mvent * (W_out - W) + mdh - mdd) / Mair;
      T = T + dTdt * dt;
      var Wnew = W + dWdt * dt;
      if (Wnew < 0) { Wnew = 0; s.wClamped = true; }
      W = Wnew;
    }

    var tail = tailN;
    // SPEC 5 v1.1: explicit Euler needs dt < about 2·C_th / (Kp + UA)
    var kpMax = p.Kp_c > p.Kp_h ? p.Kp_c : p.Kp_h;
    var dtLimit = (kpMax + UAc) > 0 ? 2 * Cth / (kpMax + UAc) : Infinity;
    var warnings = [];
    if (dt >= dtLimit) warnings.push({ key: 'bms.warn.dt', vars: { limit: dtLimit.toFixed(1), dt: dt } });
    if (s.dehumSteps > 0) warnings.push({ key: 'bms.warn.coil', vars: {} });
    if (s.wClamped) warnings.push({ key: 'bms.warn.wZero', vars: {} });

    var summary = {
      N: N,
      dt_s: dt,
      duration_s: N * dt,
      dt_limit_s: dtLimit,
      T_final: T,
      RH_final: RH,
      W_final: W,
      W_out: W_out,
      minW: s.Wmin,
      minT: s.Tmin,
      maxT: s.Tmax,
      T_tail_mean: s.tailT / tail,
      Qcool_tail_mean: s.tailQc / tail,
      Qheat_tail_mean: s.tailQh / tail,
      Qcool_max: s.Qcmax,
      Qheat_max: s.Qhmax,
      satCool_s: s.satSteps * dt,
      t_band_s: s.tBand >= 0 ? s.tBand * dt : null,
      maxExcursion_K: s.maxExc,
      energy_cool_kWh: s.sumQc / 3600,
      energy_heat_kWh: s.sumQh / 3600,
      alarm_events: s.alarmEv,
      alarm_events_T: s.alarmEvT,
      alarm_events_RH: s.alarmEvRH,
      alarm_time_s: s.alarmSteps * dt
    };

    var steps = [
      step('bms.s.dt', {}, 'T(k+1) = T(k) + (Q_heat − Q_cool + Q_gain − UA·(T − T_out) + ṁ_vent·1.006·(T_out − T)) / C_th · dt', dt, 's'),
      step('bms.s.n', {}, 'N = duration / dt', N, ''),
      step('bms.s.mair', {}, 'M_air = ρ · V (ρ at T_init)', rho0 * V, 'kg'),
      step('bms.s.wout', {}, 'W_out = wFromRH(T_out, RH_out, P)', W_out, 'kg/kg'),
      step('bms.s.cont', {}, 'Q = clamp(Kp·e + Ki·∫e, 0, cap); integration frozen at a limit', null, ''),
      step('bms.s.decim', {}, 'trace every k-th step, last point kept (k = stride)', k, 'steps')
    ];

    return { ok: true, trace: trace, summary: summary, steps: steps, warnings: warnings };
  }

  UA.calc.bms = {
    DEFAULTS: DEFAULTS,
    simulate: simulate
  };
})();
