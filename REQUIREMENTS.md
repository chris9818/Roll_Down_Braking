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
