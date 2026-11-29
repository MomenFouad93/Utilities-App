# Requirements review: Utilities App

Date: 2026-11-29. Reviewer: independent (did not build the app). Scope: the owner's full original request against the code in this repo.

**Verdict:** the app is a sound preliminary-estimate tool with honest labelling, and every number I checked by hand matches. It is not yet ready to hand to a consultant: one requested feature has no coverage (heat pump), the cold-room equipment is not linked to the electrical section, and seven defects give a wrong number, a check that cannot work, or text that misleads (section 2.2).

**Counts:** 27 requirements. Done 12, Partial 13, Missing 1, Not verified 1 (GitHub push and live link, because this review was not allowed to run git). Done means the feature exists, its numbers check, and no must-fix item sits on it.

**One thing I did that I should not have:** I ran `node scripts/build-single.js` with an output path, expecting it to write elsewhere. The script ignores arguments and rewrote `dist/utilities-app.html`. The file size is unchanged to the byte (382,347). The previous build and the newest sources (`electrical.js`, `bms.js`, `examples/bms.js`, `cad.js`, 13:04:18 to 13:04:23) carry the same minute, so I cannot prove which came first. The content is very likely identical, but the lead should confirm with a diff before the next push. A file-time scan shows nothing else in the repo changed during the review except this report.

---

## 1. Observe

### 1.1 How the review was done

| Check | What I did | Result |
|---|---|---|
| Unit tests | `node --test tests/*.test.js` | 219 pass, 0 fail |
| Browser self-test | Headless Chrome on `index.html?selftest=1` and on `dist/utilities-app.html?selftest=1` | PASSED on all 9 sections, both files |
| Hand calculations | One example per section, worked on paper, then compared with the engine | All match (section 2.1) |
| String parity | Loaded every script and compared the Arabic and English dictionaries | 732 keys each, none missing on either side |
| Code read | All of `js/calc/*`, `js/core/*`, `js/examples/*`, all docs. Modules: cold room, refrigeration, electrical, qualification and home in full; HVAC, BMS, psychrometrics and CAD in part |
| Screens | Two screenshots (cold room, drawing) at 1280 px, Arabic | Section 3.3 |

Limits: I did not see the 33 reference screenshots, so "still missing from the reference" is judged from the lead's feature list in `docs/reference-review.md`. I did not drag items in the drawing by hand or test at 390 px. The self-test clicks only controls present when a section opens; buttons that appear after a calculation (CSV export, take-off) are not clicked by it.

### 1.2 Traceability table

