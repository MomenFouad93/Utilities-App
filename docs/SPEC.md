# Engineering spec: calculation basis

Version 1.5 (v1.4: drafting tools 8.2; v1.5: drawing workspace 8.3). v1.1: consultant Phase 1 corrections (docs/consultant-review.md). v1.2: refrigeration section, panel take-off, negative-room notes (docs/reference-review.md). v1.3: requirements-review fixes (docs/requirements-review.md): warm-side condensation check, per-wall panel count, coil air density, heat pump and COP. Items are marked with the version that changed them.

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
Dew point from W: invert p_w = W·P/(0.621945 + W) and solve p_ws(Td) = p_w numerically (bisection over −60 to +60 °C, see the v1.1 line below; if p_w < p_ws(−60 °C) return NaN).

Enthalpy (kJ/kg dry air):  h = 1.006·T + W·(2501 + 1.86·T)

Moist-air density (kg/m³):  ρ = (P − p_w)/(287.042·T_K) + p_w/(461.495·T_K)

Checks: at 20 °C, 50 % RH, P = 101325 Pa: W ≈ 0.00726 kg/kg, h ≈ 38.55 kJ/kg [v1.1: was 42.9, wrong], ρ ≈ 1.20 kg/m³.

[v1.1] Dew / frost point from W: bisect over −60 to +60 °C. Use the over-ice branch below 0 °C and state the basis in the output ("dew point" above 0 °C, "frost point" below). Tolerance 0.01 °C. T in K = T °C + 273.15.
[v1.1] RH basis: below 0 °C, state whether RH is over ice or over water in the output label.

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
- Walls: gross area A_w = 2·(L + W)·H, minus door area A_d, so net wall area = A_w − A_d.  Exterior temp = T_out.
- Door [v1.1]: separate surface, area A_d = 2.1 × 1.2 m (input), U_door (input, default = U_panel, placeholder), exterior temp = T_out.
  Total wall-plus-door area stays A_w when U_door = U_wall, which is the check.
- Ceiling A_c = L·W.  Exterior temp = T_out (roof / plant space; user may set T_roof).
- Floor A_f = L·W.  Exterior temp = T_ground (default 20 °C, basis: assumed, confirm on site).
  [v1.1] The floor is ALWAYS included. Heat flows from ground into the room whether or not the slab is insulated.
  U_floor = input. Default = U_panel as a labelled placeholder. Example A uses this default.
  If the room is below 0 °C and the floor is not insulated, warn about frost heave and the need for floor heating.
  [v1.1] Replace the v1.0 rule "floor excluded if not insulated".

  Q_trans = Σ U_i · A_i · (T_ext,i − T_room)   [kW, with U in W/m²K, A in m², ΔT in K, /1000]

### 2.3 Infiltration (door openings)
  N_day = air exchanges per day (input; default 2; warning: "estimate, depends on door use").
  V = L·W·H (m³)
  V̇_inf = N_day · V / 24   (m³/h)   [v1.1: renamed from ṁ_air_h, it is a volume flow]
  h_out = enthalpy at T_out, RH_out (psychro); h_in = enthalpy at T_room, RH_room
  ρ_in = density at T_room
  Q_inf = V̇_inf · ρ_in · (h_out − h_in) / 3600   [kW]  (m³/h × kg/m³ × kJ/kg ÷ 3600 = kW)

RH_room default 85 % (basis: typical cold-room setpoint assumption, change if known).

### 2.4 Product load
Inputs: m_day (kg/day), T_in (°C), T_room (°C), T_fp (freezing point, °C), cp_above (kJ/kg·K),
cp_below (kJ/kg·K), L_f (latent heat, kJ/kg), t_h (hours over which the load is removed, default 24).

Per kg:
[v1.1: specific heats corrected. cp_above applies above T_fp, cp_below applies below T_fp.]
  Branch 1, freezing in the room (T_in > T_fp > T_room):
    q = cp_above·(T_in − T_fp) + L_f + cp_below·(T_fp − T_room)
  Branch 2, product already frozen and room below T_fp (T_in <= T_fp, T_room < T_fp):
    q = cp_below·(T_in − T_room)
  Branch 3, room at or above T_fp (chilled product, no freezing, T_room >= T_fp):
    q = cp_above·(T_in − T_room)
  Clamp: if T_in < T_room, the product gives up no heat to the room (it gains heat). Set q = 0 and warn "product colder than room: check T_in".
  Q_prod = m_day · q / (t_h · 3600)     [kW]   (kJ/kg × kg = kJ, divided by seconds)

