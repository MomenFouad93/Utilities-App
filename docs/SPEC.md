# Engineering spec: calculation basis

Owner: lead engineer (Claude). Purpose: the single source of formulas, default
values and example inputs. Implementation agents follow this file. The consultant
reviewer computes expected outputs from this file only, independently of the code.

Conventions
- SI units everywhere internally: m, m², m³, °C, K, kPa or Pa, kW, kJ, kg, s, h.
- Formula notation and symbols are English in all languages (engineering standard).
- Every coefficient is an input or a named constant with a basis string. Typical values are
  defaults the user can change. Nothing is presented as a manufacturer or code value unless
  the basis says so.
- All calc functions are pure: `(inputs) -> { ok, value, unit, steps[], warnings[] }`.
  `steps` = `[{label, formula, value, unit}]`. `warnings` = `[{key, vars}]` (UI translates `key`).

---

## 1. Psychrometrics (`UA.calc.psychro`)

Pressures in Pa. Temperatures in °C unless noted.

Saturation pressure, Hyland and Wexler form as published in ASHRAE Fundamentals (T in K):

Over water (T >= 0 °C):
  ln(p_ws) = C8/T + C9 + C10·T + C11·T² + C12·T³ + C13·ln(T)
  C8 = -5.8002206e3, C9 = 1.3914993, C10 = -4.8640239e-2, C11 = 4.1764768e-5,
  C12 = -1.4452093e-8, C13 = 6.5459673

Over ice (T < 0 °C):
  ln(p_ws) = C1/T + C2 + C3·T + C4·T² + C5·T³ + C6·T⁴ + C7·ln(T)
  C1 = -5.6745359e3, C2 = 6.3925247, C3 = -9.677843e-3, C4 = 6.2215701e-7,
  C5 = 2.0747825e-9, C6 = -9.484024e-13, C7 = 4.1635019

Reference points for testing (from ASHRAE saturation tables):
  p_ws(0 °C, water) = 611.2 Pa; p_ws(20 °C, water) = 2339 Pa; p_ws(-20 °C, ice) ≈ 103.3 Pa.

Humidity ratio from RH (%):
  p_w = RH/100 · p_ws ;  W = 0.621945 · p_w / (P − p_w)      P default 101325 Pa.

Humidity ratio from dew point Td: same equation with p_w = p_ws(Td).
Dew point from W: invert p_w = W·P/(0.621945 + W) and solve p_ws(Td) = p_w numerically (bisection, 0 to 60 °C; if p_w < p_ws(-60 °C) return NaN).

Enthalpy (kJ/kg dry air):  h = 1.006·T + W·(2501 + 1.86·T)

Moist-air density (kg/m³):  ρ = (P − p_w)/(287.042·T_K) + p_w/(461.495·T_K)

Checks: at 20 °C, 50 % RH, P = 101325 Pa: W ≈ 0.00726 kg/kg, h ≈ 42.9 kJ/kg, ρ ≈ 1.20 kg/m³.

Wet-bulb: not required in v1.

---

## 2. Cold room (`UA.calc.loads.coldroom`)

### 2.1 Panel U-value
  U = 1 / (1/h_in + t/k + 1/h_out)
  t = panel thickness (m), k = core conductivity (W/m·K), default 0.023 (basis: typical
  polyurethane core, verify with panel datasheet), h_in = 8.7 W/m²K (basis: still-air interior
  vertical surface, typical), h_out = 23 W/m²K (basis: typical outside film, typical).
  Ignore panel facings and joint bridging (warn that this underestimates real loads).

### 2.2 Transmission
Surfaces, each with its own exterior temperature:
- 4 walls, gross area A_w = 2·(L + W)·H.  Exterior temp = T_out.
- Ceiling A_c = L·W.  Exterior temp = T_out (roof / plant space, user may set T_roof).
- Floor A_f = L·W.  Exterior temp = T_ground (default 20 °C, basis: assumed, confirm on site).
  Floor heat flow is included only if `floor_insulated` is true, else the floor is excluded
  and a warning is raised.
- Door area A_d (input, default 0 m² for transmission): door surface is counted as wall
  with the same U, and its area is subtracted from the wall area. Default door 2.1 × 1.2 m.

  Q_trans = Σ U_i · A_i · (T_ext,i − T_room)   [kW, with U in W/m²K, A in m², ΔT in K, /1000]

### 2.3 Infiltration (door openings)
  N_day = air exchanges per day (input; default 2; warning: "estimate, depends on door use").
  V = L·W·H (m³)
  ṁ_air_h = N_day · V / 24   (m³/h)
  h_out = enthalpy at T_out, RH_out (psychro); h_in = enthalpy at T_room, RH_room
  ρ_in = density at T_room
  Q_inf = ṁ_air_h · ρ_in · (h_out − h_in) / 3600   [kW]

