# Build contract

Read this file and `docs/SPEC.md` before writing any code. Both are binding.

## 1. Runtime rules
- Vanilla JS (ES5/ES2017 style, no modules, no `import`), HTML and SVG only. No CDN, no npm
  packages, no build step. The app must open from `file://` and from GitHub Pages.
- Plain `<script>` tags, global namespace `window.UA`. Do not add globals outside `UA`
  except the IIFE wrapper pattern used in `js/core/ua.js`.
- `fetch()` is forbidden (fails on `file://`). Example data is inline JS.
- No emojis in the UI. Use text labels, or simple geometric unicode glyphs if an icon is needed.
- Mobile first: must work at 390 px width. Use Pointer Events for drag, not mouse-only events.
- Every button must do something visible or be removed. Dead buttons are a failure.
- All UI strings go through `UA.t(key)`. Add keys with `UA.addStrings('ar', {...})` and
  `UA.addStrings('en', {...})`. Key prefix = module id, e.g. `coldroom.title`.
  Arabic is the default (RTL). Both languages must exist for every key.
- Engineering notation (symbols, formulas, units) stays English in both languages.
- Do not use Servier branding, logos or colours. This is a general tool.
- Do not copy any third-party app's UI, text, icons or layout. Use only the engineering methods in SPEC.md.

## 2. Core API (already written in `js/core/ua.js`, read it)
- `UA.registerModule({id, titleKey, icon?, order, mount(el, ctx)})`. `mount` receives an empty `el`.
  Re-render by replacing children of `el`. Use `ctx.rerender()` to rebuild the shell if the language changes.
- Helpers: `UA.h(tag, attrs, ...children)`, `UA.field({id,label,value,unit,min,max,help,onChange})`,
  `UA.select({...})`, `UA.button(label, onClick, variant)`, `UA.card(title, ...children)`,
  `UA.resultTable(rows)`, `UA.stepsBlock(steps)`, `UA.warnings(list, kind)`,
  `UA.toast(msg)`, `UA.download(name, data, mime)`, `UA.fmt(n, digits)`, `UA.num(input)`.
- Persistence: `UA.storage.get(key, def)` / `UA.storage.set(key, val)`. Keys are namespaced `ua.`.
- Examples: `UA.registerExample(moduleId, {id, name, data})`. `data` is the exact input object
  the module's form consumes. The module shows a "Load example" select that fills the form.
- Shared CSS classes live in `css/app.css`: `.card .grid-2 .grid-3 .row .field .input .btn .btn-primary .btn-ghost .btn-danger .result-table .steps .alerts .badge .tabs .tab .table-wrap .data-table .page-head`.
  Owners may add styles only in their own css file.

## 3. Calculation engine contract
- Pure functions, no DOM, no `window` access beyond attaching to `UA.calc.<namespace>`.
- Return shape for each main calc: `{ ok: true, value, unit, steps:[{label, formula, value, unit}], warnings:[{key, vars}] , ...extra }`.
  On bad input return `{ ok:false, errors:[{key, vars}] }`. Never throw for user input errors.
- Numbers are plain JS numbers in SI. No string inputs inside the engine.
- Each module, after a successful calc, saves its key results for the Qualification section:
  `UA.storage.set('last.<moduleId>', {label:'…', values:{name: number}, units:{name:'kW'}, when: new Date().toISOString()})`.
  Qualification reads these keys (SPEC 7); `tests/v13-fixes.test.js` fails if a basis key is not stored. The electrical import reads
  `last.coldroom` (fans_kW, lights_kW, defrost_kW, Pelec) and `last.refrig` (P_kW, model) (SPEC 7.1).

## 4. File ownership (one owner per file, nobody else edits it)

| Owner | Files |
|---|---|
| lead (Claude) | `index.html`, `css/app.css`, `js/core/*`, `js/modules/home.js`, `js/modules/qualification.js`, `js/examples/qualification.js`, `tests/load-engine.js`, `tests/v13-fixes.test.js`, `scripts/*`, `dist/*`, `README.md`, `docs/*` (except below), git |
| calc-thermal | `js/calc/psychro.js`, `js/calc/loads.js`, `js/calc/refrig.js`, `js/calc/takeoff.js`, `js/modules/refrig.js`, `js/examples/refrig.js`, `tests/refrig.test.js`, `js/modules/psychro.js`, `js/modules/coldroom.js`, `js/modules/hvac.js`, `js/examples/psychro.js`, `js/examples/coldroom.js`, `js/examples/hvac.js`, `css/calc.css`, `tests/psychro.test.js`, `tests/loads.test.js` |
| calc-power | `js/calc/electrical.js`, `js/calc/bms.js`, `js/modules/electrical.js`, `js/modules/bms.js`, `js/examples/electrical.js`, `js/examples/bms.js`, `css/power.css`, `tests/electrical.test.js`, `tests/bms.test.js` |
| cad | `js/pdf/pdfwriter.js`, `js/cad/symbols.js`, `js/cad/editor.js`, `js/cad/draft.js`, `js/cad/dxf.js`, `js/cad/report.js`, `js/cad/commands.js`, `js/cad/canvas.js`, `js/cad/pdfimport.js`, `vendor/pdfjs/*` (pdf.js, Apache 2.0), `tests/pdfimport.test.js`, `tests/draft.test.js`, `tests/model-v15.test.js`, `tests/edit-v15.test.js`, `tests/dxf.test.js`, `tests/symbols-v15.test.js`, `js/modules/cad.js`, `js/examples/cad.js`, `css/cad.css`, `tests/pdf.test.js`, `tests/cad.test.js` |
| rnd | `docs/benchmark.md` only |
| consultant | `tests/fixtures/expected.json`, `tests/consultant.test.js`, `docs/consultant-review.md` only |
| qa | `docs/qa-report.md` only |
| reviewer | `docs/requirements-review.md` only |

Rules
- Do not run git. The lead commits and pushes.
- Do not edit a file you do not own. If you need a change in another owner's file, write the
  request in your final report.
- `index.html` already loads every file listed above. Do not edit it.
- Test files run with `node --test tests/*.test.js` (on Node 22 the bare directory form `node --test tests/` fails). Load engine code through `tests/load-engine.js`
  (`const UA = require('./load-engine.js')()`), which evaluates the core and calc files in order.

## 5. Module ids and order
`home`(0), `cad`(10), `psychro`(20), `coldroom`(30), `refrig`(35), `hvac`(40), `electrical`(50), `bms`(60), `qualification`(70).
- refrig: التبريد: اختيار الضاغط والمبخر والمكثف والتدقيق / Refrigeration: compressor selection, coils, audit
Module titles (translations owned by the module author, keys `<id>.title`):
- cad: الرسم والمخطط / Drawing and layout
- psychro: السايكرومتري / Psychrometrics
- coldroom: غرفة التبريد / Cold room load
- hvac: أحمال التكييف / HVAC loads
- electrical: الأحمال الكهربائية والمحول / Electrical loads and transformer
- bms: محاكاة BMS / BMS simulation
