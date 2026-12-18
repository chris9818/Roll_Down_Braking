// Rollamatic — Single Source of Truth Level Registry (Schema v1)
// Platform-agnostic declarative definitions for all 17 proving-ground courses.
// Adding or tuning a course here automatically updates Campaign cards, Lab dropdowns,
// target distances, medals, surface seams, and maneuver physics.
(function (root) {
    'use strict';

    const LANE_VEHICLE_WIDTH = 1.8;
    const ISO_LANE_GATES = [
        {start: 0, end: 15, width: 1.1 * LANE_VEHICLE_WIDTH + 0.25, spacing: 7.5},
        {start: 45, end: 70, width: 1.2 * LANE_VEHICLE_WIDTH + 0.25, spacing: 12.5},
        {start: 95, end: 125, width: 1.3 * LANE_VEHICLE_WIDTH + 0.25, spacing: 7.5}
    ];

    const LEVELS = [
        // ── Chapter 1: Surface Braking Fundamentals ──────────────────────────────
        {
            id: 'dry',
            name: 'Dry Asphalt',
            chapter: 'uniform',
            subtitle: '100–0 km/h · 72 m',
            kind: 'braking',
            entryKph: 100,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            targetMeters: 72,
            intendedFix: 'Baseline dry braking · ABS target ~15%',
            status: 'locked'
        },
        {
            id: 'wet',
            name: 'Wet Asphalt',
            chapter: 'uniform',
            subtitle: '100–0 km/h · 70 m',
            kind: 'braking',
            entryKph: 100,
            surface: 'wet',
            seams: [],
            elevation: {type: 'flat'},
            targetMeters: 70,
            labTargetMeters: 45,
            intendedFix: 'Fit All-season tires (or lower ABS target slip ~12%)',
            status: 'locked'
        },
        {
            id: 'snow',
            name: 'Packed Snow',
            chapter: 'uniform',
            subtitle: '100–0 km/h · 115 m',
            kind: 'braking',
            entryKph: 100,
            surface: 'snow',
            seams: [],
            elevation: {type: 'flat'},
            targetMeters: 115,
            labTargetMeters: 100,
            intendedFix: 'Fit Snow Chains (or Winter tires + lower ABS target slip ~10%)',
            status: 'locked'
        },
        {
            id: 'ice',
            name: 'Ice',
            chapter: 'uniform',
            subtitle: '100–0 km/h · 360 m',
            kind: 'braking',
            entryKph: 100,
            surface: 'ice',
            seams: [],
            elevation: {type: 'flat'},
            targetMeters: 360,
            intendedFix: 'Low ABS target (~7%) + gentle release + Winter tires',
            status: 'locked'
        },

        // ── Chapter 2: Transitions, Terrain & Airborne ───────────────────────────
        {
            id: 'mixed',
            name: 'Dry → Wet',
            chapter: 'combination',
            subtitle: '100–0 km/h · 78 m',
            labLabel: 'dry → wet',
            kind: 'braking',
            entryKph: 100,
            surface: 'dry',
            seams: [30],
            elevation: {type: 'flat'},
            targetMeters: 78,
            intendedFix: 'Balanced ABS release gain across the 30 m grip drop',
            status: 'locked'
        },
        {
            id: 'patches',
            name: 'Grip Patches',
            chapter: 'combination',
            subtitle: '100–0 km/h · 78 m',
            labLabel: 'grip patches',
            kind: 'braking',
            entryKph: 100,
            surface: 'dry',
            seams: [15, 30, 45, 60, 75],
            elevation: {type: 'flat'},
            targetMeters: 78,
            intendedFix: 'Responsive ABS apply/release gains across alternating μ',
            status: 'locked'
        },
        {
            id: 'bumpy',
            name: 'Bumpy Asphalt',
            chapter: 'terrain',
            subtitle: 'Stop ≤ 90 m · Vibration ≤ 1.0 g',
            labLabel: 'bumpy asphalt',
            kind: 'braking',
            entryKph: 100,
            surface: 'dry',
            seams: [],
            elevation: {type: 'bumps', start: 6, end: 90, amp: 0.16, spacing: 5},
            targetMeters: 90,
            intendedFix: 'Fit Comfort (soft) suspension and a non-Sport tire to keep vertical vibration ≤ 1.0 g',
            status: 'locked'
        },
        {
            id: 'airtime',
            name: 'Airborne Braking',
            chapter: 'terrain',
            subtitle: 'Stop ≤ 110 m · Vibration ≤ 1.8 g',
            labLabel: 'airborne braking',
            heading: 'Airborne Braking · Stop ≤ 110 m · Vibration ≤ 1.8 g',
            kind: 'braking',
            entryKph: 100,
            surface: 'dry',
            seams: [],
            elevation: {type: 'jumpKicker', rampMeters: 11, lipHeight: 2.65, touchdownSeconds: 1.296, landStart: 36, landEnd: 46, landHeight: 1.85},
            targetMeters: 110,
            intendedFix: 'Fit Comfort (soft) suspension and a non-Sport tire for ≤ 1.8 g landing shock; wait until touchdown on the 36 m landing ramp before holding Brake!',
            status: 'locked'
        },
        {
            id: 'sand',
            name: 'Loose Sand',
            chapter: 'terrain',
            subtitle: '100–0 km/h · 130 m',
            labLabel: 'loose sand',
            kind: 'braking',
            entryKph: 100,
            surface: 'sand',
            seams: [],
            elevation: {type: 'flat'},
            targetMeters: 130,
            intendedFix: 'Off-road tires + sand plowing drag',
            status: 'locked'
        },

        // ── Chapter 3: High-G Turning, ESC & Rollover Resistance ─────────────────
        {
            id: 'brakeLeft',
            name: 'Brake in a Left Turn',
            chapter: 'stability',
            subtitle: 'Dry · 68 km/h · Stop ≤ 50 m',
            kind: 'maneuver',
            entryKph: 68,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                braking: true, speed: 68, length: 68, brakeLine: 13, stopTarget: 50,
                limit: 2.8, rollLimit: 0.28, highG: true, peakLatG: 0.86,
                turnArc: {dir: -1, kappa: 0.052, physKappa: 0.0236, rampStart: 4, rampEnd: 13},
                changes: [[5, 42, -11.0]],
                hint: 'Steering ramps to constant left hold (~0.86 g). Hold Brake at the 13 m amber peak-G line while holding the curve!'
            },
            intendedFix: 'ABS + ESC enabled · brake at 13 m peak-G line (~0.91 g) inside bend',
            status: 'locked'
        },
        {
            id: 'brakeRight',
            name: 'Brake in a Right Turn',
            chapter: 'stability',
            subtitle: 'Dry · 68 km/h · Stop ≤ 50 m',
            kind: 'maneuver',
            entryKph: 68,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                braking: true, speed: 68, length: 68, brakeLine: 13, stopTarget: 50,
                limit: 2.8, rollLimit: 0.28, highG: true, peakLatG: 0.86,
                turnArc: {dir: 1, kappa: 0.052, physKappa: 0.0236, rampStart: 4, rampEnd: 13},
                changes: [[5, 42, 11.0]],
                hint: 'Steering ramps to constant right hold (~0.86 g). Hold Brake at the 13 m amber peak-G line while holding the curve!'
            },
            intendedFix: 'ABS + ESC enabled · brake at 13 m peak-G line (~0.91 g) inside bend',
            status: 'locked'
        },
        {
            id: 'brakeWet',
            name: 'Wet Brake in Turn',
            chapter: 'stability',
            subtitle: 'Wet · 64 km/h · Stop ≤ 62 m',
            kind: 'maneuver',
            entryKph: 64,
            surface: 'wet',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                braking: true, speed: 64, length: 84, brakeLine: 14, stopTarget: 62,
                limit: 2.8, rollLimit: 0.28, highG: true, peakLatG: 0.56,
                turnArc: {dir: -1, kappa: 0.038, physKappa: 0.0174, rampStart: 4, rampEnd: 14},
                changes: [[5, 44, -13.4]],
                hint: 'Steering ramps to constant wet left hold (~0.56 g). Hold Brake at the 14 m peak-G line; watch for understeer or oversteer!'
            },
            intendedFix: 'ABS (~12% slip) + ESC + Winter tires · brake at 14 m peak-G line (~0.63 g)',
            status: 'locked'
        },
        {
            id: 'brakeSnow',
            name: 'Snow Brake in Turn',
            chapter: 'stability',
            subtitle: 'Snow · 64 km/h · Stop ≤ 92 m',
            kind: 'maneuver',
            entryKph: 64,
            surface: 'snow',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                braking: true, speed: 64, length: 118, brakeLine: 16, stopTarget: 92,
                limit: 3.0, rollLimit: 0.28, highG: true, peakLatG: 0.26,
                turnArc: {dir: 1, kappa: 0.022, physKappa: 0.0094, rampStart: 4, rampEnd: 16},
                changes: [[5, 68, 10.8]],
                hint: 'Steering ramps to constant snow right hold (~0.26 g at 64 km/h). Summer tires understeer wide; Winter tires + ESC shine!'
            },
            intendedFix: 'ABS (~10% slip) + ESC + Winter/Off-road tires · brake at 16 m peak-G line (~0.30 g)',
            status: 'locked'
        },
        {
            id: 'brakeIce',
            name: 'Ice Brake in Turn',
            chapter: 'stability',
            subtitle: 'Ice · 52 km/h · Stop ≤ 124 m',
            kind: 'maneuver',
            entryKph: 52,
            surface: 'ice',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                braking: true, speed: 52, length: 152, brakeLine: 16, stopTarget: 124,
                limit: 3.2, rollLimit: 0.28, highG: true, peakLatG: 0.115,
                turnArc: {dir: -1, kappa: 0.015, physKappa: 0.0064, rampStart: 4, rampEnd: 16},
                changes: [[5, 92, -9.0]],
                hint: 'Steering ramps to constant ice left hold (~0.12 g at 52 km/h). Hold Brake at 16 m; Winter tires + low ABS target + ESC prevent washout!'
            },
            intendedFix: 'Winter tires + low ABS target (~7%) + ESC · brake at 16 m peak-G line (~0.14 g)',
            status: 'locked'
        },
        {
            id: 'singleLane',
            name: 'Single Lane Change',
            chapter: 'stability',
            subtitle: '72 km/h · ISO 3888-1',
            kind: 'maneuver',
            entryKph: 72,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                speed: 72, gates: ISO_LANE_GATES.slice(0, 2), length: 70, limit: 1.65, rollLimit: 0.24,
                changes: [[15, 45, 3.5]],
                hint: 'Driver changes lanes to the right.'
            },
            intendedFix: 'ESC enabled · Balanced or Sport chassis',
            status: 'locked'
        },
        {
            id: 'doubleLane',
            name: 'Double Lane Change',
            chapter: 'stability',
            subtitle: '76 km/h · ISO 3888-1',
            kind: 'maneuver',
            entryKph: 76,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                speed: 76, gates: ISO_LANE_GATES, length: 125, limit: 2.1, rollLimit: 0.25,
                changes: [[15, 45, 3.5], [70, 95, -3.5]],
                hint: 'Driver changes lanes and returns.'
            },
            intendedFix: 'ESC understeer/oversteer gains balanced',
            status: 'locked'
        },
        {
            id: 'moose',
            name: 'Moose Test',
            chapter: 'advanced',
            subtitle: '68 km/h · Dodge 4 moose',
            kind: 'maneuver',
            entryKph: 68,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                speed: 68, length: 195, limit: 4.2, rollLimit: 0.25, twoLane: true, laneOffset: 1.85,
                changes: [],
                hint: 'Tap Steer when a moose steps into your lane! Dodge 4 moose.'
            },
            intendedFix: 'Timely Steer Left/Right + ESC for sharp lane changes',
            status: 'locked'
        },
        {
            id: 'jTurn',
            name: 'Fishhook',
            chapter: 'advanced',
            subtitle: 'Roll ≤ 9.2° · Offset ≤ ±4.5 m',
            kind: 'maneuver',
            entryKph: 58,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                speed: 58, length: 68, limit: 4.5, rollLimit: 0.16, rollLever: 0.42,
                fishhook: true, highG: true, counterLine: 24,
                changes: [[5, 24, 5.5], [24, 64, -14.0]],
                hint: 'Car curves right automatically. Tap Counter-Steer at the line to follow the deep Fishhook!'
            },
            intendedFix: 'Medium or Hard sway bar + timely Counter-Steer at 24 m',
            status: 'locked'
        },
        {
            id: 'splitMu',
            name: 'Split-μ Braking',
            chapter: 'advanced',
            subtitle: 'Stop ≤ 78 m · Offset ≤ ±2.4 m',
            labLabel: 'split-μ (dry L / wet R)',
            kind: 'maneuver',
            entryKph: 90,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            maneuver: {
                braking: true, splitMu: true, speed: 90, length: 92, stopTarget: 78,
                limit: 2.4, rollLimit: 0.26, changes: [],
                hint: 'Left = Dry, Right = Wet! Hold Brake after 0 m and hold Counter-Steer Right to fight the left pull!'
            },
            intendedFix: 'Brake after 0 m + hold Counter-Steer Right by judgment + ESC',
            status: 'locked'
        },
        {
            id: 'wavy',
            name: 'Wavy Road',
            chapter: 'terrain',
            subtitle: '100–0 km/h · 84 m',
            labLabel: 'wavy road',
            kind: 'braking',
            entryKph: 100,
            surface: 'dry',
            seams: [],
            elevation: {type: 'waves', start: 6, end: 96, amp: 0.42, wavelength: 18},
            targetMeters: 84,
            intendedFix: 'Fit Comfort (soft) suspension in Garage',
            status: 'locked'
        },

        // ── Chapter 4: Constrained Engineering Challenges ────────────────────────
        {
            id: 'wetSummerChallenge',
            name: 'Wet Stop: Summer Only',
            chapter: 'advanced',
            subtitle: 'Summer locked · Stop ≤ 70 m',
            labLabel: 'wet (summer tires locked)',
            kind: 'braking',
            entryKph: 100,
            surface: 'wet',
            seams: [],
            elevation: {type: 'flat'},
            targetMeters: 70,
            constraints: {tire: 'summer', label: 'Summer tires locked'},
            intendedFix: 'Summer tires locked · tune ABS near 12% target slip with high apply/release gains + Ceramic brakes',
            status: 'locked'
        },
        {
            id: 'dryNoAbs',
            name: 'Threshold Stop: No ABS',
            chapter: 'advanced',
            subtitle: 'ABS locked OFF · Stop ≤ 52 m',
            labLabel: 'dry (ABS locked OFF)',
            kind: 'braking',
            entryKph: 100,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            targetMeters: 52,
            constraints: {abs: false, label: 'ABS locked OFF'},
            intendedFix: 'ABS locked OFF · pulse Hold Brake to threshold-brake, or fit Rubber brakes (or Sport tires + balanced bias)',
            status: 'locked'
        },
        {
            id: 'turnNoEsc',
            name: 'Raw Turn: No ESC',
            chapter: 'advanced',
            subtitle: 'ESC locked OFF · Stop ≤ 50 m',
            labLabel: 'dry left turn (ESC locked OFF)',
            kind: 'maneuver',
            entryKph: 68,
            surface: 'dry',
            seams: [],
            elevation: {type: 'flat'},
            constraints: {esc: false, label: 'ESC locked OFF'},
            maneuver: {
                braking: true, speed: 68, length: 68, brakeLine: 13, stopTarget: 50,
                limit: 2.8, rollLimit: 0.28, highG: true, peakLatG: 0.86,
                turnArc: {dir: -1, kappa: 0.052, physKappa: 0.0236, rampStart: 4, rampEnd: 13},
                changes: [[5, 42, -11.0]],
                hint: 'ESC locked OFF! Steering ramps to constant left hold (~0.86 g) — fit Sport tires, Sport susp, Hard sway bar & tuned ABS.'
            },
            intendedFix: 'ESC locked OFF · Sport tires + Sport suspension + Hard sway bar + ~12% ABS target',
            status: 'locked'
        }
    ];

    root.LEVEL_SCHEMA_VERSION = 1;
    root.ISO_LANE_GATES = ISO_LANE_GATES;
    root.ROLLAMATIC_LEVELS = LEVELS;
    root.getLevel = id => LEVELS.find(l => l.id === id) || null;
})(typeof window !== 'undefined' ? window : globalThis);
