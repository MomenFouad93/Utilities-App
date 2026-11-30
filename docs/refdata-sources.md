# Refrigerant saturation data: sources (v1.6)

`js/calc/refdata.js` holds saturation pressure-temperature tables for the refrigeration drawing (LP/HP gauges, compression ratio,
P–T chart). Every number was copied from the published table named below, in that table's own units; the code converts the units
(kPa ÷ 100, psi × 0.0689475729, gauge + 1.01325). Nothing was typed from memory.

All pages were accessed on **2026-11-30**.

## Rules

- Interpolation: ln P linear in 1/T (T in kelvin) between neighbouring table rows. No extrapolation: outside the first and last row
  `sat()` and `tsat()` return `null`, and the drawing says "outside the table".
- Gauge pressure = absolute − 1.01325 bar (standard atmosphere).
- Blends: LP = **dew** pressure at T0 (superheat reference), HP = **bubble** pressure at Tk (subcooling reference). The ratio HP/LP uses
  absolute pressures.
- A refrigerant ships only if a second, independent published table agrees with it (`tests/refdata.test.js`).
- Tolerance: pure fluids 1.0 %, blends 1.5 %, plus half of the last printed digit of the second source. These were set after a
  first comparison run showed how far published tables differ (blend tables from different publishers differ by up to 1.5 % at the
  ends of the range); they were not fitted to make a single refrigerant pass, and R407C was given a third source instead of a wider
  tolerance (see the note).
- `tests/refdata.test.js` also checks every stored row: pressure rises with temperature, and each row lies within 0.7 % of the ln P–1/T
  line through its neighbours. A typing error in a table would fail this.

## Shipped refrigerants

| Ref. | Data in the app (primary) | Units of the source | Second source used in the test | Max. deviation seen |
|---|---|---|---|---|
| R134a | NIST Chemistry WebBook SRD 69, "Saturation Properties for Ethane, 1,1,1,2-tetrafluoro- (R134a)", EOS Tillner-Roth & Baehr 1994, −50…70 °C every 10 K | bar abs | Chemours, Freon™ 134a Thermodynamic Properties (SI Units), Table 1 (−40, −20, 0, 20, 40, 60 °C) | 0.13 % |
| R290 (propane) | NIST WebBook, "Saturation Properties for Propane", EOS Lemmon, McLinden & Wagner 2009, −50…70 °C | bar abs | Gas Servei, Technical data sheet R-290, "Pressure / temperature table" (−40…50 °C) | 0.21 % |
| R600a (isobutane) | NIST WebBook, "Saturation Properties for Isobutane", EOS Bücker & Wagner 2006, −50…70 °C | bar abs | Gas Servei, Ficha técnica R-600a, "Tabla de presión / temperatura" (−10…50 °C; colder rows have only 2 significant digits) | 0.42 % (at −10 °C, value printed as 1.08) |
| R717 (ammonia) | NIST WebBook, "Saturation Properties for Ammonia", EOS Gao, Wu, Bell & Lemmon 2018, −50…70 °C | bar abs | The Engineering ToolBox, "Ammonia - NH3 - Thermodynamic Properties" (bar) | 0.19 % |
| R744 (CO₂) | NIST WebBook, "Saturation Properties for Carbon dioxide", EOS Span & Wagner 1996, −50…30 °C plus the critical point 30.9782 °C / 73.773 bar given on the same page | bar abs | Carrier Transicold, "R-744 Temperature - Pressure Chart" © 2014 (bar g) | 0.18 % |
| R404A | Chemours, Freon™ 404A Thermodynamic Properties (SI Units), C-11766 (7/19), Table 1, liquid pf / vapor pg, −50…60 °C | kPa abs | Arkema, "Saturation Pressure-Temperature Data for R-404A (psig)", liquid / vapor | 1.18 % (at −40 °C) |
| R407C | Arkema, Forane® 407C Thermodynamic Properties (Saturation) - SI, liquid / vapor, −50…60 °C | kPa | A-Gas, Technical Information Sheet R407C, "Pressure- Temp Chart" (version 1.82523), °C/psig, liquid / vapor, 5…140 °F rows | 0.82 % |
| R410A | Chemours, Freon™ 410A Thermodynamic Properties (SI Units), C-11747 (2/23), Table 1, −50…60 °C | kPa abs | Arkema, Forane® R-410A Thermodynamic Properties (Saturation) - SI | 0.51 % |
| R507A | Arkema, Forane® 507A Thermodynamic Properties (Saturation) - SI, −50…60 °C | kPa | A-Gas, R507 Technical Information, "Pressure- Temp Chart" (psig), version 3.31122 | 1.46 % (at 60 °C) |
| R448A | Honeywell, Solstice® N40 (R-448A) Technical Data Sheet © 2014, table "Pressure and temperature": P abs 100…2900 kPa with bubble and dew temperatures | kPa abs, °C | Arkema, Forane® 448A Technical Data Sheet, vapor pressure at 50, 70, 105, 115, 130 °F (psia; matches the **dew** curve), and Hudson Technologies R-448A Pressure Temperature Chart, liquid / vapor at −20, 0, 20 °F (psig; bubble and dew) | 1.00 % |
| R449A | DuPont/Chemours, Thermodynamic Properties Opteon® XP40 (R-449A) © 2014, saturation table, liquid pf / vapour pg, −50…60 °C | kPa abs | Hudson Technologies, R-449A Pressure Temperature Chart (psig, liquid / vapor) | 0.38 % |

