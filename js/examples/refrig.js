/* Worked examples for the refrigeration module. Owner: calc-thermal.
 * Data keys match the module form keys (see js/modules/refrig.js defaults()). Missing keys take
 * the module defaults. Values are for trying the calculation, not design data.
 * The sample catalog is fictional ("Sample A" to "Sample D"). It is not manufacturer data.
 * Refrigerant values q and v_s are illustrative. Read the real ones from your own tables.
 */
(function () {
  'use strict';
  var UA = window.UA;

  UA.refrigSampleCatalog = [
    'brand,model,type,refrigerant,voltage,Q_kW,P_kW,A,Vb_m3h',
    'Sample A,SA-10,Scroll,R404A,400V 3Ph 50Hz,9.0,3.0,6.1,14.0',
    'Sample B,SB-07,Scroll,R404A,400V 3Ph 50Hz,7.2,2.4,4.7,11.0',
    'Sample C,SC-12,Semi-hermetic,R404A,400V 3Ph 50Hz,12.5,4.1,8.0,22.0',
    'Sample D,SD-05,Scroll,R134a,230V 1Ph 50Hz,5.0,1.8,3.9,8.0'
  ].join('\n');

  // R1: compressor selection. Load 8 kW, filtered to R404A at 400 V.
  // Coverage: SA-10 9.0/8 = 112.5 % (accepted), SB-07 7.2/8 = 90 % (below load), SC-12 156 % (oversized).
  // Best fit: SA-10 at 3.0 kW. Swept volume with q = 150, v_s = 0.07, η_v = 82 % gives about 16.4 m3/h.
  // Tolerance 20 % brings SA-10 (14.0) into the cross-reference.
  UA.registerExample('refrig', {
    id: 'R1',
    name: { ar: 'اختيار ضاغط من كتالوج عينة', en: 'Compressor selection (sample catalog)' },
    data: {
      Q0: 8, refrigerant: 'R404A', voltage: '400V 3Ph 50Hz', maxCover: 120,
      catalogText: UA.refrigSampleCatalog,
      q: 150, vs: 0.07, etaV: 82, crossTol: 20
    }
  });

  // R2: field audit. Superheat 8 K (inside 5 to 15 K). Subcooling 4 K (inside 3 to 8 K).
  UA.registerExample('refrig', {
    id: 'R2',
    name: { ar: 'تدقيق ميداني للدائرة', en: 'Field audit of a circuit' },
    data: {
      T0: -10, Tk: 40, Ts: -2, Tl: 36, shMin: 5, shMax: 15, scMin: 3, scMax: 8
    }
  });

  // R3: evaporator and condenser for a 10 kW load, coil air at 0 °C and 35 °C.
  // Evaporator A = 10000 / (20 · 8) = 62.5 m2. ρ(0 °C, dry) = 1.2923, air flow = 36000 / (1.2923 · 1.006 · 5) = 5538 m3/h.
  // Condenser Qk = 10 + 3.5 = 13.5 kW. Area = 13500 / (25 · 12) = 45 m2. ρ(35 °C) = 1.1455, air flow = 7029 m3/h.
  // K values 20 and 25 W/m2K are illustrative; take K from the coil manufacturer.
  UA.registerExample('refrig', {
    id: 'R3',
    name: { ar: 'مبخر ومكثف لحمل 10 kW', en: 'Evaporator and condenser for 10 kW' },
    data: {
      Q0: 10, coilK: 20, coilDT: 8, coilDTair: 5, roomVol: 300,
      Pelec: 3.5, condK: 25, condDT: 12, condDTair: 6, coilTair: 0, condTair: 35
    }
  });

  // R4: heat pump check on the R3 circuit. Q0 = 10 kW, P = 3.5 kW, T0 = −10 °C, Tk = 40 °C, 16 h/day.
  // Qh = 13.5 kW. COP_c = 2.86, COP_h = 3.86. Carnot COP_h = 313.15 / 50 = 6.26, share 61.6 %. E = 56 kWh/day.
  UA.registerExample('refrig', {
    id: 'R4',
    name: { ar: 'مضخة حرارية: COP وحد كارنو', en: 'Heat pump: COP and Carnot limit' },
    data: {
      Q0: 10, Pelec: 3.5, hpT0: -10, hpTk: 40, hpHours: 16
    }
  });
})();
