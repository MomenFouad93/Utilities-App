# Section drawings (v1.6): acceptance list

The owner's comment (2026-11-30): the calculation sections are text only. He wants the look of his reference
screenshots, where every result comes with a drawing: a 3D room, a plan with dimensions, the refrigeration
circuit with its pressures, the load breakdown, and result cards. His Electrical Lab and ergonomics apps set the
level he expects.

Rule: we draw the same kinds of picture with our own composition and palette. No names, models, screen layouts
or wording are copied from the reference product.

## For every calculation section
1. A drawing panel sits beside the form on a laptop (from 1000 px) and above it on a phone. It is visible as soon
   as the section opens, with no Calculate press needed.
2. The drawing follows the inputs as you type. It calls the same engine as the result tables, and a test checks
   for every worked example that the numbers shown in the drawing equal the engine result.
3. Each section has its own kind of drawing. They are not all the same layout.
4. All text is available in Arabic and English, works right to left, and is readable at 390 px and at 1366 px.
   The page never scrolls sideways.
5. Everything is SVG with no extra library, works offline, and is included in the single file.
6. Printing gives a light version of the drawing.
7. The self-test passes and fails if a section has no drawing.

## Per section
| Section | Drawings |
|---|---|
| Cold room | Result cards (Q0, volume, room temperature). Tabs: 3D outside, 3D cut-away, 2D plan with dimensions. Drag to turn the 3D views; zoom; reset. Load breakdown bars with the parts of each load. Engineering notes (condensation, room below 0 °C) |
| Refrigeration | Result cards. Circuit diagram with LP/HP pressures, T0, Tk, superheat, subcooling and compression ratio. Saturation P–T chart with the operating points (bubble and dew for blends). Compressor coverage bars. Pressures come only from cited tables, checked against a second source |
| Psychrometrics | Psychrometric chart drawn from the app's engine, with the state point, its dew-point and enthalpy lines (process lines need a second state: not in v1.6) |
| HVAC loads | Load breakdown (sensible and latent), AHU schematic with airflow and temperatures, room heat-gain sketch, and the room pressure cascade where the section has cleanrooms |
| Electrical | Single-line diagram (supply, transformer, main breaker, busbar, feeders), load bars, transformer loading gauge, and phase balance if the engine provides it |
| BMS | Plant schematic in HMI style that replays the simulation (room colour by temperature, valve and heater outputs, alarms), trend charts with a time cursor, result cards |
| Qualification | V-model coloured by the status of each stage |
| Home | Visual tiles, one picture per section |

## Status
| Section | Built | Engine match test | Self-test ar/en | Known limits |
|---|---|---|---|---|
| Cold room | Yes | tests/viz-coldroom.test.js | Pass | Unit scale and pipe routes are illustrative |
| Refrigeration | Yes | tests/viz-refrig.test.js, tests/refdata.test.js | Pass | 11 refrigerants with cited, cross-checked tables (docs/refdata-sources.md); R1234yf and others: temperatures only. R448A bubble above about −7 °C rests on one source |
| Psychrometrics | Yes | tests/viz-psychro.test.js | Pass | One state point; no wet-bulb lines (engine has none) |
| HVAC loads | Yes | tests/viz-hvac.test.js | Pass | Cascade pressures are typical values, labelled not calculated; mixed air, return air and condensate are marked ≈ |
| Electrical | Yes | tests/viz-electrical.test.js | Pass | No phase balance, breaker or cable sizes (engine gives none) |
| BMS | Yes | tests/viz-bms.test.js | Pass | Heating path checked in the browser only |
| Qualification | Yes | tests/viz-bms.test.js (strings) | Pass | URS and DQ come from header fields and stored design values |
| Home | Yes | Self-test | Pass | — |

Self-test now fails with NO-DRAWING when a calculation section mounts without a `.viz-panel svg`, and with RAW-KEY for untranslated `viz.*` keys.
QA and reviewer findings: see the release commit.
