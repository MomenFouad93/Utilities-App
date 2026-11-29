# Utilities App

Offline engineering calculator and drawing tool for pharmaceutical plant utilities. Arabic and English. No install, no server, no network.

**Live:** https://momenfouad93.github.io/Utilities-App/
**Single file:** `dist/utilities-app.html` (download and open by double-click; works offline).

## Sections

| Section | What it does |
|---|---|
| Drawing and layout | AutoCAD-style drafting: line, polyline, rectangle, circle, arc, curve, polygon, freehand, walls, doors, windows, dimensions, text; move, copy, rotate, mirror, scale, offset, trim, explode, measure; typed lengths and angles (3000, 3000<45, @dx,dy), command line and shortcuts (L, PL, C, A, M, CO, RO, TR...), Ortho F8, object snap F3, grid snap F9, window and crossing selection; equipment and landscape symbols; scale-true PDF and SVG export |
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
