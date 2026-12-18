# Product requirements — Rollamatic
Status: proposed baseline; decisions subject to playtesting.

## Vision
A vehicle engineering game where players build hardware, tune control software, run tests and improve measurable performance. Unlike ordinary tuning games, feedback from closed-loop control is the central mechanic. Audience: simulation enthusiasts, automotive fans and engineering students. Entertainment first; educational edition optional.

## MVP: ABS Lab
One fictional vehicle, straight-line braking, fixed hardware, dry/wet/snow/ice scenarios. A single equivalent wheel represents longitudinal dynamics. No steering, directional stability, actual vehicle calibration, multiplayer, monetization or 3D asset pipeline in MVP.

| ID | Priority | Requirement | Acceptance criterion |
|---|---|---|---|
| CL-001 | Must | Select road condition | Four distinct friction curves selectable |
| CL-002 | Must | Adjust target slip and pressure response | Inputs change controller behavior in repeatable tests |
| CL-003 | Must | Toggle ABS | Same road and initial speed can be tested with ABS on/off |
| CL-004 | Must | Simulate longitudinal motion and wheel rotation | Integrate force/torque equations; no negative speed |
| CL-005 | Must | Show telemetry | Vehicle speed, wheel speed, slip, normalized brake pressure vs time |
| CL-006 | Must | Report stopping distance and elapsed time | Report incomplete stop explicitly at timeout |
| CL-007 | Must | Run mission on wet road | Achieve <=45 m from 80 km/h in fictional model |
| CL-008 | Must | Reset and repeat test | Same inputs yield same result |
| CL-009 | Should | Compare against previous run | Show distance delta for same scenario |
| CL-010 | Should | Guided learning | Explain slip, grip and controller tradeoffs without requiring engineering background |
| CL-011 | Should | Persist calibration presets | Save and reload named configurations locally |
| CL-012 | Later | Calibration map editor | Edit curves and lookup tables with interpolation |
| CL-013 | Later | Hardware design | Configure mass, tires, brakes, powertrain and suspension |
| CL-014 | Later | TCS, ESC, regen, ACC | Separate controllers and appropriate physics extensions |
| CL-015 | Later | 3D proving ground | Visual test playback and driving |
| CL-016 | Later | Career and budget | Customer targets, test costs, unlocks and competing objectives |
| CL-017 | Later | Turn a vehicle photo into a playable car | Players can capture or upload a guided 45° photo, prepare a cutout, and use the resulting car in the garage, suspension bounce test, and braking replay. |
| CL-018 | Alpha | Complete the straight-line braking campaign | Stage the straight-line and steering courses in campaign order after successful runs. Pass Wet and Snow to unlock their qualifier. Use one locked setup for both qualifier legs and persist valid best distances and completion locally. |
| CL-019 | Later | Vehicle system failure scenarios (Campaign chapter) | Playable scripted failure courses (e.g., front/rear tire blowout, brake pull, brake fade, hydraulic loss with emergency handbrake, mid-run ABS/ESC dropout, blown damper, broken sway bar, crosswind gust) with deterministic triggers, HUD warning lamps, Capybara panic feedback, and physics-grounded recovery. |
| CL-020 | Later | Fast Emergency Stop mode (Fault Levels 1–3) | Quick-play emergency mode inspired by *Extreme Landings* Fast Landing: player selects a road (or random) and fault severity (Levels 1–3) injecting 1–3 simultaneous faults mid-run, scored on stopping distance, lateral lane offset, and survival/roll envelope. |
| CL-021 | Later | Trailer towing, trailer braking & Trailer Stability Control (TSC) | Articulated vehicle + towed trailer with hitch-angle dynamics, configurable trailer brake gain/bias, and Trailer Stability Control (TSC) to prevent jackknifing under heavy braking and damp trailer sway during lane changes or crosswinds. |
| CL-022 | Later | Airborne Rocket / Power Boost jump & landing stop | Extended airborne course with a contextual mid-air **Power Boost / Rocket** trigger; player fires the boost while flying to clear the gap or adjust flight trajectory, then lands cleanly and brakes before the barrier. |
| CL-023 | Later | Monster Truck upgrade (oversized wheels & specialty courses) | Garage monster-truck conversion (oversized high-inertia wheels, lifted high-clearance suspension) with monster-truck-specific terrain/obstacle courses and realistic trade-offs (high rotational inertia, increased brake demand, higher CG roll/pitch sensitivity). |
| CL-024 | Later | Double-Decker Bus (high-CG forward flip-over braking) | Unlockable tall, heavy **Double-Decker Bus** whose high center of gravity causes a forward pitch-over / endo flip if the player slams the brakes too aggressively; rewards smooth hold-and-release threshold braking, softer brake torque, and stiff front suspension. |
| CL-025 | Later | Reverse J-Turn maneuver (Steer + Handbrake 180° spin) | Vehicle rolls down the launch ramp in **reverse**; player uses contextual **Steer** and **Handbrake** buttons to whip the vehicle through a controlled 180° spin, facing forward inside the corridor without spinning out or rolling over. |
| CL-026 | Later | Two-Wheel Ski Balance (one-side ramp & L/R balance steering) | Vehicle drives one side of its wheels over a single-track wedge ramp to tip onto the opposite two wheels (e.g., right-side wheels); player uses **Steer Left / Steer Right** buttons to balance the inverted-pendulum roll angle and stay straight through the finish line. |
| CL-027 | Later | Precision & stunt braking maneuvers (Seesaw, Cliff-Edge Box, Parallel-Park Slide, Drawbridge Jump) | Four ramp-to-finish stunt courses showcasing the Hold/Release Brake pedal and Handbrake: balancing on a pivoting seesaw fulcrum, stopping inside a tight cliff/ferry landing box, handbrake-sliding 90° into a parallel slot, and pacing approach speed for a timed drawbridge jump. |
| CL-028 | Later | Shifting-cargo & specialty vehicles (Tanker, 3-Wheeler, Loose-Crate Flatbed, Rear-Steer Forklift) | Four specialty vehicle/cargo physics models: internal liquid surge in a half-full tanker, triangular support-polygon tip-over on a single-front-wheel 3-wheeler, static/kinetic cargo slide on an open flatbed, and rear-axle steering yaw dynamics on a forklift. |
| CL-029 | Later | Advanced surface & environmental hazards (Hydroplane Trap, Downhill Grade, Wind-Tunnel Fans, Transverse Ice Strip) | Four physics hazards: speed-dependent aquaplaning trough (release brake while floating), continuous downhill grade with brake fade and sand escape ramp, alternating giant crosswind turbine gusts, and a mid-corner transverse ice band causing sequential front-then-rear axle grip loss. |
| CL-030 | Later | Aero, thermal tire & override mechanics (Parachute Drag, Cold Race Slicks, Stuck Throttle) | Three systems challenges: high-speed drag parachute deployment (`v²` aero drag + wheel brakes), tire-temperature warm-up grip window for cold racing slicks, and braking against a jammed wide-open throttle (`T_brake - T_engine`). |

