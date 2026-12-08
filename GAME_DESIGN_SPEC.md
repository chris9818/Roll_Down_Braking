# Rollamatic — Game Design & Engineering Specification

> **Purpose:** Platform-agnostic design, physics, audio, UI, and level-by-level specification derived from the verified web prototype (`demo.html`, `physics.py`, `js/proving3d.js`, `js/audio.js`). Intended as a clean blueprint for migrating **Rollamatic** to Godot, Unity, Unreal, native mobile, or future web engines.
>
> **Scope & Disclaimer:** All physics models use public vehicle-dynamics principles and synthetic parameters. Outputs are fictional game simulation for gameplay and engineering intuition, not road-vehicle tuning guidance.

---

## 1. Core Concept & Player Loop

**Rollamatic** is a modular vehicle-dynamics sandbox where players test, tune, and calibrate a stylized off-road SUV across 15 proving-ground challenges (braking, split-friction, suspension, airborne, soft-soil, high-G cornering, lane changes, wildlife evasion, and rollover resistance).

### Core Gameplay Loop
1. **Campaign:** Choose one of 15 courses (earning **Gold / Silver / Bronze** medals) or the **Two-Road Qualifier** (Wet + Snow back-to-back with a single locked setup).
2. **Proving Ground Run:**
   - SUV stages atop a tall **Rollamatic Launch Tower** (`~13.8 m` roller-coaster drop).
   - **3–2–1–GO** countdown → SUV plunges down the curved launch ramp, accelerating smoothly to the course's exact entry speed as the front tires cross the glowing amber **`0 m` Timing Line**.
   - Player executes the course's live input (`Brake`, `Steer Left / Right`, or `Counter-Steer Left`).
   - **Post-Finish 1.0 s Hold:** On braking courses, after reaching standstill (`0 km/h`), the game holds for **1.0 s** (`Settling…`) so the player sees the body pitch rock back and forth on its springs before the Pass/Fail card opens. On non-braking finish-line courses (Lane Change, Moose Test, Fishhook), the SUV **runs smoothly through the checkered finish line** and coasts for **1.0 s** (`Finish line crossed!`) before showing Pass/Fail.
   - **Smart Post-Run Coaching:** Finish card explains *why* the run passed or missed in plain English (coasting loss, target slip vs. peak grip, rear-axle-first lockup, brake bias, roll limit, ESC).
3. **Garage Tuning & 3D Lab:**
   - Interactive **3D Garage Turntable Bay** (drag-to-orbit + live `Bounce`, `Roll`, `Brake dive` triggers).
   - Swap **Tires, Suspension, Sway Bar, Brakes**, adjust **Front Brake Bias**, and test parts on **4 interactive 3D rigs** before returning to the course.
   - Tune **ABS** (target slip, apply/release gains, custom grip curve, presets) and **ESC** (understeer/oversteer gains).
4. **Slow-Motion Replay & 2-Axle Telemetry:**
   - Replay at `0.25×`, `0.5×`, or `1×` speed, or click/drag directly across the telemetry chart (`Vehicle speed`, `Wheel speed`, `Slip`, `Brake pressure`, `Pedal`, `Front slip`, `Rear slip`, `Front axle load %`) to scrub the 3D SUV frame-by-frame.

---

## 2. Visual & UX Requirements

- **Art Style:** Clean, stylized faceted low-poly 3D (consistent across the SUV, trees, rocks, mountains, moose, crates, and control tower).
- **Branding:** Original **Rollamatic** wheel + chevron mark (no third-party automotive logos or tri-stripes).
- **Proving Ground Layout:**
  - Tall steel launch bay + extruded curved ramp joining seamlessly at `0 m`.
  - Background horizon: snow-capped low-poly mountains, evergreen pine forest, stadium floodlights, and a supervisory control tower positioned well clear of all curved/fishhook tracks (`z = -29.5`).
- **HUD:** Dark translucent slanted glass pills (course badge, live Speed, Distance, Sound toggle, Brake/Steer action dock, Replay drawer).
- **Accessibility:** Explicit `<label>` / `aria-label` / `aria-describedby` / `role="status"` on all controls; keyboard support (Enter/Space/Arrow keys on tabs and pedals); deterministic simulation for automated verification.

