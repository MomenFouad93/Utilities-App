# QA report: Utilities Engineering App

**Date:** 2026-11-29
**Tester:** independent QA agent. I did not build this app.
**Builds tested:**
- `index.html`, loaded from file://.
- `dist/utilities-app.html`, loaded from file://. Before testing I rebuilt it into /tmp with a copy of `scripts/build-single.js`. The copy is byte-identical to the committed `dist/`, so the dist is current with the sources.

**Method:**
- Headless Google Chrome driven over the DevTools Protocol from Node 22.
- Page hooks recorded print, downloads, toasts, uncaught errors and unresolved `UA.t` keys.
- Canvas input used real `Input.dispatchMouseEvent` and `Input.dispatchTouchEvent`.
- Every section was tested in Arabic and English, at 1366x768 and 390x844.

Scripts are in `/tmp/qa-scripts` and raw results in `/tmp/qa-out`. Both are temporary and live outside the repo. I edited no app file.

## Summary verdict

**Not ready for delivery: 1 critical and 5 major defects.**

The app is stable. Across about 1,500 scripted actions there were:
- zero JavaScript exceptions;
- zero console errors;
- zero dialogs;
- zero raw i18n keys.

No NaN, Infinity or `undefined` appeared anywhere in the UI. Every button does something, except ones that are correctly disabled or already in their target state. The CAD section passed every test I ran. Psychro, HVAC, electrical and BMS computed all examples correctly and rejected bad input with clear messages.

Defects that block delivery:
- **Critical:** The cold room panel take-off can't be used. Its panel-width input is never rendered, so no take-off can be computed from the UI.
- **Major:**
  - The app opens on Drawing (CAD) instead of Home, and Home is the last nav link.
  - Four Qualification defects:
    - The type and phase selects show the wrong values after loading an example.
    - Two design-basis values never fill in.
    - The free-text fields open a numeric keypad on phones.
    - The printed protocol on A4 cuts off the Verdict, Signed-by and Date columns.

The built-in self-test (`?selftest=1`) reports `SELFTEST PASSED` on both builds even though the take-off defect is present. It does not detect missing inputs, so it can't serve as a release gate.

| Severity | Count |
|---|---|
| Critical | 1 |
| Major | 5 |
| Minor | 12 |

`node --test tests/*.test.js`: 219 tests, 219 pass, 0 fail, 0 skipped (about 1.0 s).

## Defect table

| ID | Sev | Section | Steps to reproduce | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| D01 | Critical | Cold room | 1. Open `#coldroom` (either build, either language).<br>2. Load example A (or keep the defaults).<br>3. Click Calculate.<br>4. Scroll to "Panel take-off". | A panel-width field appears. Entering 1.15 m gives the take-off counts. | The card contains only the note "Enter the panel width to compute the take-off." There is no input (`#cr-pw` is absent, 0 inputs in the card), so the take-off can never be computed. The task's 1.15 m check can't be run from the UI. Engine-only check: `UA.calc.takeoff.panels({L:10,W:10,H:3,pw:1.15,doorW:1.2,doorH:2.1})` returns 35 wall, 9 ceiling and 9 floor panels, 327.75 m², U-profile 38.80 m, junction 40.00 m, door 2.52 m². These are correct. | Cause: `js/modules/coldroom.js` `takeoffCard()` appends the field to `body` (line 612) and then calls `redraw()` (line 616). `redraw()` starts with `body.innerHTML = ''` (line 581), which deletes the field. Card HTML: `<section class="card"><h2>Panel take-off</h2><div class="stack"><ul class="alerts alerts-info">…` with no input. Data: `/tmp/qa-out/t2-*.json` → `R.coldroom.takeoffInputs = 0`. |
| D02 | Major | Shell / Home | Open `index.html` or the dist file with no hash. | Home is the landing page and the first nav link. The contract gives `home` order 0. | The app opens on `#cad` (Drawing). Home is the last nav link. At 390 px it is off-screen in the horizontally scrolling nav, and at 1366 px in English it sits at x = 1452–1536 (viewport 1366). An unknown hash such as `#nope` also shows CAD. | `js/core/ua.js:22`: `(a.order \|\| 99)` turns order 0 into 99. Runtime order: `cad:10,…,qualification:70,home:0`. |
| D03 | Major | Qualification | 1. Open `#qualification`.<br>2. Pick "Example: electrical, OQ".<br>3. Click Load example. | The System type select shows Electrical and the Phase select shows OQ, matching the table. | The selects still show Cold room / IQ. The table shows the EL-OQ rows and the CSV file name is `protocol-electrical-OQ.csv`, so the screen contradicts the data. Reloading the page corrects it. | `sysSel` and `phaseSel` are built once outside `render()` (`qualification.js:250-259`). Before reload: `{type:"coldroom", phase:"IQ", firstId:"EL-OQ-01"}`. After reload: `{type:"electrical", phase:"OQ"}`. |
| D04 | Major | Qualification | 1. Open `#electrical` and `#bms` (both calculate on open).<br>2. Open `#qualification`.<br>3. Choose System type Electrical, then BMS. | "Transformer rating" and "Max deviation" show the calculated values. | Both always show "Not calculated yet. Open section", in the value column with the unit kVA or K and no link. Demand (S_total) does fill in. | `qualification.js:155-156` reads `transformer` and `maxDev`. Electrical stores `S_rating` (`electrical.js:341`). BMS stores `T_final`, `Qcool_*`, `energy_cool_kWh` and `alarm_events`, but no `maxDev`. |
| D05 | Major | Qualification (mobile) | 1. Open `#qualification` on a phone.<br>2. Tap Project name, System tag or URS reference. | A text keyboard opens. | The fields carry `inputmode="decimal"`, so phones show a numeric keypad. On iOS that pad has no letters, so the project name and tag can't be typed. | They use `UA.field` (`qualification.js:268-270`), which hard-codes `inputmode: 'decimal'` (`ua.js:123`). Checked: `#q-project.getAttribute('inputmode') === "decimal"`. |
| D06 | Major | Qualification print (also refrigeration print) | 1. Open `#qualification`.<br>2. Click "Print / save as PDF". I emulated this with `Page.printToPDF` at A4 portrait. | The protocol prints with every column, without app chrome. | The Verdict, Signed by and Date columns are missing from the printed PDF (the table has min-width 720 px inside a scroll wrapper). The nav bar with its scrollbar, the language button and all buttons are printed too. There is no `@media print` rule in any CSS file. The refrigeration print is 4 pages of the full form, including buttons. | `/tmp/qa-out/print-qualification.pdf`: `pdftotext` finds no "Verdict" or "Signed". Screenshot: `/tmp/qa-out/printQ-1.png`. `grep "@media print" css/*` finds nothing. |
| D07 | Minor | Refrigeration | 1. Use a fresh state, or load example R3 (which has no catalog).<br>2. Click "Download results CSV". | Either no download with a message, or a file with data. | `refrig-selection.csv` downloads at 51 bytes: BOM plus header only. An error is shown in the section, but the empty file is still downloaded. The CSV also covers only the selection table, not swept volume, coils, audit or project fields. | Log entries "refrig: CSV on fresh state" and "R3 CSV (no catalog)": 51 B. The R1 CSV has 3 data rows (202 B). |
| D08 | Minor | Refrigeration | 1. Load example R3.<br>2. Click "Calculate evaporator and condenser". | The condenser heat Qk = 13.5 kW is shown with the condenser result. | Section 2 shows only area (62.50 m² evaporator, 45.00 m² condenser), air flow and ACH. Qk 13.50 kW appears only in section 4's summary, and only after clicking Print. | R3 section text and report text in `t2-index-en.json`. |
| D09 | Minor | Refrigeration | Example R1 with maximum coverage set to −5, or example R2 with superheat lower target 20 (upper is 15). | A validation error. | The negative value is accepted. Every model, including SA-10 at 113 %, is shown as "Oversized", with the warning "No model between 100 % and -5 %". Min greater than max is accepted: "Superheat 8 K is outside the target (20 to 15 K)". | `R.refrig.invalid` in `t2-*.json`. |
| D10 | Minor | Refrigeration, electrical | Clear evaporator K, condenser ΔT, P_elec or T0 (refrigeration), or enter target PF 1.2 (electrical). | The message names the field as labelled on screen. | Messages use engine variable names: "Invalid or non-positive value: K / dT / dTair / P / Q", which are the same for evaporator and condenser, and "PF2 is not valid or out of range", while the label is "Target PF for correction". "Non-positive" is also wrong for blank T0 or Ts, because negative temperatures are valid (R2 uses T0 = −10). The same happens in Arabic. | `R.refrig.invalid` and `R.electrical.invalid`. |
| D11 | Minor | BMS | Set V to blank, `abc` or `1,000` (or C_th to `1,000`) and click Run. Separately, set dt to 1000. | "must be a valid number". For dt, a stability message. | "V must be greater than 0." (and "C_th must be greater than 0.") for text input. The key `bms.err.num` exists but isn't used for these. dt = 1000 gives "Humidity calculation is not valid for these values." instead of the dt-limit guidance (limit 33.3 s). | `R.bms.invalid`. |
| D12 | Minor (needs engineering review) | Cold room | Example A (T_room −20 °C) → Calculate → "Negative room notes". | The note matches the engine's freezing condition. | Note 3 reads "Check that T_fp is below T_room". The engine counts latent and freezing load only when T_fp > T_room (`loads.js:193`), so the note appears to state the inverse. Arabic `coldroom.neg.3` says the same. | `coldroom.js:370, 393` |
| D13 | Minor | Arabic UI | Switch to Arabic and visit each section. | All UI text is in Arabic, except engineering notation. | Still in English:<br>- The footer disclaimer and brand name ("Utilities Engineering"), which are static in `index.html`.<br>- The CAD example names (G and L).<br>- The Qualification basis labels: Demand, Transformer rating, Design load, Envelope load, Total load, Supply air, Max deviation.<br>- The Qualification CSV headers "ID" and "Test", and the test descriptions in the CSV, which always use the English text `r[2]`. | `t7-arabic-leaks` output and `qualification.js:153-157, 322-325` |
| D14 | Minor | Electrical, BMS | 1. Change V_LL to 380 (electrical) or V to 77 (BMS).<br>2. Reload the page. | Inputs are kept, as in the other sections. | Values reset to example D and E (400 and 50). They survive navigation and language switches, which use in-memory state, but not a reload. Psychro, cold room, HVAC, refrigeration, qualification and CAD all keep their inputs. The UI makes no claim either way, but a typed load schedule is lost on reload. | `t6-index.json` → `reload` |
| D15 | Minor | Electrical | Click "Add load". | The new row is added and the existing results stay. | All results are replaced by "Row 6: kW_out must be a number, 0 or more." until a kW value is typed. | `R.electrical.afterAdd` |
| D16 | Minor | All calculation sections | Compare displayed results with input rules. | Consistent number formats. | Results show comma thousands separators (5,964 m3/h; 2,338.8 Pa; 10,800 steps), but inputs reject "1,000" and read "20,5" as 20.5. A value copied from a result back into a field is rejected. Units are also mixed in the steps: m3/h and m³/h, degC and °C, m2 and m². | Psychro steps, refrigeration R3 text |
| D17 | Minor | Nav (desktop) | Open in English at 1366 px. | All section links visible. | The nav content is 1546 px wide in a 1351 px box. The last links need horizontal scrolling of the nav bar, with only a thin scrollbar as a cue. Home (D02) is the one fully hidden. | Nav link rects in `t10`/debug output |
| D18 | Minor | Cold room | Example A with T_room = 30 (above T_out 25) → Calculate. | A warning that the room is warmer than ambient, or rejection. | The result is accepted with envelope load −0.47 kW and Q0 2.11 kW. The warning list includes "No product load entered (product mass or load is zero)" even though m_day is 1000. | `R.coldroom.invalid["#cr-tRoom=30"]` |

## Requested checks: results

1. **Navigation, both builds, both languages, both viewports:**
   - Every nav link reached its section, with the correct hash and active state.
   - No section was blank (shortest was psychro, about 330 characters before calculating).
   - 0 exceptions and 0 raw i18n keys, both from the `UA.t` hook and from a visible-text scan.
   - `lang` and `dir` switch correctly (ar/rtl and en/ltr).
   - See D02, D13 and D17.
