# Consultant review of the utilities-app engineering basis

Reviewer: independent engineering consultant (HVAC, refrigeration, electrical).
Status: Phase 1 complete. Phase 2 (code and UI review) not yet requested.

Scope of Phase 1: `docs/SPEC.md` and `docs/CONTRACT.md` only. No file under `js/` or `tests/` was opened. Arithmetic was done in python3 from the SPEC formulas, with no script files written. Two items used a simple Euler simulation of the SPEC's BMS equations (Examples E and F), to confirm the time-domain statements.

Files written in Phase 1: `tests/fixtures/expected.json`, `tests/consultant.test.js` (empty), `docs/consultant-review.md` (this file).

---

## Phase 1: hand calculations

Conventions: all numbers below are unrounded python results shown to 4 to 6 significant figures. Where the SPEC gives a formula, that formula is used as written unless an issue in the "SPEC issues" section says otherwise. Where a choice is needed, the plain reading is used and the alternative is named.

### Psychrometrics (SPEC section 1)

Inputs: P = 101325 Pa.

| Quantity | Formula | Result | SPEC value | Verdict |
|---|---|---|---|---|
| p_ws over water, 0 C | Hyland-Wexler, T = 273.15 K | 611.213 Pa | 611.2 Pa | matches |
| p_ws over water, 20 C | Hyland-Wexler, T = 293.15 K | 2338.80 Pa | 2339 Pa | matches (rounding) |
| p_ws over ice, -20 C | Hyland-Wexler ice branch, T = 253.15 K | 103.260 Pa | approx 103.3 Pa | matches |
| W at 20 C, 50 % | p_w = 0.5 p_ws = 1169.40 Pa; W = 0.621945 p_w/(P - p_w) | 0.0072617 kg/kg | approx 0.00726 | matches |
| h at 20 C, 50 % | h = 1.006 T + W (2501 + 1.86 T) = 20.120 + 0.0072617 x 2538.2 | 38.552 kJ/kg | approx 42.9 kJ/kg | does NOT match (SPEC issue 1) |
| rho at 20 C, 50 % | (P - p_w)/(287.042 T_K) + p_w/(461.495 T_K) | 1.19890 kg/m3 | approx 1.20 | matches |
| Dew point at 20 C, 50 % | bisection on p_ws(Td) = p_w = 1169.40 Pa | 9.2724 C | not given | derived |

The Hyland-Wexler coefficients in SPEC section 1 are the ASHRAE values. The three saturation reference points match. The W, density and enthalpy formulas are correct.

### Example A, cold room (SPEC 2.7)

Inputs: L = 10, W = 10, H = 3 m; t = 0.100 m; k = 0.023 W/mK; h_in = 8.7, h_out = 23 W/m2K; T_out = 25, T_ground = 20, T_room = -20 C; RH_out = 50 %, RH_room = 85 % (over ice); N_day = 2; door 2.1 x 1.2 m; m_day = 1000 kg/day; T_in = 5 C; T_fp = -1.0 C; cp_above = 3.6, cp_below = 1.8 kJ/kgK; L_f = 250 kJ/kg; t_h = 24; N_fan = 2 x 0.75 kW, duty 1; P_light = 5 W/m2; N_ppl = 2, q_ppl = 0.3 kW, t_ppl_h = 2; E_def = 0; SF = 0.10; t_run = 16; COP_est = 2.0; floor insulated.

1. Panel U: U = 1/(1/8.7 + 0.1/0.023 + 1/23) = 1/4.50625 = 0.221914 W/m2K.
2. Walls: gross 2(10+10)3 = 120 m2; door 2.52 m2, so net 117.48 m2. The door is counted at the same U and T_out, so the total is 120 m2. Q_walls = 0.221914 x 120 x (25 - (-20)) / 1000 = 1.19834 kW.
3. Ceiling: 0.221914 x 100 x 45 / 1000 = 0.99861 kW.
4. Floor: U_floor = 0.2219 (v1.1 input) x 100 x (20 - (-20)) / 1000 = 0.88760 kW. (Phase 1 used the unrounded 0.221914, which gave 0.88766 kW.)
5. Q_trans = 3.08455 kW (v1.1, with U_floor = 0.2219).
6. Infiltration: V = 300 m3; V_dot = N_day V/24 = 25 m3/h (SPEC calls this mdot). Room air at -20 C, 85 % over ice: p_w = 0.85 x 103.260 = 87.77 Pa; W = 0.00053922; h_in = 1.006 x (-20) + 0.00053922 x (2501 + 1.86 x (-20)) = -20.120 + 0.00053922 x 2463.8 = -18.7915 kJ/kg; rho_in = 1.39396 kg/m3. Outdoor air at 25 C, 50 %: W = 0.0098810, h_out = 50.3220 kJ/kg. Q_inf = 25 x 1.39396 x (50.3220 - (-18.7915)) / 3600 = 0.66904 kW.
7. Product load, branch 1 (T_in > T_fp > T_room): q = 3.6 (5 - (-1)) + 250 + 1.8 (-1 - (-20)) = 21.6 + 250 + 34.2 = 305.8 kJ/kg. Q_prod = 1000 x 305.8 / (24 x 3600) = 3.53935 kW.
8. Fans: 2 x 0.75 x 1 = 1.5 kW. Lights: 5 x 100/1000 = 0.5 kW. People: 2 x 0.3 x 2/24 = 0.05 kW. Defrost: 0.
9. Q_sub = 3.08461 + 0.66904 + 3.53935 + 1.5 + 0.5 + 0.05 + 0 = 9.34300 kW.
10. Q_design = 9.34300 x 1.10 = 10.27730 kW.
11. Q0 = 10.27730 x 24/16 = 15.41595 kW.
12. P_elec: not computed in v1.1 (COP_est has no default, and Example A does not supply one).