---

## 3. Physics & Simulation Models

### 3.1 Longitudinal Braking (2-Axle Half-Car RK2 Model)
Used for all straight braking courses (`dry`, `wet`, `snow`, `ice`, `mixed`, `patches`, `bumpy`, `airtime`, `sand`).

| Parameter | Default Value | Description |
| :--- | :--- | :--- |
| `m_total` | `750 kg` | Vehicle mass |
| `wheelbase (L)` | `2.60 m` | Front-to-rear axle spacing |
| `cg_height (h)` | `0.55 m` | Center of gravity height |
| `radius (R)` | `0.31 m` | Effective tire radius |
| `inertia (I_w)` | `1.2 kg·m²` | Rotational inertia per axle |
| `bias` | `0.62` (`45%–80%`) | Front brake torque fraction (`T_f = 2·bias·T`, `T_r = 2·(1-bias)·T`) |
| `tau_load` | `0.025 s` | Filtered longitudinal weight-transfer lag |
| `tau_hyd` | `0.005 s` | Hydraulic brake pressure lag |
| `abs_min_speed` | `0.8 m/s` | Low-speed ABS cutoff |
| `dt` | `0.002 s` | Fixed RK2 midpoint integration step |

- **Dynamic Weight Transfer:** $\Delta N = \frac{m_{\text{total}} \cdot a_{\text{filt}} \cdot h}{L}$, clamped to `[15%, 85%]` static load per axle.
- **Piecewise Tire Grip $\mu(s)$:** Linear rise to peak grip $\mu_{\text{peak}}$ at $s_{\text{peak}}$, then linear drop to $\mu_{\text{peak}} \cdot \text{locked}$ at $s = 1.0$.
- **Surface Table:**
  - `dry`: `μ = 1.00`, `peak = 16%`, `locked = 0.72`
  - `wet`: `μ = 0.65`, `peak = 12%`, `locked = 0.64`
  - `snow`: `μ = 0.28`, `peak = 10%`, `locked = 0.79`
  - `ice`: `μ = 0.12`, `peak = 7%`, `locked = 0.65`
  - `sand`: `μ = 0.36`, `peak = 20%`, `locked = 0.80` + plowing drag `0.18 + 0.85 * s_eff²`
- **Pitch & Post-Stop Settling:** Damped rotational spring-damper (`mass = 375 kg`, `h = 0.55 m`, `I = 480 kg·m²`, driven by `stiffness` and `damping` of the fitted suspension) continues oscillating for `2.5 s` after standstill (`1.0 s` shown live before Pass/Fail).

### 3.2 Turning, Roll & ESC (2-DOF Yaw-Rate + Friction-Circle Model)
Used for all 6 maneuver courses (`brakeLeft`, `brakeRight`, `singleLane`, `doubleLane`, `moose`, `jTurn`).

- **Friction-Circle Coupling:** Longitudinal braking fraction reduces available lateral cornering grip ($\sqrt{\max(0.08, 1 - f_{\text{long}}^2)}$), and lateral cornering load reduces braking deceleration.
- **Roll Load-Transfer Loss:** Lateral acceleration excites damped body roll (`rollRate`, `roll`) scaled by suspension stiffness, damping, and sway-bar `stiffnessScale`; high roll reduces available lateral grip (`rollLoadLoss`).
- **Yaw-Rate Inertia & ESC:** Rotational yaw acceleration combines path-heading alignment, yaw damping, unassisted brake-in-turn oversteer torque (`skidYaw`), and ESC differential-braking yaw assist (`understeerGain`, `oversteerGain`).
- **3D Launch Ramp Kinematics:** 2-wheel normal contact solver (`solve3DRampPose`) parameterized by true 3D arc-length so exit speed at `0 m` matches flat-strip entry speed monotonically with zero visual dip.

### 3.3 Target Box Impact & Roll-Through Physics
- When the SUV crosses a wooden target crate barrier, the crates shatter/scatter forward and sideways in 3D, the wooden crash SFX plays, and the **SUV continues moving and decelerating smoothly** to a full stop rather than freezing on contact.

---

## 4. Garage Hardware, Rigs & Calibration

