/* Worked examples: cold room load. Owner: calc-thermal.
 * data keys = form field names (see js/modules/coldroom.js and js/calc/loads.js). Values from SPEC 2.7.
 * Example A values are for testing, not validated design data.
 */
(function () {
  'use strict';
  var UA = window.UA;
  UA.registerExample('coldroom', {
    id: 'A',
    name: { ar: 'مثال A: غرفة تبريد 10 × 10 × 3 م', en: 'Example A: cold room 10 × 10 × 3 m' },
    data: {
      roomLength: 10,
      roomWidth: 10,
      roomHeight: 3,
      panelThicknessMm: 100,
      coreK: 0.023,
      hIn: 8.7,
      hOut: 23,
      doorWidth: 1.2,
      doorHeight: 2.1,
      uFloor: 0.2219,
      tOut: 25,
      tRoof: 25,
      tGround: 20,
      tRoom: -20,
      rhOut: 50,
      rhRoom: 85,
      nDay: 2,
      mDay: 1000,
      tIn: 5,
      tFp: -1,
      cpAbove: 3.6,
      cpBelow: 1.8,
      latentHeat: 250,
      tHours: 24,
      nFan: 2,
      pFan: 0.75,
      dutyFan: 1,
      pLight: 5,
      nPeople: 2,
      qPeople: 0.3,
      tPeopleH: 2,
      eDefrost: 0,
      tDefrostH: 0,
      sf: 0.1,
      tRun: 16
    }
  });
})();