| # | Requirement | Where it lives | Status | Evidence | Gap |
|---|---|---|---|---|---|
| 1 | App in the owner's GitHub repo, pushed, live link | `.nojekyll`, `dist/`, `home.dl` string | Not verified | Git was off limits for this review | `README.md` is one line: no live link, no run or test instructions. `home.dl` ("Source code on GitHub") is defined but never shown |
| 2 | 2D drawing: plans and rooms | `js/modules/cad.js`, `js/cad/editor.js` (wall, room, line, door, window, dimension, text, layers, undo/redo, snap) | Done | `tests/cad.test.js` (19 tests), example G, self-test 34 controls clicked | No arcs or circles, no copy, no area measurement, no DXF. Not asked for explicitly |
| 3 | Equipment drag and drop | `cad.js` palette (pointer events), `js/cad/symbols.js` (13 equipment symbols, editable sizes) | Done | Code read; example G places AHU and drain | Not exercised by hand in this review |
| 4 | PDF export at 1:1 or a chosen scale | `js/pdf/pdfwriter.js`, `cad.js` `exportPdf`, sheet A4 to A0 and custom | Done | `tests/pdf.test.js`: "100 mm line at 1:1 measures 283.46 pt", "10000 mm wall at 1:50 ... 566.93 pt" | PDF text is Latin only; Arabic labels become question marks (the page says so and points to SVG) |
| 5 | Landscape: trees, shrubs, lawn, paving, roads | `symbols.js` (tree, shrub, lawn, paving, road), landscape layer | Done | Example L (site plot 80 × 50 m, 1:500) | No plant schedule or area totals |
| 6 | Cold room: capacities, areas, loads | `js/calc/loads.js` `coldroom`, `js/modules/coldroom.js` | Partial | `tests/loads.test.js` (26), `consultant.test.js` exampleA, example A, hand check | Loads and capacity are right. The joint/frost warning can never fire (2.2 item 1). Several defaults are unstated assumptions (2.3) |
| 7 | Compressor sizing and selection | `js/calc/refrig.js` `swept`, `select`, `crossRef`, `parseCatalog` | Done | `tests/refrig.test.js` (14), example R1, hand check | Does not take Q0 from the cold-room result. Refrigerant and voltage filters are exact text matches, so "R404a" gives a "no model fits" warning without saying the filter matched no rows |
| 8 | Coil sizing (evaporator, condenser) | `refrig.js` `coil`, `condenserHeat` | Partial | Example R3, hand check | Air flow uses ρ = 1.2 kg/m³ for every case. In a −20 °C room the air is 1.39 kg/m³, so the evaporator air flow is about 16 % too high (2.2 item 3) |
| 9 | Panel areas and take-off | `js/calc/takeoff.js`, take-off card in `coldroom.js` | Partial | Tests inside `refrig.test.js` | Wall count divides the whole perimeter by the panel width, so panels "wrap" corners: 35 where four separate walls need 36 (2.2 item 2). SPEC Example H is not a loadable example |
| 10 | Heat pump | Nowhere | Missing | Zero matches for "heat pump" in code, strings and docs | Section 4.1 |
| 11 | HVAC load arising from the cold-room system | `loads.js` `hvac` exists as a separate section | Partial | Example B | No link: condenser heat rejected into a plant room does not reach the HVAC section |
| 12 | Electrical load per item for the cold-room equipment, feeding transformer sizing | `js/calc/electrical.js` `loadSchedule`; cold room shows `P_elec` only if a COP is typed | Partial | Example D has a compressor and fans, typed by hand | No link in either direction (section 4.2). No per-item current column |
| 13 | HVAC block load | `loads.js` `hvac`, `js/modules/hvac.js` tab "block" | Done | `loads.test.js`, `consultant.test.js` exampleB, hand check | Steady-state estimate. Solar gain and roof excess temperature are typed in, not calculated (the page says so). "Block load" overstates it |
| 14 | Cleanroom air changes | `loads.js` `cleanroom`, `hvac.js` tab "clean" | Done | Example C, hand check (36 /h, 7.7 min) | Only ACH from a known flow. No required flow from a target ACH, no pressure or leakage |
| 15 | Electrical load schedule | `electrical.js` `loadSchedule` | Done | `tests/electrical.test.js` "Example D: per-item P_in, P_dem, Q_dem" | Form is not saved between visits |
| 16 | Transformer sizing | `electrical.js` `transformer` | Done | "Example D: transformer rating 50 kVA, loading 59.26 %, currents" | Rating list is labelled an assumption. No motor-starting check (listed as "not checked") |
| 17 | Voltage drop | `electrical.js` `voltageDrop` | Done | Example D, hand check 0.71 % | Labelled a "branch" check but uses the whole schedule's current on one cable |
| 18 | Power-factor correction | `electrical.js` `pfCorrection` | Done | Example D, hand check 5.14 kvar | kvar only, no capacitor step |
| 19 | Psychrometrics | `js/calc/psychro.js`, `js/modules/psychro.js` | Partial | `tests/psychro.test.js` (17), example R20, hand check | One state point from T and RH only. No wet-bulb, no entry by dew point or wet-bulb, no mixing or coil process, no chart |
| 20 | BMS/EMS: heat and humidity balancing with a small simulation | `js/calc/bms.js`, `js/modules/bms.js` | Partial | `tests/bms.test.js` (11), examples E, E2, F, hand check | BMS simulation is there. EMS is only thermal kWh, no electrical energy or cost. Humidity has no coil. Form not saved. Page wording overclaims (2.2 item 6) |
| 21 | IQ/OQ/PQ qualification support | `js/modules/qualification.js` (4 systems × 3 phases, CSV, print) | Partial | Examples Q1, Q2, self-test | Two design-basis rows always read "missing" (2.2 item 4). No refrigeration system type. Basis labels are English only |
| 22 | Worked examples for every feature | `js/examples/*.js`: 15 examples over 8 sections | Partial | Example ids A, B, C, D, E, E2, F, G, L, R1 to R3, R20, Q1, Q2 | No example for take-off (H), a chilled room, a sub-zero air state, or PQ. Electrical, BMS and drawing example names are not properly bilingual |
| 23 | Engineering look, not a dashboard | `css/*.css`, form-and-table layout, units on every field, formulas in English | Partial | Screenshots | The layout reads as an engineering tool. In Arabic, units render reversed: "C°" and "day/1" (2.2 item 5) |
| 24 | Bilingual Arabic/English | `UA.t`, `UA.addStrings`, 732 keys per language | Partial | Parity script | Text outside the dictionary: footer and brand in `index.html` are English only; qualification basis labels English only; example names; PDF Latin only |
| 25 | Team: builders, consultant reviewer, R&D benchmark | `docs/CONTRACT.md` (owners), `docs/consultant-review.md`, `docs/benchmark.md` | Done | Documents read | Consultant review's "open" list and test count (205) are out of date |
| 26 | QA of every link and button | `js/core/shell.js` `runSelfTest` | Partial | Self-test PASSED in this review | `docs/reference-review.md` states independent QA was not run for the last pass. The self-test left 8 controls unclicked (print, reset and file buttons) and never clicks buttons that appear after a result |
| 27 | Review the reference screenshots and add what was missing | `docs/reference-review.md`, `refrig.js`, `takeoff.js`, negative-room notes | Partial | 8 features added, 5 deferred, 3 not copied | Mapped by feature, not per screenshot. Several deferred items need no manufacturer data (section 4.3) |