### 4.1 Swappable Parts & Bias
- **Tires:** `Summer` (ref), `Winter` (+wet/snow/ice, -dry), `Off-road` (+sand/snow, -dry/wet), `Sport` (+dry, -wet/snow/ice).
- **Suspension:** `Balanced` (`k=14000, c=2100`), `Comfort` (`k=10000, c=1250`, softer pitch/roll), `Sport` (`k=18000, c=3100`, stiffer/faster settling).
- **Sway Bar:** `Soft` (`0.6×`), `Medium` (`1.0×`), `Hard` (`1.6×` roll stiffness).
- **Brakes:** `Rubber` (low torque), `Composite` (ref), `Ceramic` (high torque).
- **Front Brake Bias:** Continuous slider `45%–80% Front` (default `62%`).

### 4.2 Interactive 3D Garage Rigs
1. **3D Turntable Bay:** Orbitable SUV reacting live to part swaps, brake bias, and `Bounce` / `Roll` / `Brake dive` triggers.
2. **Tires Rig:** 3D curved sideways-slide ramp (`wet / dry / snow / ice`) with live distance comparison and sideways tire squeal audio.
3. **Suspension Rig:** 3D drop pad + height gauge + lift/drop physics + landing dust ring + peak compression / settling time table.
4. **Sway Bar Rig:** 3D twin-rail hydraulic rolling platform sled with drag-to-shake and live roll lean.
5. **Brakes Rig:** 3D circular axle-pivot test dial (`Front` or `Rear` anchor) with flick-to-spin and hold-to-brake stop test.

---

## 5. Audio Engine Specification

Zero external licensed audio dependencies (100% procedural Web Audio / DSP synthesis; portable to FMOD/Wwise/Godot `AudioStreamGenerator`):

- **Tire Squeal (Tire Sound Lab V0.6 `F` Engine):**
  - Pre-rendered seamless `1.6 s` loop (equal-power crossfaded seam) using spectral-peak trajectories (`~840 / 1680 / 2540 Hz`), smoothed random pitch instability (`0.018`), fast phase-roughness flutter (`0.28`), harmonics, road grit, and `tanh` saturation.
  - Dual slightly detuned voices (`1.0×` & `1.035×`) for multi-wheel richness; `playbackRate` glides with speed & slip; active on **both longitudinal braking slip AND lateral side-slides** (Moose Test, Lane Change, Fishhook, Brake in Turn, Garage sideways ramp).
  - **ABS ON:** Organic jittered `~10.2 Hz` bite-release valve burst envelope + warm `88 Hz` filtered-noise hydraulic thump. **ABS OFF:** Sustained full-volume lockup howl.
- **Rolling Layer (V0.6):** `8 s` looping brown-noise + slow road-modulation buffer (`48–420 Hz` + `150 Hz` peaking body + `180 + speed * 5 Hz` texture), muted when airborne.
- **Environment & Impact SFX:** Speed-scaled wind rush, surface textures (`wet` spray, `snow` crunch, `ice` scrape, `sand` rush), 3-2-1-GO countdown tones, `0 m` timing chirp, mechanical brake pedal bite, washboard bump thuds, airborne touchdown thump, speed-scaled **wooden crate smash + 6 hollow wood knocks**, and pass/fail chimes.

---

## 6. Level-by-Level Design Specification (All 15 Courses + Qualifier)

### Medal Rules (Campaign)
- **Braking Courses:** **Gold** = `best ≤ target × 0.85` · **Silver** = `best ≤ target` · **Bronze** = attempted (`best > target`).
- **Maneuver Courses:** **Gold** = passed cleanly (braking turns `≤ 46 m`, non-braking passed) · **Silver** = passed · **Bronze** = attempted.

### Group A — Straight Braking & Surface Mastery (9 Courses)