Note: the latent term appears only in branch 1.

### 2.5 Internal loads (all converted to kW)
  Fans: Q_fan = N_fan · P_fan(kW) · duty_fan   (duty 24 h default = 1.0; fan electrical power becomes heat).
  Lights: Q_light = P_light(W/m²) · A_floor / 1000    (A_floor = L·W).
  People: Q_ppl = N_ppl · q_ppl(kW) · t_ppl_h / 24    (q_ppl default 0.3 kW, basis: typical at low temperature; verify).
  Defrost (average): Q_def = E_def(kW) · t_def_h / 24  (inputs; default 0).

### 2.6 Totals and refrigeration capacity
  Q_sub = Q_trans + Q_inf + Q_prod + Q_fan + Q_light + Q_ppl + Q_def
  Q_design = Q_sub · (1 + SF)            SF safety factor, default 0.10 (basis: engineering margin, editable)
  Q0 = Q_design · 24 / t_run              t_run = compressor run hours per day, default 16 (basis: common design practice).
  Electrical input estimate: P_elec = Q0 / COP_est.
  [v1.1] COP_est has NO default. Use the selected unit's rating. If it is blank, do not show P_elec. A placeholder value must be labelled and triggers the warning "placeholder COP, not design data". (v1.0 default 2.0 was optimistic at −20 °C evaporating; Carnot scaling gives about 4.6, and practical units reach about 35–40 % of Carnot.)

Warnings to raise:
- t_run < 12 or > 20: "run time outside typical design range".
- Q_trans share of total > 60 %: "envelope dominated load: check insulation".
- Q_prod is 0: "no product load entered".
- [v1.1] E_def = 0: "no defrost load entered; a cold room with evaporator defrost has one".
- [v1.1] T_out: "use the site design dry-bulb from local climate data" (the value is an input, not a design default).
- [v1.1] Infiltration: "N_day is an estimate that depends on door-opening frequency and time open".
- [v1.2, replaces the v1.1 check] Warm-side condensation. Outside face temperature T_face = T_out − U·(T_out − T_room)/h_out
  (bridge-free face). Warn when T_face is below the outdoor dew point from T_out and RH_out. Joints, door frames and corners
  run colder than the face and are not calculated. (The v1.1 check compared the inside face with the room frost point; the
  inside face is always warmer than the room air, so it could never fire.)
- [v1.1] Panel facings and joint bridging are not included, so the load is underestimated. State this in the results.

### 2.7 Example A, cold room (use these exact inputs in tests)
L=10, W=10, H=3 m, t=0.100 m, k=0.023, T_out=25, T_ground=20, T_room=-20,
RH_out=50, RH_room=85, N_day=2, door 2.1 × 1.2 m (already in wall area subtraction),
m_day=1000 kg/day, T_in=5, T_fp=-1.0, cp_above=3.6, cp_below=1.8, L_f=250, t_h=24,
N_fan=2, P_fan=0.75 kW, duty=1, P_light=5 W/m², N_ppl=2, q_ppl=0.3 kW, t_ppl_h=2,
E_def=0, SF=0.10, t_run=16, U_floor=0.2219 (placeholder = U_panel), door 2.1 × 1.2 m with U_door = U_panel.
[v1.1] COP_est is NOT an input for Example A (no default). The output P_elec is therefore not computed in the example. Example A tests only Q0.
[v1.1] E_def = 0 triggers its warning, which is expected for this example. T_out = 25 °C is an example value only.

Panel U check: U_panel = 1/(1/8.7 + 0.100/0.023 + 1/23) = 0.2219 W/m²K.

Example A values in this file are examples for testing. They are NOT validated design data.

### 2.8 Panel take-off (`UA.calc.takeoff.panels`) [v1.2]