---

## 2. Orient: engineering correctness

### 2.1 Hand checks (my arithmetic first, engine second)

| Section | Hand calculation | Hand | Engine |
|---|---|---|---|
| Psychrometrics, 20 °C, 50 % | p_w = 0.5 × 2338.8 = 1169.4 Pa. W = 0.621945 × 1169.4 / 100155.6. h = 20.12 + W × 2538.2 | W 0.007262, h 38.55 kJ/kg | 0.0072617, 38.552 |
| Cold room A | U = 1/(1/8.7 + 0.1/0.023 + 1/23) = 0.2219. Transmission: 120 × 0.2219 × 45 + 100 × 0.2219 × 45 + 100 × 0.2219 × 40 = 3.08 kW. Infiltration: 25 m³/h × 1.394 × 69.1 / 3600 = 0.67. Product: (3.6 × 6 + 250 + 1.8 × 19) × 1000 / 86400 = 3.54. Fans 1.5, lights 0.5, people 0.05. Sum 9.34 × 1.1 × 24/16 | Q0 15.41 kW | 15.416 |
| HVAC B | Envelope 432 + 910 + 896 = 2238 W. Room sensible 2.238 + 3.0 + 3.4 = 8.638 kW. V_sup = 8.638 × 1.1 / (1.1813 × 1.006 × 10). ACH = V_sup × 3600 / 300. Outdoor-air latent from ΔW = 0.01628 − 0.00930 | V_sup 0.800 m³/s, ACH 9.6, latent 4.31 kW | 0.7995, 9.59, 4.312 |
| Cleanroom C | 0.5 × 3600 / 50 = 36 /h. ln(100)/36 × 60 | 7.68 min | 7.675 |
| Electrical D | P = 11.957 + 1.765 + 6.522 + 3 + 3 = 26.24 kW. Q = 7.410 + 1.324 + 4.042 + 0.986 = 13.76 kvar. S = 29.63 kVA, PF 0.886. S/0.8 = 37.0 → 50 kVA. I = 29,630 / (√3 × 400). ΔV = √3 × 42.77 × 0.08 × (0.5 × 0.8856 + 0.08 × 0.4644) = 2.84 V. Q_c = 26.24 × (0.5244 − 0.3287) | 42.77 A, 0.71 %, 5.14 kvar | 42.770, 0.711, 5.136 |
| Refrigeration R1, R3 | Vb = 8/150 × 0.07 / 0.82 × 3600. A = 10000/(20 × 8). V = 36000/(1.2 × 1.006 × 5). Qk = 10 + 3.5; 13500/(25 × 12) | 16.39 m³/h, 62.5 m², 5964 m³/h, 45 m² | same |
| BMS E, E2, F | 32 − 4/0.6. (2 + 19.2 + 66)/3.6. 2 + 0.6 × 10 | 25.33 °C, 24.22 °C, 8.0 kW | 25.333, 24.222, 8.000 |
| Take-off H | Perimeter 40 / 1.15 = 34.8 → 35. Four walls of 10 m: 4 × ⌈8.7⌉ | 35 as coded, 36 as built | 35 |