Final (v1.1): Q_trans 3.0846 kW; Q_inf 0.6690 kW; Q_prod 3.5394 kW; Q_sub 9.3429 kW; Q_design 10.2772 kW; Q0 15.4159 kW. Transmission share 33.0 %. No warning from the section 2.6 list fires (t_run in range, Q_prod nonzero, transmission share below 60 %). The panel-joint and floor warnings the SPEC asks for are not in the warning list (SPEC issue 11).

### Example B, office-like HVAC block (SPEC 3.1)

Inputs: T_i = 24 C, RH_i = 50 %; T_o = 40 C, RH_o = 35 %. Walls U 0.45, A 60, T_ext 40. Roof U 0.35, A 100, T_ext 50. Glazing U 2.8, A 20, T_ext 40, solar 3.0 kW. V_oa = 0.2 m3/s. People 10. Lights 12 W/m2 on 100 m2. Equipment 1.5 kW. dT_s = 10 K; SF = 0.10.

1. Envelope: walls 0.45 x 60 x 16 = 432 W; roof 0.35 x 100 x 26 = 910 W; glazing 2.8 x 20 x 16 = 896 W. Q_env = 2.2380 kW.
2. rho_i = 1.18133 kg/m3; h_i = 47.8146 kJ/kg (24 C, 50 %); h_o = 82.1607 kJ/kg (40 C, 35 %).
3. Q_oa = 1.18133 x 0.2 x (82.1607 - 47.8146) = 8.11478 kW. Q_oa_s = 1.18133 x 0.2 x 1.006 x 16 = 3.80293 kW. Q_oa_l = 4.31185 kW.
4. Internal sensible: 0.70 (people) + 1.20 (lights) + 1.50 (equipment) = 3.40 kW. Internal latent: 10 x 0.05 = 0.50 kW.
5. Q_s as written in SPEC 3 (no solar term): 2.2380 + 3.8029 + 3.40 = 9.44093 kW. Q_l = 4.31185 + 0.50 = 4.81185 kW. Q_total = 14.25278 kW. SHR = 0.66239.
6. Q_s with the 3.0 kW solar input added: 12.44093 kW. Q_total = 17.25278 kW. SHR = 0.72110. Design total with SF 0.10: 18.97806 kW.
7. Supply air, dT_s = 10 K, rho = 1.18133: 
   - literal SPEC (Q_s without solar): V_sup = 9.44093 x 1.1 / (1.18133 x 1.006 x 10) = 0.87385 m3/s.
   - with solar: 1.15154 m3/s.
   - recommended room-only basis (envelope + solar + internal sensible = 8.638 kW): 0.79954 m3/s.
8. V_oa = 0.2 m3/s is below V_sup on every basis, so the outdoor-air warning does not fire. SHR is inside 0.5 to 0.95, so the SHR warning does not fire.
9. v1.1 gives V_room = 300 m3 (3.0 m height). ACH = 0.79954 x 3600 / 300 = 9.5944 per hour.

### Example C, cleanroom air change and recovery (SPEC 3.2)

ACH = 3600 x 0.5 / 50 = 36.0 per hour. t_rec = ln(100)/36 = 0.127921 h = 7.6753 min. The SPEC's 0.128 h and 7.7 min are consistent.

### Example D, electrical (SPEC 4.5)

| Item | P_in = kW x qty / eta (kW) | P_dem = P_in x DF (kW) | tan(acos PF) | Q_dem (kvar) |
|---|---|---|---|---|
| Compressor 11.0, eta 0.92, PF 0.85 | 11.95652 | 11.95652 | 0.61974 | 7.40999 |
| Evap fans 2 x 0.75, eta 0.85, PF 0.80 | 1.76471 | 1.76471 | 0.75000 | 1.32353 |
| AHU fan 7.5, eta 0.92, PF 0.85, DF 0.8 | 8.15217 | 6.52174 | 0.61974 | 4.04181 |
| Lighting 3.0, eta 1.0, PF 0.95 | 3.00000 | 3.00000 | 0.32868 | 0.98605 |
| Heater 6.0, eta 1.0, PF 1.0, DF 0.5 | 6.00000 | 3.00000 | 0.00000 | 0.00000 |