Panel width pw is an input, because the supplier sets it. Walls run full room height (one panel per column).
Ceiling and floor run the full length L, stacked across the width W. n_w = 2·⌈L / pw⌉ + 2·⌈W / pw⌉ (each wall on its own, panels do not wrap corners), n_c = n_f = ⌈W / pw⌉.
Gross areas are shown and door openings are not deducted from the count. U-profile (floor track) = 2(L+W) − door width.
Junction (wall to ceiling) = 2(L+W). The result carries the assumptions as text.

Example H: 10 × 10 × 3 m room, pw = 1.15 m, door 1.2 × 2.1 m. Walls 36, ceiling 9, floor 9.
U-profile 38.8 m. Junction 40 m. Door area 2.52 m².

### 2.9 Negative rooms (T_room < 0 °C)

Notes for the engineer, not computed values: check door-frame and edge heaters; check floor insulation or
heating against frost heave; if the product freezes in the room (T_fp above T_room), check that latent heat and
below-freezing cp are entered; check that defrost load is in the load. [v1.3] Warn when T_room ≥ T_out (not a cold room).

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

Totals [v1.1: solar gain added to sensible totals; it was an input that never reached a total]:
  Q_s = Q_env_s + Q_solar + Q_oa_s + Q_int_s      (Q_int_s = people, lights and equipment, sensible)
  Q_l = Q_oa_l + Q_int_l                          (latent)
  Q_total = Q_s + Q_l
  SHR = Q_s / Q_total
  Safety factor SF_hvac default 0.10 on total.
  [v1.1] Supply air is sized on the ROOM sensible gain. The outdoor-air sensible load is removed at the AHU coil, so it is reported separately:
    Q_room_s = Q_env_s + Q_solar + Q_int_s
    V̇_sup (m³/s) = Q_room_s · (1 + SF) / (ρ · 1.006 · ΔT_s)     (ΔT_s = supply-to-room difference, default 10 K)
    Q_coil_s = Q_oa_s + Q_room_s (for the coil sizing display)
  Air changes per hour for a room:  ACH = V̇_sup · 3600 / V_room.
  [v1.1] Solar gain is a user input in kW. The app does not compute it in v1. Warn that the value must come from a CLTD/SHGC calculation.
  [v1.1] Roof excess temperature (sol-air) is a user input, not a computed sol-air value. Warn about this.

Warnings: SHR < 0.5 or > 0.95 "unusual SHR, check latent sources"; V̇_oa > V̇_sup "outdoor air exceeds supply air".

### 3.1 Example B, office-like zone
Ti=24, RHi=50, To=40, RHo=35.
Walls: U=0.45, A=60, T_ext=To. Roof: U=0.35, A=100, T_ext=To+10 (roof sol-air simplification, user input).
Glazing: U=2.8, A=20, T_ext=To (solar gain input 3.0 kW).
Outdoor air 0.2 m³/s. People 10. Lights 12 W/m² on floor 100 m². Equipment 1.5 kW sensible.
[v1.1] Room height H = 3.0 m, so V_room = 300 m³ (needed for ACH, which was missing in v1.0).
Roof excess temperature stays +10 K as an example value only. Solar gain 3.0 kW (input).
ΔT_s = 10 K. SF = 0.10.
Literal reading for check: Q_env_s = 2.238 kW, Q_oa_s ≈ 3.80 kW (moist-air density at 24 °C, 50 % RH), Q_int_s = 3.4 kW. Without solar Q_s ≈ 9.44 kW. With solar Q_s ≈ 12.44 kW (the reported value in v1.1).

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
  Standard rating = smallest value in [50, 100, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500] kVA
  with rating ≥ S_req. [v1.1: 200, 315 and 500 kVA added; they appear in many catalogues.]
  Basis: ASSUMPTION, a common rating list. The procurement or utility standard in use governs. Cite it when known.
  Actual loading = S_total / rating.
  [v1.1] Full-load current (3-phase, V_LL): I = S_VA / (sqrt(3)·V_LL), with S in VA (kVA × 1000). Units: Example D gives 42.77 A from 29.6 kVA ÷ (√3 × 400 V). Using kVA directly would give 0.043 A, which is wrong.
  (V_LL default 400 V; confirm the site supply voltage.)