The formulas are implemented as the SPEC states them. The problems below are in the method or its defaults, not in arithmetic.

### 2.2 Wrong, or cannot work

1. **Cold-room joint warning is dead logic** (`js/calc/loads.js` lines 223 and 237; SPEC 2.6 has the same error). It compares the inside panel face, T_room + U·ΔT/h_in, with the room frost point. The inside face is always warmer than the room air when it is hotter outside, and the frost point is never above the room air, so the condition is never true. A sweep of 216 cases (−30 to +10 °C room, 15 to 45 °C outside, 50 to 100 % RH) fired it zero times. The check a consultant expects is on the warm side: outside face temperature T_out − U·ΔT/h_out against the outdoor dew point, which is where panels sweat.
2. **Take-off wall count ignores corners** (`js/calc/takeoff.js` line 38, SPEC 2.8, `tests/refrig.test.js` line 116). Panels cannot bend around a corner. Count each wall separately: 2·⌈L/pw⌉ + 2·⌈W/pw⌉. The current method under-orders by up to 3 panels per room.
3. **Evaporator and condenser air flow use one air density** (`js/calc/refrig.js` line 71, ρ = 1.2). The engine's own psychrometrics gives 1.39 kg/m³ at −20 °C. Evaporator flow in a freezer is overstated by about 16 %; condenser flow at 40 °C is understated by about 6 %. The area formula is fine. The coil is also sensible-only, with no frost or latent load, which the page states only as "simplified".
4. **Qualification design basis shows "missing" for values that exist** (`js/modules/qualification.js` lines 153 to 156). It looks up `transformer`, but the electrical section stores `S_rating`. It looks up `maxDev`, but the BMS section stores no such key. SPEC section 7 also promises ACH in the protocol; it is stored (`ACH`) but not listed. The refrigeration section saves nothing for qualification at all, which CONTRACT section 3 requires.
5. **Units read backwards in Arabic** (`js/core/ua.js` `UA.field`, the `span.unit` element; option labels in `js/modules/cad.js`). The default language shows "C°" for °C, "day/1" for 1/day and "mm 100" in the grid list. Engineering notation must stay left-to-right in both languages (CONTRACT section 1 says so).
6. **BMS page wording claims more than the model does** (`js/modules/bms.js` strings `bms.intro`, `bms.disclaimer`). It says humidity "uses a simplified coil model"; there is no coil, moisture is simply removed. It invites the user to "test settings before commissioning", but the default room has air-only heat capacity (60 kJ/K for 50 m³) and no sensor or actuator lag, so gains tuned here will not carry to a real room.
7. **Home page sorts last** (`js/core/ua.js` line 22). `(a.order || 99)` turns Home's order 0 into 99. Confirmed in the browser: the app opens on Drawing and Home is the last tab.

### 2.3 Unstated or weak assumptions (numbers are right for what they are, but a consultant will ask)

