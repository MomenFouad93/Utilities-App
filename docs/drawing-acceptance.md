# Drawing section: acceptance list (v1.5)

Source: the scope sent to the owner on 2026-11-29. QA and the reviewer test against this list. Every line ends as
**Pass**, or as **Limited** with the limit named to the owner. Main target: a laptop (1366x768 and 1920x1080), mouse and
keyboard. Phones: the drawing still works in a simplified way; calculations are the priority there.

## 1. Laptop workspace, AutoCAD style
- 1.1 The canvas fills the screen height under a ribbon with tabs (Home, Annotate, Insert, Utilities, View).
- 1.2 Right-hand palettes: Properties, Layers, Blocks (and the sheet/file panel).
- 1.3 Command line at the bottom with a history of the last commands and messages.
- 1.4 Status bar: cursor X/Y, Grid, Snap to grid, Ortho, Polar, OSNAP toggles (F9, F8, F10, F3), current layer, scale.
- 1.5 A focus mode hides the app header and navigation for full-screen drawing (Esc or the button leaves it).
- 1.6 Smooth: pan, zoom and cursor moves stay fluid with ~3000 objects (measured).
- 1.7 Phone: tools still reachable; no page overflow.

## 2. Draw
- 2.1 Existing: line, polyline, rectangle, circle, arc (3 points), curve, polygon, freehand, wall, room, door, window,
  text, dimension.
- 2.2 Ellipse (centre, axis end, other half-axis).
- 2.3 Hatch: pick a closed object (rectangle, closed polyline, circle, ellipse); patterns Solid, ANSI31, ANSI37 (cross),
  with scale and angle. Limit: no islands.
- 2.4 Multiline text (MText) with editable content and height.

## 3. Modify
- 3.1 Trim and Extend on lines, polylines (segment), arcs and circles, against any of these.
- 3.2 Fillet (radius, 0 = sharp corner) and Chamfer (two distances) between two lines.
- 3.3 Break (at a point, or between two points) and Join (touching lines/polylines into one polyline).
- 3.4 Stretch (crossing window, move only the points inside).
- 3.5 Array: rectangular (rows, columns, spacing) and polar (count, angle, centre).
- 3.6 Match Properties (layer, colour, linetype, lineweight).
- 3.7 Grips: with Select, drag an endpoint, midpoint, centre, vertex or corner to edit the object.
- 3.8 Existing: move, copy, rotate, mirror, scale, offset, explode, erase, measure. Each command is one undo step.

## 4. Blocks and groups
- 4.1 BLOCK: name + base point + selection; the selection becomes an instance of the block.
- 4.2 INSERT: pick a block from the Blocks palette or by name; place with scale and rotation.
- 4.3 Blocks palette lists the drawing's blocks with a count; rename and delete unused blocks.
- 4.4 Explode turns a block instance back into its objects.
- 4.5 GROUP / UNGROUP: clicking any member selects the whole group.
- 4.6 Copy, move, rotate, mirror and scale work on block instances and groups.

## 5. Layers and properties
- 5.1 Layer manager: add, rename, delete (empty) layers; colour, linetype (Continuous, Dashed, Hidden, Center,
  Phantom, Dot), lineweight; on/off, lock, set current.
- 5.2 Object properties: layer, colour, linetype and lineweight ByLayer or override; edited from the Properties palette.
- 5.3 Linetypes and lineweights show on the canvas, in SVG, PDF and DXF.
- 5.4 Older drawings (fixed six layers) still open.

## 6. Annotation and inquiry
- 6.1 Dimensions: linear (horizontal/vertical), aligned, angular, radius, diameter, leader with text.
- 6.2 DIST, AREA (by points or by object), LIST (object data), ID (point coordinates).

## 7. Files
- 7.1 DXF export (R12 ASCII): layers with colour and linetype, lines, polylines, circles, arcs, ellipses (as
  polylines), text, hatches (as lines or solid), dimensions (as lines and text), blocks and inserts.
  Verified by an independent reader (LibreOffice). Opening in AutoCAD: to be confirmed by the owner.
- 7.2 DXF import: LINE, LWPOLYLINE/POLYLINE (bulges converted to arcs), CIRCLE, ARC, ELLIPSE, TEXT/MTEXT, INSERT and
  BLOCK, layers with colours. Unknown entities are counted and reported, not dropped silently.
- 7.3 Existing: PDF and SVG at scale, JSON save/open.