2. **Examples:** every example in every section was loaded, calculated and found finite. Results by section:
   - **Psychro, R20:** W 0.007262, Tdp 9.27 °C, h 38.55 kJ/kg.
   - **Cold room, A:** Q0 15.42 kW, design load 10.28 kW, U 0.222.
   - **HVAC:** B gives 18.98 kW design load, V_sup 0.800 m³/s and ACH 9.6. C gives ACH 36.0 and recovery 7.68 min.
   - **Electrical, D:** S_total 29.63 kVA, 50 kVA transformer, ΔV 0.71 % (pass), Q_c 5.14 kvar.
   - **BMS:**
     - E: T_final 25.333 °C, matching the example name.
     - E2: 24.222 °C.
     - F: 22.000 °C.
     - Each draws 4 polylines with no NaN in the SVG points.
   - **Refrigeration and Qualification:** see check 6 and D03.
   - **CAD:**
     - G: 10 entities.
     - L: 14 entities.

   Warnings render as text lists (`ul.alerts`).
3. **Every button:** 126 buttons were clicked from a fresh reload, per section and state, for index EN, index AR and dist EN.
   - Ten showed no visible effect, and each was expected:
     - Undo and Redo while disabled;
     - the Select tool or the Block tab when already active;
     - Fit or Load example when the view or document was unchanged;
     - Calculate compressor re-rendering an identical result.
   - Downloads all had file names and content, except D07.
   - Print was called by refrigeration and Qualification.
   - The Qualification "Clear form" two-step reset works: the button changes to "Tap again to confirm", then clears the rows.
4. **Invalid input** (blank, letters, `1,000`, negatives, out-of-range) on 4 to 11 fields per section:
   - There were no crashes and no silent NaN.
   - Psychro, cold room and HVAC show a field-level message plus a summary.
   - Electrical and BMS show error lists.
   - `1,000` is rejected everywhere, and `20,5` is read as 20.5.
   - CAD numeric fields toast "Enter a positive value in mm" and revert.
   - See D09, D10, D11 and D18 for message quality and gaps.
5. **Cold room:**
   - The take-off card appears but has no input (D01). The 1.15 m counts could only be checked at engine level, and they are correct.
   - The negative-room notes appear at −20 °C and disappear at +2 °C.
   - CSV export is 2,522 bytes, with inputs, results and the thickness table.
6. **Refrigeration:**
   - **R1:**
     - SA-10 is selected at 112.5 % (displayed as "113 %"; 112.5 in the CSV).
     - Vb is 16.39 m³/h.
     - The cross-reference lists SA-10.
   - **R2:** superheat 8.0 K and subcooling 4.0 K, with no warnings.
   - **R3:**
     - Evaporator 62.50 m², air 5,964 m³/h, ACH 19.9.
     - Condenser 45.00 m².
     - Qk 13.50 kW appears only in the report (D08).
   - **CSV:** R1 has 3 data rows (D07 covers the empty case).
   - **Print:** `window.print` was called once per click (D06 covers the printed output).
7. **CAD**, tested in index EN at 1366, dist AR at 1366 and index EN at 390, with mouse and touch input:
   - Room, wall, line and dimension (two taps), door, window, text, palette tap-to-place and palette drag-and-drop each added exactly one entity to the stored document.
   - Delete-selected, rotate, undo, redo, Ctrl+Z, the delete tool, the move tool, pan drag, wheel zoom and the +/− buttons all work.
   - Settings validation, grid, custom paper, layer visibility and the title block all persist.
   - Exports:
     - SVG files are 5.1 to 5.9 KB and parse as XML.
     - PDF files are 6.8 to 9.4 KB, start with `%PDF-1.4`, end with `%%EOF`, and pass `qpdf --check`. `pdfinfo` reports A3 and 1 page.
     - Rasterising the G-example PDF and my drawing's PDF showed the correct plan, title block and scale bar.
     - JSON files are 2.1 to 4.2 KB.
   - The JSON round trip through the file input restored 8 of 8 entities.
   - A malformed JSON file shows "The file is not a valid drawing project (JSON)."
   - The document survives a reload.
8. **Layout at 390 px**, in both languages, after results render:
   - No horizontal page overflow in any section (scrollWidth equals innerWidth).
   - No element outside the viewport except inside scroll containers.
   - No overlapping controls.
   - No buttons smaller than 32 px.
   - Data tables (electrical, refrigeration model table, Qualification) sit in `.table-wrap` scroll containers.
   - Result tables (`.result-table`) have no wrapper, but none exceeds the width (302 to 339 px).
   - The nav scrolls horizontally (D17).
   - Screenshots: `/tmp/qa-out/shot-index-{ar,en}-<section>.png`.
9. **Persistence:**
   - Reload keeps form values in psychro, cold room, HVAC, refrigeration (including report text), Qualification (header, row criterion, verdict and date) and CAD.
   - Electrical and BMS don't keep them (D14).
   - The HVAC active tab isn't kept; it always reopens on Block load.
   - The language choice, made by a real click on the toggle, persists across reload.
   - Corrupt localStorage (bad JSON, wrong types) was tolerated in cold room, CAD, refrigeration and Qualification, with no exceptions.
10. **Unit tests:** 219 tests, 219 pass, 0 fail.

## Coverage: tested versus not tested

**Tested:**
- Everything listed above, on both builds, in AR and EN, at 1366 and 390.
- Dist rebuild equivalence.
- The default route and unknown hash.
- The language toggle by a real mouse click.
- Touch input via CDP touch events.
- Long BMS run at the step limit: 997,200 steps in about 95 ms, with no freeze.
- Printing via `Page.printToPDF`.

**Not tested, or only partly tested:**
- **Real print dialog and real saving to disk.** `window.print` and the download anchor were intercepted. Downloaded content was read from the Blob, and printed output was simulated with `Page.printToPDF` (Chrome, A4).
- **Real iPhone or iOS Safari and Android devices.** Mobile was emulated with Chrome device metrics and touch emulation. The iOS keypad effect in D05 is inferred from `inputmode`, not observed.
- **Cold room take-off counts through the UI** (blocked by D01). I verified them at engine level only.
- **Other browsers** (Firefox, Safari) and GitHub Pages hosting. Only file:// was tested.
- **Engineering correctness beyond the documented examples.** Values were compared with the example comments and SPEC figures quoted in the example files, not with an independent standard. D12 needs a domain owner's judgement.
- **Screen readers and accessibility** were not audited beyond tap-target size.

**Notes:**
- A git worktree `/home/claude/ua-work` appeared during testing. Its code is identical to `/home/claude/utilities-app`; the only difference is an extra `docs/requirements-review.md`. All testing used `/home/claude/utilities-app`.
- The built-in self-test passed on both builds despite D01. Don't use it as a release gate.

---

## Regression pass (3db34c7)

**Date:** 2026-11-29
**Scope:** I re-ran the first-pass scripts in `/tmp/qa-scripts`, plus new scripts for the new features (t13 to t16). I edited no app file and ran no git commands.

The code tested is what is checked out in `/home/claude/utilities-app`, which the coordinator identified as commit 3db34c7. I didn't run git, so the commit hash itself is unverified. I rebuilt `dist/` into /tmp with a copy of the build script, and it is byte-identical to the committed `dist/utilities-app.html` (417,947 bytes).

### Verdict

**Almost ready. One new major defect blocks delivery.**

- 17 of the 18 first-pass defects are fixed. D16 is partly fixed: two strings still use ASCII units.
- All requested new features work as specified, in both languages and both builds.
- Across the full re-run, on both builds, in AR and EN, at 1366 and 390, I found:
  - 0 exceptions;
  - 0 console errors;
  - 0 dialogs;
  - 0 raw i18n keys;
  - no NaN or undefined in the UI;
  - no dead buttons;
  - no page overflow.
- `node --test tests/*.test.js`: **234 tests, 234 pass, 0 fail, 0 skipped.**

**The blocker is N1, introduced by the D06 print fix.** In the printed refrigeration report, the model selection and cross-reference tables collapse: the Capacity, Power, Vb and Status columns become about 22 px wide, and their values print one character per line. The selection result is unreadable on paper and in the PDF. This is likely a small CSS fix (see N1).

| Status | Count |
|---|---|
| Fixed | 17 |
| Partly fixed | 1 (D16) |
| Not fixed | 0 |
| New, major | 1 (N1) |
| New, minor | 3 (N2, N3, N4) |

### D01 to D18 re-test

| ID | Status | Evidence |
|---|---|---|
| D01 | **Fixed** | The take-off card now has `#cr-pw` (1 input). With Example A and 1.15 m the result is 36 wall, 9 ceiling and 9 floor panels, 331.20 m², U-profile 38.80 m, junction 40.00 m and door 2.52 m². `1,15` gives the same result. The "Example H: 1.15 m panels" button sets pw = 1.15 and shows the same counts. Blank, `abc`, `0`, `-1` and `1,000` show "Enter the panel width to compute the take-off." Index and dist, AR and EN. |
| D02 | **Fixed** | With no hash, the app opens on `#home` and Home is the first nav link. Order: `home:0,cad:10,…,qualification:70`. An unknown hash shows Home. Both builds. |
| D03 | **Fixed** | After loading the Q2 example, the selects show Electrical and OQ, matching the EL-OQ rows, both before and after reload. |
| D04 | **Fixed** | Electrical shows "Transformer rating 50.00 kVA". With BMS Example F, Qualification shows "Final simulated temperature 22.00 °C" and "Largest excursion after band entry 0.50 K". HVAC shows Air changes 9.59 1/h. The new type "Refrigeration circuit / compressor" (IQ 5 rows, OQ 4, PQ 2) shows Q0, compressor power and swept volume after a refrigeration calculation. Its CSV is `protocol-refrig-PQ.csv`. See N2 for one wording case. |
| D05 | **Fixed** | `#q-project` now has `inputmode="text"`. |
| D06 | **Fixed for Qualification** (see N1 for refrigeration) | The A4 PDF (`Page.printToPDF`) has all 7 columns (ID, Test, Acceptance criterion, Actual result, Verdict, Signed by, Date), and the nav, top bar and buttons are hidden. Under print media, no nav, header or button is visible in any section. |
| D07 | **Fixed** | With no results, clicking CSV shows the toast "No results to export yet. Calculate at least one section." and downloads nothing. With results it downloads `refrigeration-results.csv`: R1 is 395 B, with Q0, best fit, Vb and the model rows. After R3 + R4 it includes the coil, Qk and heat-pump results. |
| D08 | **Fixed** | The R3 condenser card shows "Heat rejected at the condenser 13.50 kW". |
| D09 | **Fixed** | Maximum coverage −5 gives "Maximum accepted coverage must be 100 % or more." A superheat lower target of 20 above an upper target of 15 gives "Superheat: lower target must not be greater than Superheat: upper target." |
| D10 | **Fixed** | Messages now use the on-screen labels, for example "Invalid or non-positive value: Evaporator heat transfer K", "Condenser temperature difference ΔT_k" and "Target PF for correction is not valid or out of range". A blank T0 gives "Enter a number: Evaporating temperature T0 (from gauge)". |
| D11 | **Fixed** | Blank or `abc` V gives "V must be a valid number." `1,000` for C_th gives "C_th must be a valid number." dt = 1000 gives "The simulation diverged: dt = 1000 s is above the approximate stability limit 33.3 s … Reduce dt." |
| D12 | **Fixed** | Note 3 now reads "If the product freezes in the room (T_fp above T_room), check that the latent heat and below-freezing cp are entered…". The Arabic note matches. |
| D13 | **Fixed** | In Arabic, these are now translated: the footer, the brand ("تطبيق المرافق الهندسية"), the CAD example names, the Qualification basis labels, the CSV headers and the CSV test text. The Arabic scan only finds formula notation (Hyland-Wexler, the BMS stride formula), which is acceptable. |
| D14 | **Fixed** | Electrical V_LL 380 and BMS V 77 survive a reload on both builds. All other sections still persist, and corrupt storage is still tolerated. |
| D15 | **Fixed** | Adding a load leaves the results in place with no error alert. |
| D16 | **Partly fixed** | The thousands separators are gone (5538, 2338.8, 10800), and units show m², m³/h and °C. Two strings still use ASCII: the psychro dew-point step formula "bisection -60 to 60 degC, tol 0.01 degC" (`js/calc/psychro.js:116`), and the cold room warning "U_panel = 0.222 W/m2K is used as a placeholder" (`js/modules/coldroom.js:325`). |
| D17 | **Fixed** | At 1366 px in English every nav link fits, ending at x = 1129 of 1366. The labels are now "Refrigeration" and "Electrical". |
| D18 | **Fixed** | T_room 30 above T_out 25 now warns: "Room temperature (30 °C) is not below outside (25 °C): the envelope load turns negative and this is not a cold room. Check the inputs." |

