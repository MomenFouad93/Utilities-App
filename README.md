# Utilities App

Offline engineering calculator and drawing tool for pharmaceutical plant utilities. Arabic and English. No install, no server, no network.

**Live:** https://momenfouad93.github.io/Utilities-App/
**Single file:** `dist/utilities-app.html` (download and open by double-click; works offline).

## Sections

| Section | What it does |
|---|---|
| Drawing and layout | Laptop workspace like AutoCAD: ribbon (Home, Annotate, Insert, Utilities, View), Properties / Layers / Blocks palettes, command line with history, status bar (GRID F9, ORTHO F8, POLAR F10, OSNAP F3), focus mode. Draw: line, polyline, rectangle, circle, arc, ellipse, curve, polygon, freehand, walls, doors, windows, text, multiline text, hatch. Modify: move, copy, rotate, mirror, scale, stretch, offset, trim and extend (all shapes), fillet, chamfer, break, join, array (rectangular and polar), explode, match properties, grips. Blocks (create, insert, rename, explode) and groups. Layer manager (colour, linetype, lineweight, on/off, lock). Dimensions: aligned, linear, angular, radius, diameter, leader. DIST, AREA, LIST, ID. Ctrl+C/V/A, typed lengths and angles. DXF export and import (AutoCAD R12); open PDF drawings as editable objects or as an image to trace (pdf.js, Apache 2.0, in vendor/pdfjs); DWG: save as DXF first. Utilities: 45 symbols (valves, instruments, chiller, boiler, pumps, AHU, ...), service layer set, equipment list CSV, room schedule CSV. Scale-true PDF and SVG |
| Psychrometrics | Air state from temperature and RH: humidity ratio, dew/frost point, enthalpy, density |
| Cold room load | Envelope, door infiltration, product, internal and defrost loads; required capacity; panel thickness comparison; panel take-off; warm-side condensation check; negative-room notes |
| Refrigeration | Swept volume; compressor selection from an imported CSV catalog (coverage, filters, cross-reference); evaporator and condenser sizing with air density; heat pump COP against the Carnot limit; superheat and subcooling audit; report |
| HVAC loads | Block load, supply air, ACH; cleanroom ACH and recovery time |
| Electrical | Load schedule with per-item current, import of cold room and refrigeration loads, transformer rating, voltage drop, power factor correction |
| BMS simulation | Lumped room with PI temperature and proportional humidity control |
| Qualification | IQ/OQ/PQ protocol templates for five system types, filled with design values from the other sections |

Every section has worked examples. Results show the formula, each step and the assumptions. Values are preliminary engineering estimates, not design data; the app ships no manufacturer data.

## Run

Open `index.html` in a browser (file:// works), or the live link above.

## Test

```
node --test tests/*.test.js          # engine and regression tests (Node 22)
# browser self-test: open index.html?selftest=1#home and read #selftest-report
```

## Build the single file

```
node scripts/build-single.js         # writes dist/utilities-app.html
```

## Publish

GitHub Pages serves the `gh-pages` branch. After a change on `main`: `git push origin main:gh-pages`.

## Docs

- `docs/SPEC.md`: formulas, defaults and example inputs (the source of truth)
- `docs/CONTRACT.md`: code structure and file ownership
- `docs/consultant-review.md`, `docs/requirements-review.md`, `docs/qa-report.md`: independent reviews
- `docs/reference-review.md`: what was taken from the reference tool (methods only)
- `docs/benchmark.md`: market benchmark
