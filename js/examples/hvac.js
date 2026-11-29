/* Worked examples: HVAC block load (tab 'block') and cleanroom ACH (tab 'clean'). Owner: calc-thermal.
 * data keys = form field names. Values from SPEC 3.1 (B) and 3.2 (C).
 * B: room height H = 3.0 m (SPEC v1.1), so V_room = 100 m2 x 3 m = 300 m3 and ACH is computed.
 */
(function () {
  'use strict';
  var UA = window.UA;

  UA.registerExample('hvac', {
    id: 'B',
    tab: 'block',
    name: { ar: 'مثال B: منطقة مكاتب، ارتفاع 3 م', en: 'Example B: office zone, H = 3.0 m' },
    data: {
      tOut: 40,
      rhOut: 35,
      tIn: 24,
      rhIn: 50,
      wallU: 0.45,
      wallArea: 60,
      roofU: 0.35,
      roofArea: 100,
      roofDeltaT: 10,
      glazeU: 2.8,
      glazeArea: 20,
      solarGain: 3,
      oaFlow: 0.2,
      people: 10,
      peopleSensible: 0.07,
      peopleLatent: 0.05,
      lightWm2: 12,
      floorArea: 100,
      equipmentKw: 1.5,
      sf: 0.1,
      dTs: 10,
      roomHeight: 3
    }
  });

  UA.registerExample('hvac', {
    id: 'C',
    tab: 'clean',
    name: { ar: 'مثال C: غرفة نظيفة، تغيّر الهواء والاسترجاع', en: 'Example C: cleanroom air changes and recovery' },
    data: {
      cleanVolume: 50,
      supplyFlow: 0.5
    }
  });
})();