RH_room default 85 % (basis: typical cold-room setpoint assumption, change if known).

### 2.4 Product load
Inputs: m_day (kg/day), T_in (°C), T_room (°C), T_fp (freezing point, °C), cp_above (kJ/kg·K),
cp_below (kJ/kg·K), L_f (latent heat, kJ/kg), t_h (hours over which the load is removed, default 24).

Per kg:
  q = cp_above·(T_in − T_fp) + L_f + cp_below·(T_fp − T_room)   if T_in > T_fp > T_room
  q = cp_above·(T_in − T_room)                                     if T_in <= T_fp  (product already frozen)
  q = cp_below·(T_in − T_room)                                     if T_room >= T_fp (chilled, no freezing)
  Q_prod = m_day · q / (t_h · 3600)     [kW]   (kJ/kg × kg = kJ, divided by seconds)

Note: if T_room >= T_fp, the latent term is not included.

### 2.5 Internal loads (all converted to kW)
  Fans: Q_fan = N_fan · P_fan(kW) · duty_fan   (duty 24 h default = 1.0; fan electrical power becomes heat).
  Lights: Q_light = P_light(W/m²) · A_floor / 1000    (A_floor = L·W).
  People: Q_ppl = N_ppl · q_ppl(kW) · t_ppl_h / 24    (q_ppl default 0.3 kW, basis: typical at low temperature; verify).
  Defrost (average): Q_def = E_def(kW) · t_def_h / 24  (inputs; default 0).

