# Utilities-App: external tool benchmark

Status: R&D review, not a product decision. Date of search: 2026-11-29.
Our-app column reflects /home/claude/utilities-app/docs/SPEC.md (planned v1 behaviour), not a tested build.

## 1. Scope and method

The review covers the seven modules in SPEC.md: psychrometrics, cold room load, HVAC block load and cleanroom air changes, electrical schedule with transformer sizing, voltage drop and power factor correction, the BMS room simulation, the 2D/PDF drawing module, and IQ/OQ/PQ protocol generation. Searches used WebSearch (standard mode for every lookup). Twelve vendor or product pages were read with WebFetch (as summaries of each page) before a permission prompt blocked further page fetches; one page (Engineering Toolbox psychrometric calculator) failed to load. After that point the review used search results only. Search results for many tools return titles and URLs but not page text, so any feature, price, platform or licence claim that depends on unread page text is marked "Not verified". No trial installs or hands-on tests were done. The matrix has six external columns; other tools found are listed in section 3 without matrix scores.

## 2. Feature matrix

Cell values: Yes, Partial, or Not verified. Source IDs (S#) are listed under the table. "Partial" means the page names a related capability but not the exact feature in the row. "Not verified" means no source read in this review confirmed the feature.

| Feature | Utilities-app (per SPEC) | Carrier HAP | Trane TRACE 700 | Danfoss Coolselector 2 | Autodesk AutoCAD | Bentley EasyPower | NREL EnergyPlus |
|---|---|---|---|---|---|---|---|
| Psychrometrics | Yes (SPEC 1) | Partial [S1] | Not verified | Not verified | Not verified | Not verified | Not verified |
| Cold room load | Yes (SPEC 2) | Not verified | Not verified | Partial [S3] | Not verified | Not verified | Partial [S6] |
| HVAC block load | Yes (SPEC 3) | Yes [S1] | Yes [S2] | Not verified | Not verified | Not verified | Partial [S6] |
| Cleanroom ACH | Yes (SPEC 3.2) | Not verified | Not verified | Not verified | Not verified | Not verified | Not verified |
| Electrical load schedule | Yes (SPEC 4.1) | Not verified | Not verified | Not verified | Not verified | Partial [S5] | Not verified |
| Transformer sizing | Yes (SPEC 4.2) | Not verified | Not verified | Not verified | Not verified | Not verified | Not verified |
| Voltage drop | Yes (SPEC 4.3) | Not verified | Not verified | Not verified | Not verified | Yes [S5] | Not verified |
| PF correction | Yes (SPEC 4.4) | Not verified | Not verified | Not verified | Not verified | Partial [S5] | Not verified |
| BMS simulation | Yes, simple PI (SPEC 5) | Not verified | Partial [S2] | Not verified | Not verified | Not verified | Partial [S6] |
| 2D drawing | Yes (SPEC 8) | Not verified | Not verified | Not verified | Yes [S4] | Not verified | Not verified |
| Scale-true PDF | Yes (SPEC 8) | Not verified | Not verified | Not verified | Not verified | Not verified | Not verified |
| Landscape symbols | Yes, indicative footprints (SPEC 8) | Not verified | Not verified | Not verified | Not verified | Not verified | Not verified |
| IQ/OQ/PQ templates | Yes, template-based (SPEC 7) | Not verified | Not verified | Not verified | Not verified | Not verified | Not verified |
| Arabic UI | Partial: Arabic labels go to SVG and print route only (SPEC 8) | Not verified | Not verified | Not verified | Not verified | Not verified | Not verified |
| Offline use | Yes (app is offline by design) | Not verified | Partial [S2] | Partial [S3] | Partial [S4] | Not verified | Partial [S6] |

Notes on the row values:
- Psychrometrics, HAP: the page says sizing reports can be plotted as state points on a psychrometric chart. A standalone psychrometric calculator is not verified.
- Offline use, TRACE 700: the page lists full standalone installers. It does not say whether licensing or activation needs an internet connection.
- Offline use, Coolselector 2: a desktop installer is offered, and a browser version also exists.
- Offline use, AutoCAD: the page says it runs on Windows and macOS. Offline behaviour is not stated.
- Offline use, EnergyPlus: the page describes a console program that reads input and writes text output. Supported operating systems are not stated.

### Source IDs

- S1 Carrier HAP: https://www.carrier.com/commercial/en/us/software/hvac-system-design/hourly-analysis-program/
- S2 Trane TRACE 700: https://www.trane.com/commercial/north-america/us/en/products-systems/design-and-analysis-tools/trane-design-tools/trace-700.html
- S3 Danfoss Coolselector 2: https://www.danfoss.com/en/service-and-support/downloads/dcs/coolselector-2
- S4 Autodesk AutoCAD: https://www.autodesk.com/products/autocad.html
- S5 Bentley EasyPower: https://www.bentley.com/products/easypower
- S6 NREL EnergyPlus: https://www.nrel.gov/research/software/energyplus

## 3. Per-tool notes

### 3.1 Carrier HAP (in matrix, S1)
- Does: load calculation using the ASHRAE heat balance method for building loads, hour-by-hour energy analysis, sizing reports for equipment selection, and psychrometric state-point plots. The page says HAP was tested according to ASHRAE Standard 140.
- Licence: paid. The page lists a price of $1,995 US and $2,445 CAN. The licence model (perpetual or subscription) is not stated. Platforms: not verified.
- Source: S1.

### 3.2 Trane TRACE 700 (in matrix, S2)
- Does: described as Trane's "legacy platform for load design and energy analysis" that is available again. It supports the EnergyPlus simulation engine. The page does not say whether it uses ASHRAE load methods or includes equipment selection.
- Licence: a trial download is offered. The full version requires a Customer ID; otherwise the user is pointed to "Order Software". Prices and licence type (perpetual or subscription) are not stated. System requirements are not stated.
- Installers listed for version 6.3.5.1: academic client (322 MB), network full install (624 MB), standalone full install (322 MB).
- Source: S2.

### 3.3 Danfoss Coolselector 2 (in matrix, S3)
- Does: described as helping users "optimize energy consumption and increase efficiency in any HVACR system". It runs calculations at set operating conditions (cooling capacity, refrigerant, evaporating and condensing temperatures) to help select components. The page does not name compressors, valves or condensers specifically.
- Licence: free. The page says "Get version 5.5.4 for free now!" Registration is not stated as required. A browser version is offered, and the page directs Mac and tablet users to it.
- Source: S3.
- Note: the free download is a vendor selection tool, not a load calculator.

### 3.4 Copeland Select (search result only)
- Does: the page describes it as "our leading selection software for making quick selections of compressors or refrigeration units". It covers compressors and condensing units.
- Licence: free status not verified. No registration mentioned on the page.
- Source: https://climate.emerson.com/en-gb/tools-resources/copeland-select-software

### 3.5 BITZER Software (search result only)
- Does: BITZER's compressor product selection software. The source article (dated 2016-12-07) covers the update 6.5.0 release, which adds refrigerant data, VariPack inverters, the EcoStar condensing unit series, Ecodesign data sheets, and ammonia oil separators.
- Licence: free status not verified. The article says the software "can be accessed via the BITZER website" and is also available as a download.
- The article is from 2016. The current version and its features are not verified.
- Source: https://www.coolingpost.com/products/bitzer-updates-product-selection-software/

### 3.6 Autodesk AutoCAD (in matrix, S4)
- Does: 2D and 3D drafting, design and modelling, with DWG files available on desktop, web and mobile. PDF export and plotting are not mentioned on the page.
- Licence: the FAQ states an annual subscription of $2,095 and a monthly subscription of $260. The page header says "Starting at $175 / month". The page does not explain the difference. A 15-day free trial is offered.
- Platforms: Windows and macOS (desktop); Chrome on the web; iOS, Android and Windows mobile.
- Source: S4.

### 3.7 Autodesk Revit MEP (search result plus fetch)
- Does: Revit includes HVAC duct and pipe modelling, plumbing layout, and electrical load tracking across the distribution system. It is sold on subscription, "starting at $251 / month", with a free trial.
- Source: https://www.autodesk.com/products/revit/features
- Note: it is a BIM tool, not a load calculator. It sits on the drawing side for the MEP and plant layout row.

### 3.8 Bentley EasyPower (in matrix, S5)
- Does: steady-state load flow for balanced and unbalanced systems; short-circuit calculations (included from the Standard tier up); arc flash and shock hazard assessment; motor starting (an optional TMS add-on at extra cost); voltage drop in steady state and motor starting under Auto Design; and power factor calculated at every point in the system. The page does not mention capacitor sizing for correction.
- Licence: paid. Presented as a 12-month Virtuoso subscription starting at $1,165 USD, with tiers and bus-count pricing. Academic use is free. A free trial is available.
- Source: S5.

### 3.9 ETAP transformer sizing module (search result plus fetch)
- Does: sizes two-winding 1-phase and 3-phase transformers for MVA rating and impedance, based on connected or operating load. It accounts for load growth, load factor, ambient temperature, altitude and cooling stage. The page lists standards it uses: ANSI/IEEE C57.12, C57.92, C57.96, and IEC 60076 and IEC 60726. Load flow is not mentioned.
- Licence: a free 30-day ETAP trial is offered. Pricing is on request. It is not stated whether the sizing module is included in the trial.
- Source: https://etap.com/product/transformer-sizing-software

### 3.10 SKM POWER*TOOLS (search result plus fetch)
- Does: short-circuit modules for ANSI C37 and IEC 60909, load flow, demand load, motor starting (TMS), arc flash, cable and transformer sizing, and cable sizing to BS 7671 (IEE Wiring module) and cable ampacity.
- Licence: the page links to a price list PDF but does not state prices or licence model. Treat paid status as "Not verified" beyond the price list link.
- Source: https://skm.com/product.html

### 3.11 NREL EnergyPlus (in matrix, S6)
- Does: described as "a whole-building energy simulation program" that models energy demand for climate control, lighting, ventilation, equipment, and building water use. It is a console program that reads input files and writes text output.
- Licence: the NREL page lists EnergyPlus among "open-source software offerings" and links to the GitHub repository (github.com/NREL/EnergyPlus). Licence terms were not read.
- Source: S6.

### 3.12 Cleanroom design calculator, Filtersales (search result plus fetch)
- Does: the calculator takes room length, width and height and outputs HEPA filter count, low air return count and lighting fixture count. The page says the calculator uses "industry-standard formulas and ISO 14644 guidelines to estimate airflow and air changes per hour", but the results panel does not show airflow or ACH. Recovery time is not mentioned.
- Licence: "free" status is not stated. The page offers a "Free Air Quality Assessment" as a separate service, so the calculator sits on a vendor's sales site.
- Source: https://www.filtersales.com/tools/cleanroom-design-calculator/

### 3.13 Psychrometric tools (search results only)
- Microsoft Store app (https://apps.microsoft.com/detail/9n85n5c92pzs): the listing says it "offers four different calculations and shows the results both in a pane and on a psychrometric diagram". Price and platform details beyond the store are not verified.
- Greenheck psychrometric calculator (https://www.greenheck.com/resources/software/psychrometric-calculator): listed; features and licence not verified.
- Munters PsyCalc (https://munters.com/en-jp/knowledge-bank/apps-and-calculators/psycalc-psychrometric-software): listed; features and licence not verified.
- Engineering Toolbox online psychrometric calculator (https://www.engineeringtoolbox.com/psychrometric-online-calculator-d_1094.html): the page failed to load during review. Features and free status are not verified.

### 3.14 Cold-room calculator category (search results only)
- Listings found: "Cold Room Calculator" on the App Store (https://apps.apple.com/app/id566083556); "Cr Calc – Cold Room Calculator" (https://apps.apple.com/app/id1443169073); "Blue Cold Heat Load Calculator" (https://apps.apple.com/app/id6590624925); a web cold-room calculator from Lu-Ve (https://lu-ve.com/cold-room-calculator/); and the Emerson KoldPro refrigeration tool suite (https://climate.emerson.com/en-sg/tools-resources/hvac-and-refrigeration-software-tools/koldpro).
- No listing was opened. Features, Arabic language support, and whether the calculation method is published are all "Not verified" for each product.
- No product aimed at Arabic-speaking engineers was verified. The listings above carry English titles. This review did not copy any UI, text or layout from them.

### 3.15 IQ/OQ/PQ tools (search results only)
- The search returned mainly guidance articles (for example https://simplerqms.com/iq-oq-pq/ and https://ifactoryapp.com/industries/pharmaceuticals/equipment-qualification-iq-oq-pq-pharma-digital) and a vendor page for Accruent Meridian (https://www.accruent.com/resources/blog-posts/simplify-system-validation-streamline-compliance-meridian-cloud-life-sciences).
- No IQ/OQ/PQ software was verified for protocol templates, pricing or features. Column values for this row are all "Not verified".

### 3.16 Free voltage drop calculators (search results only)
- Many free web calculators were listed (for example https://sourceforge.net/projects/voltagedrop/ and https://www.calculator.net/voltage-drop-). Features, licence and whether each is free are "Not verified".

## 4. Gaps and priority recommendations

Ranked for a utilities consultant. Effort: S (under about 1 week), M (1 to 3 weeks), L (over 3 weeks). Effort figures are estimates, not measured.

1. Publish verification evidence for SPEC Examples A to G as automated tests. Why: HAP publicly claims testing against ASHRAE Standard 140 (S1). A consultant needs to see that the app's numbers match the SPEC's expected values. Effort: S.
2. Add wet-bulb and psychrometric state-point plotting. Why: SPEC section 1 excludes wet-bulb, and HAP plots state points on a psychrometric chart (S1). Effort: M.
3. Add a sol-air and solar gain method for HVAC envelopes. Why: SPEC section 3 leaves solar gain as a user input with a warning, and HAP and TRACE model building loads more fully (S1, S2). Effort: L.
4. Add a short-circuit check for transformers and feeders. Why: ETAP, SKM and EasyPower all include fault analysis modules (S5, section 3.9, section 3.10). The app currently sizes only by kVA. Effort: L.
5. Add a cable sizing step with a user-editable table. Why: SPEC section 4.3 takes R and X as inputs with no cable table. SKM covers cable sizing and ampacity (section 3.10). Effort: M.
6. Add capacitor step selection to power factor correction. Why: SPEC section 4.4 computes kVAr only. EasyPower calculates power factor at every point but does not mention capacitor sizing (S5). Effort: S.
7. Add ISO 14644-style recovery test guidance and a pressure cascade check to the cleanroom module. Why: the Filtersales calculator cites ISO 14644 for ACH (section 3.12), and SPEC section 3.2 explicitly says it is not a substitute for ISO 14644-3 test methods. Effort: M.
8. Replace the door-opening estimate with a method that uses door-open frequency and duration. Why: SPEC section 2.3 uses a single air-exchanges-per-day input with a warning that it is an estimate. Effort: M.
9. Add an audit trail and versioned export for IQ/OQ/PQ protocols. Why: SPEC section 7 includes a signature field only. Consultants need a record of who changed what and when. The app must not claim GMP compliance. Effort: M.
10. Add right-to-left Arabic layout and Arabic labels in the main UI, not only in SVG and print output. Why: SPEC section 8 routes Arabic labels to SVG and print only, and the PDF title block is Latin-only. Effort: M.

Offline install and cache testing was considered but dropped from the top ten. Effort: S.

## 5. What we deliberately should NOT copy

- Vendor selection data and product curves from Danfoss, Copeland, BITZER, or any other manufacturer. Their selection software is the vendor's data and is not licensed for reuse here. The app should keep the user-supplied catalogue approach in SPEC section 6.
- Proprietary design-data libraries, such as the weather and equipment files that come with TRACE 700 (for example the IWEC weather file and the 90.1 libraries listed on the Trane download page, S2). Their licences are not verified in this review.
- Tables taken from ASHRAE handbooks, IEC or IEEE standards, or cable manufacturers. Use the equations with a stated basis line, as SPEC section 1 does with the Hyland and Wexler form. Do not reproduce the tables.
- Short-circuit impedance and cable data from ETAP, SKM or EasyPower.
- Symbol libraries and drawing blocks from Revit or AutoCAD. Footprints stay indicative, as SPEC section 8 requires.
- The UI, text or layout of any cold-room calculator app or web tool found in section 3.14. Only the existence of the category is noted here.

## 6. Limits of this review

- Coverage: about 20 tools and sites were identified. Six are in the matrix. Most cells are "Not verified" because search results return titles and URLs but not page text for many tools.
- Blocked reads: after WebFetch permission was refused, no further pages were opened. The Engineering Toolbox page failed to load. Cold-room app listings were never opened.
- Dates: prices and feature statements reflect the pages as read on 2026-11-29. The BITZER article is from 2016. Prices may have changed and are not guaranteed.
- No trials or hands-on use: no software was installed or run, so performance, accuracy and platform support are not tested.
- Standards: the standards named in tool pages (ASHRAE, IEC, IEEE, ISO, BS 7671) were not read against their source texts.
- Arabic and offline claims for external tools were checked only where a page stated them.
- The Utilities-App column reflects planned v1 behaviour from SPEC.md. It does not reflect what the code currently does.
