/* Worked examples for the drawing section. Data objects are complete drawing documents
 * (version 1, mm) that UA.cad.model can load directly with deserialize().
 * Example G is SPEC.md section 8.1. Example L is a landscape site plot (not a design).
 */
(function () {
  'use strict';
  var UA = window.UA;

  function layers() {
    return {
      walls: { visible: true, locked: false },
      equipment: { visible: true, locked: false },
      services: { visible: true, locked: false },
      dimensions: { visible: true, locked: false },
      text: { visible: true, locked: false },
      landscape: { visible: true, locked: false }
    };
  }

  // Builds a document object from a list of entities (ids assigned here, in order).
  function makeDoc(sheet, titleBlock, list) {
    var entities = list.map(function (e, i) {
      var copy = {};
      Object.keys(e).forEach(function (k) { copy[k] = e[k]; });
      copy.id = i + 1;
      return copy;
    });
    return {
      version: 1,
      units: 'mm',
      grid: 100,
      sheet: sheet,
      titleBlock: titleBlock,
      layers: layers(),
      entities: entities,
      nextId: entities.length + 1
    };
  }

  // Example G: 10,000 x 8,000 mm room, 200 mm walls (centre lines 0..10,000 and 0..8,000),
  // 1,200 mm door in the south wall, one AHU and one floor drain, 1:50, A3 landscape.
  var exampleG = makeDoc(
    { paper: 'A3', orientation: 'landscape', customW: 420, customH: 297, scale: 50 },
    { project: 'Example G - cold room', drawnBy: '', date: '', sheetNo: 'G-01', revision: 'A' },
    [
      { type: 'wall', layer: 'walls', x1: 0, y1: 0, x2: 10000, y2: 0, t: 200 },
      { type: 'wall', layer: 'walls', x1: 10000, y1: 0, x2: 10000, y2: 8000, t: 200 },
      { type: 'wall', layer: 'walls', x1: 10000, y1: 8000, x2: 0, y2: 8000, t: 200 },
      { type: 'wall', layer: 'walls', x1: 0, y1: 8000, x2: 0, y2: 0, t: 200 },
      // door: centre x 2600, opening 2000..3200 in the south wall, leaf swings into the room
      { type: 'sym', layer: 'walls', sym: 'door', x: 2600, y: 0, rot: 180, props: { width: 1200, t: 200 } },
      { type: 'sym', layer: 'equipment', sym: 'ahu', x: 6000, y: 4000, rot: 0, props: { w: 2000, d: 1000 } },
      { type: 'sym', layer: 'equipment', sym: 'drain', x: 8000, y: 2000, rot: 0, props: { w: 300, d: 300 } },
      { type: 'dim', layer: 'dimensions', x1: 10000, y1: -800, x2: 0, y2: -800 },
      { type: 'dim', layer: 'dimensions', x1: 10800, y1: 8000, x2: 10800, y2: 0 },
      { type: 'text', layer: 'text', x: 500, y: 1200, text: 'COLD ROOM', h: 4 }
    ]
  );

  // Example L: site plot 80 m x 50 m at 1:500 on A3 landscape. Road 6 m wide across the plot,
  // lawns and paving, three shrubs, three trees, a service line and a site boundary.
  var exampleL = makeDoc(
    { paper: 'A3', orientation: 'landscape', customW: 420, customH: 297, scale: 500 },
    { project: 'Example L - site plot', drawnBy: '', date: '', sheetNo: 'L-01', revision: 'A' },
    [
      { type: 'rect', layer: 'walls', x: 0, y: 0, w: 80000, h: 50000 },
      { type: 'sym', layer: 'landscape', sym: 'road', x: 40000, y: 25000, rot: 0,
        props: { pts: [[-40000, 0], [40000, 0]], width: 6000 } },
      { type: 'sym', layer: 'landscape', sym: 'lawn', x: 20000, y: 12000, rot: 0,
        props: { pts: [[-10000, -5000], [10000, -5000], [10000, 5000], [-10000, 5000]] } },
      { type: 'sym', layer: 'landscape', sym: 'lawn', x: 62000, y: 40000, rot: 0,
        props: { pts: [[-7000, -4000], [7000, -4000], [7000, 4000], [-7000, 4000]] } },
      { type: 'sym', layer: 'landscape', sym: 'paving', x: 62000, y: 12000, rot: 0,
        props: { pts: [[-6000, -3000], [6000, -3000], [6000, 3000], [-6000, 3000]] } },
      { type: 'sym', layer: 'landscape', sym: 'shrub', x: 5000, y: 44000, rot: 0, props: { dia: 1500 } },
      { type: 'sym', layer: 'landscape', sym: 'shrub', x: 7500, y: 44000, rot: 0, props: { dia: 1500 } },
      { type: 'sym', layer: 'landscape', sym: 'shrub', x: 10000, y: 44000, rot: 0, props: { dia: 1500 } },
      { type: 'sym', layer: 'landscape', sym: 'tree', x: 16000, y: 42000, rot: 0, props: { dia: 5000 } },
      { type: 'sym', layer: 'landscape', sym: 'tree', x: 26000, y: 43000, rot: 0, props: { dia: 4000 } },
      { type: 'sym', layer: 'landscape', sym: 'tree', x: 46000, y: 42000, rot: 0, props: { dia: 4500 } },
      { type: 'line', layer: 'services', x1: 2000, y1: 2000, x2: 78000, y2: 2000 },
      { type: 'dim', layer: 'dimensions', x1: 0, y1: -2000, x2: 80000, y2: -2000 },
      { type: 'text', layer: 'text', x: 0, y: -6000, text: 'SITE PLAN - EXAMPLE', h: 4 }
    ]
  );

  UA.registerExample('cad', {
    id: 'G',
    name: { ar: 'G: غرفة تبريد 10 × 8 م، جدران 200 مم، 1:50، A3 أفقي', en: 'G: cold room 10 m x 8 m, walls 200 mm, 1:50, A3 landscape' },
    data: exampleG
  });
  UA.registerExample('cad', {
    id: 'L',
    name: { ar: 'L: موقع لاندسكيب 80 × 50 م، طريق ونجيل وأشجار، 1:500، A3 أفقي', en: 'L: landscape site plot 80 m x 50 m, road, lawns, trees, 1:500, A3 landscape' },
    data: exampleL
  });
})();
