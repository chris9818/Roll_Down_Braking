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
- **Adaptive Procedural Music Bus ("Closed Loop" — D Lydian / B Minor 9, `musicEcho → musicFilter → musicDuck → musicMaster`):** Independent toggle (`#music-toggle`, saved in `localStorage`) feeding the shared master compressor with tempo-synced dotted-eighth ping-pong echo. Balances **40% Engineering & Tech** (interlocking 16th modular pluck arpeggiator + micro-clockwork percussion), **25% Curiosity & Experimentation** (Lydian `#4` marimba/kalimba discovery motifs alternating across 8-bar question/answer cycles), **20% Speed & Momentum** (rolling analog bassline + tight motorik pulse), and **15% Cinematic & Epic** (wide detuned string/brass horizon pad swells). Adapts smoothly across `menu` (`98 BPM`), `garage` (`104 BPM`), `ground` (`112 BPM`), and `driving` (`120 BPM`), auto-ducks under countdowns/squeal/impacts/bench tests, and mutes cleanly on tab hide. Built so drop-in `.mp3`/`.ogg` loops can replace the synth later via the same bus.

---

## 6. Level-by-Level Design Specification (All 15 Courses + Qualifier)

### Medal Rules (Campaign)
- **Braking Courses:** **Gold** = `best ≤ target × 0.85` · **Silver** = `best ≤ target` · **Bronze** = attempted (`best > target`).
- **Maneuver Courses:** **Gold** = passed cleanly (braking turns `≤ 46 m`, non-braking passed) · **Silver** = passed · **Bronze** = attempted.

### Group A — Straight Braking & Surface Mastery (9 Courses)

| # | Course | Entry Speed | Target | Player Input | Special Visuals & Physics | Pass / Fail Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Dry Asphalt** | `100 km/h` | `≤ 72 m` | Hold **Brake** at `0 m` amber line | Dry tarmac, 3D tire smoke under high slip, 6 wooden crates at `72 m` | Stop `≤ 72 m` without hitting wooden crates; wait 1 s settle. |
| 2 | **Wet Asphalt** | `100 km/h` | `≤ 70 m` | Hold **Brake** at `0 m` | Rain streaks, glossy wet deck, 3D water spray plumes, wet tire hiss | Stop `≤ 70 m`; teaches lower wet peak slip (`12%`) & Winter tire advantage. |
| 3 | **Packed Snow** | `100 km/h` | `≤ 115 m` | Hold **Brake** at `0 m` | Snowbanks, powdery snow plumes, **wheel dig-in, carved ruts & white snow pile-up wedges** | Stop `≤ 115 m`; teaches low-μ ABS modulation & Snow Chains / Winter tires. |
| 4 | **Ice** | `100 km/h` | `≤ 360 m` | Hold **Brake** at `0 m` | Glossy glacial blue deck, frost shavings, subtle ice scrape audio | Stop `≤ 360 m`; extreme low-μ (`peak 7%`), teaches gentle ABS release. |
| 5 | **Dry → Wet** | `100 km/h` | `≤ 78 m` | Hold **Brake** at `0 m` | Blue transition seam at `30 m` (dry asphalt → wet glossy strip + rain) | Stop `≤ 78 m` across mid-stop μ drop without locking on the wet half. |
| 6 | **Grip Patches** | `100 km/h` | `≤ 78 m` | Hold **Brake** at `0 m` | Alternating Dry/Wet seams every `15 m` (`15, 30, 45, 60, 75 m`) | Stop `≤ 78 m`; stresses ABS apply/release recovery speed. |
| 7 | **Bumpy Asphalt** | `100 km/h` | `≤ 90 m` · `≤ 1.0 g` | Hold **Brake** at `0 m` | 17 dense 3D washboard bumps (`6–90 m`, `5 m` spacing right to the boxes), quarter-car vertical vibration sensor, bump thuds | Stop `≤ 90 m` **and** keep peak vertical vibration `≤ 1.0 g` — requires **Comfort (soft) suspension** + **non-Sport tire**. |
| 8 | **Airborne Braking** | `100 km/h` | `≤ 110 m` · `≤ 1.8 g` | Hold **Brake** **after touchdown** on landing ramp (`36 m`) | Tall `0–11 m` 3D curved takeoff kicker (`2.65 m` lip), big-air `~4.3 m` apex parabolic flight, matching **`36–46 m` sloped 3D landing ramp** (`1.85 m` crest) with glowing green touchdown zone & flush beacons, quarter-car touchdown vertical shock sensor & violent vertical driver landing-slam animation | **Braking in mid-air faults immediately** ("Wait for touchdown"); braking on landing ramp must stop `≤ 110 m` **and** keep touchdown shock `≤ 1.8 g` (requires **Comfort (soft) suspension** + **non-Sport tire**); braking too late hits wooden crates. |
| 9 | **Loose Sand** | `100 km/h` | `≤ 130 m` | Hold **Brake** at `0 m` | Tan desert apron, plowing drag (`+0.85·s²`), **deep wheel dig-in, dark-ochre carved ruts, tan sand pile-up wedges**, billowing dust | Stop `≤ 130 m`; teaches sand plowing physics & requires **Off-road** tires on default settings. |
| 10 | **Wavy Road** | `100 km/h` | `≤ 84 m` | Hold **Brake** at `0 m` | Upgraded bumpy road: continuous 3D undulating sinusoidal asphalt waves (`6–96 m`, `12 m` wavelength, amber crest stripes), dynamic wave-slope pitch | Stop `≤ 84 m`; stiff (`Sport` / `Balanced`) springs bounce off wave crests — **requires `Comfort` (soft) suspension** to keep tires planted. |