### CL-017 photo workflow

1. Show a dashed vehicle outline, a ground line, and two near-side wheel-center targets in the camera preview. Match the angle and orientation of the game's fixed 45° view. Offer an upload option for an existing photo.
2. Let players crop and trace the car to remove the background, then confirm or adjust the front and rear wheel centers. Show a preview so they can correct the fit before using the car.
3. Use the cutout as a 2D sprite. Align it using the wheel markers, attach the body to the existing pitch and bounce animation, and animate the wheels at their marked centers. Use the existing fictional vehicle physics for the simulation.
4. Prototype the workflow with one guided photo and manual tools. Consider automatic background removal and wheel detection later if manual setup proves cumbersome.

## Planned challenge sequence

- Straight-line ABS. Dry asphalt, rain on wet asphalt, packed snow, ice, a single dry-to-wet transition, and alternating dry and wet patches are playable.
- Vertical and deformable surfaces. Bumpy asphalt, wavy road (soft-suspension waves), loose sand with plowing drag, and an airtime jump round (launch off the kicker ramp and brake only after front-wheel touchdown) are playable.
- Braking while turning. The driver follows an automatic line on the left and right turns. Player brake timing and the fitted brake, tire, and ABS settings affect stability on that line.
- Stability control. Single and double lane changes, the interactive 4-moose Moose Test, NHTSA Fishhook rollover test, and Split-μ braking score course clearance, counter-steering, and body roll. Suspension, sway bar, tires, and the simplified ESC assist affect the result.
- Level backlog (`concept`, see `GAME_DESIGN_SPEC.md` §6):
  - **Dry Road → Loose Sand (`dryToSand`):** Braking transition from dry asphalt directly into a loose sand run-off zone (combining high-μ pavement with sand plowing drag).
  - **Split-μ: Dry & Spaced Ice Patches (`splitDryIcePatches`):** Continuous dry asphalt on one side and spaced glacial ice patches on the other, creating pulsing asymmetric yaw pulls.
  - **Egg Bucket Braking (`eggBucketStop`):** Roof-mounted bucket of chicken eggs; stop before the target line gently enough (limiting deceleration, jerk, and nose-dive pitch) so the eggs don't fly off the roof.
  - **System Failures & Emergency Scenarios (`CL-019`, *Extreme Landings*-inspired):**
    - *Tire & Wheel:* **Front Tire Blowout** (`faultFrontBlowout`, Phase 1 starter), **Rear Tire Blowout** (`faultRearBlowout`), **Loose / Wobbly Wheel** (`faultLooseWheel`).
    - *Brake System:* **Brake Pull / Asymmetric Caliper** (`faultBrakePull`, Phase 1 starter), **Brake Fade / Overheated Rotors** (`faultBrakeFade`, Phase 1 starter), **Primary Hydraulic Loss → Emergency Handbrake Only** (`faultHydLoss`), **Dual-Circuit Single-Axle Failure** (`faultSingleAxleBrake`).
    - *Electronic Assists & Sensors:* **Mid-Run ABS Failure** (`faultAbsDropout`), **False Wheel-Speed Sensor / "Ice-Mode" Glitch with 1-tap `ABS OVERRIDE`** (`faultSpeedSensor`), **Mid-Corner ESC Dropout** (`faultEscDropout`), **Instrument Cluster Blackout** (`faultHudBlackout`).
    - *Suspension & Steering:* **Blown Damper / Shock** (`faultBlownDamper`), **Broken Sway Bar Link** (`faultBrokenSwayBar`), **Power Steering Loss** (`faultPowerSteering`).
    - *Environmental Hazards:* **Sudden Crosswind Gust** (`faultCrosswindGust`), **Surprise Oil / Black-Ice Strip** (`faultHiddenSlip`).
  - **Fast Emergency Stop Mode (`CL-020`, Phase 1 starter):** *Extreme Landings* Fast Landing–style quick-play mode with selectable **Fault Levels 1–3** (1 to 3 stacked faults triggered mid-run), a compact HUD **Dashboard Warning Strip** (`FL TIRE`, `BRAKE PULL`, `ABS`, `TEMP`, `HYD`), live Capybara panic reactions, and contextual 1-tap backup controls (`Handbrake`, `ABS Override`, `Counter-Steer`). Free-flight / open-world navigation is explicitly out of scope for Rollamatic's ramp-to-stop MVP.
  - **Trailer Braking & Trailer Stabilizer Control (`CL-021`):** Articulated tow vehicle + single/tandem-axle trailer (`trailerBraking`, `trailerSway`). Adds hitch articulation angle, trailer brake gain/controller tuning, jackknife failure if the tow vehicle brakes hard with unbraked trailer push, and **Trailer Stability Control (TSC)** to damp fishtail/sway oscillations.
  - **Airborne Rocket / Power Boost Jump (`CL-022`, `airtimeBoost`):** Launch off a jump ramp into flight, press the contextual **Power Boost / Rocket** button while airborne (e.g., to clear a wider gap or hold level flight), then stick the landing and stop before the target barrier despite the higher landing speed.
  - **Monster Truck Upgrade & Specialty Courses (`CL-023`, `monsterCrush`):** Oversized monster-truck wheel & lift conversion in the Garage with dedicated monster-truck challenges (deep mud/sand/rubble crush tracks, oversized waves). Models oversized tire radius, high wheel rotational inertia (slower spin-up/higher brake torque demand), and tall CG roll/pitch trade-offs.
  - **Double-Decker Bus (`CL-024`, `doubleDeckerStop`):** Tall, high-CG unlockable **Double-Decker Bus** that **flips forward onto its nose (endo)** if you brake too hard or run soft front suspension! Pairs directly with the Hold/Release Brake pedal to teach progressive deceleration, nose-dive management, and brake torque sizing.
  - **Reverse J-Turn Maneuver (`CL-025`, `reverseJTurn`):** Vehicle launches down the ramp **in reverse**; player coordinates a **Steer** button and a **Handbrake** button to initiate and modulate a controlled 180° spin-around (whipping the nose forward inside the lane corridor without over-rotating, leaving the lane, or tipping over).
  - **Two-Wheel Ski Balance (`CL-026`, `twoWheelSki`):** Vehicle runs one wheel track over a single-side wedge ramp to tip onto the opposite two wheels (e.g., right-side wheels only); player balances the vehicle in a straight line to the finish using **Steer Left** and **Steer Right** controls (inverted-pendulum balance without dropping back onto four wheels or flipping onto the roof).
  - **Precision & Stunt Maneuvers (`CL-027`):**
    - **Seesaw Balance Bridge (`seesawBridge`):** Stop right on the center fulcrum of a giant suspended teeter-totter using Hold/Release Brake so the plank balances level instead of tipping off either end.
    - **Stop on the Ferry / Cliff-Edge Box (`cliffEdgeBox`):** Land inside a tight 5 m target box at the edge of a dock/cliff—too short misses the zone, too long rolls off into the water.
    - **Handbrake Parallel-Park Slide (`handbrakePark`):** Use **Steer + Handbrake** at speed to whip 90° sideways into a tight gap between shipping containers without clipping either wall.
    - **Drawbridge Timing Jump (`drawbridgeJump`):** Modulate approach speed with Hold/Release Brake before the ramp lip to match a cycling drawbridge, clear the gap, and stop on the far deck.
  - **Shifting-Cargo & Specialty Vehicles (`CL-028`):**
    - **Sloshing Tanker Truck (`sloshingTanker`):** Half-full glass tanker whose liquid wave surges forward under hard braking (pushing the truck after you expect to stop) and sloshes sideways in turns to amplify rollover.
    - **Tippy 3-Wheeler (`tippyTrike`):** Single front wheel, two rear wheels; stable straight ahead but tips onto its front-corner axis in turns or Split-μ unless straightened first.
    - **Unstrapped Heavy Crate on Flatbed (`looseCrateFlatbed`):** Decelerate smoothly within static friction limits (`a ≤ μ_crate · g`) and damp bumps so the loose steel crate doesn't slide forward into the cab.
    - **Rear-Wheel-Steering Forklift (`rearSteerForklift`):** Navigate a Moose Test / Cone Slalom with rear-axle steering where the tail swings wide and high-speed stability is inverted.
  - **Surface & Environmental Hazards (`CL-029`):**
    - **Standing-Water Hydroplane Trap (`hydroplaneTrap`):** Deep water trough where tires aquaplane above critical speed; release Brake while floating to avoid locked-wheel snap on dry exit (highlights deep-tread All-season/Winter tires).
    - **Runaway Downhill Grade (`downhillGrade`):** Steep continuous `-12%` mountain slope fighting the brakes with rotor fade; rewards Ceramic brakes, cadence cooling pulses, or bailing into a side Sand Runaway Ramp.
    - **Giant Wind-Tunnel Fans (`windTunnelFans`):** Alternating left/right industrial turbines blasting lateral gusts while tires are near peak braking grip; counter-steer left/right while braking.
    - **Transverse Ice Strip (`transverseIceStrip`):** Narrow mid-corner ice band where the front axle loses grip first (understeer washout) and the rear crosses 0.2 s later while fronts grip dry tarmac (snap-oversteer).
  - **Aero, Thermal Tire & Override Mechanics (`CL-030`):**
    - **Parachute Drag Brake (`parachuteDrag`):** High-speed `180 km/h` wet/icy run with a contextual **Deploy Chute** button (`v²` aerodynamic drag at high speed paired with wheel braking as aero drag fades).
    - **Cold Race Slicks (`coldRaceSlicks`):** Racing slicks start freezing cold (low initial grip) and gain peak friction only after a warm-up burnout or early drag braking.
    - **Stuck-Throttle Brake Override (`stuckThrottle`):** Accelerator jams at 100% mid-ramp; player must overpower full engine torque with brake headroom (`T_brake - T_engine`) while managing rotor temperature.