### 4.3 Voltage drop
  ΔV = sqrt(3)·I·L·(R·cos φ + X·sin φ)  with R, X in Ω/km input (no internal cable table in v1), L in m. Use L/1000 for km.
  ΔV% = ΔV / V_LL · 100.
  [v1.1] Inputs: I = load current from S_total, and φ from PF_total (plain reading). The corrected-PF case is a separate result.
  [v1.1] The 3 % check is a branch-limit check, not a standard limit. Label it so.
  [v1.1] Not checked in v1 (show as a note, not a result): motor starting current and voltage dip (a direct-on-line start of the 11 kW compressor draws several times full-load current), short-circuit and protection coordination, harmonics from VSDs, earthing and arc flash.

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
  dT/dt = (Q_heat − Q_cool + Q_gain − UA·(T − T_out) + ṁ_vent·1.006·(T_out − T)) / C_th   [K/s, kW / kJ/K]
  [v1.1] The ventilation sensible term (ṁ_vent · 1.006 · (T_out − T)) was missing. The humidity equation already had the ventilation flow. Set V̇_vent = 0 in Examples E and F so their analytic checks stay valid.
  [v1.1] Stability of explicit Euler: dt < 2·C_th / (Kp + UA) approximately. The UI computes this and warns when dt exceeds it. Example E: 2 × 60 / 3.6 = 33 s, so dt = 1 s is stable.

Humidity ratio W (kg/kg dry air):
  M_air = ρ·V                   (kg)
  ṁ_vent = ρ·V̇_vent             (kg/s)
  dW/dt = (ṁ_vent·(W_out − W) + ṁ_hum − ṁ_dehum) / M_air     (ṁ_hum, ṁ_dehum in kg/s)
  RH = psychro RH from (T, W)

Controllers (PI). [v1.1] Anti-windup is CONDITIONAL INTEGRATION: the integrator stops while the output is saturated and the error would push it further into saturation. Clamping the output alone is not anti-windup (in Example E the integral grows to about 3.6 × 10⁴ K·s without this rule).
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
Expected: T settles at 25.33 °C (±0.05 K), the room never reaches 22 °C. [v1.1] Q_cool = 10 kW from t = 0 (demand 18 kW at T = 28 °C, clamped at the 10 kW cap).
This case is a SATURATION check. P-only and PI give the same answer here, so it cannot test integral action. Example F does that.

### 5.1b Example E2, P-only, unsaturated [v1.1, added by consultant review]
Same as E but Q_gain = 2 kW, Q_cool_max = 20 kW, Ki = 0 (P-only).
Steady state: T_ss = (Q_gain + UA·T_out + Kp·T_sp)/(UA + Kp) = (2 + 19.2 + 66)/3.6 = 24.22 °C.
Expected: T settles at 24.22 °C (±0.05 K), with an offset from the 22 °C set point. Steady Q_cool = Kp·(T_ss − T_sp) = 6.67 kW.

### 5.2 Example F, BMS room, unsaturated (analytic check)
Same as E but Q_gain = 2 kW and Q_cool_max = 20 kW. Expected: T → 22.0 °C with integral action (±0.05 K) within 3 h,
and steady Q_cool = Q_gain + UA·(T_out − T_sp) = 2 + 0.6·10 = 8.0 kW.

---

## 6. Refrigeration: swept volume, selection, coils, audit (`UA.calc.refrig`) [v1.2]

Inputs the engineer supplies. The app ships none of them as manufacturer data:
- q (refrigerating effect, kJ/kg) and v_s (suction specific volume, m³/kg), read from the engineer's
  tables for the chosen refrigerant and evaporating temperature.
- A catalog, imported as CSV: brand, model, type, refrigerant, voltage, Q_kW, P_kW, A, Vb_m3h.
  The only built-in rows are labelled SAMPLE (fictional models, sample values).
- Coil K values and temperature differences. Air cp = 1.006 kJ/(kg·K); ρ from the coil air temperature (6.10). The page states both values.

### 6.1 Swept volume
ṁ = Q0 / q. V̇_theor = ṁ · v_s. Vb = V̇_theor / η_v × 3600 (m³/h).