### URLs

- NIST R134a: https://webbook.nist.gov/cgi/fluid.cgi?TLow=-50&THigh=70&TInc=10&Digits=5&ID=C811972&Action=Load&Type=SatP&TUnit=C&PUnit=bar&DUnit=kg%2Fm3&HUnit=kJ%2Fkg&WUnit=m%2Fs&VisUnit=uPa*s&STUnit=N%2Fm&RefState=DEF
- NIST propane: same query with `ID=C74986`; isobutane `ID=C75285`; ammonia `ID=C7664417`; carbon dioxide `ID=C124389` with `THigh=30`.
  (The WebBook names this page "saturation properties — temperature increments"; it is requested with `Type=SatP`.)
- Chemours R-134a: https://www.freon.com/en/-/media/files/freon/freon-134a-si-thermodynamic-properties.pdf
- Gas Servei R-290: https://gas-servei.com/wp-content/uploads/2024/06/Technical-data-sheet-R-290-Gas-Servei-1.pdf
- Gas Servei R-600a: https://gas-servei.com/wp-content/uploads/2024/02/ficha-tecnica-r-600a-gas-servei.pdf
- Engineering ToolBox ammonia: https://engineeringtoolbox.com/ammonia-d_971.html
- Carrier Transicold R-744: https://www.transcentral.carrier.com/cpgtechpubs/toolbox/temp-pressure-chart_r744.html
- Chemours R-404A: https://www.freon.com/en/-/media/files/freon/freon-404a--thermodynamic-properties-si.pdf
- Arkema R-404A P–T chart: https://www.Arkema.com/files/live/sites/shared_arkema/files/downloads/products/fluorochemicals/forane-404a-pressure-temperature-chart.pdf
- Arkema R-407C: https://www.Arkema.com/files/live/sites/shared_arkema/files/downloads/products/fluorochemicals/Forane-407C-Thermodynamic-properties-Si.pdf
- A-Gas R407C: https://agas.com/media/j0al2dwl/r407c-technical-information.pdf
- DuPont Suva 407C (outlier, not used in the test): https://resource.bakerdist.com/is/content/Watscocom/Gemaire/dupont-suva_d10224245_article_1366804064512_en_ss.pdf?fmt=pdf
- Chemours R-410A: https://www.freon.com/en/-/media/files/freon/freon-410a-si-thermodynamic-properties.pdf
- Arkema R-410A: https://www.Arkema.com/files/live/sites/shared_arkema/files/downloads/fluorochemicals/forane-410a-thermodynamic-properties-si.pdf
- Arkema R-507A: https://www.Arkema.com/files/live/sites/shared_arkema/files/downloads/products/fluorochemicals/Forane-507A-Thermodynamic-properties-Si.pdf
- A-Gas R507: https://www.agas.com/media/pxhgonli/r507-technical-information.pdf
- Honeywell Solstice N40: https://www.honeywell-refrigerants.com/europe/wp-content/uploads/2015/03/Solstice-N40-TDS-141216-vF.pdf
- Hudson Technologies R-448A: https://www.hudsontech.com/pdfs/pt-charts/R-448A-Pressure-Temperature-Chart.pdf
- Arkema Forane 448A TDS: https://forane.arkema.com/files/live/sites/shared_arkema/files/downloads/fluorochemicals/Forane_Refrigerants_448A_TDS_Final.pdf
- Opteon XP40 (R-449A) thermodynamic properties: https://schiessl.pl/Dokumentacja%20techniczna/Oleje%2C%20czynniki%2C%20ch%C5%82odziwa/Czynniki%20III/R449A/W%C5%82a%C5%9Bciwo%C5%9Bci%20termodynamiczne%20R449A%20EN.pdf
- Hudson Technologies R-449A: https://www.hudsontech.com/pdfs/pt-charts/R-449A-Pressure-Temperature-Chart.pdf