## Architecture
Separate environment, vehicle plant, controller, calibration, simulation runner, telemetry and game UI. Python reference prototype first; Godot UI/production port after playtest. Fixed integration step, deterministic runs, independent controller update logic in later versions. Units SI internally. Use synthetic data and original algorithms only.

## Validation
Check no-brake/ABS-off behavior, repeatability, finite telemetry, speed and pressure bounds, surface trends, step-size sensitivity. Verify that a good calibration can beat a poor one and that no single preset dominates all challenges. Review physics limitations before adding complexity. Never claim real-world safety or training validity.

## Success gate
Five independent playtesters, including non-engineers; at least three voluntarily repeat a challenge and can explain why a setting affected the outcome. This is a proposed qualitative gate, not market evidence. Track test completion, retries, feedback, and interest in further missions.

## Roadmap

The December 5 starter review matched CL-001 through CL-016, including their priorities and acceptance criteria, against the [starter baseline](../closed-loop-starter/closed-loop/REQUIREMENTS.md). Rollamatic also tracks CL-017 and CL-018.

1. **Current browser alpha.** The Python reference and browser ABS Lab are available. The browser includes comparisons, named presets, configurable parts, editable grip curves, simplified ESC, and the Campaign, Garage, and Proving Ground screens.
2. **Next playtest.** Use the success gate above to assess repeat play and CL-010. Ask players to compare two runs on the same road and explain how changing target slip affected the stop. Record where they needed help.
3. **After playtest.** Use the findings to prioritize tutorial improvements, the CL-017 photo prototype, and further vehicle or controller work. A Godot vertical slice requires explicit approval.
4. **Later scope.** Four-wheel dynamics, powertrain configuration, additional controllers, and the career economy remain candidates under CL-013 through CL-016.