### Group B — High-G Turning, Stability & Evasion (6 Courses)

| # | Course | Entry Speed | Length / Target | Player Input | Special Visuals & Physics | Pass / Fail Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 10 | **Brake in a Left Turn** | `68 km/h` | `64 m` / Stop `≤ 52 m` | Hold **Brake** at `14 m` amber line inside bend | High-G (`~0.8 g`) sweeping left curve (`-9.5 m`), 3D cones, amber Brake Line at `14 m`, red Stop Line + **6 wooden crates** at `52 m`, side-slide squeal & ESC beacon | Follow curved path (`!offCourse`, `!unstable`), brake inside bend, stop before hitting `52 m` wooden crates. |
| 11 | **Brake in a Right Turn** | `68 km/h` | `64 m` / Stop `≤ 52 m` | Hold **Brake** at `14 m` amber line inside bend | Exact right-hand mirror of Brake in a Left Turn (`+9.5 m` sweep, `14 m` Brake Line, `52 m` wooden crates) | Same as Left Turn; verifies symmetric left/right dynamics. |
| 12 | **Single Lane Change** | `72 km/h` | `70 m` | Automatic driver (setup/ESC test) | ISO 3888-1 2-gate 3D cone corridor (`+3.5 m` shift), lateral tire squeal, ESC beacon | Clear both cone gates within `1.65 m` deviation, `roll ≤ 13.8°`, no spinout. |
| 13 | **Double Lane Change** | `76 km/h` | `125 m` | Automatic driver (setup/ESC test) | ISO 3888-1 3-gate 3D cone corridor (`+3.5 m` then return to `0 m`), ESC understeer/oversteer gain tuning | Clear all 3 gates within `2.1 m` deviation, `roll ≤ 14.3°`, no spinout. |
| 14 | **Moose Test** | `68 km/h` | `195 m` (4 moose) | Tap **Steer Left / Steer Right** each time a moose pops out | Straight two-lane forest highway (dashed yellow centerline); **4 low-poly 3D moose** spawn at randomized positions (`30–46 m`, `+33–47 m` gaps) alternating **Right → Left → Right → Left**, hidden until randomized pop-out `revealDist` (`26–42 m`); lateral tire squeal | Dodge all 4 moose cleanly without exceeding roll/stability limits. **Hitting any moose fails immediately and launches the 3D moose flying end-over-end.** |
| 15 | **Fishhook** *(NHTSA)* | `58 km/h` | `68 m` (165° U-hook) | Tap **Counter-Steer Left** at `24 m` cyan line (**no braking**) | True arc-length parametric **165° curling U-hook**; SUV curves right automatically into glowing cyan **Counter-Steer Line + pylons** (`24 m`), then hooks left through a shaded amber **Tip-Up Zone** (`26–46 m`) to checkered finish gate; zero braking | Follow full Fishhook path without counter-steering too early/late (`!offCourse`) and keep `roll ≤ 9.2°`. **Exceeding `9.2°` triggers immediate 3D Rollover animation (SUV flips onto side/roof) and fails.** |
| 16 | **Split-μ Braking** *(Advanced)* | `90 km/h` | `92 m` / Stop `≤ 78 m` | Hold **Brake** after `0 m` + **Hold Counter-Steer Right** (or `→`/`D`) by judgment | Split-surface tarmac: **Left half = Dry Asphalt**, **Right half = Glossy Wet Asphalt** with cyan split line and 6 wooden crates at `78 m`; asymmetric braking pulls yaw sharply LEFT toward dry | Counter-steer right by judgment to stay inside `±2.35 m` lane and stop before `78 m` wooden crates. No counter-steer pulls off-course left; over-steering pulls right. |