### New features

Each feature below was tested on index in EN and AR, and on dist in EN, unless noted otherwise.

| Feature | Result | Evidence |
|---|---|---|
| Refrigeration section 3, heat pump, example R4 | **Pass** | Qh 13.50 kW, COP_c 2.86, COP_h 3.86, Carnot COP_h 6.26, share of Carnot 61.6 %, and 56.0 kWh/day. Tk −20 (below T0) gives "Condensing temperature must be above the evaporating temperature." With running hours blank, the other results are computed and energy per day shows "—". |
| Coil air temperature inputs | **Pass** | R3 has `rf-coilTair=0` and `rf-condTair=35`. At 0 °C the evaporator air density is 1.292 kg/m³ and the air flow is **5538 m³/h**. At 35 °C the condenser air density is 1.146 kg/m³ and the air flow is 7029 m³/h. |
| "Use Q0 from cold room" | **Pass** | Before any cold room calculation, an inline note says "No saved cold room result. Calculate the cold room first." and Q0 is unchanged. After the cold room calculation, the toast reads "Q0 = 15.81 kW taken from the cold room." and Q0 becomes 15.814, which is the cold room Q0 at outside RH 98 %. |
| Electrical "Import cold room and refrigeration loads" | **Pass** | The first click adds 3 rows (5 → 8): refrigeration compressor (Sample A SA-10) 3 kW, evaporator fans 1.5 kW and cold room lighting 0.5 kW, with the toast "3 loads added…". The second click adds nothing (8 rows) and shows "The imported loads are already in the schedule." With nothing saved, the toast says "No saved results … Calculate them first." The per-item current column fills for every row (20.3, 3.2, 13.8, 4.6, 8.7, 5.1, 2.7 and 0.8 A), and the totals update (S_total 35.56 kVA). |
| Warm-side condensation warning | **Pass** | Cold room Example A at outside RH 98 % shows "Outside panel face (24.566 °C) is colder than the outdoor dew point (24.662 °C): condensation risk on the panels…". At RH 50 % the warning is absent. |
| `?lang=en` URL parameter | **Pass** (both builds) | `?lang=en#refrig` opens in English with ltr direction and stores the choice. A later load without the parameter stays English. `?lang=ar` switches to Arabic with rtl. `?lang=fr` is ignored. Note: while `?lang=en` stays in the URL, a manual switch to Arabic reverts to English on reload. This appears to be by design ("picks the language from the link"). |
| Example H (take-off) | **Pass** | See D01. |
| Qualification "Refrigeration circuit" | **Pass** | See D04. |

### New defects

| ID | Sev | Section | Steps to reproduce | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| N1 | Major | Refrigeration print (also electrical print, EN) | 1. Open `#refrig`.<br>2. Load R1.<br>3. Click Calculate compressor.<br>4. Click "Print / save as PDF". I emulated this with `Page.printToPDF` at A4 portrait, and with print media at 794 px. | The model table prints readably. | The Model table and the cross-reference table collapse: Capacity kW, Power kW, Vb m³/h and Status are 20 to 23 px wide, and their values print one character per line (for example "A c c e p t e d" vertically). The selection result can't be read in the PDF. The same thing happens in the electrical load table in EN: the "I at full load" column is 26 px. Both languages are affected for refrigeration. | `/tmp/qa-out/print-refrig.pdf` page 3 and the screenshot `/tmp/qa-out/printR3-3.png`. The print-media scan found 24 cells under 30 px wide in refrigeration (EN and AR) and 6 in electrical (EN). Likely cause: `.result-table th { width: 40% }` (`css/app.css:124`) applies to every `th` of the multi-column `.result-table.data-table`. On screen this is masked by `white-space: nowrap` and the scroll wrapper, but the print rules (`css/app.css:179-180`) set `white-space: normal` and `width: 100%`. |
| N2 | Minor | Qualification, BMS basis | 1. Run BMS Example E (the default).<br>2. Open Qualification and choose BMS. | When the band is never reached, the basis shows that the run happened (for example "Not reached", as the BMS section shows). | "Largest excursion after band entry: Not calculated yet. Open section", which tells the user to calculate something they already did. | `R.qual.type_bms` in `t2-*.json` (EN and AR) |
| N3 | Minor | Home | Open Home in English. | "1 worked example". | "1 worked examples" (Psychrometrics, Cold room load). The badge text is hard-coded in `js/modules/home.js:59` instead of going through `UA.t`. | 390 px screenshot of Home |
| N4 | Minor (cosmetic) | Qualification print | Print the protocol on A4. | Clean column headers and IDs. | The "Verdict" header breaks mid-word ("Verdic / t"), IDs wrap as "CR- / IQ- / 01", and empty date fields print the browser placeholder "mm/dd/yyyy". | `/tmp/qa-out/printQ2p-2.png` |

### Regression sweep coverage

| Suite | Builds | Languages | Viewport | Result |
|---|---|---|---|---|
| t1: nav, blank sections, raw keys, exceptions | index, dist | AR, EN | 1366, 390 | Clean in all 72 section loads |
| t2: examples, calculations, invalid input, every named button, downloads | index, dist | AR, EN | 1366 | 281 actions per run. 0 exceptions, 0 console errors, 0 raw keys. Index and dist results are identical (0 diffs). |
| t3: click every visible button from a fresh reload | index, dist | AR, EN | 1366 | 132 buttons per run. The only no-effect clicks were disabled Undo/Redo, an already-active Select tool or Block tab, Fit or Load example with an unchanged view, and an identical re-render. No dead buttons. |
| t4: CAD (tools, drag, undo/redo, keyboard, settings, exports, JSON round trip, persistence) | index EN 1366, dist AR 1366, dist EN 390, index AR 390 | | | All pass. Every tool adds one entity. SVG files parse. PDFs pass `qpdf --check` and are A3. Round trip 8/8. |
| t8: touch input / t12: rotate | dist | EN | 390 / 1366 | Touch works (pointerType "touch"). Rotate 0° → 180° after two clicks on the selected symbol. |
| t5: layout. This run stops treating `overflow-x: hidden` ancestors as safe scroll containers, so clipped content is now flagged. | index, dist | AR, EN | 390, 1366 | No page overflow, no clipped or off-screen elements, no overlaps, no tap targets under 32 px. Result tables have no wrapper but fit (302 to 339 px at 390). |
| t6: persistence and language toggle | index, dist | EN with AR toggle | 1366 | All sections persist, including electrical and BMS. The language persists. |
| t13: print-media table check, t9: printToPDF | index | EN, AR / EN | A4 | D06 fixed. N1 and N4 found. |
| t14: new features | index EN, index AR, dist EN | | 1366 | All pass |
| t11: i18n key audit | index | | | 789 keys in AR and 789 in EN, none missing on either side, no empty values, matching placeholders. Every key literal in the calc and module code exists. |

### Corrections to the first pass

- **Rotate:** In the first pass, rotate was listed as working without a proper check, because the check read the wrong entity. It is now verified on both builds: the selected symbol's `rot` went 0 → 180 after two clicks.
- **Correctness:** "Computed correctly" in the first pass is now backed by `tests/fixtures/expected.json`. The displayed values match it for psychro (W, h, ρ, Tdp, p_ws), cold room A (U, Q_inf, Q_prod, Q_sub, Q_design, Q0), HVAC B and C (Q_coil_s, Q_total, SHR, design total, ACH 9.59, ACH 36), electrical D (P, Q, S, PF, 50 kVA, ΔV 2.84 V and 0.71 %, Q_c 5.14 kvar, corrected 0.69 %) and BMS E/E2/F (Q_cool steady state 10, 6.67 and 8 kW; first step 18 kW).
- **Layout coverage:** in the first pass, layout and persistence ran on index only. In this pass they ran on both builds.

### Still not tested

- The real print dialog and saving files to disk; print was checked with `Page.printToPDF`.
- Real iOS and Android devices.
- Browsers other than Chrome.
- GitHub Pages hosting.
- Opening the new external GitHub link on Home (`target="_blank" rel="noopener"`). It needs network access, which this environment doesn't have.

---

## Confirmation pass (7741ad6)

**Date:** 2026-11-29
**Same rules:** I edited only this report and ran no git commands.

The code is the checkout in `/home/claude/utilities-app`, which the coordinator identified as commit 7741ad6. I didn't verify the hash because I ran no git commands. My copy of the build script reproduces `dist/utilities-app.html` byte for byte (400,039 bytes).

`node --test tests/*.test.js`: **234 tests, 234 pass, 0 fail, 0 skipped.**

t1 smoke run (nav, blank sections, raw keys, exceptions, NaN/undefined):

| Builds | Languages | Viewports | Section loads | Issues |
|---|---|---|---|---|
| index, dist | AR, EN | 1366, 390 | 72 | 0 |

There were 0 exceptions, 0 console errors and 0 dialogs.

Print checks used `Page.printToPDF` at A4 portrait. I also ran a print-media scan at the A4 printable width (718 px) on index and dist, in EN and AR. I looked at the rendered PDF pages for refrigeration (EN and AR), electrical (EN) and Qualification (EN and AR).

### Verdict

**Not ready. 2 major defects remain.**

- **N6:** the printed qualification protocol clips everything typed into the table, including the verdict.
- **N5:** the electrical load import adds the same loads again after a language switch.

N1, N2, N3 and D16 are fixed. N4 is partly fixed.

### Requested items

| Item | Status | Evidence |
|---|---|---|
| N1: refrigeration R1 print | **Fixed** | The Model and cross-reference tables print with readable columns in both EN and AR. For example, the PDF text reads `SA-10 Sample A 113 % 9.00 3.00 14.0 Accepted`. No cell under 34 px wide. The rendered AR page is correct. |
| N1: electrical EN print | **Fixed** | Every column is readable, including I at full load (20.3, 3.2, 13.8, 4.6 and 8.7 A). Only the empty remove-button column touches the right edge of the card, which loses no content. |
| D06: Qualification print, 7 columns, AR and EN | **Columns fixed; content clipped (see N6)** | All 7 headers are present in EN and AR and the table fits the page. The nav, top bar and buttons are hidden. |
| N2: BMS Example E → Qualification → BMS | **Fixed** | Shows "Largest excursion after band entry: — (the last run gave no value, e.g. the band was not reached)". The Arabic text matches. The same text is reused for HVAC (see N7). |
| N3: Home "1 worked example" | **Fixed** | EN: "1 worked example" and "2 worked examples". AR: "مثال واحد محمّل" and "2 أمثلة محمّلة". |
| N4: Verdict header, IDs, empty dates | **Partly fixed** | The "Verdict" header and the IDs (CR-IQ-01 to 06) no longer break mid-word. Empty date cells still print the browser placeholder "mm/dd/yyyy": 5 of 6 rows, in EN and AR, on both builds. |
| D16: units | **Fixed** | The psychro step now reads "bisection −60 to 60 °C, tol 0.01 °C". The cold room warning now reads "U_panel = 0.222 W/(m²·K)". The Arabic version reads "W/m²K", which is a trivial difference. A full-body scan with all steps open finds no `degC`, `W/m2K`, `m2`, `m3/h` or `kg/m3` in any section in either language. |

### Items carried over from the regression pass

The advisor review flagged these after the last write-up. I re-ran them on 7741ad6, except where noted.

- **D05:** all three free-text fields (`#q-project`, `#q-system`, `#q-urs`) are `inputmode="text"`. Fixed.
- **D15:** after "Add load", the four result tables stay and there is no error. Fixed. (Checked during the switch to the new commit.)
- **D07:** I computed compressor, coils, heat pump and audit in one state and exported once. The CSV has every section: Q0, best fit, Vb, evaporator area and air flow, Qk, condenser area, Qh, COP_h, Carnot share, kWh/day, superheat, subcooling and the model rows. The only omission is the condenser air flow, which is trivial.
- **Rotate:** now verified on index as well as dist (0° → 180° after two clicks).
- **Dead buttons:** the button sweep ran at 1366 only. At 390 the same buttons were clicked through the CAD and section scripts, but not by the full sweep.

### Defects still open