## Mechanical-minimalist redesign (handoff v2)

The [v2 art direction](../Rollamatic_Codex_Handoff_v2/ART_DIRECTION.md) supersedes v1 for presentation. [Reference 02](../Rollamatic_Codex_Handoff_v2/references/02-target-proving-ground.png) guides the overview and HUD. Images 04 and 05 are historical desktop and mobile captures. Campaign, Garage and results inherit the same design system. Create original Rollamatic branding and mechanical parts; omit the reference's M-like badge and stripe arrangement.

In `demo.html`, centralize color roles across controls and rendering: graphite/slate surfaces, off-white labels and panels, muted blue selection, light blue focus, restrained red Start/Brake and target, amber timing line and caution, green success. Use matte, subtly chamfered controls and label active states. Check 4.5:1 contrast for normal text and 3:1 for large text and meaningful controls. Keep secondary utilities compact on narrow screens.

First visual review: one Dry Asphalt course and one procedural compact SUV, under neutral daylight. Use off-white bodywork, blue accents, graphite chassis, silver joints and simple black tires. Keep the ramp and stop zone readable against sparse scenery. Share desktop/mobile captures and isolated vehicle views before expanding. Geometry budgets (2–5k triangles per vehicle, 15–40k visible per scene) guide a mesh implementation; record actual counts and device frame times where applicable.