- **Cold room.** N_day = 2 air changes a day is one fixed default for any room size; published air-change tables fall as volume rises. People heat 0.3 kW is used at any temperature, though body heat loss rises in colder rooms. Lights run 24 h with no hours input, while people do have one. All defrost heat is charged to the room. No respiration heat for fruit and vegetables, and no packaging or pallet load. Check each against the ASHRAE Refrigeration handbook before quoting a basis.
- **Moist-air density with dry-air enthalpy.** `psychro.density` returns kg of moist air per m³, then loads multiply it by enthalpy per kg of dry air. This overstates infiltration and outdoor-air loads by about 1 % at room conditions. Small, but easy to state or fix.
- **RH below 0 °C** is defined over ice. The page says so. Many instruments and standards report RH over water; worth a line in the help text.
- **HVAC.** Sensible split uses cp = 1.006 without the vapour term. No fan heat, duct gain or infiltration. Safety factor is applied to both the load and the supply air.
- **Electrical.** Transformer list jumps 50 → 100 kVA (no 63 or 125). V_LL default 400 V. Voltage drop applies the total schedule current to one cable length; the label calls it a branch check.
- **Refrigeration.** Sample K values (20 and 25 W/m²K) appear in an example without a "typical range" note. Qk = Q0 + P_elec is an upper bound, fine for a first size.
- **I found nothing presented as a code or standard value that is not one.** A search of all modules and engines for standard names finds only two: ASHRAE Fundamentals for the saturation-pressure equation (correct), and ISO 14644-3 named as something the cleanroom model does not replace. The 3 % voltage-drop limit and the transformer rating list are labelled as not from a standard. This is the app's strongest point.

---

## 3. Orient: organisation

### 3.1 What is in good order

One pattern for engines (pure functions, `{ok, value, steps, warnings}`), one namespace, one file per section in `calc`, `modules` and `examples`, tests per engine, and a single-file offline build. Arabic and English dictionaries match key for key. Estimates are labelled as estimates.

### 3.2 Docs that no longer match the code

| Doc | Says | Code |
|---|---|---|
| `SPEC.md` header | Version 1.1 | Contains v1.2 sections. Sections 2.8 and 2.9 sit after section 6 |
| `SPEC.md` §1 | Dew point bisection "0 to 60 °C", then "−60 to +60" two paragraphs later | −60 to +60 |
| `SPEC.md` §2.6 | Joint check formula | Physically cannot trigger (2.2 item 1) |
| `SPEC.md` §7 | Q0, V̇_sup, ACH and transformer rating are pulled into the protocol | ACH not listed, transformer key wrong |
| `CONTRACT.md` §3 | Every module saves `last.<id>` | Refrigeration does not |
| `CONTRACT.md` §1 | All UI strings go through `UA.t` | Home section list, qualification systems, tests and basis labels, example names and the footer do not |
| `CONTRACT.md` §5 | Home is order 0; refrigeration title text | Home sorts last; title differs |
| `consultant-review.md` | 205 tests; defects 6 and 8 open | 219 tests; the load note (6) and the print-at-100 % note (8) are now in the code |
| `README.md` | Title only | No link, no how-to-run, no how-to-test |

### 3.3 Inconsistent or duplicated

- **Two ways to keep a form.** Psychrometrics, cold room, HVAC, refrigeration and drawing save to local storage. Electrical and BMS keep the form in memory, so a page reload loses the load schedule.
- **Two example pickers.** Cold room uses a list plus a "Load" button; electrical, BMS and refrigeration load on selection.
- **Two example-name styles.** `{ar, en}` objects in thermal sections; one mixed string ("Example D (مثال D): ...") in electrical and BMS; English only in drawing.
- **Copied helpers.** `isNum`, `exName`, `msg`, `csvEscape` and the numeric-field builder are repeated in most modules. Section titles are written twice (module strings and the Home list).
- **Misplaced code.** Take-off strings live in `coldroom.js`; take-off tests live in `refrig.test.js`. The refrigeration page has no page heading, unlike the others.
- **Stale values on example load.** Cold room merges the example into the form, so an optional field typed earlier (U_door, COP) survives into "Example A".
- **Dead string.** At least `home.dl`. I did not run a full unused-string scan.
- **Build artefact in the repo.** `dist/utilities-app.html` must be rebuilt after every change, and nothing checks that it was.
- **Navigation** needs a sideways scroll at 1280 px with nine tabs.