1. P_total = 26.24297 kW; Q_total = 13.76138 kvar; S_total = sqrt(P^2 + Q^2) = 29.63223 kVA; PF_total = 0.885622. The PF is below 0.9, so the low-PF warning fires.
2. S_req = 29.63223 / 0.80 = 37.04028 kVA. Smallest listed rating is 50 kVA. Loading = 29.63223 / 50 = 59.26 %.
3. Load current: I = 29632.23 / (sqrt(3) x 400) = 42.7704 A. Rated current of the 50 kVA transformer (alternate, not the cable current): 72.1688 A.
4. Voltage drop, plain reading (load current, PF_total): cos phi = 0.885622, sin phi = 0.46472; R cos phi + X sin phi = 0.5 x 0.885622 + 0.08 x 0.46472 = 0.47999 ohm/km; L = 0.080 km. dV = sqrt(3) x 42.7704 x 0.080 x 0.47999 = 2.8445 V; dV% = 0.7111 %. Below the 3 % warning.
5. PF correction to 0.95: tan phi1 = 13.76138/26.24297 = 0.52438; tan phi2 = tan(acos 0.95) = 0.32868. Q_c = 26.24297 x (0.52438 - 0.32868) = 5.1357 kvar.
6. Alternate, after correction: S' = 26.24297/0.95 = 27.6242 kVA; I' = 39.8721 A; dV% at PF 0.95 = 0.6906 %.

### Examples E and F, BMS (SPEC 5.1 and 5.2)

Model as written: C dT/dt = Q_heat - Q_cool + Q_gain - UA (T - T_out), C = 60 kJ/K, UA = 0.6 kW/K, tau = C/UA = 100 s. Cooling PI with Kp = 3 kW/K, Ki = 0.02 kW/(K s), output clamped to [0, Q_cool_max]. Euler step dt = 1 s, 3 h.

Example E (Q_gain = 6 kW, Q_cool_max = 10 kW, T0 = 28 C, T_sp = 22 C, T_out = 32 C):
1. Analytic saturated steady state: 0 = 6 - 10 - 0.6 (T - 32), so T_ss = 32 - 4/0.6 = 25.3333 C.
2. Time-domain behaviour: the PI output at t = 0 is 3 x (28 - 22) = 18 kW, clamped to 10 kW. Q_cool = 10 kW from the first step. Exact approach: T = 25.3333 + 2.6667 exp(-t/100). The band of 0.05 K is entered at t = 100 ln(2.6667/0.05) = 397.7 s. The Euler simulation enters it at 396 s.
3. The integral term grows linearly while T stays above 22 C. At 3 h it is about 3.6 x 10^4 K s. The output stays clamped, so the room never reaches 22 C.
4. Check: P-only steady state gives T_ss = (6 + 0.6 x 32 + 3 x 22)/(0.6 + 3) = 25.3333 C, and the P output there is 3 x 3.3333 = 10.000 kW. The P-only and saturated answers coincide, so Example E cannot tell a working integral term from a missing one.

Example F (Q_gain = 2 kW, Q_cool_max = 20 kW):
1. Steady state: T_ss = 22.0 C; Q_cool = 2 + 0.6 x (32 - 22) = 8.0 kW; integral state I_ss = 8.0/0.02 = 400 K s.
2. Linear closed loop: C s^2 + (Kp + UA) s + Ki = 0, i.e. 60 s^2 + 3.6 s + 0.02 = 0. Roots s = -0.006195 and -0.053805 per s. Overdamped (zeta about 1.64), so no overshoot in the linear model. The slow mode sets the settling time.
3. Simulation: first output 18 kW (below the 20 kW cap, no saturation at any step). T enters the 0.05 K band at 596 s and stays there. Q_cool and I reach 8.000 kW and 400 K s by 30 min.

### Example G, CAD sheet and 100 mm check (SPEC 8.1)

1. A3 landscape: 420 x 297 mm. MediaBox 1190.551 x 841.890 pt (420 and 297 mm x 72/25.4).
2. Room 10000 mm at 1:50: 200 mm drawn = 200 x 72/25.4 = 566.929 pt. The SPEC's 566.93 pt is correct.
3. 100 mm at 1:1 = 283.465 pt (SPEC 283.46, correct). 100 mm at 1:50 = 2 mm = 5.669 pt (SPEC 5.67, correct).
4. Room 8000 mm at 1:50 = 160 mm, which fits the A3 landscape sheet.

---

## SPEC issues

Ordered by impact. "Correct" gives the value or formula; "Basis" gives the reason.

### Critical (wrong number, or the output would mislead a user)

1. **Psychrometric check, section 1.** SPEC: h approx 42.9 kJ/kg at 20 C, 50 %. Correct: 38.55 kJ/kg, from the SPEC's own enthalpy formula with W = 0.0072617. Basis: arithmetic. The W, density and saturation checks in the same section are correct, so the 42.9 figure looks like a transcription error. Fix the check value before anyone tests against it.

2. **Product load, section 2.4, branches 2 and 3 use the wrong specific heat.** SPEC: branch 2 (product already frozen, T_in <= T_fp) uses cp_above; branch 3 (T_room >= T_fp) uses cp_below. Correct:
   - branch 2: q = cp_below (T_in - T_room), because the frozen product is below the freezing point.
   - branch 3: q = cp_above (T_in - T_room), because the product is above freezing.
   Basis: the SPEC's own definitions of cp_above and cp_below (cp_above applies above T_fp). Example A uses branch 1, so the test values are unaffected. Also: when T_in < T_room (product colder than the room), q becomes negative. The formula needs a case or a clamp with a warning.

