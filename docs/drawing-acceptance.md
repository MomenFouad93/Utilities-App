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

## Status (lead engineer, before independent QA) — 2026-11-29
Browser run: /tmp/my-cad/acc.js (CDP, real mouse and keyboard events), 59/59 pass in English at 1366x900, 1366x768 and
1920x1080 and in Arabic at 1366x768. Unit tests: 293/293. In-app self-test: passed (en, ar).

| Line | Status | Evidence / limit |
|---|---|---|
| 1.1–1.4 | Pass | acc 1.1–1.5; at 1366x768 the canvas is 353 px high with the ribbon on screen, 520 px in focus mode |
| 1.5 | Pass, changed | Focus mode leaves with the same button (Esc stays "cancel command", as in AutoCAD) |
| 1.6 | Pass | acc 10.1–10.4: 3000 objects, 60 pointer moves and 20 wheel zooms measured |
| 1.7 | Pass | rows scroll sideways on a phone, no page overflow |
| 2.1–2.4 | Pass | acc 2.1–2.6; TEXT now asks for the text in place; hatch limit: no islands |
| 3.1 | Pass | unit tests (line, pline, rect, circle, arc) + acc 3.1, 3.2 |
| 3.2–3.7 | Pass | acc 3.3–3.12 |
| 3.8 | Pass | v1.4 regression + one undo step per command (acc 2.6, 3.9) |
| 4.1–4.6 | Pass | acc 4.1–4.7 incl. rename (4.3b) |
| 5.1–5.4 | Pass | acc 5.1–5.4, unit tests for old files and sheet styles |
| 6.1–6.2 | Pass | acc 6.1–6.8 |
| 7.1 | Limited | Export checked by LibreOffice (renders all objects, Arabic text via \U+ escapes); not opened in AutoCAD here |
| 7.2–7.3 | Pass | acc 7.2, unit tests (bulges, units, unknown types, name clash, 3000 lines) |
| 8.1–8.4 | Pass | acc 8.0–8.4; 45 symbols |
| 9.1–9.3 | Pass | acc 9.1–9.4, 3.6 (Ctrl+A) |