---

## 4. Orient: the specific questions

### 4.1 Is "heat pump" covered at all?

No. There is no heat-pump mode, text, example or test. The refrigeration section already computes everything a first heat-pump size needs, so it can be added without manufacturer data:

- Heating capacity Q_h = Qk = Q0 + P.
- COP_heating = Q_h / P = COP_cooling + 1.
- Carnot limit from the two saturation temperatures: COP_h,Carnot = T_k / (T_k − T_0) in kelvin, and the share of Carnot achieved.
- Source and sink flows from the existing coil function (air), plus a water version ṁ = Q / (4.19 × ΔT).

### 4.2 Is "electrical load per item" for the cold room linked to the electrical section or the transformer?

No. The three sections are islands.

- Cold room computes Q0 and, only if a COP is typed, one `P_elec` figure. Fans, lights and defrost heaters are entered as heat loads, never offered as electrical loads.
- Refrigeration holds the selected compressor's `P_kW` and catalog column `A` (read but not shown in the results table), but saves nothing and does not read the cold-room Q0.
- Electrical starts from Example D, where "Cold room compressor 11 kW" was typed by hand and is unrelated to Example A's 15.4 kW duty. It has no import button.

Qualification is the only section that reads other sections' results.

### 4.3 Reference features still missing that need no manufacturer data

Judged from the lead's feature list, not from the screenshots.

| Feature | Why no vendor data is needed |
|---|---|
| Heat-pump mode | Section 4.1 |
| COP and share of Carnot for each catalog row and for the audit | Q/P from the catalog the user imports; Carnot from T0 and Tk |
| Daily and yearly energy, kWh | P × run hours, both already inputs |
| Pipe sizing by velocity | ṁ = Q0/q is already computed; the user enters density and a velocity limit |
| Discharge temperature estimate | Pressure ratio and a polytropic exponent entered by the user; label as an estimate |
| Door infiltration from door size and open time | Uses only air properties, which the psychrometric engine already has. Benchmark recommendation 8 |
| Pull-down time | Product mass, specific heat and spare capacity are already inputs |
| Respiration and packaging loads | User-entered W/tonne and kg × cp |
| Refrigeration circuit diagram | Symbols for the drawing section (compressor and evaporator already exist) |
| Wet-bulb, entry by dew point, air mixing | Standard psychrometric relations, iterative |
| Capacitor step selection, per-item current, cable table the user fills | Arithmetic on values already present |

Still correctly deferred, because they need tables: refrigerant property lookup, expansion-valve and accessory selection, foam yield.

---

## 5. Decide: ranking

Rule used: must-fix means a wrong number, a check that cannot work, a value shown as missing when it exists, text that would mislead a consultant, or an explicit request with no coverage. Everything else is nice-to-have.

### 5.1 Must fix before handing to a consultant