### 2.6 Totals and refrigeration capacity
  Q_sub = Q_trans + Q_inf + Q_prod + Q_fan + Q_light + Q_ppl + Q_def
  Q_design = Q_sub · (1 + SF)            SF safety factor, default 0.10 (basis: engineering margin, editable)
  Q0 = Q_design · 24 / t_run              t_run = compressor run hours per day, default 16 (basis: common design practice).
  Electrical input estimate: P_elec = Q0 / COP_est; COP_est input default 2.0 (basis: placeholder, use the selected unit's rating).

Warnings to raise:
- t_run < 12 or > 20: "run time outside typical design range".
- Q_trans share of total > 60 %: "envelope dominated load: check insulation".
- Q_prod is 0: "no product load entered".

### 2.7 Example A, cold room (use these exact inputs in tests)
L=10, W=10, H=3 m, t=0.100 m, k=0.023, T_out=25, T_ground=20, T_room=-20,
RH_out=50, RH_room=85, N_day=2, door 2.1 × 1.2 m (already in wall area subtraction),
m_day=1000 kg/day, T_in=5, T_fp=-1.0, cp_above=3.6, cp_below=1.8, L_f=250, t_h=24,
N_fan=2, P_fan=0.75 kW, duty=1, P_light=5 W/m², N_ppl=2, q_ppl=0.3 kW, t_ppl_h=2,
E_def=0, SF=0.10, t_run=16, COP_est=2.0, floor_insulated=true.

Example A values in this file are examples for testing. They are NOT validated design data.

---

## 3. HVAC block load (`UA.calc.loads.hvac`)

Outdoor/indoor design conditions: T_o, RH_o, T_i, RH_i (inputs).
Envelope: list of surfaces with U (W/m²K), A (m²), and T_ext; plus glazing with U, A and
an externally supplied solar gain (kW, input; the app does NOT compute solar gain in v1, warn).

  Q_env = Σ U·A·(T_ext − T_i)/1000  [kW]   (sensible, for surfaces at T_ext)

Outdoor air:
  V̇_oa (m³/s) input.
  ρ_i = density at T_i ; h_o, h_i from psychro.
  Q_oa = ρ_i · V̇_oa · (h_o − h_i)        [kW]   (total: sensible + latent)
  Split for display: Q_oa_s = ρ_i·V̇_oa·1.006·(T_o − T_i);  Q_oa_l = Q_oa − Q_oa_s.

Internal gains (inputs):
  N_people · q_people_sensible(kW), N_people · q_people_latent(kW)   (defaults 0.07 kW sensible, 0.05 kW latent — basis: typical seated office, verify for your activity)
  Lighting W/m² · A_floor / 1000
  Equipment kW (input, sensible)

Totals:
  Q_s = Q_env_s + Q_oa_s + internal sensible (people, lights, equipment)
  Q_l = Q_oa_l + internal latent
  Q_total = Q_s + Q_l
  SHR = Q_s / Q_total
  Safety factor SF_hvac default 0.10 on total.
  Supply air volume for a given supply-to-room ΔT_s (input, default 10 K):
    V̇_sup (m³/s) = Q_s · (1 + SF) / (ρ · 1.006 · ΔT_s)       (sensible-only sizing)
  Air changes per hour for a room:  ACH = V̇_sup · 3600 / V_room.

Warnings: SHR < 0.5 or > 0.95 "unusual SHR, check latent sources"; V̇_oa > V̇_sup "outdoor air exceeds supply air".

### 3.1 Example B, office-like zone
Ti=24, RHi=50, To=40, RHo=35.
Walls: U=0.45, A=60, T_ext=To. Roof: U=0.35, A=100, T_ext=To+10 (roof sol-air simplification, user input).
Glazing: U=2.8, A=20, T_ext=To (solar gain input 3.0 kW).
Outdoor air 0.2 m³/s. People 10. Lights 12 W/m² on floor 100 m². Equipment 1.5 kW sensible.
ΔT_s = 10 K. SF = 0.10.

### 3.2 Cleanroom air-change and recovery (`UA.calc.loads.cleanroom`)
  ACH = 3600·V̇_sup / V_room (V̇_sup in m³/s)
  Recovery time (well-mixed, ideal): t_rec = ln(100)/ACH  hours? -> t_rec(h) = ln(100)/ACH(1/h).
  Example C: V_room = 50 m³, V̇_sup = 0.5 m³/s → ACH = 36 /h, t_rec = ln(100)/36 = 0.128 h = 7.7 min.

Basis line shown in UI: "ideal well-mixed model; not a substitute for ISO 14644-3 test methods".

---

## 4. Electrical (`UA.calc.electrical`)

### 4.1 Load schedule
Each item: name, kW_out (rated output), η (default 0.90 for motors, 1.0 for resistive
heaters/lights), PF (default 0.85 for motors), DF (demand factor, default 1.0), qty.
  P_in,i = kW_out · qty / η
  P_dem,i = P_in,i · DF
  Q_dem,i = P_dem,i · tan(acos(PF))
  P_total = Σ P_dem,i ;  Q_total = Σ Q_dem,i ;  S_total = sqrt(P_total² + Q_total²)
  PF_total = P_total / S_total

Warnings: PF_total < 0.9 "power factor low: consider correction"; η entered as 0 or >1: error.

### 4.2 Transformer
  Target loading LF default 0.80 (basis: typical design loading, editable).
  S_req = S_total / LF
  Standard rating = smallest value in [50, 100, 160, 250, 400, 630, 800, 1000, 1250, 1600, 2000, 2500] kVA
  with rating ≥ S_req. Basis: common preferred rating list, verify with your utility and standard.
  Actual loading = S_total / rating.
  Full-load current (3-phase, V_LL): I = S / (sqrt(3)·V_LL)   (V_LL default 400 V).

### 4.3 Voltage drop
  ΔV = sqrt(3)·I·L·(R·cos φ + X·sin φ)  with R, X in Ω/km input (no internal cable table in v1), L in m. Use L/1000 for km.
  ΔV% = ΔV / V_LL · 100. Warning if ΔV% > 3 ("check against your installation limit").

### 4.4 Power factor correction
  Q_c = P·(tan φ1 − tan φ2)   kVAr; φ1 from PF_total; φ2 from target PF (default 0.95).

### 4.5 Example D, electrical
Items:
- Cold room compressor: kW_out 11.0, η 0.92, PF 0.85, DF 1.0, qty 1
- Cold room evaporator fans: kW_out 0.75, η 0.85, PF 0.80, DF 1.0, qty 2
- AHU fan: kW_out 7.5, η 0.92, PF 0.85, DF 0.8, qty 1
- Lighting: kW_out 3.0, η 1.0, PF 0.95, DF 1.0, qty 1
- Heater (electric): kW_out 6.0, η 1.0, PF 1.0, DF 0.5, qty 1
V_LL = 400 V, LF = 0.80, cable R=0.5 Ω/km, X=0.08 Ω/km, L=80 m, target PF=0.95.

---

## 5. BMS: first-order room simulation (`UA.calc.bms`)

Lumped model, time step dt (s), Euler integration. Air-only thermal capacity default.

Temperature:
  C_th (kJ/K) input; default = ρ·V·1.006 + C_struct (C_struct input, default 0 for air-only)
  dT/dt = (Q_heat − Q_cool + Q_gain − UA·(T − T_out)) / C_th        [K/s, kW / kJ/K]

Humidity ratio W (kg/kg dry air):
  M_air = ρ·V                   (kg)
  ṁ_vent = ρ·V̇_vent             (kg/s)
  dW/dt = (ṁ_vent·(W_out − W) + ṁ_hum − ṁ_dehum) / M_air     (ṁ_hum, ṁ_dehum in kg/s)
  RH = psychro RH from (T, W)

Controllers (PI, anti-windup by clamping output):
  Cooling: e_c = T − T_sp_c ; u_c = clamp(Kp_c·e_c + Ki_c·∫e_c dt, 0, Q_cool_max)
  Heating: e_h = T_sp_h − T ; u_h = clamp(Kp_h·e_h + Ki_h·∫e_h dt, 0, Q_heat_max)
  Humidity: e_rh = RH − RH_sp ; if e_rh > 0: ṁ_dehum = clamp(Kd·e_rh, 0, ṁ_dehum_max);
            if e_rh < 0: ṁ_hum = clamp(-Kd·e_rh, 0, ṁ_hum_max)
  Dehumidification removes water, which needs a cold coil. This simplified model ignores the coil's
  sensible load for that step. Warn in UI.

Alarms: |T − T_sp| > band_T for longer than t_alarm → "temperature out of band". Same for RH.

Output: trace arrays t, T, RH, W, Q_cool, Q_heat, alarm flags, and a summary: time to reach band
after step change, max deviation, average cooling/heating power, energy kWh.

Steady-state checks (consultant tests):
- Cooling equilibrium with cooling-only P control: T_ss = T_sp + (Q_gain − UA·(T_sp − T_out) ... ) — for the lumped model without integral action, the steady state satisfies
  Kp·(T_ss − T_sp) = Q_gain − UA·(T_ss − T_out)  (kW, K). Solve: T_ss = (Q_gain + UA·T_out + Kp·T_sp)/(UA + Kp).
- With PI (integral action) and no saturation, T → T_sp and Q_cool_ss = Q_gain − UA·(T_sp − T_out).

### 5.1 Example E, BMS room, saturated cooling (analytic check)
V=50 m³, C_th=60 kJ/K, UA=0.6 kW/K, T_out=32 °C, Q_gain=6 kW (constant), T_sp_c=22 °C, T_sp_h=20 °C,
Kp_c=3 kW/K, Ki_c=0.02 kW/(K·s), Q_cool_max=10 kW, Q_heat_max=5 kW, initial T=28 °C, dt=1 s, duration 3 h.
The PI output sits at the cap of 10 kW. Steady state is set by the energy balance:
  Q_cool_max = Q_gain + UA·(T_out − T_ss)  →  T_ss = T_out − (Q_cool_max − Q_gain)/UA = 32 − 4/0.6 = 25.33 °C.
Expected: T settles at 25.33 °C (±0.05 K), the room never reaches 22 °C, Q_cool = 10 kW after ~1 h.

### 5.2 Example F, BMS room, unsaturated (analytic check)
Same as E but Q_gain = 2 kW and Q_cool_max = 20 kW. Expected: T → 22.0 °C with integral action (±0.05 K) within 3 h,
and steady Q_cool = Q_gain + UA·(T_out − T_sp) = 2 + 0.6·10 = 8.0 kW.

---

## 6. Compressor selection

Not in v1 with manufacturer data. The app takes a user-supplied catalog (JSON or pasted CSV)
with capacity at the operating point (kW), electrical data and dimensions. It selects
the smallest unit with capacity ≥ Q0 × (1 + margin). Sample entries are labelled
SAMPLE and carry no manufacturer data. The UI must state this in plain text.

---

## 7. Qualification support (IQ/OQ/PQ, template-based)

Module generates protocol tables (test name, method, acceptance criterion as an editable field,
result, pass/fail, signature). Criteria default to "per URS" text, not numbers, unless the user types them.
Design-basis values (Q0, V̇_sup, ACH, transformer rating) are pulled from the calc modules into the protocol.
The app does not claim GMP compliance.

---

## 8. Drawing and PDF (CAD module)

Model unit: mm. Layers: walls, equipment, pipes/services, dimensions, text, landscape.
Scale: 1:n. Paper: A4/A3/A2/A1/A0 landscape or portrait, plus custom mm.

PDF: vector, one page per sheet, MediaBox from paper size in points (1 mm = 72/25.4 pt).
Drawn size of a model length L_mm at scale 1:n = L_mm / n × 72 / 25.4 pt.
Check: a 100 mm line at 1:1 measures 283.46 pt; at 1:50 measures 5.67 pt.
Title block with Latin text only (standard PDF fonts). Arabic labels go to SVG and the print route.

Symbols (indicative footprints, mm, marked "replace with vendor dimensions"): cold room, AHU,
FCU, pump, tank, drain, transformer, panel, cooling tower, compressor, evaporator, door, window,
tree (canopy diameter), shrub, lawn (polygon), paving (polygon), road (polyline).

### 8.1 Example G, CAD sheet
Room 10,000 × 8,000 mm, wall thickness 200 mm, door 1,200 mm, cold room with 1 AHU and 1 drain,
scale 1:50, A3 landscape. Expected: sheet 420 × 297 mm; the 10,000 mm wall at 1:50 → 200 mm drawn = 566.93 pt.