### 6.2 Selection from a catalog
Coverage = Q_catalog / Q0. Status: under (< 100 %), ok (100 % to maxCover, default 120 %), over.
The best fit is the ok model with the lowest P_kW. Refrigerant and voltage filters are optional.
The result always states that the catalog rating basis must match the design conditions.

### 6.3 Cross-reference by swept volume
Rows with |Vb_cat − Vb| / Vb ≤ tol (default 5 %), nearest first.

### 6.4 Evaporator and air
A = Q · 1000 / (K · ΔT_m). V̇_air = Q · 3600 / (ρ · cp · ΔT_air). ACH = V̇_air / V_room (when a room volume is entered).
The result carries a warning that the coil model is simplified.

### 6.5 Condenser heat
Qk = Q0 + P_elec. P_elec is the entered value, or the selected model's P_kW when none is entered.
The condenser area uses the same coil equation with its own K and ΔT.

### 6.6 Field audit
SH = T_suction − T0. SC = Tk − T_liquid. Lift = Tk − T0.
Warnings: negative superheat or subcooling (liquid-slugging or flash-gas risk). Range warnings only when the user enters a target.

### 6.7 Not in the app (needs data the app does not hold)
Discharge temperature (needs refrigerant tables). Liquid and suction pipe sizing (needs standard tables).
Expansion valve and accessory selection (brand data). PU foam yield per panel (manufacturer data).

### 6.8 Examples
R1: compressor selection from the sample catalog, Q0 = 8 kW, R404A, 400 V 3Ph. Best fit SA-10 (112.5 %, 3.0 kW).
R2: field audit, SH = 8 K and SC = 4 K against targets of 5–15 K and 3–8 K.
R3: evaporator 62.5 m² and air 5538 m³/h (dry air at 0 °C, ρ = 1.2923) for 10 kW. Condenser Qk = 13.5 kW, area 45 m², air 7029 m³/h at 35 °C.
R4: heat pump on the same circuit, T0 = −10 °C, Tk = 40 °C, 16 h/day. Qh = 13.5 kW, COP_h = 3.86, Carnot 6.26, share 61.6 %, 56 kWh/day.

### 6.9 Heat pump and COP check [v1.3]
Qh = Q0 + P. COP_c = Q0/P. COP_h = Qh/P = COP_c + 1. Carnot limits in kelvin: COP_c,C = T0/(Tk − T0), COP_h,C = Tk/(Tk − T0).
Share of Carnot = COP_h / COP_h,C. Error when Tk ≤ T0. Warning above 100 % (impossible) and above 75 % (high for a real machine).
Daily energy E = P · t_run when running hours are entered.

### 6.10 Coil air density [v1.3]
Air flow uses ρ at the entered coil air temperature (dry air, from the psychrometric engine). Without a temperature it falls back to
ρ = 1.2 kg/m³ and says so.

---

## 7. Qualification support (IQ/OQ/PQ, template-based)

Module generates protocol tables (test name, method, acceptance criterion as an editable field,
result, pass/fail, signature). Criteria default to "per URS" text, not numbers, unless the user types them.
Design-basis values are pulled from the calc modules into the protocol [v1.3]: cold room Q0, design and envelope load;
HVAC total load, V̇_sup and ACH; electrical demand S_total and transformer rating S_rating; BMS final temperature and largest
excursion; refrigeration Q0, compressor P, swept volume and condenser heat. Five system types: cold room, HVAC, electrical, BMS,
refrigeration circuit. A test checks that every basis key exists in what its section stores.

### 7.1 Cross-section links [v1.3]
- Refrigeration can take Q0 from the last cold room result.
- Cold room stores its electrical items (evaporator fans n·P, lighting W/m²·area, defrost heaters) and refrigeration stores the
  selected compressor power. The electrical schedule imports them as rows with η = 1 (input power) and estimated PF
  (compressor 0.85, fans 0.8, lights 0.9, heaters 1.0), which the user checks against equipment data.
- The electrical schedule shows each item's current at full load: I = P_in / (√3 · V · PF).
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

### 8.2 Drafting tools, AutoCAD style [v1.4] (`UA.cad.draft`, js/cad/draft.js)