| # | Item | File | Concrete fix |
|---|---|---|---|
| 1 | Heat pump not covered | `js/calc/refrig.js`, `js/modules/refrig.js`, `js/examples/refrig.js`, `tests/refrig.test.js`, `docs/SPEC.md` | Add `heatPump({Q0, P, T0, Tk})` returning Q_h, COP_h, COP_c, Carnot COP and share of Carnot. Add a card, strings in both languages, example R4 and tests |
| 2 | Cold-room equipment not linked to electrical | `js/modules/coldroom.js`, `js/modules/refrig.js`, `js/modules/electrical.js` | Refrigeration saves `last.refrig` (model, P_kW, A, Qk) and offers "Use Q0 from cold room". Cold room and refrigeration get "Add to load schedule", which appends compressor, evaporator fans, condenser fans, defrost heaters and lights as rows. Electrical gets "Import from cold room / refrigeration" and a per-item current column |
| 3 | Joint warning can never fire | `js/calc/loads.js` lines 223, 237; `docs/SPEC.md` §2.6 | Compute the outside face T_out − U·(T_out − T_room)/h_out and compare with the outdoor dew point from T_out and RH_out. Add a test that makes it fire |
| 4 | Take-off under-counts wall panels | `js/calc/takeoff.js` line 38; `tests/refrig.test.js` line 116; `docs/SPEC.md` §2.8 | n_w = 2·⌈L/pw⌉ + 2·⌈W/pw⌉. Example H becomes 36. Register H as a loadable example |
| 5 | Coil air flow uses 1.2 kg/m³ everywhere | `js/calc/refrig.js` line 71; `js/modules/refrig.js` | Add an air-temperature input for each coil and take density from `UA.calc.psychro.density`. Show the density used in the steps |
| 6 | Qualification basis rows always "missing" | `js/modules/qualification.js` lines 153 to 156 | Use `S_rating` for the transformer, add `ACH` for HVAC, store and read a real BMS value (`maxExcursion_K`), add a refrigeration basis, move labels into `UA.t`. Add a test that every basis key exists in what its module stores |
| 7 | Units reversed in Arabic | `js/core/ua.js` `UA.field` (`span.unit`), `css/app.css`, grid options in `js/modules/cad.js` | Set `direction: ltr; unicode-bidi: isolate` on `.unit` in `css/app.css`, and wrap numeric option labels such as "100 mm" in a left-to-right mark |
| 8 | BMS text overclaims | `js/modules/bms.js` (`bms.intro`, `bms.disclaimer`, C_th help) | Say moisture is removed directly with no coil. Replace "test settings before commissioning" with "see how the loop behaves; gains do not transfer to site". Mark C_th default as air only |
| 9 | Home opens last | `js/core/ua.js` line 22 | Sort with `a.order === undefined ? 99 : a.order`. Add a test |
| 10 | GitHub push and live link unverified; README empty | `README.md` | Lead confirms the push and the Pages link, confirms `dist/` is unchanged, and puts the link plus run, test and build steps in the README |

### 5.2 Nice to have

1. Persist the electrical and BMS forms like the other sections (`js/modules/electrical.js`, `js/modules/bms.js`).
2. Cold-room defaults: air changes that depend on room volume, people heat that depends on room temperature, light hours, respiration and packaging loads (`js/calc/loads.js`).
3. Voltage drop: relabel as "feeder at total load", or let the user pick a row for a true branch check.
4. Psychrometrics: wet-bulb, entry by dew point, mixing of two air streams, a sub-zero example.
5. Cleanroom: required flow from a target ACH; pressure-cascade leakage estimate.
6. Refrigeration: COP and share of Carnot, kWh/day, pipe sizing by velocity, case-insensitive filters, quoted CSV fields.
7. Use dry-air density with enthalpy, or state the 1 % effect.
8. Transformer list: add 63 and 125 kVA, or let the user edit the list.
9. Bilingual clean-up: footer and brand through `UA.t`; example names as `{ar, en}` everywhere; Home section list reads module titles.
10. One example picker and one shared helper file for the copied functions; move take-off strings and tests to their own files; give refrigeration a page heading; clear optional fields when an example loads; delete `home.dl` or use it.
11. Docs: SPEC header to v1.2 and sections in order; fix the dew-point range line; bring `consultant-review.md` test count and open list up to date; CONTRACT §3 and §5.
12. Self-test: run a calculation in each section, then click the buttons that appear. Add a check that `dist/` matches the sources.
13. More examples: chilled room above 0 °C, PQ protocol, heat pump.
14. EMS: electrical energy and cost from thermal kWh and a COP input.
15. Drawing: refrigeration circuit symbols, plant schedule and area totals for landscape.

---

## 6. Act

1. Lead confirms `dist/utilities-app.html` is unchanged, then fixes must-fix items 3 to 9 first. They are small, each has a named line, and each needs one new test.
2. Then items 1 and 2, which are new work: heat-pump mode and the cold room → refrigeration → electrical link. Update SPEC before code, as the contract requires.
3. Rebuild `dist/`, rerun `node --test tests/*.test.js` and the browser self-test, then push and record the live link in the README (item 10).
4. A QA pass that did not build the changes checks each fixed item in both languages and at 390 px, since the last pass had none.
5. Nice-to-have items go to a backlog in the order listed.