3. **BMS Example E passes with no integral action at all (section 5.1).** At the saturated steady state, a P-only controller gives the same answer: T_ss = (6 + 0.6 x 32 + 3 x 22)/(0.6 + 3) = 25.33 C, and its P output there is exactly 3 x 3.33 = 10.00 kW. Example E therefore cannot separate a working integral from a missing one; Example F does. Correct: keep E as a saturation check and add an explicit P-only case where the two answers differ. Also, the wording "Q_cool = 10 kW after about 1 h" is ambiguous rather than wrong: the PI output is clamped from t = 0 (18 kW demanded, 10 kW delivered), so state "from t = 0". Basis: the PI output at t = 0 and the first-order time constant tau = C/UA = 100 s.

4. **BMS anti-windup, section 5.** SPEC: "anti-windup by clamping output". Clamping the output is not anti-windup. The integral keeps growing (about 3.6 x 10^4 K s in Example E). Correct: conditional integration (stop integrating while saturated and the error would push further into saturation), or back-calculation with a tracking gain. Basis: simulation of the SPEC equations. Without this, a room that leaves saturation can overshoot.

5. **BMS temperature balance, section 5, has no ventilation sensible term.** The humidity equation includes the ventilation flow (m_vent (W_out - W)), but the temperature equation does not include m_vent cp (T_out - T). Correct: add m_vent x 1.006 x (T_out - T) to the kW numerator of dT/dt when ventilation is modelled. Basis: energy balance on the air volume. The model currently has no ventilation sensible load while it does have a ventilation latent load.

6. **HVAC solar gain, section 3, is an input that never reaches a total.** The SPEC says the solar gain is an external input, but Q_s, Q_total and SHR omit it. The literal Q_s in Example B is 9.44 kW; with the 3.0 kW included it is 12.44 kW, so the literal value is 24 % low. Correct: Q_s = Q_env_s + Q_solar + Q_oa_s + Q_int_s. Basis: solar gain through glazing is a sensible gain to the room.

7. **Cold room floor, section 2.2, excludes an uninsulated floor.** SPEC: floor heat flow is included only if floor_insulated is true, otherwise excluded with a warning. This is non-conservative and physically wrong. Heat flows from the ground into the room whether or not the slab is insulated; insulation changes the U-value, not the existence of the flow. Correct: always include the floor, using a user-entered slab U, and warn about frost heave and the need for floor heating when the room is below 0 C and the floor is not insulated. Basis: heat-transfer principle, and the SPEC's own statement that T_ground is 20 C.

### Important (non-conservative, inconsistent, or missing a check)

8. **Electrical current formula, section 4.2, has no unit basis.** SPEC: I = S/(sqrt(3) V_LL). S must be in VA, not kVA. Correct: I = S_kVA x 1000/(sqrt(3) V_LL). Basis: units (Example D gives 42.77 A with VA; with kVA it would give 0.043 A).

9. **Door, section 2.2, is internally inconsistent.** The SPEC subtracts the door from the wall area and then adds the door back at the same U and the same T_ext, so the total is unchanged (120 m2). The SPEC gives the default door area as 0 m2 in one line and 2.1 x 1.2 m in another. Correct: give the door its own U (a user input, not in the SPEC) and its own area; keep the wall net area at 117.48 m2 with the door as a separate surface. Basis: arithmetic on the SPEC text.

10. **Dew point, section 1, cannot return sub-zero dew points.** The bisection range is 0 to 60 C, but cold-room air regularly has frost points below zero (Example A: frost point -21.7 C at -20 C, 85 %). The NaN rule uses -60 C, which conflicts with the 0 C bracket. Correct: bisect over -60 to +60 C, use the over-ice branch below 0 C, and state the basis (frost point or dew point) in the output. Also state that T in K = T in C + 273.15 in the formula block. Basis: the monotonic p_ws curve and the SPEC's own -60 C rule.

11. **Cold room warnings, section 2.6.** Section 2.1 says to warn that ignoring panel facings and joint bridging underestimates the load, but this warning is not in the 2.6 list. Add it. Also add the warnings in the "missing checks" section below. Basis: the SPEC's own requirement.

12. **Supply air sizing, section 3, uses outdoor-air sensible load.** V_sup is sized on Q_s, which includes Q_oa_s, but the outdoor-air sensible load is removed at the air handling unit coil, not by the supply air to the room. Correct: size V_sup on room sensible gain (Q_env_s + Q_solar + Q_int_s), and show the coil load separately. Example B: 0.7995 m3/s recommended, 0.8739 m3/s literal (the literal figure is oversized, not unsafe, but it is the wrong quantity).

13. **Infiltration, section 2.3, naming.** "mdot_air_h" is a volume flow (m3/h), not a mass flow. The formula is dimensionally correct: m3/h x kg/m3 x kJ/kg / 3600 = kW. Rename to V_dot and keep the formula. Basis: units.

14. **Transformer rating list, section 4.2.** The list omits 200, 315 and 500 kVA, which appear in many manufacturers' catalogues. The "common preferred rating list" basis does not cite a standard. Correct: take the list from the procurement or utility standard in use and cite it; until then, label the basis as an assumption. Example D is unaffected (50 kVA is in every list considered).