Coordinates as in AutoCAD: X right, Y up, angles counter-clockwise from +X in degrees. The model stays y-down; the
conversion is only at input and readout (user Y = −model y). The cursor readout shows user coordinates.

Typed input (command line, or just type on the canvas): `3000` = distance along the cursor direction (Ortho applies);
`3000<45` = polar from the last point; `@1000,500` = relative; `1000,500` = absolute; `D600` = diameter.
Arabic-Indic digits, the Arabic comma and decimal sign are accepted, and command letters are read by physical key,
so the L key works on an Arabic keyboard layout.

Commands (alias): line L, polyline PL, rectangle REC, circle C (centre, radius), arc A (3 points), curve SPL
(Catmull-Rom through the points), polygon POL (centre, vertex, sides in settings), freehand SK (stroke simplified with
Ramer-Douglas-Peucker at 1.5 px), wall W, dimension DIM, text T, move M, copy CO (repeats until Esc), rotate RO (angle
typed or picked), mirror MI (keeps the source), scale SC (factor typed), offset O (distance, object, side), trim TR,
explode X, erase E, measure DI, pan P, fit Z, undo U. Enter, Space or right-click finishes; Esc cancels, a second Esc
leaves the tool. C closes and U undoes the last point in line and polyline.

Aids: Ortho F8, object snap F3 (endpoint, midpoint, centre, quadrant, intersection, insertion; tolerance 12 px),
grid snap F9. Selection: click, Shift-click, window (drag left to right: objects fully inside), crossing (drag right to
left: objects the box touches). Mouse wheel zooms, middle button pans. Each finished command is one undo step.

Limits (stated in the UI): trim works on lines (explode rectangles and polylines first) and cuts against lines, walls,
rectangles, polylines, curves, circles and arcs; offset works on lines, walls, rectangles, circles, arcs and polylines
(not curves); mirror moves and turns symbols but cannot flip them (a door keeps its swing side).
New entity types: circle {cx,cy,r}, arc {cx,cy,r,a1,a2} (model angles, swept a1 → a2 increasing), pline {pts, closed},
spline {pts, closed}; new layer "draft" (general drafting). The file version stays 1, so older drawings still open.

### 8.3 Drawing workspace, blocks, layers, DXF, utilities [v1.5]
Files: js/cad/editor.js (model), js/cad/draft.js (geometry), js/cad/commands.js (command table), js/cad/canvas.js
(renderer), js/cad/dxf.js (DXF), js/cad/report.js (service layers, BOM, room schedule). Acceptance list:
docs/drawing-acceptance.md.

Workspace (laptop, 960 px and wider): ribbon with tabs Home, Annotate, Insert, Utilities, View; canvas with the command
history and command line under it; status bar with cursor X/Y (Y up), GRID F9, ORTHO F8, POLAR F10, OSNAP F3, current
layer and scale; palettes on the side: Properties, Layers, Blocks, Drawing settings, Sheet, File. Focus mode hides the
app bar. Phones keep the same controls in rows that scroll sideways.

Model additions (file version stays 1; older files open): layers are a table `doc.layers{id: {name, color, linetype,
lw, visible, locked}}`, the seven built-in layers cannot be deleted; linetypes CONTINUOUS, DASHED, HIDDEN, CENTER,
PHANTOM, DOT, DASHDOT (dash lengths in paper mm); lineweights in mm. Every object may override colour, linetype and
lineweight (ByLayer when absent) and may carry `group`. New types: ellipse {cx,cy,rx,ry,rot}, hatch {pts, pattern
SOLID|ANSI31|ANSI37|DOTS, scale, angle}, insert {block, x, y, scale, rot}, dimlin {x1,y1,x2,y2,px,py,dir h|v},
dimang {cx,cy,r,x1,y1,x2,y2}, dimrad {cx,cy,r,ang,dia}, leader {pts, text, h}. Blocks: `doc.blocks{name: {base,
entities}}`, nested up to 8 levels. Text may hold several lines (\n).