## Notes

- **R407C.** The DuPont Suva 407C table (older formulation) is 1.1 to 1.9 % below Arkema at every row. A third source, the A-Gas
  R407C chart, agrees with Arkema within 0.8 %, so the app keeps Arkema, the test uses A-Gas, and DuPont is recorded here as the
  outlier. At 40 °C the DuPont difference is about 0.2 bar.
- **R404A, R507A.** The largest differences are at the ends of the range (−40 °C for R404A, 60 °C for R507A), up to 1.5 %.
- **R448A.** The Honeywell table is indexed by pressure; the app stores it as two curves (bubble T, dew T) against pressure. Arkema
  lists one "vapor pressure" per temperature; it matches the dew curve (within 0.9 %), not the bubble curve (11–17 % off), so it is
  compared as dew. The bubble curve is checked against Hudson at −20, 0 and 20 °F only (within 1.0 %): the higher Hudson rows came
  out of the text extractor in a scrambled order (about 14 % off, a row shift) and were not used, so the bubble curve above −7 °C
  rests on the Honeywell table alone.
- **R717.** The Engineering ToolBox page does not name the data source behind its table.
- **R744.** The table ends at the critical point (30.98 °C). Above it there is no condensing pressure (transcritical); `sat('R744', 40)`
  returns `null` and the drawing says so.
- The A-Gas charts list °C converted from whole °F (5 °F printed as −15 °C); the test uses the °F values.
- Source digits were read with a text extractor. Rows of the R407C table were re-read as raw text lines after a first reading put the
  wrong numbers in the dew column; the stored values are the raw-line values.

## Left out

- **R1234yf.** It is not in the NIST WebBook fluid list, and no published saturation table could be read and cross-checked from two
  sources in this session (a journal table was behind a browser check). The picker lists it as "no verified data"; the drawing shows
  temperatures only.
- Any other refrigerant typed in section 1 (for example R22) has no table: the drawing shows temperatures only and says so.

Pages that could not be read: Honeywell Genetron R-407C guide and P–T chart (redirect to solstice.com), Honeywell Solstice 449A data
sheet (same redirect), Hudson Technologies R-407C chart (permission request timed out).
The NIST WebBook could not be reached from the command line (proxy refusal); its pages were read through the web reader.