15. **Voltage drop, section 4.3, does not state the current or the power factor.** The formula itself is correct for a three-phase line (sqrt(3) I L (R cos phi + X sin phi), with R and X per conductor per km). The SPEC does not say which current or phi to use. Correct: use the load current and PF_total of the load (plain reading), and show the corrected-PF case as a separate result. Also label the 3 % threshold as a branch-limit check, not a standard. Basis: standard three-phase voltage-drop practice.

16. **Electrical, section 4, has no motor starting check.** A direct-on-line start of the 11 kW compressor draws several times full-load current and can cause a voltage dip. The transformer and cable checks in v1 do not cover this. Add a starting-current input and a voltage-dip warning, or state clearly that it is not checked. Basis: motor starting behaviour.

17. **Cold room COP default, section 2.6.** COP_est = 2.0 is optimistic for a -20 C room. A Carnot estimate at -20 C evaporating and +35 C condensing gives 4.6; practical machines reach roughly 35 to 40 % of Carnot in this range, which gives about 1.6 to 1.8. Correct: do not default to 2.0. Require the selected unit's rating, or use a clearly labelled placeholder with a warning. Basis: Carnot scaling; the estimate is mine, so verify it against the chosen unit's data.

18. **Defrost default, section 2.5.** E_def = 0 means the defrost load is zero. A low-temperature room with evaporator defrost always has a defrost load. Correct: require an entry, or warn when E_def is 0. Basis: practice for cold rooms with defrost.

19. **Cold room outdoor temperature default, section 2.7.** T_out = 25 C is not a hot-climate summer design dry-bulb. The envelope load scales with this value, so the site design dry-bulb must come from local climate design data, not from this default. Basis: climate design data, not in the SPEC.

20. **Cleanroom recovery, section 3.2.** The formula t = ln(100)/ACH is correct for an ideal well-mixed room decaying to 1 % of initial contamination. Write the target in the label ("to 1 % of initial, i.e. 99 % removal"), because "recovery" alone is ambiguous. The text has a stray "hours?" in the formula line; remove it. Basis: exponential decay.

21. **BMS stability, section 5.** Explicit Euler is stable for this first-order loop only if dt < about 2C/(Kp + UA). For Example E: 2 x 60/3.6 = 33 s, so dt = 1 s is fine. Correct: the UI must compute this limit and warn if the chosen dt exceeds it. Basis: stability of explicit Euler on a first-order system.

22. **Example B has no room volume, so ACH cannot be computed.** (Resolved in SPEC v1.1: V_room = 300 m3.) Section 3 defines ACH but v1.0 Example B did not supply the volume. Correct: add a room volume to Example B or remove the ACH output from that example. Basis: the formula needs V_room.

### U-value basis, section 2.1

These are estimates on typical values; the SPEC gives no source for them.

- **Outside film, 23 W/m2K.** This is a wind-exposed outdoor film. A panel face inside a building or plant space sees a still-air value, about 8.7 W/m2K. With h_out = 8.7, U = 0.2185 against 0.2219 with 23, so the 23 value is about 1.6 % conservative for Example A. Correct: state the exterior environment for each surface and use the matching film. Basis: standard film coefficients.
- **Same film for the floor.** The SPEC applies the same 1/h_out term to the floor on ground. For a floor on ground there is no air film; the path runs through the slab and the ground. Correct: derive the floor U from the slab and ground-contact resistance. The floor value in Example A (0.8877 kW) is therefore an approximation, and the review does not treat it as a precise result. Basis: heat-transfer path.
- **Core conductivity, k = 0.023 W/mK.** No age or mean-temperature basis is given. Polyurethane conductivity depends on mean panel temperature and rises with blowing-agent ageing. Correct: take the aged value at the mean panel temperature from the datasheet, and record both in the input label. Basis: panel-material behaviour.

### Confirmed correct (no change needed)

- Hyland-Wexler coefficients, the three saturation reference points, W, the dew-point inversion formula, and the moist-air density formula (section 1), apart from issue 1 and the dew-point range in issue 10.
- Panel U-value formula, section 2.1 (default values are typical, not sourced, and should be labelled as such).
- Infiltration energy formula, once V_dot is read as m3/h (issue 13).
- Product load branch 1 (used in Example A).
- Q_fan, Q_light, Q_ppl and the Q_design and Q0 formulas (section 2.5 and 2.6).
- Outdoor-air enthalpy split, section 3.
- Cleanroom ACH formula, section 3.2, and Example C.
- Electrical P_in, Q and S formulas, PF_total and PF correction, section 4.1 and 4.4.
- Voltage-drop formula, section 4.3 (see issue 15 for the inputs).
- BMS steady-state formulas for P-only and PI control, section 5 (correct where they apply; see issue 3 on how Example E is used).
- CAD: sheet sizes, the 72/25.4 pt/mm conversion, and the 100 mm checks (section 8, Example G).

---

## Default values I would change