### Vehicle Unlock Progression
- **Default Vehicle:** **Test Van** (low ground clearance, roof rack, crash-test decal) — unlocked from start.
- **Unlockable Vehicle:** **Trail SUV** (high ground clearance) — locked with a visual padlock overlay until **3 courses** are passed; players can preview it locked in the Garage before unlocking.

### Level Backlog (Planned Future Courses — Status: `concept`)

| Proposed ID | Course Name | Category | Core Concept & Mechanics | Physics & Tuning Lesson | Visuals & Feedback |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `dryToSand` | **Dry Road → Loose Sand** | Combination / Terrain | Start braking on high-grip **Dry Asphalt**, then run directly into a deep **Loose Sand** run-off pit mid-stop. | Contrasts dry tire friction (`μ = 1.0`, `peak 16%`) against deformable sand (`μ = 0.36`, `peak 20%` + plowing drag `0.18 + 0.85·s²`). Highlights ABS recovery across a pavement-to-sand seam and Off-road vs. Summer tire trade-offs. | Dry asphalt seam into tan sand apron, sudden wheel sink-in, carved ochre ruts, bow-wave sand wedges, and billowing dust plume. |
| `splitDryIcePatches` | **Split-μ: Dry & Spaced Ice Patches** | Advanced Maneuvers | One wheel track stays on continuous **Dry Asphalt** while the opposite side crosses **spaced glacial Ice patches** (dry gaps between ice strips). | Intermittent asymmetric friction (`μ_L = 1.0`, `μ_R` alternating `1.0 ↔ 0.12`) creates **pulsing yaw pulls** instead of a constant pull. Challenges rhythmic counter-steering (avoiding over-correction on dry gaps), ESC yaw damping, and Winter tires. | Dry left lane + glossy spaced blue ice rectangles on the right track, frost spray bursts on each patch, and lateral lane-offset cones. |
| `eggBucketStop` | **Egg Bucket Braking** *(Gentle Stop)* | Advanced / Precision | A **bucket of chicken eggs sits on the SUV roof**. Stop before the target line **without exceeding max deceleration / jerk / nose-dive**, or the eggs fly forward off the roof! | Inverts "max braking" into **smooth deceleration & pitch control**: rewards lower-torque **Rubber brakes**, softer **ABS Apply Gain / progressive brake modulation**, and **Sport suspension** (limits forward nose-dive tilt so the roof bucket stays level). | 3D roof-mounted bucket with chicken eggs that wobble near the G-limit and launch forward in parabolic arcs + splatter on excessive braking or pitch. |
| `trailerBraking` | **Trailer Towing & Braking** *(CL-021)* | Articulated / Stability | Tow a loaded trailer down the ramp and stop straight without **jackknifing**; future follow-up adds lane-change **Trailer Sway** recovery. | Introduces hitch-angle dynamics, trailer push force under heavy tow-vehicle braking, independent **trailer brake controller gain**, and **Trailer Stability Control (TSC)** asymmetric braking to damp trailer sway. | 3D articulated hitch & cargo trailer, live hitch-angle gauge, trailer brake lights, jackknife crunch animation, and TSC pulse indicator. |
| `airtimeBoost` | **Rocket Boost Jump & Stop** *(CL-022)* | Terrain / Airborne | Launch off a high ramp into flight, trigger a contextual **Power Boost / Rocket** button while mid-air to clear the gap, then land and brake before the barrier! | Combines mid-air thrust/pitch impulse with landing-speed energy ($v^2$ stopping distance penalty) and heavy touchdown suspension compression/rebound. | Rear-mounted 3D booster thrusters with flame/smoke trail + roar SFX, contextual HUD **Boost** button armed only while airborne, deep gap/landing deck, and touchdown shock compression. |
| `monsterCrush` | **Monster Truck Obstacle Run** *(CL-023)* | Specialty / Upgrade | Equip the **Monster Truck** oversized-wheel upgrade in the Garage to tackle extreme rough terrain, deep ruts, and crush obstacles before stopping cleanly. | Models huge tire radius $R$, high rotational inertia $I_w$ (demanding Ceramic brakes and tuned ABS gains), massive ground clearance, and elevated CG height $h$ (higher pitch/roll sensitivity). | Oversized deep-lug 3D monster wheels, lifted twin-shock axle suspension, crushable obstacle row / giant moguls, heavy thump audio, and dramatic body bounce. |
| `doubleDeckerStop` | **Double-Decker Bus: Don't Flip!** *(CL-024)* | Specialty Vehicle / Precision | Drive a tall, top-heavy **Double-Decker Bus** and stop inside the zone **without braking so hard that the bus pitches forward and flips over**! | Extreme longitudinal weight transfer ($\Delta N = m a h / L$ with tall CG height $h$) lifts the rear axle and triggers a forward endo flip if deceleration or front nose-dive exceeds the tip-over threshold. Rewards manual **Hold/Release** progressive braking, **Rubber brakes**, and **Sport suspension**. | Iconic tall 3D two-story red/white test bus with upper-deck windows, visible rear-wheel lift warning, dramatic forward nose-over flip animation on excessive braking, and frantic Capybara driver reaction. |
| `reverseJTurn` | **Reverse J-Turn** *(CL-025)* | Advanced Maneuvers | Vehicle rolls down the launch ramp **in reverse**; player uses two live controls — **Steer** and **Handbrake** — to whip the vehicle around 180° to face forward and stop/recover cleanly inside the lane. | Reverse-motion yaw instability + handbrake rear-tire breakaway (`μ_rear` drop) drive a rapid 180° rotation; timing the steer flick and releasing the handbrake at the right heading prevents under-rotation or over-spinning, while **ESC OFF** / sway bar stiffness govern spin crispness and rollover margin. *(Distinct from existing `jTurn` Fishhook course.)* | Vehicle staged facing backward on the ramp, dual HUD **Steer** + **Handbrake** controls, curved 180° tire skid arcs, billowing rear tire smoke, heading-alignment target zone, and dizzy/relieved Capybara reaction. |
| `twoWheelSki` | **Two-Wheel Ski Balance** *(CL-026)* | Advanced Maneuvers / Stunt | Left-side wheels ride up a **single-side wedge ramp**, tipping the vehicle onto its **right-side wheels only**; player uses **Steer Left** and **Steer Right** buttons to hold the two-wheel balance in a straight line to the finish. | Classic **inverted-pendulum roll balance**: steering slightly toward the lean shifts the right-side tire contact patch beneath the elevated CG to hold the sweet-spot angle (~40–45°); under-correcting drops the vehicle back onto 4 wheels (fail) and over-correcting flips it onto its roof! Sensitive to CG height, track width, and suspension/sway-bar stiffness. | Single-side 3D metal kicker wedge on the left wheel track, vehicle cruising tilted on two right-side tires with subtle sidewall flex & sparks/squeal, dual **`◀ Steer Left` / `Steer Right ▶`** buttons, live roll-balance sweet-spot gauge, and wide-eyed Capybara leaning sideways. |
| `seesawBridge` | **Seesaw Balance Bridge** *(CL-027)* | Precision / Stunt | Drive onto a giant pivoting **seesaw plank** over a pit and stop right on the center fulcrum using **Hold/Release Brake** so the plank balances level. | Precision stopping-position control: releasing the brake lets the vehicle creep onto the pivot, while over-braking stops short (tips backward) and late braking overshoots (tips nose-first). | Giant 3D steel-and-timber teeter-totter bridge over a canyon pit, live tilt angle gauge, creaking pivot SFX, and dramatic tip-off animation if unbalanced. |
| `cliffEdgeBox` | **Stop on the Ferry / Cliff-Edge Box** *(CL-027)* | Precision / Stunt | Stop inside a tight **5 m target box** right at the edge of a dock/pier — too short misses the zone, too long rolls off the pier into the water! | Turns pure minimum-distance stopping into two-sided distance targeting using **Hold/Release Brake** modulation and brake-bias predictability. | Dockside pier with painted glowing 5 m boarding box, water splash hazard beyond the bumper edge, and splash/horn celebration or plunge feedback. |
| `handbrakePark` | **Handbrake Parallel-Park Slide** *(CL-027)* | Precision / Stunt | Approach a tight parallel parking slot between two shipping containers at speed and trigger **Steer + Handbrake** to whip 90° sideways into the pocket cleanly. | Rear-axle lockup yaw impulse combined with lateral sliding friction; entry timing, handbrake release timing, and tire compound control slide distance and rotation angle. | Twin shipping containers framing a tight painted slot, sweeping sideways skid marks, rear tire smoke plumes, and clean slot-alignment score readout. |
| `drawbridgeJump` | **Drawbridge Timing Jump** *(CL-027)* | Terrain / Stunt | A drawbridge cycles open and closed ahead; use **Hold/Release Brake** *before* the takeoff lip to pace arrival speed, clear the aligned gap, and stop on the far deck. | Combines speed–time–distance pacing on approach with airborne trajectory physics and touchdown stopping distance. | Animated 3D rising/lowering drawbridge deck with flashing warning lights, countdown alignment indicator, river gap, and far-side crate barrier. |
| `sloshingTanker` | **Sloshing Tanker Truck** *(CL-028)* | Specialty Vehicle / Precision | Drive a half-full transparent **water tanker**! Hard braking slams the liquid forward with a delayed surge, pushing the truck forward or amplifying rollover in turns. | Coupled fluid-slosh pendulum mass inside the tank shifts CG dynamically after brake/steer inputs; rewards progressive Hold/Release braking and stiffer suspension/sway bar. | Translucent glass cylindrical tank with animated sloshing blue water wave, audible water slosh SFX, and pitch/roll surge impulse indicators. |
| `tippyTrike` | **Tippy 3-Wheeler** *(CL-028)* | Specialty Vehicle / Stability | Drive a light 3-wheeled micro-car (**1 wheel in front, 2 in back**) through a turn or Split-μ stop without tipping over its front-corner roll axis! | Triangular support polygon sharply narrows the forward-corner rollover margin under combined braking + steering; rewards braking straight before turning and stiff sway bar. | Stylized low-poly 3-wheeler shell with visible single front wheel, dramatic nose-corner tilt animation, and sparks/scrape warning near tip-over. |
| `looseCrateFlatbed` | **Unstrapped Flatbed Crate** *(CL-028)* | Specialty Vehicle / Precision | A heavy unstrapped steel crate sits on an open flatbed; stop within target without exceeding the crate's static friction (`a ≤ μ_crate · g`) or bouncing it loose. | Contrasts static vs. kinetic cargo friction (`μ_s > μ_k`) and bump-induced vertical unloading; rewards smooth Hold/Release modulation, Rubber brakes, and Comfort/Balanced suspension. | Open-bed flatbed truck carrying a heavy 3D crate that shudders near slip threshold, slides forward with metallic screech, and smashes the cab on hard spikes. |
| `rearSteerForklift` | **Rear-Wheel-Steering Forklift** *(CL-028)* | Specialty Vehicle / Handling | Tackle a Cone Slalom or Moose Test in a heavy forklift whose **rear wheels steer**, swinging the tail wide at speed. | Reversed steering kinematics and aft-biased yaw inertia produce oversteer-prone tail swing; teaches early gentle inputs and ESC yaw stabilization. | Low-poly yellow test forklift with front mast/forks, visibly pivoting rear wheels, tail-swing cone knockdowns, and frantic Capybara steering animations. |
| `hydroplaneTrap` | **Standing-Water Hydroplane Trap** *(CL-029)* | Surface / Hazard | Enter a deep rainwater trough at high speed where tires **aquaplane** (`μ → 0` above critical speed); release Brake while floating, then re-apply on dry exit! | Speed-dependent hydroplaning cutoff + tire water-evacuation factor (**All-season / Winter** evacuate water far better than **Sport** slicks); holding brake mid-puddle locks wheels and snaps violently at exit. | Shimmering standing-water trough across the tarmac, giant rooster-tail water spray sheets, wheel-float HUD indicator, and sudden grab jolt on exit. |
| `downhillGrade` | **Runaway Downhill Grade** *(CL-029)* | Surface / Hazard | Descend a steep continuous **`-12%` mountain pass** where gravity fights the brakes and sustained braking overheats the rotors into **Brake Fade**! | Continuous downhill gravity acceleration ($g \sin\theta$) + cumulative rotor thermal energy; rewards **Ceramic brakes**, cadence cooling pulses, or steering into a side **Sand Runaway Ramp**. | Sloped mountain highway with chevron grade signs, glowing orange overheated brake discs + wisps of smoke, rotor temperature bar, and side sand escape lane. |
| `windTunnelFans` | **Giant Wind-Tunnel Fans** *(CL-029)* | Environment / Hazard | Brake down a corridor lined with giant alternating left/right industrial turbines blasting lateral crosswind gusts across the track. | Alternating lateral aerodynamic force impulses while tires are near longitudinal friction-circle saturation; requires live left/right counter-steering while holding Brake. | Spinning 3D industrial wind-tunnel fans on staggered towers, glowing directional wind streaks, HUD gust arrow, and lateral lane cones. |
| `transverseIceStrip` | **Transverse Ice Strip** *(CL-029)* | Combination / Stability | Cross a narrow glossy ice band mid-corner: front axle loses grip first (understeer washout), then 0.2 s later fronts grab dry tarmac while the rear crosses the ice (snap-oversteer!). | Sequential front-to-rear axle friction mismatch exposes the difference between front-axle understeer and sudden rear-axle oversteer; showcases ESC and Winter tires. | Narrow gleaming blue ice ribbon cutting across a sweeping dry turn, sequential front-then-rear frost spray bursts, and live axle-grip HUD bars. |
| `parachuteDrag` | **Parachute Drag Brake** *(CL-030)* | Specialty / Aero | High-speed **`180 km/h`** run on wet/icy tarmac where tire friction alone cannot stop in time — deploy a **drag parachute** at peak speed and modulate wheel brakes as speed drops! | Demonstrates quadratic aerodynamic drag ($F_{\text{aero}} \propto v^2$, huge at high speed, tiny near standstill) vs. speed-independent tire friction. | Rear-mounted chute pack + contextual **`Deploy Chute`** HUD button, billowing 3D fabric drag parachute + tether lines snapping taut with loud pop SFX, and rapid high-speed decel curve. |
| `coldRaceSlicks` | **Cold Race Slicks** *(CL-030)* | Garage / Thermal | Race slick tires start freezing cold (slippery as wet asphalt!) and unlock massive grip once warmed into their operating temperature window. | Tire thermal grip curve (`μ(T)`) where early warm-up burnout or light drag-braking raises tire temp into the peak-grip band before the main stop zone. | Frosty matte-blue tire tint shifting to warm dark rubber with subtle heat shimmer, live tire-temperature gauge (`Cold → Optimal`), and dramatic grip jump on telemetry. |
| `stuckThrottle` | **Stuck-Throttle Brake Override** *(CL-030)* | Emergency / Systems | Accelerator jams wide open (`100%`) mid-ramp! Overpower full engine torque with the brakes to wrestle the vehicle to a stop before the barrier. | Net braking torque $T_{\text{net}} = T_{\text{brake}} - T_{\text{engine}}$ plus elevated rotor heat; Rubber brakes struggle while Ceramic brakes + ABS deliver the needed torque margin. | Roaring stuck-engine audio loop, flashing `⚠ THROTTLE STUCK` lamp, exhaust backfire pops, glowing rotors, and panic Capybara reaction. |