## 8. Utilities manager and consultant
- 8.1 Utilities symbol library: valves (gate, globe, check, ball, butterfly, PRV, solenoid), pumps, chiller, boiler,
  cooling tower, air compressor, dryer, receiver, AHU, FCU, filter, heat exchanger, PW loop, tank, transformer,
  panel/MCC, generator, UPS, instruments (PI, TI, FI, LI), fire extinguisher.
- 8.2 Service layer set in one click: CHWS, CHWR, HWS, HWR, CA, PW, WFI, steam, condensate, drain, fire, power,
  lighting, ELV, each with colour and linetype.
- 8.3 Equipment schedule (BOM): counts of symbols and blocks by type, CSV export.
- 8.4 Room/area schedule: closed rectangles/polylines with area and perimeter, named by the nearest text inside,
  CSV export.

## 9. Keyboard
- 9.1 Command aliases for every new command (shown on buttons); Enter/Space repeat; Esc cancels.
- 9.2 Ctrl+Z/Y, Ctrl+C/V (copy and paste inside the drawing with base point), Ctrl+A select all, Delete.
- 9.3 F3, F8, F9, F10 work wherever focus is while the drawing is open.

## Status after independent review and QA — 2026-11-29
Evidence: unit tests (tests/*.test.js), the lead's browser run /tmp/my-cad/acc.js (72 checks with real mouse and
keyboard events, en and ar, 1366x768, 1366x900, 1920x1080), the independent review (/tmp/review-v15) and QA
(docs/qa-report.md, section "Drawing workspace v1.5"). Every defect they raised is fixed or listed as a limit below.

| Line | Status | Evidence / limit |
|---|---|---|
| 1.1 | Pass | canvas height 328 px at 1366x768 (about 470 px in focus mode), 460 px at 900, 640 px at 1080 |
| 1.2–1.3 | Pass | palettes beside the canvas (left in Arabic); command history above the command line |
| 1.4 | Pass, note | GRID F9 is one toggle (grid snap); the grid itself is always drawn |
| 1.5 | Pass | focus mode hides the app bar and the section menu; Esc with nothing to cancel, or the button, leaves it; it ends when you leave the section |
| 1.6 | Pass | 3000 objects: about 1–3 ms per mouse move, about 11–16 ms per wheel step; with the CPU slowed 4x: 116 ms per pan move, 151 ms per wheel step |
| 1.7 | Pass | phone 390 px: no page overflow on any tab; tool rows scroll sideways |
| 2.1–2.4 | Pass | TEXT and MTEXT open an editor that takes the typing directly; hatch has no islands |
| 3.1–3.8 | Pass | one undo step per command, and undo never removes earlier work; locked and hidden objects are protected; chamfer takes two distances |
| 4.1–4.6 | Pass | mirror of a block flips it; copies leave groups; a block used inside another block cannot be deleted |
| 5.1–5.2, 5.4 | Pass | duplicate layer names refused, also against the Arabic labels of the built-in layers |
| 5.3 | Limited | linetypes and lineweights on canvas, SVG and PDF; DXF R12 carries linetypes but has no lineweight field |
| 6.1–6.2 | Pass | AREA perimeter exact for circles and ellipses |
| 7.1 | Limited | DXF R12 checked with LibreOffice; not opened in AutoCAD here. Arabic layer and block names become LAYER_1, BLOCK_1 (R12 rule); Arabic text is kept |
| 7.2 | Pass, note | also DIMENSION pictures, HATCH, SPLINE, mirrored blocks, paper space skipped; checked on written test files, not yet on a file from the owner's AutoCAD; rotated text comes in unrotated |
| 7.3 | Pass | |
| 7.4 (added 2026-11-29 evening) | Pass, limits | Open drawing: DXF, PDF (as objects or as image, chosen page and scale), images; DWG explained (save as DXF). Checked with a LibreOffice PDF and the app's own PDF, in index.html and the single file |
| 8.1–8.4 | Pass | plus: service line tool (tag + flow arrows), run lengths, equipment tags and duty, symbols inside blocks counted, named rooms on any layer, image underlay with scale calibration |
| 9.1–9.3 | Pass | shortcuts also work while the command line has focus; perpendicular, tangent and nearest snaps added |

Design choices (as in AutoCAD unless noted): a selection window started on an object needs the object fully inside
when dragged left to right; SCALE does not change text height (text height is a paper size); TRIM does not cut against
blocks and symbols; JOIN turns arcs into short straight segments.