| Default | Current | Change | Reason |
|---|---|---|---|
| Cold room T_out | 25 C | Site design dry-bulb from local climate data | 25 C is not a hot-climate summer design dry-bulb |
| COP_est | 2.0 | No default, or a labelled placeholder | Optimistic at -20 C evaporating (about 1.6 to 1.8 estimated) |
| E_def (defrost) | 0 kW | Required input, warn at 0 | A cold room with defrost has a defrost load |
| N_day (air exchanges) | 2 per day | Derive from door-opening count; keep 2 as a labelled placeholder | Unsourced; likely low for an active room |
| q_ppl (occupant heat) | 0.3 kW | Verify against refrigeration occupant data for the activity | Unsourced; labour at -20 C may need more |
| Floor | Excluded if not insulated | Always include, with slab U input | Non-conservative (issue 7) |
| Roof excess temperature (Example B) | +10 K | Sol-air input, not a design default | 10 K is too low for a sun-exposed roof |
| People sensible and latent (HVAC) | 0.07 and 0.05 kW | Keep | Close to published seated-office values (about 70 W and 45 W, from memory; verify) |
| Voltage-drop limit | 3 % | Keep, relabel as a branch limit | Not a standard limit |
| Transformer loading | 0.80 | Keep | Reasonable design loading |
| V_LL | 400 V | Keep, confirm the site supply voltage | 400 V is common for low-voltage three-phase supply |
| RH_room (cold room) | 85 % | Keep, state the over-ice basis below 0 C | Basis matters for the moisture load |
| k, h_in, h_out | 0.023, 8.7, 23 | Keep, label as typical and verify against the datasheet | Typical values |
| dt (BMS) | 1 s | Keep, add the stability check | Stable for the examples (issue 21) |

## Missing engineering checks and warnings the UI must show

1. Condensation and frost at panel joints, door frames and corners. Example A: with no bridging, the panel face temperature is -18.85 C (computed as T_room + U (T_out - T_room)/h_in). The room frost point is -21.68 C, so the clean panel face is clear. Joints with thermal bridging can be colder. The UI should estimate the joint surface temperature and warn when it is below the room frost point.
2. Floor frost heave and floor heating for an uninsulated slab below 0 C. Warn and show the floor heating load as an input.
3. Defrost energy and timing, warn when the defrost input is zero.
4. Door traffic: the infiltration estimate depends on door-opening frequency, door size and time open. Warn that N_day is an estimate. Door heaters and air curtains are not modelled.
5. Solar gain in HVAC is an external input and is not computed. Warn in the result, as the SPEC requires.
6. Roof sol-air temperature: warn that the excess temperature is a user input and not a computed sol-air value.
7. Dehumidification in the BMS needs a cold coil, and its sensible load is ignored. Warn (the SPEC already requires this).
8. Psychrometric RH basis: below 0 C, state whether RH is over ice or water.
9. Product load: warn for T_in < T_room (product gains heat) and for product freezing points with no latent input.
10. Electrical: motor starting current and voltage dip; short-circuit and protective-device coordination; harmonic load from variable-speed drives; earthing and arc-flash. The app does not check these, so the UI must say so.
11. Compressor selection (section 6): sample catalogue entries must be labelled SAMPLE, as the SPEC says, and the selected unit's rating must replace COP_est.
12. Cleanroom: the ideal well-mixed model is not a substitute for ISO 14644-3 testing (the SPEC requires this basis line).

---

## Tolerance basis

- Closed-form outputs (formula only, no rounding in the SPEC): 1e-4 relative to the value. This allows for differences in floating-point implementation of the same formula and catches any change in formula or constant.
- Values quoted in the SPEC with a fixed number of digits (for example 611.2 Pa, 566.93 pt): half of the last quoted digit.
- Simulated times (Example E band entry, Example F settling): an allowance for the Euler step (5 s and 20 s), because these are not closed-form in the SPEC.
- BMS steady states: the SPEC's own plus or minus 0.05 K band. For Example F's Q_cool, the 0.03 kW tolerance is UA x 0.05 K, so a temperature within the band gives this flow error.
- Dew point: 0.01 C, the bisection stopping tolerance, because the SPEC does not state one.

## Ambiguous readings used in the fixture

| Item | Reading used | Alternate (in fixture) |
|---|---|---|
| Door area in wall total (Example A) | Door at same U and T_out, so total 120 m2 | Wall net 117.48 m2 reported separately |
| Solar gain in Example B | Included in Q_s (v1.1 reported value, 12.44 kW) | Literal without solar kept as Q_s_without_solar_check (9.44 kW) |
| Outdoor-air sensible in supply air | Room sensible only, V_sup (v1.1, 0.79954 m3/s) | Coil load Q_coil_s reported separately |
| Transformer rated current | Load current (42.77 A) for cable | Rated current (72.17 A) as I_transformer_rated |
| Voltage-drop phi and current | PF_total and load current | After-correction values as alternates |
| Recovery target (Example C) | 1 % of initial (ln 100) | Stated in the review, not a separate output |
| Floor in Example A | Included (floor_insulated = true) | Not an alternate; the SPEC rule is in issue 7 |
| ACH in Example B | 9.5944 per hour with V_room = 300 m3 (v1.1) | None |

## SPEC v1.1 applied

Checked against the v1.1 text of docs/SPEC.md (no js/ or tests/ read). tests/fixtures/expected.json is updated to v1.1 and keeps the same schema.

