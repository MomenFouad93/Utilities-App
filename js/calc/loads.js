/* Loads (SPEC sections 2, 3 and 3.2, SPEC v1.1). Owner: calc-thermal.
 * Attaches to UA.calc.loads. Pure functions, no DOM. Uses UA.calc.psychro (load psychro.js first).
 * Numbers are plain SI numbers. Engine inputs are numbers (or null for optional fields), never strings.
 * Errors: {ok:false, errors:[{key, vars:{field, min|max|gt}}]}. Warnings: [{key, vars}].
 * Step labels are i18n keys; the UI translates them with UA.t.
 *
 * puU(tMm, k, hIn, hOut)  U [W/m2K]. tMm = panel thickness in mm. Defaults k 0.023, hIn 8.7, hOut 23.
 *
 * coldroom(input)  field names (default in brackets; "required" = must be given; "optional" = null allowed):
 *   roomLength, roomWidth, roomHeight       m                 required, > 0
 *   panelThicknessMm                        mm                required, > 0
 *   coreK                                   W/m·K             0.023 (estimate)
 *   hIn, hOut                               W/m2K             8.7, 23 (typical film coefficients)
 *   doorWidth, doorHeight                   m                 1.2, 2.1 (door area A_d = product)
 *   uDoor                                   W/m2K             optional, placeholder: default U_panel
 *   uFloor                                  W/m2K             optional, placeholder: default U_panel
 *   tOut                                    degC              required (use site design dry-bulb)
 *   tRoof                                   degC              defaults to tOut
 *   tGround                                 degC              20 (assumed, confirm on site)
 *   tRoom                                   degC              required
 *   rhOut                                   %                 required
 *   rhRoom                                  %                 85 (assumed setpoint)
 *   nDay                                    1/day             2 (estimate)
 *   mDay                                    kg/day            required
 *   tIn, tFp                                degC              required
 *   cpAbove, cpBelow                        kJ/kg·K           required (cp_above above tFp, cp_below below)
 *   latentHeat                              kJ/kg             required
 *   tHours                                  h                 24
 *   nFan, pFan, dutyFan                     -, kW, fraction   0, 0, 1
 *   pLight                                  W/m2              0
 *   nPeople, qPeople, tPeopleH              -, kW, h/day      0, 0.3 (verify), 0
 *   eDefrost, tDefrostH                     kW, h/day         0, 0
 *   sf                                      fraction          0.10 (engineering margin)
 *   tRun                                    h/day             16 (common design practice)
 *   copEst                                  -                 optional, NO default; blank = no P_elec
 *
 * hvac(input)  field names:
 *   tOut, rhOut, tIn, rhIn                  degC, %           required
 *   wallU, wallArea                         W/m2K, m2         required
 *   roofU, roofArea                         W/m2K, m2         required
 *   roofDeltaT                              K                 0 (roof exterior = tOut + roofDeltaT; user input)
 *   glazeU, glazeArea                       W/m2K, m2         required
 *   solarGain                               kW                0 (external input, must come from CLTD/SHGC)
 *   oaFlow                                  m3/s              required
 *   people, peopleSensible, peopleLatent    -, kW, kW         0, 0.07 (verify), 0.05 (verify)
 *   floorArea                               m2                0
 *   roomHeight                              m                 0 (V_room = floorArea · roomHeight; 0 = no ACH)
 *   lightWm2                                W/m2              0
 *   equipmentKw                             kW                0
 *   sf, dTs                                 fraction, K       0.10, 10
 *   Returns value = Qtotal (design, incl. sf), plus Qs (= Q_coil_s), Qroom (Q_room_s),
 *   Qcoil_s, Ql, Qt, shr, Vsup (sized on Q_room_s), ach and the parts.
 *
 * cleanroom(input)  roomVolume (m3, > 0), supplyFlow (m3/s, > 0).
 *   ACH = 3600·supplyFlow / roomVolume ; trecH = ln(100)/ACH (ideal well-mixed model).
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.calc = UA.calc || {};

  var loads = {};

  function puU(tMm, k, hIn, hOut) {
    if (k === undefined) k = 0.023;
    if (hIn === undefined) hIn = 8.7;
    if (hOut === undefined) hOut = 23;
    return 1 / (1 / hIn + (tMm / 1000) / k + 1 / hOut);
  }

  // Each spec row: [name, default, rules]
  //   default undefined = required; default null = optional (output null when absent)
  //   rules: gt (strictly greater than), min, max. Booleans are passed through.
  function readInputs(input, spec, prefix, errors) {
    var out = {};
    spec.forEach(function (row) {
      var name = row[0];
      var def = row[1];
      var rule = row[2] || {};
      var v = input ? input[name] : undefined;
      if (v === undefined || v === null) {
        if (def === null) { out[name] = null; return; }
        if (def === undefined) { errors.push({ key: prefix + '.err.missing', vars: { field: name } }); return; }
        v = def;
      }
      if (typeof v === 'boolean') { out[name] = v; return; }
      if (typeof v !== 'number' || !isFinite(v)) {
        errors.push({ key: prefix + '.err.number', vars: { field: name } });
        return;
      }
      if (rule.gt !== undefined && !(v > rule.gt)) {
        errors.push({ key: prefix + '.err.gt', vars: { field: name, min: rule.gt } });
      } else if (rule.min !== undefined && v < rule.min) {
        errors.push({ key: prefix + '.err.min', vars: { field: name, min: rule.min } });
      } else if (rule.max !== undefined && v > rule.max) {
        errors.push({ key: prefix + '.err.max', vars: { field: name, max: rule.max } });
      }
      out[name] = v;
    });
    return out;
  }

  function round1000(x) { return Math.round(x * 1000) / 10; } // fraction to percent, 1 decimal
  function round3(x) { return Math.round(x * 1000) / 1000; }

  /* ---------- 2. cold room ---------- */
  var COLD_SPEC = [
    ['roomLength', undefined, { gt: 0 }],
    ['roomWidth', undefined, { gt: 0 }],
    ['roomHeight', undefined, { gt: 0 }],
    ['panelThicknessMm', undefined, { gt: 0 }],
    ['coreK', 0.023, { gt: 0 }],
    ['hIn', 8.7, { gt: 0 }],
    ['hOut', 23, { gt: 0 }],
    ['doorWidth', 1.2, { min: 0 }],
    ['doorHeight', 2.1, { min: 0 }],
    ['uDoor', null, { gt: 0 }],
    ['uFloor', null, { gt: 0 }],
    ['tOut', undefined],
    ['tRoof', undefined],
    ['tGround', 20],
    ['tRoom', undefined],
    ['rhOut', undefined, { min: 0, max: 100 }],
    ['rhRoom', 85, { min: 0, max: 100 }],
    ['nDay', 2, { min: 0 }],
    ['mDay', undefined, { min: 0 }],
    ['tIn', undefined],
    ['tFp', undefined],
    ['cpAbove', undefined, { gt: 0 }],
    ['cpBelow', undefined, { gt: 0 }],
    ['latentHeat', undefined, { min: 0 }],
    ['tHours', 24, { gt: 0, max: 24 }],
    ['nFan', 0, { min: 0 }],
    ['pFan', 0, { min: 0 }],
    ['dutyFan', 1, { min: 0, max: 1 }],
    ['pLight', 0, { min: 0 }],
    ['nPeople', 0, { min: 0 }],
    ['qPeople', 0.3, { min: 0 }],
    ['tPeopleH', 0, { min: 0, max: 24 }],
    ['eDefrost', 0, { min: 0 }],
    ['tDefrostH', 0, { min: 0, max: 24 }],
    ['sf', 0.1, { min: 0 }],
    ['tRun', 16, { gt: 0, max: 24 }],
    ['copEst', null, { gt: 0 }]
  ];

  function coldroom(input) {
    var errors = [];
    var src = Object.assign({}, input || {});
    if (src.tRoof === undefined || src.tRoof === null) src.tRoof = src.tOut;
    var v = readInputs(src, COLD_SPEC, 'coldroom', errors);
    if (errors.length) return { ok: false, errors: errors };

    var L = v.roomLength, W = v.roomWidth, H = v.roomHeight;
    var grossWall = 2 * (L + W) * H;
    var doorA = v.doorWidth * v.doorHeight;
    if (doorA > grossWall) {
      return { ok: false, errors: [{ key: 'coldroom.err.doorArea', vars: { field: 'doorWidth' } }] };
    }

    var psy = UA.calc.psychro;

    // 2.1 panel U; door and floor default to U_panel (placeholders, v1.1)
    var U = puU(v.panelThicknessMm, v.coreK, v.hIn, v.hOut);
    var uDoor = v.uDoor === null ? U : v.uDoor;
    var uFloor = v.uFloor === null ? U : v.uFloor;

    // 2.2 transmission: walls net of door, door as its own surface, ceiling, floor (always included)
    var wallNet = grossWall - doorA;
    var ceilA = L * W, floorA = L * W;
    var dTw = v.tOut - v.tRoom, dTr = v.tRoof - v.tRoom, dTg = v.tGround - v.tRoom;
    var qWall = U * wallNet * dTw / 1000;
    var qDoor = uDoor * doorA * dTw / 1000;
    var qCeil = U * ceilA * dTr / 1000;
    var qFloor = uFloor * floorA * dTg / 1000;
    var qTrans = qWall + qDoor + qCeil + qFloor;

    // 2.3 infiltration
    var volume = L * W * H;
    var vDot = v.nDay * volume / 24;               // m3/h
    var wOut = psy.wFromRH(v.tOut, v.rhOut);
    var hOutAir = psy.enthalpy(v.tOut, wOut);
    var wIn = psy.wFromRH(v.tRoom, v.rhRoom);
    var hInAir = psy.enthalpy(v.tRoom, wIn);
    var rhoIn = psy.density(v.tRoom, wIn);
    var qInf = vDot * rhoIn * (hOutAir - hInAir) / 3600;

    // 2.4 product load (v1.1 branches). Latent heat only in branch 1.
    //   branch 1: T_in > T_fp > T_room           q = cp_above·(T_in−T_fp) + L_f + cp_below·(T_fp−T_room)
    //   branch 3: T_room >= T_fp                 q = cp_above·(T_in−T_room)
    //   branch 2: otherwise (T_in<=T_fp, T_room<T_fp)  q = cp_below·(T_in−T_room)
    var prodCase, qRaw, prodFormula;
    if (v.tIn > v.tFp && v.tFp > v.tRoom) {
      prodCase = 'freezing';
      qRaw = v.cpAbove * (v.tIn - v.tFp) + v.latentHeat + v.cpBelow * (v.tFp - v.tRoom);
      prodFormula = 'q = cp_above·(T_in − T_fp) + L_f + cp_below·(T_fp − T_room)';
    } else if (v.tRoom >= v.tFp) {
      prodCase = 'chilled';
      qRaw = v.cpAbove * (v.tIn - v.tRoom);
      prodFormula = 'q = cp_above·(T_in − T_room)';
    } else {
      prodCase = 'frozen';
      qRaw = v.cpBelow * (v.tIn - v.tRoom);
      prodFormula = 'q = cp_below·(T_in − T_room)';
    }
    var productColder = v.tIn < v.tRoom;
    var qKg = productColder ? 0 : qRaw;            // product colder than room: no heat removed
    var qProd = v.mDay * qKg / (v.tHours * 3600);

    // 2.5 internal loads
    var qFan = v.nFan * v.pFan * v.dutyFan;
    var qLight = v.pLight * floorA / 1000;
    var qPpl = v.nPeople * v.qPeople * v.tPeopleH / 24;
    var qDef = v.eDefrost * v.tDefrostH / 24;

    // 2.6 totals; COP_est has no default: P_elec only when entered
    var qSub = qTrans + qInf + qProd + qFan + qLight + qPpl + qDef;
    var qDesign = qSub * (1 + v.sf);
    var Q0 = qDesign * 24 / v.tRun;
    var pElec = v.copEst === null ? null : Q0 / v.copEst;

    // Warm-side condensation: outside panel face vs outdoor dew point (SPEC 2.6 v1.2).
    // The inside face is always warmer than the room air, so the check belongs on the warm side.
    var tSurf = v.tOut - U * (v.tOut - v.tRoom) / v.hOut;
    var tOutDew = psy.dewPoint(v.tOut, wOut);

    var warnings = [];
    if (v.tRun < 12 || v.tRun > 20) warnings.push({ key: 'coldroom.warn.runtime', vars: { tRun: v.tRun } });
    var shareTrans = qSub > 0 ? qTrans / qSub : 0;
    if (shareTrans > 0.6) warnings.push({ key: 'coldroom.warn.envelope', vars: { share: round1000(shareTrans) } });
    if (qProd === 0 && !productColder) warnings.push({ key: 'coldroom.warn.noProduct', vars: {} });
    if (v.tRoom >= v.tOut) warnings.push({ key: 'coldroom.warn.roomWarmer', vars: { tRoom: v.tRoom, tOut: v.tOut } });
    if (productColder) warnings.push({ key: 'coldroom.warn.productColder', vars: {} });
    if (v.eDefrost === 0) warnings.push({ key: 'coldroom.warn.noDefrost', vars: {} });
    warnings.push({ key: 'coldroom.warn.siteDesign', vars: {} });
    warnings.push({ key: 'coldroom.warn.infiltration', vars: {} });
    warnings.push({ key: 'coldroom.warn.panel', vars: {} });
    if (v.tRoom < 0) warnings.push({ key: 'coldroom.warn.frost', vars: {} });
    if (isFinite(tOutDew) && tSurf < tOutDew) {
      warnings.push({ key: 'coldroom.warn.joint', vars: { ts: round3(tSurf), tf: round3(tOutDew) } });
    }
    if (v.uDoor === null || v.uFloor === null) warnings.push({ key: 'coldroom.warn.uPlaceholder', vars: { u: round3(U) } });
    if (v.copEst === null) warnings.push({ key: 'coldroom.warn.copMissing', vars: {} });
    else warnings.push({ key: 'coldroom.warn.copPlaceholder', vars: {} });

    var steps = [
      { label: 'coldroom.step.U', formula: 'U = 1 / (1/h_in + t/k + 1/h_out)', value: U, unit: 'W/m2K', digits: 3 },
      { label: 'coldroom.step.wall', formula: 'A_w = 2·(L + W)·H − A_d', value: wallNet, unit: 'm2', digits: 2 },
      { label: 'coldroom.step.door', formula: 'Q_door = U_door · A_d · (T_out − T_room) / 1000', value: qDoor, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.floor', formula: 'Q_floor = U_floor · A_f · (T_ground − T_room) / 1000', value: qFloor, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.trans', formula: 'Q_trans = Σ U·A·(T_ext − T_room)/1000', value: qTrans, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.vinf', formula: 'V_dot = N_day · V / 24', value: vDot, unit: 'm3/h', digits: 2 },
      { label: 'coldroom.step.hout', formula: 'h_out = h(T_out, RH_out)', value: hOutAir, unit: 'kJ/kg', digits: 2 },
      { label: 'coldroom.step.hin', formula: 'h_in = h(T_room, RH_room)', value: hInAir, unit: 'kJ/kg', digits: 2 },
      { label: 'coldroom.step.rhoin', formula: 'rho_in = rho(T_room, RH_room)', value: rhoIn, unit: 'kg/m3', digits: 3 },
      { label: 'coldroom.step.inf', formula: 'Q_inf = V_dot · rho_in · (h_out − h_in) / 3600', value: qInf, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.prodkg', formula: prodFormula, value: qKg, unit: 'kJ/kg', digits: 2 },
      { label: 'coldroom.step.prod', formula: 'Q_prod = m_day · q / (t_h · 3600)', value: qProd, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.fan', formula: 'Q_fan = N_fan · P_fan · duty', value: qFan, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.light', formula: 'Q_light = P_light · A_floor / 1000', value: qLight, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.ppl', formula: 'Q_ppl = N_ppl · q_ppl · t_ppl / 24', value: qPpl, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.def', formula: 'Q_def = E_def · t_def / 24', value: qDef, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.sub', formula: 'Q_sub = Q_trans + Q_inf + Q_prod + Q_fan + Q_light + Q_ppl + Q_def', value: qSub, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.design', formula: 'Q_design = Q_sub · (1 + SF)', value: qDesign, unit: 'kW', digits: 3 },
      { label: 'coldroom.step.Q0', formula: 'Q0 = Q_design · 24 / t_run', value: Q0, unit: 'kW', digits: 2 }
    ];
    if (pElec !== null) {
      steps.push({ label: 'coldroom.step.pelec', formula: 'P_elec = Q0 / COP_est (placeholder COP)', value: pElec, unit: 'kW', digits: 2 });
    }

    return {
      ok: true,
      value: Q0,
      unit: 'kW',
      steps: steps,
      warnings: warnings,
      U: U,
      uDoor: uDoor,
      uFloor: uFloor,
      doorArea: doorA,
      wallArea: wallNet,
      qWall: qWall,
      qDoor: qDoor,
      qCeil: qCeil,
      qFloor: qFloor,
      qTrans: qTrans,
      qInf: qInf,
      qProd: qProd,
      qProdKg: qKg,
      productCase: prodCase,
      qFan: qFan,
      qLight: qLight,
      qPpl: qPpl,
      qDef: qDef,
      qSub: qSub,
      qDesign: qDesign,
      Q0: Q0,
      pElec: pElec,
      vDot: vDot,
      rhoIn: rhoIn,
      tSurface: tSurf,      // outside panel face, °C
      tOutDew: tOutDew      // outdoor dew point, °C
    };
  }

  /* ---------- 3. HVAC block load (v1.1) ---------- */
  var HVAC_SPEC = [
    ['tOut', undefined],
    ['rhOut', undefined, { min: 0, max: 100 }],
    ['tIn', undefined],
    ['rhIn', undefined, { min: 0, max: 100 }],
    ['wallU', undefined, { min: 0 }],
    ['wallArea', undefined, { min: 0 }],
    ['roofU', undefined, { min: 0 }],
    ['roofArea', undefined, { min: 0 }],
    ['roofDeltaT', 0],
    ['glazeU', undefined, { min: 0 }],
    ['glazeArea', undefined, { min: 0 }],
    ['solarGain', 0, { min: 0 }],
    ['oaFlow', undefined, { min: 0 }],
    ['people', 0, { min: 0 }],
    ['peopleSensible', 0.07, { min: 0 }],
    ['peopleLatent', 0.05, { min: 0 }],
    ['lightWm2', 0, { min: 0 }],
    ['floorArea', 0, { min: 0 }],
    ['roomHeight', 0, { min: 0 }],
    ['equipmentKw', 0, { min: 0 }],
    ['sf', 0.1, { min: 0 }],
    ['dTs', 10, { gt: 0 }]
  ];

  function hvac(input) {
    var errors = [];
    var v = readInputs(input, HVAC_SPEC, 'hvac', errors);
    if (errors.length) return { ok: false, errors: errors };

    var psy = UA.calc.psychro;
    var Ti = v.tIn, To = v.tOut;

    // 3 envelope (sensible)
    var qWall = v.wallU * v.wallArea * (To - Ti) / 1000;
    var qRoof = v.roofU * v.roofArea * (To + v.roofDeltaT - Ti) / 1000;
    var qGlaze = v.glazeU * v.glazeArea * (To - Ti) / 1000;
    var qEnv = qWall + qRoof + qGlaze;               // Q_env_s

    // outdoor air (total, then split)
    var wO = psy.wFromRH(To, v.rhOut);
    var wI = psy.wFromRH(Ti, v.rhIn);
    var hO = psy.enthalpy(To, wO);
    var hI = psy.enthalpy(Ti, wI);
    var rhoI = psy.density(Ti, wI);
    var qOa = rhoI * v.oaFlow * (hO - hI);
    var qOaS = rhoI * v.oaFlow * 1.006 * (To - Ti);  // Q_oa_s
    var qOaL = qOa - qOaS;                            // Q_oa_l

    // internal gains
    var qPeS = v.people * v.peopleSensible;
    var qPeL = v.people * v.peopleLatent;
    var qLight = v.lightWm2 * v.floorArea / 1000;
    var qEq = v.equipmentKw;
    var qSolar = v.solarGain;
    var qIntS = qPeS + qLight + qEq;                  // Q_int_s
    var qIntL = qPeL;                                 // Q_int_l

    // totals (v1.1): solar reaches the sensible total
    var Qs = qEnv + qSolar + qOaS + qIntS;            // Q_s
    var Ql = qOaL + qIntL;                            // Q_l
    var Qt = Qs + Ql;
    var shr = Qt > 0 ? Qs / Qt : null;
    var QtD = Qt * (1 + v.sf);

    // supply air sized on room sensible gain only; outdoor-air sensible is removed at the coil
    var Qroom = qEnv + qSolar + qIntS;                // Q_room_s
    var Qcoil = qOaS + Qroom;                         // Q_coil_s (display)
    var Vsup = Qroom * (1 + v.sf) / (rhoI * 1.006 * v.dTs);

    var roomVolume = v.floorArea * v.roomHeight;      // V_room
    var ach = roomVolume > 0 ? 3600 * Vsup / roomVolume : null;

    var warnings = [];
    if (shr === null) warnings.push({ key: 'hvac.warn.shrUndefined', vars: {} });
    else if (shr < 0.5 || shr > 0.95) warnings.push({ key: 'hvac.warn.shr', vars: { shr: Math.round(shr * 100) / 100 } });
    if (v.oaFlow > Vsup) warnings.push({ key: 'hvac.warn.oaExceeds', vars: { oa: v.oaFlow, sup: round3(Vsup) } });
    if (v.glazeArea > 0 || v.solarGain > 0) warnings.push({ key: 'hvac.warn.solar', vars: {} });
    if (v.roofArea > 0) warnings.push({ key: 'hvac.warn.roofSolAir', vars: {} });
    if (Qroom <= 0) warnings.push({ key: 'hvac.warn.noSensible', vars: {} });

    var steps = [
      { label: 'hvac.step.env', formula: 'Q_env_s = Σ U·A·(T_ext − T_i)/1000', value: qEnv, unit: 'kW', digits: 3 },
      { label: 'hvac.step.oa', formula: 'Q_oa = rho_i · V_oa · (h_o − h_i)', value: qOa, unit: 'kW', digits: 3 },
      { label: 'hvac.step.oas', formula: 'Q_oa_s = rho_i · V_oa · 1.006 · (T_o − T_i)', value: qOaS, unit: 'kW', digits: 3 },
      { label: 'hvac.step.oal', formula: 'Q_oa_l = Q_oa − Q_oa_s', value: qOaL, unit: 'kW', digits: 3 },
      { label: 'hvac.step.ints', formula: 'Q_int_s = N·q_s + P_light·A/1000 + Q_eq', value: qIntS, unit: 'kW', digits: 3 },
      { label: 'hvac.step.intl', formula: 'Q_int_l = N·q_l', value: qIntL, unit: 'kW', digits: 3 },
      { label: 'hvac.step.solar', formula: 'Q_solar = external input (CLTD/SHGC)', value: qSolar, unit: 'kW', digits: 3 },
      { label: 'hvac.step.qs', formula: 'Q_s = Q_env_s + Q_solar + Q_oa_s + Q_int_s', value: Qs, unit: 'kW', digits: 3 },
      { label: 'hvac.step.ql', formula: 'Q_l = Q_oa_l + Q_int_l', value: Ql, unit: 'kW', digits: 3 },
      { label: 'hvac.step.qt', formula: 'Q_total = Q_s + Q_l', value: Qt, unit: 'kW', digits: 3 },
      { label: 'hvac.step.shr', formula: 'SHR = Q_s / Q_total', value: shr, unit: '-', digits: 3 },
      { label: 'hvac.step.qtd', formula: 'Q_design = Q_total · (1 + SF)', value: QtD, unit: 'kW', digits: 3 },
      { label: 'hvac.step.room', formula: 'Q_room_s = Q_env_s + Q_solar + Q_int_s', value: Qroom, unit: 'kW', digits: 3 },
      { label: 'hvac.step.coil', formula: 'Q_coil_s = Q_oa_s + Q_room_s', value: Qcoil, unit: 'kW', digits: 3 },
      { label: 'hvac.step.vsup', formula: 'V_sup = Q_room_s · (1 + SF) / (rho_i · 1.006 · dT_s)', value: Vsup, unit: 'm3/s', digits: 3 },
      { label: 'hvac.step.vol', formula: 'V_room = A_floor · H', value: roomVolume, unit: 'm3', digits: 1 },
      { label: 'hvac.step.ach', formula: 'ACH = 3600 · V_sup / V_room', value: ach, unit: '1/h', digits: 1 }
    ];

    return {
      ok: true,
      value: QtD,
      unit: 'kW',
      steps: steps,
      warnings: warnings,
      Qtotal: QtD,
      Qs: Qs,
      Qroom: Qroom,
      Qcoil_s: Qcoil,
      Ql: Ql,
      Qt: Qt,
      shr: shr,
      Vsup: Vsup,
      ach: ach,
      roomVolume: roomVolume,
      qWall: qWall,
      qRoof: qRoof,
      qGlaze: qGlaze,
      qEnv: qEnv,
      qSolar: qSolar,
      qOa: qOa,
      qOaS: qOaS,
      qOaL: qOaL,
      qPeS: qPeS,
      qPeL: qPeL,
      qLight: qLight,
      qEq: qEq,
      rhoI: rhoI
    };
  }

  /* ---------- 3.2 cleanroom ACH and recovery ---------- */
  var CLEAN_SPEC = [
    ['roomVolume', undefined, { gt: 0 }],
    ['supplyFlow', undefined, { gt: 0 }]
  ];

  function cleanroom(input) {
    var errors = [];
    var v = readInputs(input, CLEAN_SPEC, 'hvac', errors);
    if (errors.length) return { ok: false, errors: errors };

    var ach = 3600 * v.supplyFlow / v.roomVolume;     // 1/h
    var trecH = Math.log(100) / ach;                  // h
    var trecMin = trecH * 60;

    var steps = [
      { label: 'hvac.step.cach', formula: 'ACH = 3600 · V_sup / V_room', value: ach, unit: '1/h', digits: 2 },
      { label: 'hvac.step.trec', formula: 't_rec = ln(100) / ACH', value: trecH, unit: 'h', digits: 4 },
      { label: 'hvac.step.trecmin', formula: 't_rec · 60', value: trecMin, unit: 'min', digits: 2 }
    ];

    return {
      ok: true,
      value: ach,
      unit: '1/h',
      steps: steps,
      warnings: [],
      ach: ach,
      trecH: trecH,
      trecMin: trecMin
    };
  }

  loads.puU = puU;
  loads.coldroom = coldroom;
  loads.hvac = hvac;
  loads.cleanroom = cleanroom;
  UA.calc.loads = loads;
})();