### Vehicles, Upgrades & Articulated Systems Backlog (Status: `concept` — `CL-021`–`CL-024`)

| Proposed ID | Vehicle / System | Unlock / Garage Slot | Core Physics Traits | Gameplay & Tuning Role |
| :--- | :--- | :--- | :--- | :--- |
| `trailerHitch` | **Towed Trailer + TSC** (`CL-021`) | Garage Attachment / Controller Tab | Extra towed mass, hitch yaw DOF, trailer axle brake gain, **Trailer Stability Control (TSC)** sway damping. | Adds jackknife braking and sway-damping stability courses; lets players tune trailer brake bias and TSC gain. |
| `rocketBooster` | **Mid-Air Rocket / Power Boost** (`CL-022`) | Course / Roof-Rear Module | Timed thrust impulse while airborne (`isAirborne`), pitch-trim coupling, higher touchdown kinetic energy. | Adds an active mid-flight input window (`Boost` → `Land` → `Hold Brake`) to Airborne courses. |
| `monsterUpgrade` | **Monster Truck Conversion** (`CL-023`) | Garage Wheel / Lift Upgrade | Oversized wheel radius & rotational inertia, lifted suspension travel, high CG, superior soft-soil/obstacle clearance. | Unlocks Monster Truck specialty runs and creates an authentic trade-off between obstacle clearance vs. braking inertia & corner roll. |
| `doubleDeckerBus` | **Double-Decker Bus** (`CL-024`) | Unlockable Vehicle | Very high CG (`h`), heavier mass, forward pitch-over (endo) instability under hard braking, low lateral rollover threshold. | Turns straight-line and turning stops into delicate pitch/roll balance challenges where slamming full brakes flips the bus. |
| `sloshingTanker` | **Sloshing Tanker Truck** (`CL-028`) | Unlockable Vehicle | Heavy chassis + internal liquid-slosh pendulum DOF shifting CG longitudinally and laterally after inputs. | Rewards smooth Hold/Release braking and stiff suspension to suppress delayed liquid surges. |
| `tippyTrike` | **Tippy 3-Wheeler** (`CL-028`) | Unlockable Vehicle | Single front wheel + twin rear wheels (triangular support polygon), ultra-light mass, narrow nose-corner rollover margin. | Teaches straight-line braking before turn-in and sway-bar stabilization. |
| `rearSteerForklift` | **Rear-Wheel-Steering Forklift** (`CL-028`) | Unlockable Vehicle | Rear-axle steering kinematics, heavy aft counterweight, wide tail swing at speed. | Flips steering intuition on Moose Test / Slalom courses and highlights ESC yaw damping. |
| `dragParachute` | **Drag Parachute Pack** (`CL-030`) | Course / Rear Module | Contextual `Deploy Chute` button adding quadratic aerodynamic drag ($F \propto v^2$) that dominates at high speed and fades at low speed. | Pairs aerodynamic braking with wheel-brake modulation on ultra-high-speed slippery runs. |