- Psychrometric enthalpy: value 38.5517 kJ/kg. The v1.1 check reads "approx 38.5", which is truncated; 38.55 rounds to 38.6 at one decimal. Suggest the check reads "38.55". A test that compares against 38.5 with 0.05 tolerance would fail (difference 0.0517).
- Example A: walls and door at U_panel (120 m2 total); floor at U_floor = 0.2219 (input). Q_trans = 3.08455 kW; Q0 = 15.41585 kW. P_elec is not computed and is removed from the fixture. Example A is otherwise unchanged; the floor change moves Q0 by 0.0001 kW.
- Example B: reported Q_s = 12.44093 kW (solar included); Q_room_s = 8.638 kW; V_sup = 0.79954 m3/s from room sensible only; Q_coil_s = 12.44093 kW; V_room = 300 m3 gives ACH = 9.5944 per hour; SHR = 0.72110. The without-solar check reads 9.44093 kW. The v1.1 text says Q_oa_s is approx 3.83 kW; the formula gives 3.80293 kW, so the text should read 3.80.
- Example D: S_total in VA (29,632 VA); I_load = 42.770 A. The rating list now includes 200, 315 and 500 kVA; 50 kVA is still the selected rating.
- Examples E and F: Q_cool = 10 kW from t = 0 in E (wording now explicit). The virtual ventilation flow is zero in both, so the analytic values are unchanged.
- Example E2 (new, P-only, unsaturated): T_ss = 24.2222 C and steady Q_cool = 6.6667 kW, checked against the energy balance 2 - 0.6 (T_ss - 32). An Euler simulation (dt = 1 s) enters the 0.05 K band at about 71 s, with no saturation at any step.
- Product load (SPEC 2.4 v1.1, corrected cp assignment):
  - Branch 2 (T_in = -5 C, T_room = -20 C, T_fp = -1 C): q = cp_below x 15 = 1.8 x 15 = 27.0 kJ/kg; Q_prod = 1000 x 27.0 / 86400 = 0.3125 kW. The v1.0 cp_above would give 0.625 kW.
  - Branch 3 (T_in = 10 C, T_room = 2 C): q = cp_above x 8 = 3.6 x 8 = 28.8 kJ/kg; Q_prod = 0.33333 kW. The v1.0 cp_below would give 0.16667 kW.
  - Clamp (T_in = -25 C, T_room = -20 C): raw q = 1.8 x (-5) = -9.0 kJ/kg, clamped to 0, Q_prod = 0, with the "product colder than room" warning.
- Fixture group productLoad holds these values.
- Still open in v1.1 text: section 3.2 retains the "hours?" wording; the section 3.1 Q_oa_s figure (3.83) should read 3.80; the section 1 check should read 38.55.

## Phase 2: code review

