# Reference review: refrigeration and cold-room features

Date: 2026-11-29. Source: 33 screenshots of a commercial cold-room design tool, supplied by the owner as a method reference.

## Rule applied

Only calculation methods were taken. No screen layout, labels, wording, brand names, model names, or catalog numbers were copied.
Where a method needs data (refrigerant tables, pipe tables, manufacturer ratings), the app asks the engineer to enter it. It does not ship that data.

v1.6 update (2026-11-30): the owner asked for the app to look like his references (pictures, not text). Kinds of picture were taken (3D room, plan, circuit diagram, result cards, load bars, P–T chart), drawn in our own composition and style. Nothing was traced or copied. The one shipped data set is a saturation-pressure table for 11 refrigerants, taken from cited published sources and checked against a second source (docs/refdata-sources.md); it is used by the drawing only, not by the selection calculation.

## Review by feature

Grouped by feature. The screenshots were not mapped one by one, so this table is not per image.

| Feature in the reference | What we took (method) | Status | Where |
|---|---|---|---|
| Swept volume from load | Vb = (Q0/q) · v_s / η_v · 3600, with q and v_s entered by the engineer | Added | `js/calc/refrig.js` `swept`, Refrigeration section |
| Compressor selection with coverage % | Coverage = Q_catalog / Q0, status under/ok/over, lowest power among accepted | Added | `refrig.select` |
| Filters by refrigerant and supply voltage | Optional filters on the imported catalog | Added | `refrig.select` |
| Cross-reference by swept volume | Rows within a tolerance of Vb, nearest first | Added | `refrig.crossRef` |
| Evaporator area and air flow | A = Q·1000/(K·ΔT_m); V̇ = Q·3600/(ρ·cp·ΔT_air); ACH with a room volume | Added, simplified K model, stated on the page | `refrig.coil` |
| Condenser heat rejection | Qk = Q0 + P_elec | Added | `refrig.condenserHeat` |
| Superheat and subcooling audit | SH = T_suction − T0, SC = Tk − T_liquid, with user targets | Added | `refrig.audit` |
| Panel take-off for the cold room | Panel counts, gross area, U-profile = 2(L+W) − door width, junction = 2(L+W) | Added, assumptions printed | `js/calc/takeoff.js` |
| Negative-room checks | Notes for the engineer when T_room < 0 °C. No invented values | Added | `js/modules/coldroom.js` |
| Engineering report block | Project fields, session summary, print, CSV of the selection | Added (a summary, not a full report template) | Refrigeration section 4 |
| Discharge temperature | Needs refrigerant tables | Deferred | Needs the owner's tables |
| Pipe sizing for liquid and suction lines | Needs standard pipe-sizing tables | Deferred | Needs standard tables |
| Expansion valve and accessory selection | Brand data | Not copied | Out of scope |
| PU foam yield and coving quantities | Manufacturer data | Deferred | Needs manufacturer data |
| Refrigeration circuit diagram | Drawing work | Added in v1.6 | Refrigeration drawing, Circuit tab |
| Heat pump mode, COP and Carnot share, daily energy | Qh = Q0 + P; COP_h; Carnot from T0 and Tk | Added in v1.3 | `refrig.heatPump`, Refrigeration section 3 |
| Cold-room equipment in the electrical load schedule | Compressor, fans, lights, defrost as rows; per-item current | Added in v1.3 | Electrical "Import" button |
| Brand, model and refrigerant catalog content | Product data | Not copied | The app imports a user catalog. The built-in sample is fictional. |
| Screen layout, labels, and wording | Presentation | Not copied | Our own wording and layout |
| French interface | Language | Deferred | Not built |

## Known gaps in this pass

- v1.2: independent QA had not been run. v1.3: an independent QA pass and a requirements review were run; see docs/qa-report.md and docs/requirements-review.md.
- Still deferred (need data the app does not hold): discharge temperature (refrigerant tables), pipe sizing (standard tables or user-entered density and velocity limits), expansion valve and accessory selection (brand data), foam yield (manufacturer data), circuit diagram symbols, French interface.