| ID | Sev | Section | Steps to reproduce | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| N6 | Major | Qualification print | 1. Open `#qualification` (Cold room, IQ).<br>2. In the first row, type the criterion "Thickness 100 mm and k 0.023 per datasheet DS-123", the result "Measured 100 mm, k 0.023 on certificate C-77", the verdict "Does not comply", the signer "A. Engineer (QA)" and a date.<br>3. Print to A4. | The printed protocol shows what was entered. | Every typed cell is cut at the column edge, because the printed inputs don't wrap. The PDF shows:<br>- "Thickness 100 mm and k 0.023 per da"<br>- "Measured 100 m"<br>- "A. Engineer"<br>- the verdict as "Does ⌄" (EN) or "غير" (AR)<br>- "Open" as "مفت" in AR.<br>The filled protocol can't be read on paper, and the verdict is unreadable. Same on index and dist, in EN and AR. | `/tmp/qa-out/c-qual-index-en.pdf` page 2 (`cq-2.png`) and `/tmp/qa-out/c-qual-index-ar.pdf` page 2 (`cqa-2.png`). `pdftotext` doesn't find the full strings. |
| N5 | Major | Electrical import | 1. Calculate the cold room and refrigeration R1.<br>2. Open `#electrical` and click "Import cold room and refrigeration loads" (5 → 8 rows).<br>3. Switch language.<br>4. Click Import again. | "The imported loads are already in the schedule." | 3 more rows are added (8 → 11), named in the new language: "ضاغط التبريد (Sample A SA-10)", "مراوح المبخر (غرفة التبريد)" and "إنارة غرفة التبريد". The toast says "أُضيف 3 حمل…". The duplicate check appears to compare translated names, so the totals and transformer sizing silently double-count the imported loads. Clicking twice in the same language does not duplicate. | `t18-*.json` → `importAfterToggle`: 8→11 on index and dist, starting in EN or AR. |
| N4 | Minor | Qualification print | Print a protocol with empty dates. | Blank date cells. | "mm/dd/yyyy" printed in every empty date cell. | `cq-2.png`, `cqa-2.png` |
| N7 | Minor | Qualification basis, HVAC | 1. Calculate HVAC Example B with room height 0.<br>2. Open Qualification and choose HVAC. | A reason that fits HVAC. | "Air changes: — (the last run gave no value, e.g. the band was not reached)". "Band" belongs to BMS and means nothing for HVAC air changes; here the value is missing because no room height was entered. | `t18-index-en.json` → `n2hvac` |

### Not tested in this pass

- The full button sweep at 390 px (it ran at 1366 only).
- The real print dialog.
- Real iOS and Android devices.
- The external GitHub link added to Home (`https://github.com/MomenFouad93/Utilities-App`, `target="_blank"`). It can't be opened without network access. The lead should confirm it opens, for example that the repository is public.

---

## Final confirmation (806701c)

**Date:** 2026-11-29
**Same rules:** I edited only this report and ran no git commands.

The code tested is the checkout in `/home/claude/utilities-app`, which the coordinator identified as commit 806701c. Because I ran no git commands, I didn't verify that hash myself. My copy of the build script reproduces `dist/utilities-app.html` byte for byte (402,110 bytes).

### Verdict

**Ready for delivery.** No critical, major or minor defects remain open from any QA pass. The only remaining items need a human or a real device (listed at the end).

### Results

| Item | Builds and languages | Status | Evidence |
|---|---|---|---|
| N6: filled protocol print | index and dist, EN and AR | **Fixed** | Test row:<br>- criterion "Thickness 100 mm and k 0.023 per datasheet DS-123"<br>- result "Measured 100 mm, k 0.023 on certificate C-77"<br>- verdict "Does not comply"<br>- signer "A. Engineer (QA)"<br>- date 2026-11-29<br>Read on the rendered A4 page (`/tmp/qa-out/fq-index-en-2.png`, `fq-index-ar-2.png`), every typed string appears in full and wraps inside its cell. The verdict reads "Does not comply" (EN) or "غير مطابق" (AR), and the other rows read "Open" or "مفتوح". All 7 columns are on the page. The dist renders are pixel-identical to the index renders. |
| N4: empty dates | index and dist, EN and AR | **Fixed** | The 5 empty date cells print blank. No "mm/dd/yyyy" text in any of the 4 PDFs. |
| N5: import → switch language → import | index and dist, starting in EN and in AR | **Fixed** | Rows stay at 8 → 8. The toast reads "The imported loads are already in the schedule." or "الأحمال المستوردة موجودة بالفعل في الجدول." |
| N7: HVAC with room height 0 → Qualification basis | index and dist, EN and AR | **Fixed** | Reads "Air changes: — (the last run gave no value for this item: a required input was missing, or for BMS the band was not reached)". The Arabic wording matches. |
| t13: print-media table scan, all 9 sections | index and dist, EN and AR | **Pass** | 0 cells under 34 px wide, and 0 visible nav, header or button elements. |
| t1 smoke run | index and dist, AR and EN, 1366 and 390 | **Pass** | 72 section loads with 0 exceptions, 0 console errors, 0 dialogs, 0 raw i18n keys, no NaN/undefined and no blank section. |
| Unit tests | — | **Pass** | `node --test tests/*.test.js`: 235 tests, 235 pass, 0 fail, 0 skipped. |

### Still open: human or device checks only

- **GitHub link on Home.** The external link (`https://github.com/MomenFouad93/Utilities-App`) couldn't be opened without network access. The lead must confirm it opens (for example, that the repository is public).
- **Real print dialog.** Print was verified with `Page.printToPDF`.
- **Real iOS and Android devices.** Mobile was tested with Chrome device and touch emulation.
- **Other browsers.** Only Chrome was tested.
- **Button sweep at 390 px.** The full sweep ran at 1366 px only.

---

## Drawing tools pass (5297c6a)

**Date:** 2026-11-29
**Scope:** the drawing section (`#cad`), against SPEC section 8.2 and the owner's acceptance list. Same rules as before: I edited only this report and ran no git commands. Scripts are in `/tmp/qa-scripts` (`cadlib.js`, `t21` to `t26`) and results in `/tmp/qa-out` (`t21-*.json` and the PDF/SVG/PNG files).

**Code tested:** the checkout in `/home/claude/utilities-app`. The coordinator identified it as commit 5297c6a; I didn't verify the hash. `dist/utilities-app.html` (500,374 bytes) matched a fresh build of the sources both before and after the suite.

**Method:**
- **Real input only:** `Input.dispatchMouseEvent` (left, right and middle buttons, Shift modifier, wheel), `Input.dispatchKeyEvent` with `code` and text, and `Input.dispatchTouchEvent` for the phone checks.
- **Isolation:** before every test, localStorage is reset (drawing, aids, settings, palette state) and the page reloaded.
- **Drawing state:** read from `localStorage['ua.cad.doc']`.
- **Coordinates:** model to screen through `svg.getScreenCTM()`. Before each click, the driver hit-tests the target point and, if needed, scrolls the canvas into view or zooms out with the wheel until the point is really on the canvas.
- **Harness note:** an earlier run had false failures because clicks landed on the sticky top bar or outside a fitted view. All of them are gone in the final runs: 0 covered clicks.

### Verdict

**Not ready to sign off: 2 major and 5 minor defects.**

The drafting engine itself is solid. 88 of 92 scripted checks pass in each of the four runs (index and dist, Arabic and English), with 0 exceptions, 0 console errors and 0 raw i18n keys:
- every draw tool works from the toolbar and from the keyboard;
- typed input works, including Arabic digits and an Arabic keyboard layout;
- object snap is exact for all 6 kinds;
- move, copy, rotate, mirror, scale, offset, trim, explode and measure all work;
- window and crossing selection work;
- the exports work.

The 2 majors:
- **F3, F8 and F9** don't work when keyboard focus is outside the drawing section, for example right after the page loads. F3 then reaches the browser, which opens its find bar.
- **Undo after U** brings back the line segment that U removed.

| Severity | Count |
|---|---|
| Critical | 0 |
| Major | 2 (C1, C2) |
| Minor | 5 (C3 to C7) |

### Defects

| ID | Sev | Area | Steps to reproduce | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| C1 | Major | Aids F3/F8/F9 | 1. Open `#cad`.<br>2. Without clicking the canvas, press F3 (or F8, F9).<br>3. Also try after clicking the top bar. | The aid toggles and the browser's F3 (find) is suppressed. | Nothing toggles: Ortho, Snap and Grid stay `false/true/true`. The key event is not prevented (`defaultPrevented: false`, target `BODY`), so in a real browser F3 opens the find bar. Once the canvas has focus, all three keys work and are prevented. Cause: the handler is on the section root (`cad.js:1623`), not the document. Same on both builds and both languages. | `t26-fkeys.js`: page focus `keys:[F3/F8/F9 prevented:false target:BODY]`, aid buttons unchanged. Canvas focus: all `prevented:true`. `t21` test "3.F3 with focus outside" fails in all 4 runs. |
| C2 | Major | Undo | 1. Type `L`.<br>2. Click (1000,1000), (3000,1000), (3000,3000).<br>3. Type `U` and Enter (removes the last segment).<br>4. Press Esc twice, then Ctrl+Z. | Ctrl+Z undoes the remaining line command. | The segment removed by U comes back: after Ctrl+Z the drawing has 2 lines, (1000,1000)-(3000,1000) and (3000,1000)-(3000,3000). U is stored as a new history step instead of reversing the add. All 4 runs. | `t21` test "6.line: U then Ctrl+Z": `afterU: 1`, `afterCtrlZ: [[1000,1000,3000,1000],[3000,1000,3000,3000]]` |
| C3 | Minor | Enter after a toolbar click | Click the Offset button on the toolbar, then press Enter to keep the default distance (500). | Goes to "Pick the object to offset". | Focus stays on the button, so Enter clicks it again and the command restarts at "Offset distance <500>". Any command started from the toolbar has this first-Enter problem until the canvas is clicked. Clicking an object directly still works. All 4 runs. | `t21` "4.O offset via toolbar button then Enter": `focused: offset`, prompt unchanged |
| C4 | Minor | Line / polyline `C` | Line with only 1 segment then `C`; or PL with only 2 points then `C`. | A message that 3 points are needed to close, and the command stays active. | `C` falls through to the Circle alias: the tool switches to Circle ("Centre: …"). The PL points are discarded and no polyline is created. All 4 runs. | `t21` "6.C with too few points": `lineThenC_tool: circle`, `plineThenC_tool: circle`, `plinesMade: 0` |
| C5 | Minor | Undo granularity | Draw a 3-segment line chain, or place 2 copies with CO, then press Ctrl+Z repeatedly. | SPEC 8.2: "Each finished command is one undo step." | The line chain needs 3 Ctrl+Z and two copy placements need 2. Each segment or placement is its own step. These pass as one step each: mirror, explode, trim, polyline and rotate. | `t21` section 6: line chain `steps: 3`, copy `steps: 2`; the others `steps: 1` |
| C6 | Minor | Arabic UI | Arabic mode, look at the command line. | The label is translated. | The "Command:" label before the command input is hard-coded English (`cad.js:1582`). Everything else is translated: 892 keys in each language, none missing, and the selection panels for circle, arc, polyline, curve and rectangle are in Arabic. | `t21` i18n test (`cmdLabel: "Command:"` in AR) |
| C7 | Minor | Layout at 1366x900 | Open `#cad` at 1366x900, scrolled to the top. | The whole canvas is on screen. | The canvas starts at 417 px (AR) or 453 px (EN) from the top of the page, below the page heading, a 3-row toolbar (128 to 164 px tall) and the folded palette. Its bottom 120 to 150 px is below the fold, so about 447 to 483 of its 570 px are visible without scrolling. At 390x844 the canvas (348x340) is fully on the first screen. | `t24` layout: `svgTopOnPage 453/417`, `svgVisiblePxAtTop 447/483` |

### Acceptance items 1 to 11