### System Failure & Emergency Backlog (Status: `concept` — `CL-019` / `CL-020`)

*Inspired by RORTOS's **Extreme Landings** crisis-to-stop design (fictional game simulation built on public vehicle-dynamics principles).*

#### Applicable Game Modes
1. **System Failures Campaign Chapter (`CL-019`, *Missions*-style):** Handcrafted courses isolating one mechanical, electronic, or environmental failure per level so players learn the physics cause and recovery technique clearly.
2. **Fast Emergency Stop Mode (`CL-020`, *Fast Landing*-style — Phase 1 Starter):** Quick-play mode where the player picks a road (or Random) and **Fault Level 1–3** (1 to 3 simultaneous faults triggered mid-run), scored on stopping distance, lateral lane offset, and survival/roll envelope.
3. **Fault Challenges (*Challenges*-style):** Extends Advanced Challenges by pairing a failure with strict constraints (e.g., Front Blowout on Wet Asphalt, or Brake Pull with Egg Bucket G-limit). *(Open-world / Free-Flight navigation is explicitly excluded.)*

#### Cockpit Feedback & Contextual Recovery UX
- **HUD Dashboard Warning Strip:** Crisp warning lamps (`⚠ FL TIRE`, `⚠ BRAKE PULL`, `⚠ ABS`, `⚠ TEMP`, `⚠ HYD`, `⚠ ESC`) + short cockpit chime at the exact fault-trigger instant.
- **Live Capybara Driver Reaction:** Fault onset immediately triggers panicked expression + cockpit jolt in the 2D driver rig.
- **Contextual 1-Tap Backup Controls:** Shown only on faults that need them to keep the HUD uncluttered (`Counter-Steer` for asymmetric pull/blowout, `Handbrake` for hydraulic loss, `ABS Override` for false wheel-speed sensor glitch).

