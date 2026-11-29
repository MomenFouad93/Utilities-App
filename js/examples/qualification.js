/* Worked examples: qualification. Owner: lead. */
(function () {
  'use strict';
  var UA = window.UA;
  UA.registerExample('qualification', {
    id: 'Q1',
    name: { ar: 'مثال: غرفة تبريد، IQ', en: 'Example: cold room, IQ' },
    data: {
      project: 'Example project (not a real site)',
      system: 'CR-01 (example tag)',
      urs: 'URS-CR-01 rev 0 (example)',
      type: 'coldroom',
      phase: 'IQ'
    }
  });
  UA.registerExample('qualification', {
    id: 'Q2',
    name: { ar: 'مثال: محول وكهرباء، OQ', en: 'Example: electrical, OQ' },
    data: {
      project: 'Example project (not a real site)',
      system: 'TR-01 (example tag)',
      urs: 'URS-EL-01 rev 0 (example)',
      type: 'electrical',
      phase: 'OQ'
    }
  });
})();