| # | Course | Entry Speed | Target | Player Input | Special Visuals & Physics | Pass / Fail Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Dry Asphalt** | `100 km/h` | `≤ 72 m` | Tap **Brake** at `0 m` amber line | Dry tarmac, 3D tire smoke under high slip, 6 wooden crates at `72 m` | Stop `≤ 72 m` without hitting wooden crates; wait 1 s settle. |
| 2 | **Wet Asphalt** | `100 km/h` | `≤ 70 m` | Tap **Brake** at `0 m` | Rain streaks, glossy wet deck, 3D water spray plumes, wet tire hiss | Stop `≤ 70 m`; teaches lower wet peak slip (`12%`) & Winter tire advantage. |
| 3 | **Packed Snow** | `100 km/h` | `≤ 155 m` | Tap **Brake** at `0 m` | Snowbanks, powdery snow plumes, **wheel dig-in, carved ruts & white snow pile-up wedges** | Stop `≤ 155 m`; teaches low-μ ABS modulation & Winter/Off-road tires. |
| 4 | **Ice** | `100 km/h` | `≤ 360 m` | Tap **Brake** at `0 m` | Glossy glacial blue deck, frost shavings, subtle ice scrape audio | Stop `≤ 360 m`; extreme low-μ (`peak 7%`), teaches gentle ABS release. |
| 5 | **Dry → Wet** | `100 km/h` | `≤ 78 m` | Tap **Brake** at `0 m` | Blue transition seam at `30 m` (dry asphalt → wet glossy strip + rain) | Stop `≤ 78 m` across mid-stop μ drop without locking on the wet half. |
| 6 | **Grip Patches** | `100 km/h` | `≤ 78 m` | Tap **Brake** at `0 m` | Alternating Dry/Wet seams every `15 m` (`15, 30, 45, 60, 75 m`) | Stop `≤ 78 m`; stresses ABS apply/release recovery speed. |
| 7 | **Bumpy Asphalt** | `100 km/h` | `≤ 90 m` | Tap **Brake** at `0 m` | 3D washboard bumps (`8–64 m`), periodic tire-contact loss & bump thuds | Stop `≤ 90 m`; softer suspension preserves contact over bumps. |
| 8 | **Airborne Braking** | `100 km/h` | `≤ 100 m` | Tap **Brake** **after touchdown** past green line (`29.2 m`) | `0–8 m` 3D curved jump kicker ramp, parabolic mid-air flight, glowing green **Landing Zone & Brake-Allowed Line** at `29.2 m`, touchdown thump | **Braking in mid-air faults immediately** ("Wait for touchdown"); braking right after touchdown stops `≤ 100 m`; braking too late hits wooden crates. |
| 9 | **Loose Sand** | `100 km/h` | `≤ 150 m` | Tap **Brake** at `0 m` | Tan desert apron, plowing drag (`+0.85·s²`), **deep wheel dig-in, dark-ochre carved ruts, tan sand pile-up wedges**, billowing dust | Stop `≤ 150 m`; teaches sand plowing physics & Off-road tire advantage. |
| 10 | **Wavy Road** | `100 km/h` | `≤ 84 m` | Tap **Brake** at `0 m` | Upgraded bumpy road: continuous 3D undulating sinusoidal asphalt waves (`6–96 m`, `12 m` wavelength, amber crest stripes), dynamic wave-slope pitch | Stop `≤ 84 m`; stiff (`Sport` / `Balanced`) springs bounce off wave crests — **requires `Comfort` (soft) suspension** to keep tires planted. |

### Group B — High-G Turning, Stability & Evasion (6 Courses)