Unless stated otherwise, each item ran on index and dist, in EN and AR, at 1366x900.

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | Draw tools, toolbar and keyboard | **Pass** (see C4 for the `C` edge case) | Each tool was checked by toolbar click and by typed alias + Enter on the focused canvas:<br>- **L:** chains, `C` closes (3 lines, closing segment exact), `U` removes the last segment.<br>- **PL:** finishes on Enter, right-click and Space (3-point open polyline); `C` makes it closed.<br>- **REC:** 3000x2000.<br>- **C:** clicked radius 1000, typed `500`, and `D600` (r 300).<br>- **A:** 3 points give centre (2000,3000) and r 1000.<br>- **SPL:** 4 points.<br>- **POL:** 5 sides from settings.<br>- **SK:** press-drag stroke simplified to 13 points.<br>- **W:** 2 segments.<br>- **DIM:** 3000.<br>- **T, DOOR, WIN:** each placed.<br>- **Palette:** opened with a real click on its summary, then a pump placed. |
| 2 | Typed input | **Pass** | `3000` along the cursor gives (4000,4000). `3000<45` gives (+2121.32, −2121.32 model y). `3000<90` goes up on screen (screen y decreases). `@1000,500` gives +1000 x and 500 up. Absolute `1000,500` gives model (1000, −500). Arabic digits `٣٠٠٠` and `@١٠٠٠،٥٠٠` work. On the Arabic layout, `م` with `KeyL` as the first key starts LINE, and PL and REC typed on the Arabic layout start their tools. |
| 3 | Aids | **Fail (C1)**; everything else passes | **Ortho:** a slanted click gives (3000,1000), then the vertical (3000,3000).<br>**Object snap, grid snap off, off-grid geometry:** endpoint, midpoint, centre, quadrant, intersection and insertion each show their marker (square, triangle, circle, diamond, X, square) and their label. The first point is exactly the snap point, for example (1050,1050), (2050,1300), (6827,3050) and (2050,4550). It snaps 10 px from an endpoint and not at 14 px.<br>**Grid snap:** F9 off gives a click at (1050.43, 1080.93); F9 on gives (1100, 2100).<br>**Buttons and persistence:** the buttons' `aria-pressed` follows the state, and it persists across reload.<br>**Key handling:** with the canvas focused, F3, F8 and F9 are prevented. |
| 4 | Modify | **Pass** (C3 for Enter after a toolbar click) | **Move:** tap object then destination gives y 1000 → 2000. With a preselection, base then `@500,0` shifts x by 500.<br>**Copy:** 2 copies, Esc ends.<br>**Rotate:** typed 90 is counter-clockwise (end at (1000, −1000), up on screen). A picked 45° gives (2414.2, −414.2).<br>**Mirror:** keeps the source.<br>**Scale:** factor 2 gives length 4000.<br>**Offset 500:** line, rectangle (outer 3000 wide), circle (r 1500), arc (r 1500) and polyline all work.<br>**Trim:** a line between two crossings becomes [1000–2000] and [4000–5000]. A line through a circle becomes [1000–2500] and [3500–5000]. On a rectangle it shows "Trim works on lines only…".<br>**Explode:** rectangle → 4 lines.<br>**Erase:** the Delete key and `E` both remove the selection.<br>**Measure (DI):** "Distance 5000 mm, ΔX 3000, ΔY -4000, angle 306.9°" in the command bar. |
| 5 | Selection | **Pass** | Click selects 1, Shift-click 2, Esc 0. A window left→right selects only the fully enclosed line (1; a partial window gives 0). A crossing right→left selects the 2 touched lines. The panel shows Length 2000 and Angle 0.0 for a line, and Width, Height, Perimeter and Area for a rectangle. Physical left/right is respected in Arabic too. |
| 6 | Undo / redo | **Fail (C2, C5)** | Each of mirror, explode, trim, polyline and rotate is exactly 1 Ctrl+Z, and the drawing is restored. The line chain needs 3, copy with 2 placements needs 2, and U followed by Ctrl+Z restores the removed segment. |
| 7 | Navigation | **Pass** | Wheel zoom changes the viewBox width from 14000 to 12174. Middle-button drag (`buttons: 4`) pans in the line tool and keeps the pending first point: after the pan and a wheel zoom, the next clicks give exact segments (1000,1000)-(4000,1000)-(4000,3000). Right-click finishes PL, and the `contextmenu` event is `defaultPrevented: true`. At 390x844 with touch (index EN, dist AR): a toolbar tap then two taps draws the line (1000,1000)-(4000,1000); a rectangle and a circle also draw by taps; a drag on empty space in Select pans without adding entities; typing `C` plus the Enter button works. Observation: in Line, press, move 8 px and release counts as press-drag and adds a short segment; 4 px does not. This is the documented press-drag behaviour (6 px threshold). |
| 8 | Export | **Pass** | A drawing with line, polyline, rectangle, circle, 3-point arc (asymmetric), spline, polygon and sketch exports to:<br>- **SVG:** parses as XML (1 circle, 5 polylines, 2 polygons).<br>- **PDF:** passes `qpdf --check`, A3. When rasterised (`pdfE-1.png`), the circle, arc and spline are visible, and the arc and spline bulge the same way as on the canvas (`cad2-canvas-index-en.png`).<br>- **JSON:** reopening it through the file input gives the same 8 entity types in order.<br>An older drawing from an earlier commit, which has no `draft` layer, loads from storage and from the file (8/8 entities, no error, 7 layer rows), and new drafting works afterwards. Examples G (10) and L (14) still load. |
| 9 | Regressions elsewhere | **Pass** | t1 smoke run (both builds, AR and EN, 1366 and 390): 72 section loads with 0 exceptions, 0 console errors, 0 dialogs, 0 raw keys and no NaN. `node --test tests/*.test.js`: 252 tests, 252 pass. |
| 10 | Smoothness, 300 entities, osnap on, line tool, 121 real mouse moves through dense intersections | **Pass** (headless container, not the owner's hardware) | Unthrottled, handler time median 4.2 ms (p95 6.3 to 7.2, max 10.4) and to next frame median 5.5 ms (p95 7.6). With 4x CPU throttling, handler median 14.7 to 16 ms (p95 27.7 to 33.9) and to next frame median 19.2 ms (p95 44.3). The snap marker was present in 12 of 13 samples. A slow phone could drop frames at the 4x level. |
| 11 | Layout | **Pass at 390; 1366 partial (C7)** | At 390x844: no page overflow (scrollWidth 390). The three toolbar rows scroll sideways (`overflow-x: auto`, content 1094 to 1292 px in a 344 px row). The canvas (348x340) starts at 470 px and is entirely on the first screen. At 1366x900 there is no overflow, but see C7. |

### Not tested

- **The real browser find bar and context menu.** Headless Chrome shows neither, so the evidence is `defaultPrevented` on the key and `contextmenu` events.
- **Real iOS and Android touch, and trackpad pinch.** Touch was emulated through CDP; two-finger pinch zoom wasn't tested.
- **Performance on the owner's devices.** The numbers above are from a headless container, plus a 4x throttled run.
- **Visual PDF and canvas comparison for every combination.** It was done for index EN only; the other three combinations were checked with `qpdf` and an SVG parse.

---

## Drawing confirmation (573f184)

**Date:** 2026-11-29
**Same rules:** I edited only this report and ran no git commands.

The code is the checkout in `/home/claude/utilities-app`, which the coordinator identified as commit 573f184; I didn't verify the hash. `dist/utilities-app.html` (502,929 bytes) matches a fresh build of the sources.

**What I re-ran:**
- **t21:** index and dist, AR and EN, 1366x900. The undo expectations now follow the stated intent (a line or wall chain and several copy placements are one step each), and I added a wall-chain check.
- **t26:** F-keys, on both builds, including other sections.
- **t24:** phone and layout, on both builds in AR and EN.
- **t28:** a new check of the intro paragraph and canvas height at 390, 959, 960 and 1366 px wide.
- **t25:** performance, one run.
- **t1 smoke run** and `node --test`.

### Verdict

**One minor defect remains (C5, copy part); everything else is fixed.**

- C1, C2, C3, C4, C6 and C7 are fixed on both builds in both languages. C5 is fixed for line and wall chains.
- t21 passes 92 of 93 checks in each of the 4 runs, with 0 exceptions, 0 console errors and 0 raw keys. Every click target hit the canvas.
- No regressions:
  - t1: 72/72 section loads clean, with no dialogs.
  - `node --test`: 252 tests, 252 pass.

The only failure is that two copy placements still take two Ctrl+Z.

### Results

| Item | Status | Evidence |
|---|---|---|
| C1: F3/F8/F9 with page focus | **Fixed** | On `#cad`, with focus on the page body (fresh load, or after clicking the top bar), F3, F8 and F9 now toggle the aids and are prevented (`defaultPrevented: true`). With canvas focus they work as before. |
| F3/F8/F9 on other sections | **Pass** | On `#home`, `#psychro` and `#qualification`, F3, F8 and F9 are **not** prevented (`defaultPrevented: false`), so the browser gets them. The stored drawing aids are unchanged. Both builds. |
| C2: U then Ctrl+Z | **Fixed** | After L, 3 points and U (1 segment left), Ctrl+Z removes the whole chain (0 lines). The removed segment no longer comes back. 4/4 runs. |
| C3: Enter after a toolbar click | **Fixed** | Clicking the toolbar Offset button now moves focus to the canvas, so Enter keeps 500 and the prompt moves on to "Pick the object to offset". 4/4. |
| C4: `C` with too few points | **Fixed** | Line with 1 segment then `C`: stays in Line with the "Next point" prompt. Polyline with 2 points then `C`: stays in Polyline and does not switch to Circle. 4/4. |
| C5: undo granularity | **Partly fixed** | A line chain (3 segments) is now 1 Ctrl+Z, and a wall chain (2 segments) is 1. Mirror, explode, trim, polyline and rotate are still 1 each. **Copy with 2 placements still needs 2 Ctrl+Z**, whether it ends with Esc, Enter, right-click, Esc Esc, or by switching tool (index and dist, `t27-copy.js`). Likely cause: `transformSel` merges a copy placement into the previous step only when `kind === 'move'` (`js/modules/cad.js:800` and `:802`), but Copy calls it with `kind = 'copy'`, so the merge never runs. |
| C6: "Command:" label in Arabic | **Fixed** | Arabic now shows "أمر:". English shows "Command:". |
| C7: layout at 1366x900 | **Fixed** | The intro paragraph is hidden at 960 px and wider (`display: none`) and shown at 959 and 390. At 960 px and wider, the canvas height equals max(400, viewport height − 480): 420 px at 900 high, 720 px at 1200 high. At 1366x900 the canvas starts at 385 (AR) or 421 (EN) px and is fully visible without scrolling. Below 960 px the canvas keeps its width-based height (440 px at 959, 340 px at 390). |
| t24: phone (390x844, touch), both builds, AR and EN | **Pass** | No page overflow. The toolbar rows scroll sideways (`overflow-x: auto`). The canvas is fully on the first screen. Two touch taps draw the line (1000,1000)-(4000,1000) and a rectangle. A drag on empty space pans without adding entities. Typing `C` and tapping the Enter button starts Circle, and two taps give r 1000. |
| t25: smoothness, 300 entities, object snap on | **Pass** (headless container) | Unthrottled, handler median 4.6 ms (p95 7.6), next frame median 6.1 ms. At 4x CPU, handler median 16.2 ms (p95 25.8), next frame median 21.4 ms (p95 32.9). The snap marker showed in 13 of 13 samples. |
| t1 smoke run and unit tests | **Pass** | 72 section loads (both builds, AR and EN, 1366 and 390) with 0 issues. `node --test`: 252/252. |

### Still open

| ID | Sev | Area | Steps to reproduce | Expected | Actual |
|---|---|---|---|---|---|
| C5 (copy part) | Minor | Undo | 1. Select a line.<br>2. Type `CO` and click the base point.<br>3. Click two destinations.<br>4. End the command with Esc (or Enter, or right-click).<br>5. Press Ctrl+Z. | One Ctrl+Z removes both copies. | Only the last copy is removed; a second Ctrl+Z is needed. |

**Not tested** (same as the drawing tools pass):
- the real browser find bar and context menu (headless, so I checked `defaultPrevented`);
- real phones and pinch zoom;
- performance on the owner's hardware.

### Lead follow-up on C5 (copy part), commit after 573f184

Fixed in `transformSel` (`kind === 'copy'` now joins the open undo step). Verified by the lead with QA's own scripts, not by
the QA agent: `t27-copy.js` on index and dist gives `ctrlZToRestore: 1` for every way of ending Copy (Esc, Enter,
right-click, Esc Esc, switching tool), and `t21-cadsuite.js` passes 93/93 on index EN and dist AR. `node --test` 252/252,
self-test PASSED on both builds.

---

## Drawing workspace v1.5 — independent QA (832bf8c), 2026-11-29

**Scope:** the drawing section (`#cad`) against `docs/drawing-acceptance.md` sections 1–9, plus the nine behaviour changes listed for 832bf8c. Same rules as before: I edited only this file, ran no git commands, and did not test the live URL. Scripts are in `/tmp/qa-scripts` (`cadlib15.js`, `t41`–`t62`, `t21v15.js`, `gitsnap.py`) and results in `/tmp/qa-out`.

### What I tested, and why not the working tree

Branch v1.5 moved from 7db6f8d to 832bf8c while I was testing. Two consequences:

- **The working tree is not 832bf8c.** After the 832bf8c commit (18:52), `js/modules/cad.js` and `js/cad/commands.js` in `/home/claude/utilities-app` changed again (18:53–18:54). `dist/utilities-app.html` (18:52) no longer matches the sources.
- **Some of my earlier 7db6f8d runs were affected.** The DXF and utilities runs (18:43–18:52) overlapped those edits.

So I extracted both commits read-only from `.git` with a small script (`gitsnap.py`: loose objects and pack index, every blob checked against its SHA-1) into `/tmp/qa-832` and `/tmp/qa-7db`. **All results below are for the exact 832bf8c snapshot**, with both `index.html` and `dist/utilities-app.html` (its dist matches its sources). 7db6f8d results are shown only where they explain a fix or show a defect is older.

**Not tested:** the uncommitted edits now in `/home/claude/utilities-app`.

**Input method:**
- Real CDP mouse events (left, right and middle buttons; Shift; wheel), keyboard events with `code` and text, and touch events.
- Clicks on ribbon tabs, buttons, checkboxes, radios and text fields are real clicks at the element's centre, after checking it isn't covered.
- Selects are changed with real arrow keys.
- Only the native colour picker and file chooser are set by script (`DOM.setFileInputFiles`).

**Matrix:** 1366x768, 1366x900 and 1920x1080, EN and AR, index and dist. Phone runs at 390x844 with touch.

### Verdict

**Not ready for sign-off: 2 major, 7 minor defects.**

The engine is solid. Every new command works end to end with typed values, Esc, repeat, one-step undo/redo, and sensible messages for wrong input:
- **Tests:** 45/45 in two configurations; 0 exceptions and 0 console errors across all runs.
- **Formats:** DXF import/export, blocks, groups, grips, layers and utilities all work.
- **Scale:** 3000 objects stay smooth.
- **Fixes in 832bf8c:** 8 of the 9 listed changes are confirmed. The exception is (1): the window-from-an-object behaviour works, but has the minor edge case V8.

The two majors both affect what a user meets on the first try:
- **V1:** TEXT/MTEXT/LEADER don't receive typed text after a real mouse click.
- **V2:** the page overflows sideways on a phone.

### Defects (832bf8c)

| ID | Sev | Area | Steps to reproduce | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| V1 | **Major** | TEXT, MTEXT, LEADER (in-place editor) | 1. Click Annotate › Text (or type `T` and Enter).<br>2. Click a point on the canvas.<br>3. Type `PUMP`, then press Enter. | The editor has the caret; the text is placed. | The editor opens, but focus stays on the canvas (`activeElement` is `svg.cad-svg` at 50, 150, 400 and 1000 ms). The keys go to the command line: "Unknown command: PUMP", and nothing is placed. The editor calls `textarea.focus()` inside the canvas `pointerdown`, but the browser's default mousedown action then focuses the canvas (tabindex 0). Same on index and dist, EN and AR, and already on 7db6f8d. The lead's `acc.js` focuses the textarea by script, which hides this. | `t53-te.js`, `t52` "TEXT editor gets the keystrokes" |
| V2 | **Major** | Phone 390x844 (acceptance 1.7) | Open `#cad` on a 390 px phone (Chrome mobile emulation). | No page overflow; the tool rows scroll inside themselves. | `document.scrollWidth` is 1706 and the layout viewport grows to `innerWidth` 1560 (visual viewport 390). `.cad-rhead`, `.cad-rpanel` and `.cad-tgroup` are laid out 1683 px wide outside any scroll container, so the whole page scrolls sideways (`scrollX` 1200 reached). In the touch run, 4 Insert-tab tools (Block, Insert, Group, Ungroup) were covered and could not be tapped. The other sections stay at 390. Same on 7db6f8d. | `t60-wide.js`, `t61-wide2.js`, `phone-scrolled-false.png`, `t59` |
| V3 | Minor | TEXT editor | Place a text, then start TEXT again and click. | An empty editor, or the old text selected so typing replaces it. | The editor opens pre-filled with the previous text ("FIRST"); typing (after clicking into it) appends. In my utilities run the second room was named `PUMP ROOMAHU ROOM, "B"` in the room schedule CSV, EN and AR. | `t55-te2.js`, `util-8-*-rooms.csv` |
| V4 | Minor (AutoCAD risk) | DXF export, non-ASCII layer names | 1. Add a layer named in Arabic (e.g. "مياه مبردة CHWS").<br>2. Draw on it.<br>3. Export DXF. | A valid R12 layer name, with the colour kept. | The LAYER table and entity code 8 hold `\U+0645\U+064A…_CHWS`. R12 names allow only letters, digits, `$`, `-` and `_`. LibreOffice drops that layer's colour (the line prints black, not blue), while ASCII layers keep theirs. AutoCAD may reject the name; unverified here. | `lo8b/alltypes.dxf`, `lo8b/crop.png` |
| V5 | Minor (claim) | DXF lineweights (acceptance 5.3) | Export a line with lineweight 0.7 (layer or override). | Line 5.3 says lineweights show in DXF. | The DXF has no lineweight data (no group 370; R12 has no lineweight field). The canvas, SVG (`stroke-width 0.7`) and PDF (1.98 pt) are correct. | `t48` DXF scan: `370 codes: 0` |
| V6 | Minor | Layers in Arabic | 1. In Arabic, add a layer named "الجدران", or rename a custom layer to it.<br>2. Look at the Layers palette. | Refused, as in English ("Walls" is refused). | Accepted, so two layers show "الجدران". Uniqueness is checked against stored names and ids (WALLS), not the translated label. The case duplicates seen on 7db (CHWS/chws, Walls) are fixed on 832. | `t44-8-i-ar-900` L3; `M.addLayer` check |
| V7 | Minor | Settings persistence (acceptance item 7) | 1. In Drawing settings, set wall thickness 250 and door width 1000.<br>2. Reload. | Kept. | Back to 200 and 900. Polygon sides, text height, hatch and array settings, aids, ribbon tab and current layer are kept. Cause: these fields' handlers don't call `saveSettings()`. | `t57-persist.js` |
| V8 | Minor | Selection window started on an object (change 1) | 1. Select tool.<br>2. Press on an unselected line.<br>3. Drag right-to-left toward the lower left. | A crossing window that includes the line you pressed on. | The pressed line is selected only if the drag goes to one side of it (sub-pixel): 0 selected going down-left, 1 going up-left. Dragging from an object no longer moves it, a click selects, and dragging a selected object moves it, as intended. | `t54-cross.js` |
| V9 | Minor | Focus mode | 1. Turn on Focus mode at 1366x768 or 1366x900.<br>2. Leave `#cad` while it is on. | Ribbon reachable; the state ends when leaving. | The page scrolls 172 px, so the ribbon is off-screen (only the keyboard, or scrolling up, reaches it). `body.cad-focus` stays set on other sections (no visible effect there) and focus mode is still on when coming back. The 7db problem (nav covering 12% of the canvas) is fixed: the nav is hidden and 0% of the canvas is covered. | `t52` (6), `t41` FOCUS rows |

**Notes (not defects):**
- **Paste base point:** Ctrl+V uses the selection's top-left on screen as the base point (AutoCAD uses lower-left); the preview shows the result.
- **Message wording:** "1 objects imported from DXF".
- **Quota message:** the storage-full message is a short toast. After space is freed, the next edit saves everything (401/401).
- **PDF and Arabic:** the PDF replaces Arabic with "?" and says so, which is the documented limit.

### Fixed in 832bf8c (were failing on 7db6f8d in my run)

| Item | 7db6f8d | 832bf8c |
|---|---|---|
| Copies of a group (CO, MI, AR) | Stayed in the source group: one click on a copy selected all 4 | Copy, mirror, array, offset and paste results leave the group |
| Focus mode | Nav not hidden; it covered 12% of the canvas (1366x768) | Nav and app bar hidden, 0% covered, idle Esc leaves |
| Status bar at 1366x768 | Bottom at 775 px (cut off) | Bottom at 768 px |
| Layer names differing only in case ("CHWS"/"chws", "Walls") | Accepted | Refused |

### Acceptance list (my evidence, 832bf8c)

| Line | Result | Evidence / limit |
|---|---|---|
| 1.1 | Limited | Ribbon with 5 tabs works. The canvas is 328 / 460 / 640 px tall at 768 / 900 / 1080, about 43–59% of the screen; focus mode gives 433 / 565 / 745 px. |
| 1.2 | Pass | Properties, Layers, Blocks, Settings, Sheet and File palettes; every control exercised (`t44`: 18/18 EN, 16/18 AR, see V6). |
| 1.3 | Pass | History shows commands, values and messages (`› AA / Area = 10.000 m² …`). |
| 1.4 | Limited | X/Y, GRID F9, ORTHO F8, POLAR F10, OSNAP F3, current layer and scale are present. There is one GRID button (grid plus snap); no separate "Snap to grid" toggle as the line lists. |
| 1.5 | Pass (V9) | Hides the app bar and nav; the button or an idle Esc leaves. |
| 1.6 | Pass | See the numbers below. |
| 1.7 | **Fail** | V2. |
| 2.1 | **Fail** (text only) | Line, polyline, rectangle, circle, arc, curve, polygon, freehand, wall, room, door and window pass (v1.4 suite 86/93; the 7 are expected v1.5 changes or my adapter). Text: V1. |
| 2.2 | Pass | Ellipse rx 1500, ry 500; a 0 half-axis is refused; Esc, repeat and one undo work. |
| 2.3 | Pass | Hatch picked inside a rectangle, closed polyline, circle and ellipse (one undo each); an open line or empty space gives "No closed boundary". ANSI31 drawn; ANSI37 set from Settings; SOLID exported. Scale and angle were not varied. |
| 2.4 | **Fail** in real use | MTEXT two lines with Ctrl+Enter, Esc cancels, empty places nothing. Works only once the user clicks into the editor (V1, V3). |
| 3.1 | Pass | Trim: line between lines; polyline segment; rectangle side; circle to arc; arc; line against circle, arc and polyline; "nothing crosses" message. Extend: line to line, polyline end, arc to line (to 323.13°), line to circle. Wrong type or no boundary gives a message. One undo each. |
| 3.2 | Pass | Fillet R500 (arc r 500, both lines trimmed), R0 sharp corner. Parallel lines, the same line twice and a circle each give a message. Chamfer asks for two distances (300 / "Second <300>" 500), giving a bevel at 300 and 500. |
| 3.3 | Pass | Break between two points, at one point (Enter), and on a circle (makes an arc). Join of 3 touching lines gives a 4-point polyline; a gap or an empty selection gives a message. |
| 3.4 | Pass | Stretch: the rectangle right edge moves (w 2000 → 3000), the line end inside moves; an empty window gives a message. |
| 3.5 | Pass | Rectangular 3x4 = 12 (one undo), polar 6; count 0 gives "1 to 500"; an empty selection gives a message. |
| 3.6 | Pass | Match properties copies layer, colour, linetype and lineweight; a ByLayer source clears the overrides. |
| 3.7 | Pass | Grip drag: line end and middle, circle centre and quadrant (r 800 → 1200), rectangle corner, polyline vertex, arc end; click-then-click also works. One undo each. |
| 3.8 | Pass | Each command was one undo in every check; undo during a running command never removed earlier work (change 2). |
| 4.1–4.4 | Pass | Block from a selection; a duplicate name gives a message with no overwrite. Insert from the palette with scale 2 and rotation 90 (turns counter-clockwise on screen, like ROTATE). Rename (inserts follow); a duplicate name is refused. Delete is disabled for used blocks, including blocks used only inside another block; unused blocks delete. Nested block (SKID containing PUMP inserts) inserts and explodes one level. |
| 4.5–4.6 | Pass | Clicking one member selects the group; move, copy and ungroup work. Mirror of an insert gives a flipped insert (`flip: true`), drawn mirrored, written to DXF as 42 = −1 with rotation 180, drawn mirrored by LibreOffice, and read back flipped. |
| 5.1 | Pass (V6) | Add, rename, duplicate refused (EN), delete empty; built-in and in-use layers are protected. Colour, linetype (dashed on canvas) and lineweight; on/off hides and deselects; lock blocks select, move and delete; set current. |
| 5.2 | Pass | Properties palette: layer, own colour, linetype, lineweight, back to ByLayer; text content edit. One undo. |
| 5.3 | Limited | Canvas, SVG and PDF carry linetype, colour and lineweight. DXF carries linetype and colour, but no lineweight (V5), and loses the colour of non-ASCII layers in LibreOffice (V4). |
| 5.4 | Pass | v1.3 (6 layers) and v1.4 (7 layers) drawings open from storage and from file (8/8 objects, no error) and can be edited. |
| 6.1 | Pass | DLI horizontal and vertical; DAN between two lines (parallel gives a message); DRA and DDI (on a line: "Nothing selected"); leader with text (when the editor is clicked, see V1). |
| 6.2 | Pass | AREA by points and by object = 10.000 m², perimeter 13.000 m. LIST shows type, layer, colour, linetype and sizes; ID shows Y up; DIST 5000. |
| 7.1 | Limited | Export of 25 objects of every type. LibreOffice 24 draws them all, including linetypes, hatches, dimensions, nested inserts with rotation, and Arabic text through `\U+` escapes. Gaps: V4, V5. AutoCAD not available here. |
| 7.2 | Pass | `/tmp/dxfcheck/sample.dxf`: 25 objects plus block PUMP. My file in metres ($INSUNITS 6): a 4 m line becomes 4000 mm; an LWPOLYLINE bulge gives 20 arc points; ELLIPSE, ARC, CIRCLE, SOLID; `\U+` Arabic and MTEXT `{\f…;}\P` decoded; nested BLOCK and INSERT. 3DFACE, SPLINE, HATCH and DIMENSION are listed as "Not imported". A block name clash becomes PUMP_1 and the nested insert follows. Truncated, binary and empty files give "No readable objects". One undo removes the whole import. |
| 7.3 | Pass | SVG parses, PDF passes `qpdf` and is A3 (with the Arabic "?" warning), JSON saves. Examples G (10) and L (14) load on both builds. |
| 8.1 | Pass | 45 symbols, all placed by real click then click: valves, PI/TI/FI/LI, chiller, boiler, dryer, receiver, plate HX, PW skid, generator, UPS, MCC, fire extinguisher and hose. The air compressor appears as "Compressor unit". |
| 8.2 | Pass | 14 service layers with colour, linetype and lineweight; a second click says "already there". |
| 8.3 | Pass | BOM CSV with a UTF-8 BOM (bytes `ef bb bf`), headers in EN or AR, counts by type, size and layer. Empty drawing gives a message and no download. |
| 8.4 | Pass (V3) | Rooms on the walls layer only (the draft rectangle is ignored), named by the text inside; area, perimeter and total are correct (12.00 / 14.00, 9.00 / 12.00, total 21.00), in EN and AR. |
| 9.1 | Pass | Aliases are shown on the buttons; Enter and Space repeat; Esc cancels (and leaves focus mode when idle). |
| 9.2 | Pass | Ctrl+Z/Y/C/V/A and Delete work from the canvas and from the empty command line; Delete edits text when the command line has text (change 5). |
| 9.3 | Pass | F3, F8, F9 and F10 toggle from page or canvas focus and are prevented in the drawing; on other sections they reach the browser. |

### Numbers

**Unit tests and self-test (832bf8c):**
- `node --test tests/*.test.js`: 306/306 pass (7db6f8d: 293/293).
- Self-test (`?selftest=1`, `--dump-dom`): PASSED on index and dist, EN and AR (cad: 375 controls, 348 clicked, 0 failures).

**Ribbon sweep (`t41`):**
- 118 buttons per run (all 5 tabs, quick access, status bar) by real click.
- 0 exceptions and 0 not clickable.
- The only no-effect clicks are disabled Undo/Redo, an already-active Select, and Fit on a fitted view.
- Runs: 832 in 2 configurations; 7db in 7 configurations (3 viewports x EN/AR x both builds).

**Suite totals:**
- Commands (`t46`): 45/45 at 1366x900 EN index and 1366x768 AR dist.
- v1.4 regression through the ribbon (`t21v15`): 86/93 at 1366x900, EN index and AR dist. The 7 are expected changes (TEXT now opens an editor; TRIM now works on rectangles) or my adapter (moved controls).
- Change list (`t52`): 8/10. The two are V8 and V1.
- Navigation smoke (`t1`, both builds, AR and EN, 1366 and 390): 72/72 section loads clean, no dialogs.

**Performance, 3000 objects (832bf8c, headless container):**
- Page ready: 954–1074 ms.

| Measure | Empty drawing | 3000 objects | 3000 objects, 4x CPU throttle |
|---|---|---|---|
| Wheel zoom, to the second animation frame | 67 ms | 83 ms (one extra frame) | median 151 ms, p95 201 ms |
| Middle-button pan, per move | 50 ms | 50 ms | median 116 ms, p95 149 ms |
| Pointer move in LINE with object snap: handler | 0.1 ms | median 1.0–1.1 ms, p95 2.6–3.8 ms | median 5.4 ms, p95 11 ms |
| Pointer move: to next frame | — | median 1.7–1.9 ms | median 10.3 ms, p95 16.8 ms |
| New circle (click, type 150, Enter) | 227 ms | 320–368 ms | 1015 ms |
| Undo | — | 122–136 ms | 231 ms |

- The snap marker was present during the pointer moves.
- Figures include CDP round-trips; the empty-drawing column is the baseline.
- Smooth on this machine. A slow laptop (4x) would pan at about 8 fps.

### Not tested, or only partly

- **The uncommitted working-tree edits** after 832bf8c (see the top of this section).
- **AutoCAD** (not available). V4 could matter there.
- **Real phones and pinch zoom.** Mobile was emulated with touch.
- **Hatch with varied scale and angle;** the DOTS pattern.
- **A print button:** there is none in the drawing section; I tested the exports instead.
- **Non-ASCII block names in DXF:** not tested; likely the same risk as V4.

---

## Drawing v1.5 — confirmation round (7cdc4b3), 2026-11-29

**Code tested:** `/home/claude/utilities-app` at v1.5 = 7cdc4b3. Before testing I checked the tree is clean: all 69 files match the commit (compared against a read-only extract from `.git`), and `dist/` matches a fresh build. I appended only this section and ran no git commands.

**Input:** real CDP mouse, keyboard (key events and `Input.insertText` after a real click on the canvas) and touch.

**Configurations:**
- 1366x768 EN (index), 1366x900 AR (dist) and 1920x1080 EN (dist) for the new checks;
- the same matrix for the regression suites;
- 390x844 with touch, EN and AR.

### Verdict

**Ready to publish.**

- No open defects.
- V1, V2, V3, V4, V6, V7 and V9 are fixed.
- V5 (no lineweights in R12) and V8 (window from an object) are accepted as a limit and a design choice.

### V1–V9 re-test

| ID | Status | Evidence |
|---|---|---|
| V1 | Fixed | After a real click the editor has focus. TEXT typed by key events, then Enter, places "PUMP ROOM"; Arabic via insertText places "غرفة المضخات". MTEXT: Enter makes a new line and Ctrl+Enter places "AHU-01\nROOM 2". LEADER: Ctrl+Enter places "CHILLER-1". All 3 configurations. |
| V2 | Fixed | 390x844 EN and AR: scrollWidth = innerWidth = 390, nothing outside a scroll container. All 54 ribbon tools reached by touch; circle and rectangle drawn by taps; drag pans. |
| V3 | Fixed | The second TEXT opens empty. The room schedule reads `"AHU ROOM, ""B""",9.00,12.00` and `غرفة المضخات,12.00,14.00`. |
| V4 | Fixed | All LAYER, BLOCK and INSERT names are valid R12: Arabic layer → `LAYER_1`, Arabic block → `BLOCK_1`, mixed "مياه مبردة CHWS" → `CHWS`. LibreOffice keeps the layer colour (stroke rgb(0,127,255)). Arabic text is kept as `\U+…`. |
| V5 | Accepted limit | R12 has no lineweight field. |
| V6 | Fixed | In Arabic, adding or renaming a layer to "الجدران" is refused ("A layer with this name exists"). Palettes: 18/18 in AR. |
| V7 | Fixed | Wall thickness 250, door 1000 and window 1500 survive a reload. |
| V8 | Accepted (design) | Unchanged: a crossing window started on an object still depends on the drag direction. |
| V9 | Fixed | The app bars are now `position: static` and scroll away; 0% of the canvas is covered when scrolled. In focus mode the ribbon is on screen (top 6 px) and the status bar visible; ribbon tools work. Leaving `#cad` ends focus mode, and it is off when coming back. |

### Added after 832bf8c

| Feature | Result | Evidence |
|---|---|---|
| PIPE (Utilities tab) | Pass | Size typed in the tab field (DN150). On current layer CHWS, a 3-point run gives a polyline, 2 flow arrows (solid hatches) and the tag "CHWS DN150", all in one group. One click selects all 4 objects; one Ctrl+Z removes the run. With the arrows checkbox off, the run has no arrows. |
| Run lengths in the equipment CSV | Pass | "Service run lengths": CHWS 10.00 m, CHWR 7.00 m (a 3 m + 4 m line chain). |
| Equipment Tag and Description (Properties) | Pass | Fields appear for a symbol and a block insert. P-101 with the description "مضخة مياه مبردة", and V-7 on the insert, are drawn under the objects, listed in the CSV Tags column (`P-101 (مضخة مياه مبردة)`, `V-7`), and written to the DXF. |
| Image underlay (Insert tab) | Pass | PNG placed (5044x3783 mm). UCAL with two clicks and 10000 gives the measured box 10061 mm; the 0.6% is ±1 px of clicking at 14 mm/px, since UCAL uses raw points. UMOVE moves it +994/+497 for a +1000/+500 move (same pixel rounding). Opacity 50% → 15% (SVG `opacity="0.15"`). Kept on reload, saved in the project JSON and reopened from it; Remove clears it. A 20 MB image is shown with the "too large for the autosave… save the project (JSON)" message. UCAL with no image shows its prompt. |
| Perpendicular, tangent, nearest snaps | Pass | Each shows its marker and label in EN and AR. With a typed base 2000,0, perpendicular gives exactly (2000, 3000); tangent lies on the circle (r 1000 ± 1); nearest lies on the line. |
| DXF import of DIMENSION, HATCH, SPLINE | Pass | DIMENSION (from its `*D1` block) → line and text; SOLID HATCH → hatch; SPLINE → 33-point polyline; none listed as "Not imported". |
| App bars scroll away on a laptop | Pass | See V9. |

### Regression and numbers

| Check | Result |
|---|---|
| `node --test tests/*.test.js` | 310/310 |
| Self-test (`?selftest=1`, index and dist, EN and AR) | PASSED (cad: 390 controls, 363 clicked, 0 failures) |
| Commands (`t46`) | 45/45 at 1366x768 AR index and 1920x1080 EN dist |
| Change list (`t52`) | 9/10 (the 1 is V8, accepted) |
| Ribbon sweep (`t41`, 1366x768 AR dist) | 123 buttons, 0 exceptions. Only no-effect clicks: disabled Undo/Redo, active Select, Fit on a fitted view, and "Remove image" with no image loaded |
| v1.4 suite through the ribbon (`t21v15`) | 86/93. The 7 are the known expected changes or adapter gaps, all covered by other checks |
| Navigation smoke (`t1`, both builds, AR and EN, 1366 and 390) | 72/72 |
| Persistence | Drawing, blocks, layers, aids, tab, current layer and settings survive reload. v1.3 and v1.4 drawings open from storage and from file (8/8) |
| Utilities | 14 service layers; 45/45 symbols placed |
| DXF all-types export | LibreOffice renders every object |
| 3000 objects | Load 1021 ms; wheel 68 ms to the second frame (empty-drawing baseline 67 ms); pan 50 ms per move; pointer-move handler 1.2 ms (p95 4.6 ms); new circle 332 ms; undo 144 ms; 0 exceptions |

**Not tested:** AutoCAD; real phones and pinch zoom; the real print dialog.

---

## Drawing v1.5 — spot check (57c4296), 2026-11-29

**Code tested:** the tree at v1.5 = 57c4296. I checked it matches the commit (69 files) and that `dist/` matches a fresh build. Input was real CDP mouse and keyboard, on index EN and dist AR at 1366x900. I appended only this note and ran no git commands.

**Verdict: ready.** No defects.

**Unit tests and self-test:**
- `node --test tests/*.test.js`: 311/311 pass.
- Self-test (`?selftest=1`): PASSED on index and dist, EN and AR (cad: 390 controls, 363 clicked, 0 failures).

**Nearest snap now depends on grid snap:**
- **Grid on (defaults):** in LINE, at the empty-drawing zoom (16.1 m wide), a click 100 mm off a long line gives (4000, 3100): on the grid, not on the line, and no "Nearest" label.
- **Grid off (F9):** the same spot offers "Nearest", and the point lands on the line (y = 3000). Turning F9 back on removes it.

**Other snaps with grid on** (off-grid geometry), each showing its marker and label:
- Endpoint (1050, 1050), midpoint (2050, 1300), centre (6050, 3050), quadrant (6827, 3050) and intersection (2050, 4550) are exact.
- Perpendicular (8030, 2500) is exact from a typed base.
- Tangent lands at (5331, 2755.5), on the circle (r 777.0), with grid on and off.

**Drawing settings palette:**
- The default-text field is gone.
- Every control was clicked once, with 0 errors, and each took a new value: grid 100 → 200 (saved to the drawing), polygon sides, offset, fillet radius, both chamfer distances, polar angle, text height, hatch pattern ANSI31 → ANSI37, hatch scale and angle, array fields, wall/door/window sizes.
- TEXT still asks for the text in place: "AHU-1" typed after a real click, then Enter, places it.

---

## Drawing v1.5 — Open drawing / PDF import (a867679), 2026-11-29

**Verdict: ready.** No blocking or major defects. There is one minor layout regression (P4, English Insert tab at 1366×768), two low-severity findings and one limitation; all are listed below.

**Build checked.**
- HEAD is a867679. The commit extracted read-only from .git matches the working tree (75 files, 0 differ).
- dist/utilities-app.html is current: a /tmp build made with the current scripts/build-single.js is byte-identical.
- `node --test tests/*.test.js`: 318/318 pass.
- In-app self-test (index and dist × EN and AR): SELFTEST PASSED, cad `controls=396 clicked=369 failures=0`.

**Method.**
- Headless Chrome from file://, 1366×768, real CDP mouse and keyboard input.
- Files went through the real input `.cad-open-file`, after a real click on "Open drawing".
- Script: /tmp/qa-scripts/t67-pdf.js (33 checks), run 4 times: index.html EN, index.html AR, dist EN, dist AR.
- Each run: 32/33 pass. The only failure is P1 below.
- Extra probes:
  - t67c.js: vertical text, Arabic text, image/object alignment, 390 px.
  - t67d.js: transforms, pixel oracle, busy state.
  - t67e.js / t67f.js: ribbon height per tab against /tmp/qa-57c, with the language set explicitly.
  - t67-start.js: start-up time.

**Test files** (/tmp/qa-out/pdfin):
- known.pdf, hand-made A4: a 100.000 mm line (283.465 pt), a dashed line, a red 50×25 mm fill, a blue closed triangle, 14 pt text.
- multi.pdf (3 pages), rotated.pdf (/Rotate 90), vtext.pdf (vertical text).
- scan.pdf (image only, made with PIL), blank.pdf, big.pdf (40,000 strokes).
- LibreOffice files: lotext.pdf (7 pages) and artext.pdf (Arabic text).
- The app's own PDF export (round trip).
- Bad files: corrupt.pdf (random bytes), notpdf.pdf (text renamed), truncated.pdf.
- Encrypted with qpdf (AES-256): enc-user.pdf (open password) and enc-owner.pdf (owner password only).
- Other: plan.dwg, readme.txt, KNOWN-UPPER.PDF, "مخطط عربي.pdf".

### Results (same in all 4 runs unless noted)

| Area | Result |
|---|---|
| Start-up | `window.pdfjsLib` and `pdfjsWorker` are undefined after start, and there are no blob scripts. Index has two empty `text/plain` vendor tags; dist has them inlined (1,069,774 + 282,914 chars). Median DOMContentLoaded, dist: 114 ms vs 91 ms for the pre-PDF 57c4296 dist (+23 ms); at 4× CPU throttle 309 vs 241 ms. pdf.js loads on the first PDF: the dialog was already ready when the harness first checked, about 0.7 s after the file was set (that 0.7 s is the harness's fixed wait), and `pdfjsLib` is then an object. |
| Button placement | "Open drawing" is the first button of the first group of the Insert tab, and there is a second one in the File palette. A real click on either opens the file chooser (2/2). accept = .dxf,.dwg,.pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp |
| Dialog | Shows file name, page list and scale 1:50 (= sheet scale), with buttons As drawing objects / As image to trace / Esc. Hint shows the page count. EN is ltr. AR is rtl, fully translated, no raw keys, no overflow at 1366. |
| Objects, known.pdf at 1:50 | New layer "PDF known" (id PDF_known). 100 mm line → **5000 mm**. Dashed line → DASHED. Fill → SOLID hatch 2500×1250, #ff0000. Triangle → closed pline, #0000ff. Text "LEN100MM" h = 4.939 mm (14 pt). Not mirrored. View fits. Toast/log: "5 objects … at 1:50". |
| DI on the imported line | Real clicks with endpoint snap: "Distance 5000 mm, ΔX 5000, ΔY -0" (EN), "المسافة 5000 mm" (AR). |
| Undo / redo | One Ctrl+Z removes the whole import and its layer. Ctrl+Y brings it back. |
| Scale field | Typed "100" (EN) or "١٠٠" (AR) → 10000 mm. "abc" and "0" give "Enter a whole scale number greater than zero" and nothing is imported (objects or image). |
| Same file twice | Second import goes to the new layer "PDF known (2)"; the first layer is kept. |
| Multi-page | 3 pages listed. Page 2 → layer "PDF multi p2": 50 mm line = 2500, text PAGE TWO, nothing from page 1. LibreOffice 7-page file, last page → "PDF lotext p7" with 32 text objects (h 3.53). |
| Rotated page | /Rotate 90 page comes in as displayed: the line is vertical, 5000 mm. As image, the underlay is landscape (14852 × 10495). |
| As image | Underlay at 0,0, size 10495.1 × 14851.9 mm (= pt × 25.4/72 × 50), opacity 0.6, PNG 2544×3600. Pixel probe: the line and the red box are in the right places. An objects import of the same page lands exactly on the image, line at (1270, 2505) as expected. UCAL on the 100 mm paper line = 10000 → ×2.01. UMOVE 1000,500 → moved 994,497. Opacity 0.6 → 1. Kept after reload. |
| Scan PDF | "As drawing objects" says "This page is a scanned image without lines: use "As image to trace"". Nothing is imported and no empty layer is left. As image works. Blank page: "No lines or text on this page." |
| Esc button | Closes the dialog; nothing imported. |
| Second PDF while the dialog is open | One dialog, for the second file (multi.pdf, 3 pages); the import goes to "PDF multi p1". Race test (open big.pdf, then known.pdf at once): one dialog, for known.pdf. |
| Damaged / not a PDF / truncated / open password | "The PDF could not be read (damaged or password protected)." with an Esc button. Nothing imported, no exceptions. Owner-password-only PDF imports normally. |
| DWG | Error box naming SAVEAS, ODA File Converter and LibreCAD (AR translated). Nothing imported, no dialog. |
| Other types via Open drawing | .dxf → DXF import (9 objects). .png → underlay. .txt → "File type not supported: readme.txt…" |
| File names | KNOWN-UPPER.PDF → "PDF KNOWN-UPPER". "مخطط عربي.pdf" → "PDF مخطط عربي", tested with a File injected via DataTransfer, because in this harness CDP setFileInputFiles did not deliver the non-ASCII path. |
| Round trip | App PDF export (10000 mm line, r 1500 circle, 1:50), re-imported at 1:50 → line 10000.001 mm, circle 3000 mm wide. |
| Large page | 40,000 strokes → 30,000 objects plus the warning "only the first 30000 objects were brought in". Takes 2.4–4.0 s; the page stays responsive; the doc is 4.1 MB in storage. |
| Errors | No uncaught exceptions or console errors in any run. |

### Findings

| ID | Severity | Steps | Expected | Actual |
|---|---|---|---|---|
| P4 | Minor (layout regression) | Language English, 1366×768, drawing section, click the Insert tab. | The Insert ribbon stays on one row, as at 57c4296 (panel 119 px, canvas top 313 px). | The 4th group ("Image to trace") wraps to a second row. Panel 216 px, canvas top 410 px (+97). The status bar bottom is at 870 px, below the 768 px window (was 773). Arabic is unaffected: 79 px, one row, same as before. Other English tabs are unchanged against 57c (Home 114, Annotate 70, View 85; Utilities was already 412 at 57c). The canvas jumps 97 px whenever the user switches to Insert. Screenshot: /tmp/qa-out/shots/pdf-align-ce.png |
| P1 | Low | Open a PDF and wait for the dialog. Press the Escape key, with focus on the canvas or in the scale field. | The dialog closes (its button is labelled "Esc"). | The Esc **button** works, but the Escape **key** does nothing. The key handler in cad.js does not check `st.pdfBox`, and it returns early when focus is in a field. |
| P2 | Low (cosmetic) | At 390 px wide, open a PDF. | The dialog fits inside the drawing area. | The dialog is taller than the canvas (EN 373 px vs 340; AR 335 vs 340, starting lower) and covers the top of the command bar by about 45 px (EN). Everything stays readable and clickable, and the import works. Screenshot: /tmp/qa-out/shots/pdf-dialog-390-c390e.png |
| P3 | Note (limitation) | Import vtext.pdf (text set with a 90° matrix), or any CAD PDF with vertical dimension text. | – | The text comes in horizontal at its start point, because text entities have no rotation in the model (`text {x,y,text,h}`). Arabic PDF text is fine, but mixed-direction runs become separate text objects ("غرفة المضخات رقم" + "1"), the same split pdf.js reports. |

**Also noted.**
- pdf.js 3.2.146 falls in the range affected by CVE-2024-4367 / GHSA-wgrm-67xf-hhpq, arbitrary JS through FontMatrix. The GitHub advisory lists affected versions as ≤ 4.1.392 and the fix as 4.2.67, and gives the workaround `isEvalSupported: false`. pdfimport.js passes `isEvalSupported: false` to `getDocument`, so the advisory's workaround is applied. I did not try an exploit file. Upgrading the vendored copy would still be the cleaner fix.
- vendor/pdfjs has the LICENSE (Apache 2.0) and a README naming the version.
- While the dialog is open the canvas stays usable (non-modal): a line drawn beside the dialog was added, in both EN and AR. Leaving the drawing section and coming back closes the dialog.

**Addendum: transforms, pixel oracle, busy state** (t67d.js, index EN; transform result also checked against expected coordinates)
- **Transforms.** The app's own PDF export uses no `cm`, so xform.pdf was made by hand with:
  - `q 0.5 0 0 0.5 100 100 cm` around a 100 mm line,
  - a nested `cm` with a 90° rotation,
  - a form XObject with `/Matrix [2 0 0 2 0 0]` drawn under a translation `cm`.

  All three lines come in exactly where expected at 1:50: (1764,13088)-(4264,13088), (5292,9560)-(5292,4560), (882,2505)-(3382,2505).
- **Pixel oracle.** Each file was imported both as image and as objects. For every imported segment longer than 300 mm, the pixel at the segment's midpoint on the rendered underlay is dark (within 3 px):

  | File | Segments on dark pixels |
  |---|---|
  | xform.pdf | 3/3 |
  | /tmp/dxfcheck/sample.pdf (LibreOffice Draw) | 15/15 (27 objects: pline, line, text) |
  | the app's A3 export | 24/24 (35 objects incl. hatch, text) |
  | rotated.pdf | 3/4 — the miss is the dashed line, whose midpoint falls in a dash gap |
- **Second PDF while an import is running.**
  - "As drawing objects" on big.pdf blocks the page until it finishes (2–4 s), so a second open is handled afterwards. Both imports landed: PDF_big 30000, PDF_known 5. One undo removed only the last import.
  - "As image" on big.pdf followed by opening known.pdf: the underlay was set and one dialog was open, for known.pdf.
  - No exceptions.