| Milestone | Acceptance evidence |
|---|---|
| 00 · Freeze baseline | Record reproducible inputs, timing-line speed, stopping distance, outcome and progression for each available course where applicable. Capture current desktop/mobile views and document the existing timed launch animation separately from the braking integration. |
| 01 · Rendering adapter | Review retention of the current Canvas 2D renderer versus migration. Render one vehicle and ramp from existing state, with a fallback. Verify deterministic results and resize behavior. |
| 02 · Proving Ground | Frame platform, supported curved ramp, timing line, target and stopping zone together. Derive ticks and target positions from course coordinates. Reference 02's illustrated 72 m sign is misaligned. Keep scenery decorative. |
| 03 · Modular vehicle | Use procedural parts first. Show named wheel and body pivots, correct tire contact and rotation, and side and three-quarter previews. Review the silhouette before replacing artwork. |
| 04 · HUD | Keep objectives, speed, distance and Brake readable at 1280×800, 390×844, 844×390 and the supplied mobile proportions. Verify focus, touch targets, safe areas and overlap. |
| 05 · Run feedback | Check early/late braking, retry, mute, reduced motion, results and replay against the baseline. A new near-miss scoring threshold requires a separate decision. |
| 06 · Campaign and Garage | Refine the existing three screens. Verify fitted parts agree across Garage and track, and existing saves, course order and qualifier unlocks still work. |
| 07 · Assets and performance | Inventory asset sources, licenses, pivots and replacement steps. Record build size, device and measured frame times. Treat 60 fps desktop and 30 fps mobile as targets. |
| 08 · Release QA | Deliver a course and input test matrix, desktop/mobile before-and-after images, accessibility and fallback checks, known gaps and rollback instructions. |

Review the existing deterministic checks in `tests/browser.js` and `tests/test_physics.py` for milestone 00; capture missing baseline measurements before any renderer change. For 01–05, isolate the visual changes in `demo.html`, check the amber timing origin and red target against simulation coordinates, and verify identical outcomes for scripted inputs. Obtain owner approval before implementation and again before expanding the Dry Asphalt slice to other screens and courses. Simulation state owns timing, collisions and scoring throughout. External assets, new dependencies, new mechanics and deployment require explicit approval.

## Open decisions
Trademark clearance for Rollamatic, renderer choice after the baseline audit, scope of vehicle artwork changes, pricing, simulation fidelity, target audience and distribution. Review employer IP/side-business policies; do not import proprietary calibration, source code or documents.