Commands added (alias): ellipse EL, multiline text MT, hatch H, extend EX, fillet F (R = radius, 0 = sharp corner),
chamfer CHA (D = distance), break BR (Enter = at one point), join J, stretch S (crossing window), array AR (R
rectangular: rows, columns, spacings; PO polar: centre, count, angle), match properties MA, block B (base point, name),
insert I, group G, ungroup UG, linear dimension DLI (horizontal or vertical from the location), aligned DIM, angular
DAN (two lines), radius DRA, diameter DDI, leader LE, AREA AA (points, or O for an object), LIST LI, ID, zoom window
ZW, Ctrl+C / Ctrl+V (paste at a point), Ctrl+A. Trim TR now works on lines, polylines, rectangles, circles and arcs;
explode X also explodes inserts, ellipses, curves, hatches and dimensions. TEXT T opens an in-place editor. Grips:
with Select, drag (or click, then click) a grip to edit an endpoint, midpoint, corner, vertex, centre or radius.
Each command is one undo step.

Rendering: one SVG group per object, rebuilt only when the object, its style or the scale changes; pan and zoom change
only the viewBox; pointer moves redraw only the overlay (requestAnimationFrame). Screen lineweight = lw mm x 4.4 px
(minimum 1 px); screen dash = paper mm x 3 px.

DXF (R12 ASCII, mm, $INSUNITS 4): export writes LTYPE and LAYER tables (colour as the nearest ACI), BLOCK/INSERT,
LINE, POLYLINE (rectangles, ellipses, curves), CIRCLE, ARC, TEXT; dimensions, leaders, symbols and pattern hatches as
lines and text; solid hatches as SOLID triangles. Non-ASCII text is written as \U+XXXX. Import reads LINE, LWPOLYLINE
and POLYLINE (bulges become arc points), CIRCLE, ARC, ELLIPSE, TEXT, MTEXT, SOLID, INSERT, BLOCK and the LAYER table;
units from $INSUNITS (in, ft, mm, cm, m); other entities are counted and reported; a block name that is taken is
renamed NAME_1 and its inserts follow. Y is negated both ways; a model arc a1 → a2 is the DXF arc from −a2 to −a1.

Utilities: service layer set CHWS, CHWR, HWS, HWR, CA, PW, WFI, STEAM, COND, DRAIN, FIRE, POWER, LIGHTING, ELV (colour,
linetype, lineweight); equipment list CSV (symbols by type and size, blocks by name, with counts); room and area
schedule CSV (rectangles and closed polylines on the walls layer, named by the first text inside, area m² and
perimeter m, total). CSV files carry a UTF-8 byte-order mark so Excel shows Arabic.

Open drawing (Insert tab, also in File): one button for DXF (as above), PDF and images. PDF uses Mozilla pdf.js 3.2.146
(vendor/pdfjs, Apache 2.0), loaded only when a PDF is opened; the single file inlines it and starts it from a blob URL,
in the page (no separate worker), so it works from file:// and offline. A PDF page comes in either as drawing objects
(stroked paths → lines and polylines, Bézier curves in 8 steps, fills → solid hatches, dashed strokes → DASHED, colours
other than black kept, white page backgrounds left out, text items → text at their size; on a new layer "PDF <name>";
size: 1 PDF point = 25.4/72 mm on paper × the scale typed for the original drawing; up to 30,000 objects) or as an image
under the drawing at the same size (longest side up to 3600 px). DWG is a closed format: the app explains how to save it
as DXF (AutoCAD SAVEAS, ODA File Converter, LibreCAD). Limits: scanned PDFs have no lines (use the image); text in PDFs
whose fonts were turned into outlines comes in as filled shapes; rotated text comes in unrotated.

Limits: hatch has no islands (pick the outer shape); fillet and chamfer work between two lines; DXF is R12 ASCII
(no binary DXF, no DWG), checked with LibreOffice, not yet opened in AutoCAD itself; the PDF writes Latin text only
(use SVG or DXF for Arabic).

### 8.1 Example G, CAD sheet
Room 10,000 × 8,000 mm, wall thickness 200 mm, door 1,200 mm, cold room with 1 AHU and 1 drain,
scale 1:50, A3 landscape. Expected: sheet 420 × 297 mm; the 10,000 mm wall at 1:50 → 200 mm drawn = 566.93 pt.