Scope: tests/consultant.test.js (new, loads the engine through tests/load-engine.js, one test per fixture entry, tolerance_abs from the fixture). Run with `node --test tests/consultant.test.js`. Engine files js/calc/*.js, UI text in js/modules/*.js, js/core/ua.js, and js/cad/editor.js strings were read. No js/ file was edited and git was not run.

### Test results

| Example | Fixture entries | PASS | FAIL | Engine | UI |
|---|---|---|---|---|---|
| Psychrometrics (SPEC 1) | 7 | 7 | 0 | PASS | PASS |
| Example A, cold room (2.7) | 27 | 27 | 0 | PASS | FAIL (items 2, 4, 5) |
| Example B, HVAC block (3.1) | 22 | 22 | 0 | PASS | FAIL (item 4) |
| Example C, cleanroom (3.2) | 3 | 3 | 0 | PASS | PASS |
| Example D, electrical (4.5) | 14 | 14 | 0 | PASS | PASS (item 6) |
| Examples E, E2, F, BMS (5) | 12 | 12 | 0 | PASS | PASS (item 7) |
| Example G, CAD sheet (8.1) | 8 | 8 | 0 | PASS | PASS (item 8) |
| Product load branches (2.4) | 6 | 6 | 0 | PASS | PASS |
| Total | 99 | 99 | 0 | | |

Seven structural tests (null P_elec without COP, envelope warning absent at 33 %, defrost and COP-missing warnings, product branch labels and clamp warning, low-PF warning, E saturation, fixture coverage guard) also pass.

No engine mismatches. The tightest margins, with hand checks:
- Example E2 settle time: engine 70 s, fixture 72.1 s, tolerance 3 s. The Euler step factor is 1 - 3.6/60 = 0.94, and the first step with 3.778 x 0.94^k <= 0.05 is k = 70. The fixture source text says Euler gives 71 s; that note is wrong (72.1 s is the continuous value).
- Example E settle time: engine 396 s, fixture 397.7 s (100 ln 53.3), tolerance 5 s. Matches its note.
- Example F settle time: engine 596 s, fixture 596 s. The fixture does not state the band; the test uses +-0.05 K, which reproduces the value (slow pole s = -0.00620 1/s gives about 597 s by hand).

Some fixture entries are not direct engine outputs and the test derives them: Q_s without solar (Q_s - Q_solar), V_room (recovered from V_dot x 24 / N_day), Q_trans_share, walls incl. door (sum), the 10000/50 length (scale arithmetic lives in editor.js, which is DOM-bound), sheet mm (MediaBox / PT_PER_MM), and two input echoes (U_floor, V_dot_oa). Example inputs are copied inline from js/examples/*.js (values checked against those files).

### Defects, ranked

1. High. js/core/ua.js, UA.num: commas are converted to decimal points, so "1,000" reads as 1 (checked: UA.num("1,000") returns 1). A thousands separator makes the input 1000 times too small with no warning. For m_day, product load falls 1000 times; the noProduct warning only fires at zero. Fix: reject a comma followed by exactly three digits with no decimal point.
2. High. Cold room: blank U_door and U_floor silently take U_panel (0.22 W/m2K). The engine emits no warning for this and the results never show it, although Example A leaves U_door blank. Fix: emit a placeholder warning in js/calc/loads.js and render it.
3. High-medium. js/modules/home.js (home.howto1) says "Every value has a unit ... each one shows its basis." Not true: dimensionless inputs (SF, PF, SHR, duty) and most BMS settings have no basis line. Reword to say estimates are marked where a basis note is given.
4. Medium. No disclaimer on the cold room or block HVAC results. Electrical and BMS render one. Add the same kind of preliminary-values line.
5. Medium. coldroom.warn.copPlaceholder ("COP_est is a placeholder, not design data") fires whenever COP_est is entered, including a rated value typed by the user. Reword to say P_elec uses the entered COP, which must be the rating at design conditions.
6. Low-medium. Electrical: the 3 % voltage-drop limit is shown as a "branch-limit check" with no source. electrical.vdrop.loadNote is defined but never rendered. V_LL has no help text.
7. Low. BMS: "Time to enter setpoint band" measures entry to the control deadband, not a settling band. The coil note does not say clearly what is ignored.
8. Low. CAD PDF note: the scale check is the guard, but nothing tells the user to print at 100 % and not fit-to-page.
9. Low, fixture. expected.json states the E2 Euler time as 71 s (engine 70 s) and does not state the Example F band.

SPEC v1.1 warnings checked in the UI: floor frost (coldroom.warn.frost, room below 0 C), COP placeholder, E_def = 0, T_out site design, N_day estimate, joint temperature (conditional), solar and sol-air inputs, motor start / short circuit / arc flash / harmonics / earthing as "not checked" notes, cleanroom ISO 14644-3 basis line (clean tab only), BMS dt stability, dehumidification coil note (only when dehumidification occurs). All present.

### Verdict by section

- Psychrometrics: ship.
- Example A, cold room: fix first (items 2, 4, 5).
- Example B, HVAC block: fix first (item 4).
- Example C, cleanroom: ship.
- Example D, electrical: ship; fix item 6 in the next pass.
- Examples E, E2, F, BMS: ship; fix item 7 in the next pass.
- Example G, CAD: ship; item 8 optional.
- Product load: ship.
- Home page, number input, shell: fix first (items 1 and 3).

Coverage limits: js/modules/qualification.js was checked for claims only (its note says the protocol is not a compliance certificate). The CAD module was checked for scale, PDF and footprint text, not for every label.

## Items the main session should note

- The SPEC issues are gaps or errors in the basis document, not implementation bugs. Confirm them, or correct SPEC.md, before the calc owners build to it.
- The fixture follows SPEC v1.1 for the reported values. Alternates kept: Example D after-correction current and voltage drop, the without-solar check in Example B, and the product-load branch 2 and 3 checks (group productLoad), which exercise the corrected specific-heat assignment in issue 2. Example A still uses only branch 1.
- Psychrometric check of 42.9 kJ/kg (issue 1) is the only wrong reference value in section 1. The remaining reference values match the formulas.

## Phase 2: lead fixes applied

Applied by the lead after the Phase 2 review. Regression tests: tests/review-fixes.test.js. Full suite: 205 tests pass. Self-test: PASSED on all sections.

- Defect 1 (UA.num thousands separator): fixed. "1,000" and "12,345.6" now return NaN, so the field shows its invalid-number message. Decimal comma ("1,5") still works.
- Defect 2 (placeholder door/floor U): fixed. Cold room emits coldroom.warn.uPlaceholder when U_door or U_floor is blank.
- Defect 3 (home text overclaim): fixed. The text now limits the basis claim to defaults based on an estimate.
- Defect 4 (no disclaimer on cold room or block HVAC): fixed. Both pages show the preliminary-values line.
- Defect 5 (COP wording): fixed. A typed COP is described as the rating at design conditions, not a placeholder.
- Also fixed: BMS step labels had no translations and the BMS thermal formula omitted the ventilation term (found in the QA pass).

Defects 6 to 9 were closed in commit 92ecef1: the voltage-drop load note is rendered, the BMS band label names band_T, the drawing section tells the user to print the PDF at 100 %, and the fixtures state the E2 engine value (70 s) and the Example F alarm bands.

## Status after v1.3 (commit 3db34c7)

All consultant defects 1 to 9 are closed. Later findings from the requirements review (docs/requirements-review.md) and the QA report (docs/qa-report.md) are fixed in v1.3; see those files. Test count: 234 (was 205 at Phase 2).