#### Planned Failure Cases

| Proposed ID | Failure Case | Subsystem | Priority | Physics & Disturbance | Player Recovery / Garage Lesson | Visuals & Audio |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `faultFrontBlowout` | **Front Tire Blowout** | Tire & Wheel | **Phase 1 Starter** | Sudden drop in one front tire's effective radius, high rolling drag, and corner grip loss → strong yaw pull + chassis corner dip. | Smooth counter-steer without over-correcting; controlled braking. | Loud pop SFX, flattened 3D tire, corner tilt, rubber/spark burst, `⚠ FL TIRE`. |
| `faultBrakePull` | **Brake Pull (Asymmetric Caliper)** | Brake System | **Phase 1 Starter** | Unequal left/right front brake torque; straight while coasting, yanks sideways proportional to brake pedal pressure. | Hold counter-steer while braking (reuses Split-μ mechanic) or modulate pedal to re-center. | Tire smoke bias on grabbing wheel, lateral skid mark, `⚠ BRAKE PULL`. |
| `faultBrakeFade` | **Brake Fade (Overheated Rotors)** | Brake System | **Phase 1 Starter** | Brake torque decays progressively as simulated rotor temperature climbs mid-stop. | Zero-delay braking at 0 m line; **Ceramic brakes** in Garage resist fade far longer than Rubber/Composite. | Glowing orange 3D brake discs, brake smoke wisps, `⚠ BRAKE TEMP`. |
| `faultRearBlowout` | **Rear Tire Blowout** | Tire & Wheel | Backlog | Mild initial tug, then severe oversteer/fishtail as weight transfers forward under braking or cornering. | Rapid counter-steer catch + lighter brake input; ESC helps stabilize. | Rear corner drop, shredded tire, tail-out smoke, `⚠ RL TIRE`. |
| `faultLooseWheel` | **Loose / Wobbly Wheel** | Tire & Wheel | Backlog | Speed-dependent lateral/vertical shimmy degrading tire contact patch under braking load. | Earlier braking and smooth inputs to keep load oscillation bounded. | Visible wheel wobble on 3D axle, rhythmic thump SFX, steering rig shake. |
| `faultHydLoss` | **Primary Hydraulic Loss (Handbrake Only)** | Brake System | Backlog | Foot brake drops to ~25% torque; player deploys rear-only **Emergency Handbrake** (no ABS). | Pulse/modulate handbrake so rear tires don't lock and spin the SUV. | `⚠ HYD LOSS` lamp + contextual `Handbrake` HUD button + ratcheting SFX. |
| `faultSingleAxleBrake` | **Single-Axle Circuit Failure** | Brake System | Backlog | Front-only (reduced total force + heavy nose dive) or Rear-only (immediate rear lockup/oversteer risk). | Adjust brake bias/modulation and suspension stiffness to stay within target. | `⚠ BRAKE CIRCUIT` lamp + axle brake-pressure telemetry divergence. |
| `faultAbsDropout` | **Mid-Run ABS Failure** | Assists & Sensors | Backlog | ABS switches off mid-descent; holding 100% brake locks tires and extends stopping distance. | Cadence / threshold braking (tap-release-tap). | `⚠ ABS FAULT` chime + locked-wheel squeal and skid marks. |
| `faultSpeedSensor` | **False Wheel-Speed Sensor ("Ice-Mode")** | Assists & Sensors | Backlog | Glitched sensor reads `0 km/h`, tricking ABS into dumping pressure on dry pavement. | Hit 1-tap **`ABS OVERRIDE`** HUD switch mid-run and threshold-brake manually. | `⚠ SENSOR FAULT` + flashing `ABS OVERRIDE` toggle switch. |
| `faultEscDropout` | **Mid-Corner ESC Dropout** | Assists & Sensors | Backlog | ESC disables right at turn-in on a Brake-in-Turn or Lane Change. | Manual counter-steer catch + smoother brake-to-steer balance. | `⚠ ESC OFF` alert chime + amber yaw slip icon. |
| `faultHudBlackout` | **Instrument Cluster Blackout** | Assists & Sensors | Backlog | Speedometer and distance HUD flicker dark mid-run. | Judge the 0 m amber line and stopping zone purely visually. | Flickering blank HUD tiles + `CLUSTER FAULT` subtle beep. |
| `faultBlownDamper` | **Blown Shock / Damper** | Suspension | Backlog | One corner loses damping; bounces heavily over Bumpy/Wavy road, unloading the tire. | Earlier braking and smoother inputs; Sport/Balanced setup contrast. | Exaggerated single-corner bounce on 3D suspension + metallic clunk. |
| `faultBrokenSwayBar` | **Broken Sway Bar Link** | Suspension | Backlog | Roll stiffness collapses mid-Fishhook or Turn, pushing body roll toward the `9.2°` rollover limit. | Gentle steering and progressive braking before turning. | Dramatic chassis lean + warning roll-angle indicator. |
| `faultPowerSteering` | **Power Steering Loss** | Steering | Backlog | Slower, heavier steering rate during Moose Test / Lane Change. | Anticipate lane changes earlier; avoid rapid flicks. | Heavy steering feel + `⚠ STEERING` lamp. |
| `faultCrosswindGust` | **Sudden Crosswind Gust** | Environment | Backlog | Microburst-style lateral force gust mid-stop while tires are near peak braking grip. | Counter-steer against wind arrow while staying inside lane cones. | Animated wind streaks, swaying trees, HUD gust-direction arrow. |
| `faultHiddenSlip` | **Surprise Oil / Black-Ice Strip** | Environment | Backlog | Hidden low-μ strip in the braking zone (extends `splitDryIcePatches`). | ABS/ESC tuning + counter-steer recovery on exit. | Subtle glossy sheen across asphalt + sudden slip spike. |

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