| # | Course | Entry Speed | Length / Target | Player Input | Special Visuals & Physics | Pass / Fail Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 10 | **Brake in a Left Turn** | `68 km/h` | `64 m` / Stop `≤ 52 m` | Tap **Brake** at `14 m` amber line inside bend | High-G (`~0.8 g`) sweeping left curve (`-9.5 m`), 3D cones, amber Brake Line at `14 m`, red Stop Line + **6 wooden crates** at `52 m`, side-slide squeal & ESC beacon | Follow curved path (`!offCourse`, `!unstable`), brake inside bend, stop before hitting `52 m` wooden crates. |
| 11 | **Brake in a Right Turn** | `68 km/h` | `64 m` / Stop `≤ 52 m` | Tap **Brake** at `14 m` amber line inside bend | Exact right-hand mirror of Brake in a Left Turn (`+9.5 m` sweep, `14 m` Brake Line, `52 m` wooden crates) | Same as Left Turn; verifies symmetric left/right dynamics. |
| 12 | **Single Lane Change** | `72 km/h` | `70 m` | Automatic driver (setup/ESC test) | ISO 3888-1 2-gate 3D cone corridor (`+3.5 m` shift), lateral tire squeal, ESC beacon | Clear both cone gates within `1.65 m` deviation, `roll ≤ 13.8°`, no spinout. |
| 13 | **Double Lane Change** | `76 km/h` | `125 m` | Automatic driver (setup/ESC test) | ISO 3888-1 3-gate 3D cone corridor (`+3.5 m` then return to `0 m`), ESC understeer/oversteer gain tuning | Clear all 3 gates within `2.1 m` deviation, `roll ≤ 14.3°`, no spinout. |
| 14 | **Moose Test** | `68 km/h` | `195 m` (4 moose) | Tap **Steer Left / Steer Right** each time a moose pops out | Straight two-lane forest highway (dashed yellow centerline); **4 low-poly 3D moose** spawn at randomized positions (`30–46 m`, `+33–47 m` gaps) alternating **Right → Left → Right → Left**, hidden until randomized pop-out `revealDist` (`26–42 m`); lateral tire squeal | Dodge all 4 moose cleanly without exceeding roll/stability limits. **Hitting any moose fails immediately and launches the 3D moose flying end-over-end.** |
| 15 | **Fishhook** *(NHTSA)* | `58 km/h` | `68 m` (165° U-hook) | Tap **Counter-Steer Left** at `24 m` cyan line (**no braking**) | True arc-length parametric **165° curling U-hook**; SUV curves right automatically into glowing cyan **Counter-Steer Line + pylons** (`24 m`), then hooks left through a shaded amber **Tip-Up Zone** (`26–46 m`) to checkered finish gate; zero braking | Follow full Fishhook path without counter-steering too early/late (`!offCourse`) and keep `roll ≤ 9.2°`. **Exceeding `9.2°` triggers immediate 3D Rollover animation (SUV flips onto side/roof) and fails.** |
| 16 | **Split-μ Braking** *(Advanced)* | `90 km/h` | `92 m` / Stop `≤ 78 m` | Tap **Brake** after `0 m` + **Hold Counter-Steer Right** (or `→`/`D`) by judgment | Split-surface tarmac: **Left half = Dry Asphalt**, **Right half = Glossy Wet Asphalt** with cyan split line and 6 wooden crates at `78 m`; asymmetric braking pulls yaw sharply LEFT toward dry | Counter-steer right by judgment to stay inside `±2.35 m` lane and stop before `78 m` wooden crates. No counter-steer pulls off-course left; over-steering pulls right. |

### Bonus — Two-Road Qualifier
- **Unlock:** Pass both **Wet Asphalt** and **Packed Snow**.
- **Rule:** Complete **Wet Asphalt (`≤ 70 m`)** and **Packed Snow (`≤ 155 m`)** back-to-back using **one locked vehicle + ABS setup** (tests compromise calibration across different μ surfaces).

---

## 7. Migration & Verification Checklist for Future Engines

When porting to Godot / Unity / Native:
1. **Deterministic Physics Core:** Keep the fixed-timestep RK2 longitudinal solver (`dt = 0.002 s`) and 2-DOF maneuver solver (`dt = 0.01 s`) decoupled from rendering framerate so replays, step-size convergence tests, and automated regression checks remain bit-reproducible.
2. **Coordinate Convention:** `+X` forward along track, `+Y` vertical up, `+Z` driver's right (`yaw > 0` turns right, `roll > 0` leans cabin left/outside of a right turn).
3. **Key Automated Invariants to Port:**
   - RK2 step-size convergence (`dt = 0.004 → 0.002 → 0.001 s` monotone convergence).
   - Weight transfer increases front normal load during braking; shifting bias forward prevents rear-first lockup.
   - Left/Right braking turns mirror within `1e-8 m`; poor ABS + `esc: false` destabilizes turning stops.
   - Airborne Braking faults on mid-air brake, passes on touchdown brake, and hits boxes on late brake.
   - Moose Test passes on 4 timely steers and fails immediately on moose impact.
   - Fishhook passes below `9.2°` roll on balanced/hard sway bar and rolls over (`> 9.2°`) on Comfort + Soft sway bar.
