// Capybara ABS test driver — 60 fps layered 2D physics rig + sprite-sheet API (Canvas 2D, zero dependencies).
// Static frame atlas matches assets/capybara_sprites.json (1440x1280, 3x2 grid, 480x640 per cell).
// Rig layers match assets/capybara_rig/rig.json (bg, torso, 5-expression heads_sheet, wheel_paws, foreground dash).
(function (root) {
    'use strict';

    const FRAME_WIDTH = 480;
    const FRAME_HEIGHT = 640;
    const COLUMNS = 3;
    const ROWS = 2;

    const SPRITE_ATLAS = Object.freeze({
        image: 'assets/capybara_sprites.png',
        width: 1440,
        height: 1280,
        frameWidth: FRAME_WIDTH,
        frameHeight: FRAME_HEIGHT,
        columns: COLUMNS,
        rows: ROWS,
        frames: Object.freeze({
            ready:        Object.freeze({index: 0, x: 0,   y: 0,   w: 480, h: 640}),
            rolling:      Object.freeze({index: 1, x: 480, y: 0,   w: 480, h: 640}),
            descent:      Object.freeze({index: 2, x: 960, y: 0,   w: 480, h: 640}),
            panicBraking: Object.freeze({index: 3, x: 0,   y: 640, w: 480, h: 640}),
            relief:       Object.freeze({index: 4, x: 480, y: 640, w: 480, h: 640}),
            annoyed:      Object.freeze({index: 5, x: 960, y: 640, w: 480, h: 640})
        })
    });

    const RIG_ATLAS = Object.freeze({
        frameWidth: FRAME_WIDTH,
        frameHeight: FRAME_HEIGHT,
        layers: Object.freeze({
            bg:         'assets/capybara_rig/bg.png',
            torso:      'assets/capybara_rig/torso.png',
            headsSheet: 'assets/capybara_rig/heads_sheet.png?v=20261212c',
            wheelPaws:  'assets/capybara_rig/wheel_paws.png',
            dash:       'assets/capybara_rig/dash.png'
        }),
        pivots: Object.freeze({
            neck:  Object.freeze({x: 212, y: 368}),
            torso: Object.freeze({x: 225, y: 510}),
            wheel: Object.freeze({x: 298, y: 515})
        }),
        headFrames: Object.freeze({
            ready:        Object.freeze({index: 0, x: 0,    y: 0, w: 480, h: 640}),
            rolling:      Object.freeze({index: 1, x: 480,  y: 0, w: 480, h: 640}),
            descent:      Object.freeze({index: 2, x: 960,  y: 0, w: 480, h: 640}),
            panicBraking: Object.freeze({index: 3, x: 1440, y: 0, w: 480, h: 640}),
            relief:       Object.freeze({index: 4, x: 1920, y: 0, w: 480, h: 640}),
            annoyed:      Object.freeze({index: 5, x: 2400, y: 0, w: 480, h: 640})
        })
    });

    const FRAMES = Object.freeze({
        ready: 0,
        rolling: 1,
        descent: 2,
        panicBraking: 3,
        relief: 4,
        annoyed: 5
    });

    // Configurable thresholds (speed in m/s, brake demand 0..1).
    const DEFAULT_THRESHOLDS = {
        descentSpeed: 10,
        panicBrake: 0.65
    };

    const thresholds = {...DEFAULT_THRESHOLDS};

    function setThresholds(next = {}) {
        if (typeof next.descentSpeed === 'number' && Number.isFinite(next.descentSpeed) && next.descentSpeed >= 0) {
            thresholds.descentSpeed = next.descentSpeed;
        }
        if (typeof next.panicBrake === 'number' && Number.isFinite(next.panicBrake)) {
            thresholds.panicBrake = Math.max(0, Math.min(1, next.panicBrake));
        }
        return {...thresholds};
    }

    // Priority: annoyed (fault/miss) -> relief (success) -> ready -> panicBraking (brake or heavy landing slam) -> descent -> rolling.
    function selectDriverFrame(
        {phase = 'ready', speed = 0, brake = 0, emergencyBrake = false, landingShock = 0} = {},
        customThresholds = thresholds
    ) {
        const cfg = {...thresholds, ...(customThresholds || {})};
        if (phase === 'fault' || phase === 'miss' || phase === 'annoyed') return 'annoyed';
        if (phase === 'success') return 'relief';
        if (phase === 'ready') return 'ready';
        if (emergencyBrake || brake >= cfg.panicBrake || landingShock >= 0.35) return 'panicBraking';
        if (speed >= cfg.descentSpeed) return 'descent';
        return 'rolling';
    }

    function loadImage(url) {
        return new Promise((resolve, reject) => {
            const image = new Image();
            image.decoding = 'async';
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error(`Cannot load image: ${url}`));
            image.src = url;
        });
    }

    function loadDriverSprites(url = SPRITE_ATLAS.image) {
        return loadImage(url);
    }

    function loadRigLayers(baseLayers = RIG_ATLAS.layers) {
        const keys = Object.keys(baseLayers);
        return Promise.all(keys.map(k => loadImage(baseLayers[k]).then(img => [k, img])))
            .then(entries => Object.fromEntries(entries));
    }

    function drawDriver(ctx, image, frame, x = 0, y = 0, width = 120, height = Math.round(width * FRAME_HEIGHT / FRAME_WIDTH)) {
        if (!ctx || !image) return;
        const rect = SPRITE_ATLAS.frames[frame] || SPRITE_ATLAS.frames.ready;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h, x, y, width, height);
    }

    function stepSpring(s, target, stiffness, damping, dt) {
        const accel = (target - s.v) * stiffness - s.vel * damping;
        s.vel += accel * dt;
        s.v += s.vel * dt;
        return s.v;
    }

    // Stateful 60 fps spring-damper 2D character rig driven by real braking, steering, roll, slip, and bump telemetry.
    function createRig() {
        const rig = {
            layers: null,
            fallbackSheet: null,
            frame: 'ready',
            prevFrame: 'ready',
            fade: 1,
            t: 0,
            // 2nd-order spring channels (in 480x640 rig coordinates / radians)
            lungeX: {v: 0, vel: 0},      // forward G-force lunge into steering wheel
            lungeY: {v: 0, vel: 0},      // vertical dip / bump bounce
            vertJolt: {v: 0, vel: 0},    // underdamped vertical landing slam oscillation
            headRot: {v: 0, vel: 0},     // head pitch + lateral lean (rad)
            wheelRot: {v: 0, vel: 0},    // steering wheel + paw rotation (rad)
            shakeAmt: {v: 0, vel: 0},    // high-freq cockpit/ABS vibration intensity
            shockShakeY: {v: 0, vel: 0}, // intense vertical-axis landing rattle amplitude
            speedNorm: {v: 0, vel: 0},   // 0..1 normalized vehicle speed for speed lines
            signal: {
                phase: 'ready', speed: 0, brake: 0, emergencyBrake: false,
                pressure: 0, pitch: 0, roll: 0, steer: 0, slip: 0, bump: 0, absActive: false,
                airborne: false, landingShock: 0
            }
        };

        function setSignal(nextSignal, customThresholds = null) {
            if (!nextSignal) return rig.frame;
            const prevSteer = rig.signal?.steer ?? 0;
            const prevShock = rig.signal?.landingShock ?? 0;
            rig.signal = {
                phase: nextSignal.phase ?? 'ready',
                speed: nextSignal.speed ?? 0,
                brake: nextSignal.brake ?? 0,
                emergencyBrake: Boolean(nextSignal.emergencyBrake),
                pressure: nextSignal.pressure ?? nextSignal.brake ?? 0,
                pitch: nextSignal.pitch ?? 0,
                roll: nextSignal.roll ?? 0,
                steer: nextSignal.steer ?? 0,
                slip: nextSignal.slip ?? 0,
                bump: nextSignal.bump ?? 0,
                absActive: Boolean(nextSignal.absActive),
                airborne: Boolean(nextSignal.airborne),
                landingShock: Math.max(0, nextSignal.landingShock ?? 0)
            };
            // Heavy vertical slam impulse on airborne touchdown!
            if (rig.signal.landingShock > 0.15 && (prevShock <= 0.05 || rig.signal.landingShock > prevShock + 0.3)) {
                const amp = Math.min(2.3, rig.signal.landingShock);
                rig.lungeY.vel += 280 * amp;
                rig.vertJolt.vel += 460 * amp;
                rig.headRot.vel += 2.2 * amp;
                rig.shockShakeY.vel += 48 * amp;
            }
            if (rig.signal.phase === 'ready') {
                rig.vertJolt.v = 0; rig.vertJolt.vel = 0;
                rig.shockShakeY.v = 0; rig.shockShakeY.vel = 0;
            }
            // The camera faces the driver. Mirror both the kick and steady pose here only.
            const steerDelta = prevSteer - rig.signal.steer;
            if (Math.abs(steerDelta) > 0.25) {
                // Crisp steering wheel & shoulder impulse when driver cranks left or right!
                rig.wheelRot.vel += Math.max(-4.5, Math.min(4.5, steerDelta * 4.2));
                rig.headRot.vel += Math.max(-1.1, Math.min(1.1, steerDelta * 0.85));
            }
            const nextFrame = selectDriverFrame(rig.signal, customThresholds);
            if (nextFrame !== rig.frame) {
                rig.prevFrame = rig.frame;
                rig.frame = nextFrame;
                // Instant zero-latency interruption on emergency brake, fault, or reset to ready; crisp 90ms crossfade otherwise
                rig.fade = (nextFrame === 'panicBraking' || nextFrame === 'annoyed' || nextFrame === 'ready') ? 1 : 0;
                // Add crisp physical impulse on state impact!
                if (nextFrame === 'panicBraking') {
                    rig.lungeX.vel += 140;
                    rig.lungeY.vel += 85;
                    rig.headRot.vel += 1.65;
                } else if (nextFrame === 'annoyed') {
                    // Grumpy exasperated huff + slight recoil shake
                    rig.lungeX.vel -= 55;
                    rig.lungeY.vel += 60;
                    rig.headRot.vel -= 1.05;
                    rig.shakeAmt.vel += 18;
                } else if (nextFrame === 'relief') {
                    rig.lungeX.vel -= 75;
                    rig.headRot.vel -= 0.9;
                }
            }
            return rig.frame;
        }

        function step(dt = 0.016) {
            const h = Math.max(0.001, Math.min(0.05, dt));
            rig.t += h;
            if (rig.fade < 1) rig.fade = Math.min(1, rig.fade + h / 0.09);

            const s = rig.signal;
            const f = rig.frame;
            const spNorm = Math.max(0, Math.min(1, s.speed / 28));
            const brakeG = f === 'panicBraking'
                ? Math.max(0.55, Math.min(1.25, s.pressure * 0.9 + s.brake * 0.45 + Math.max(0, s.pitch) * 3.5))
                : Math.max(0, s.pitch) * 2.5;

            // 1. Breathing + G-force head lunge + lateral steering body shift
            const breath = Math.sin(rig.t * (f === 'panicBraking' ? 11.0 : f === 'descent' ? 6.5 : f === 'annoyed' ? 3.8 : 2.3));
            const steerClamped = Math.max(-1, Math.min(1, -s.steer));
            const steerShiftX = steerClamped * 11.0;
            let tgtX = brakeG * 13.5 + steerShiftX + (f === 'descent' ? -4.0 : f === 'relief' ? -3.0 : f === 'annoyed' ? -2.5 : 0);
            let tgtY = brakeG * 9.5 + Math.abs(steerClamped) * 3.5 + breath * (f === 'ready' ? 2.2 : f === 'relief' ? 3.2 : f === 'annoyed' ? 2.6 : 1.8) - s.bump * 24.0;
            if (s.airborne) tgtY -= 12.0; // weightless float in mid-air before touchdown slam
            if (f === 'relief') tgtY += 4.0; // relaxed shoulder/head drop on exhale
            if (f === 'annoyed') tgtY += 3.0; // slumped grumpy posture

            // 2. Head pitch (forward under braking) + expressive left/right steering lean & cornering roll
            const latLean = Math.max(-0.22, Math.min(0.22, steerClamped * 0.18 - s.roll * 0.40));
            let tgtHeadRot = brakeG * 0.115 + latLean + breath * (f === 'relief' ? 0.022 : f === 'annoyed' ? 0.018 : 0.012);
            if (s.airborne) tgtHeadRot -= 0.065; // tilted back in zero-G thrill
            if (f === 'descent') tgtHeadRot -= 0.045; // leans slightly back against rushing wind!
            if (f === 'annoyed') tgtHeadRot -= 0.04;  // tilted unimpressed side-eye glare

            // 3. Steering wheel + paws rotation (portrait coordinates)
            const idleWeave = f === 'rolling' ? Math.sin(rig.t * 3.2) * 0.055
                : f === 'descent' ? Math.sin(rig.t * 5.8) * 0.045
                : f === 'annoyed' ? Math.sin(rig.t * 4.2) * 0.028
                : f === 'ready' ? Math.sin(rig.t * 1.4) * 0.015 : 0;
            const tgtWheel = Math.max(-0.64, Math.min(0.64, steerClamped * 0.62 + idleWeave));

            // 4. Vibration / shaking intensity (road speed rumble + bumps + ABS/skid shudder + simmering annoyance)
            const tgtShake = (f === 'panicBraking' ? 3.6 + s.slip * 4.5 + (s.absActive ? 1.8 : 0) : 0)
                + (f === 'descent' ? 1.6 * spNorm : f === 'rolling' ? 0.5 : f === 'annoyed' ? 0.65 : 0)
                + s.bump * 9.0;
            const tgtShockY = s.landingShock * 18.0;

            stepSpring(rig.lungeX, tgtX, 145, 16, h);
            stepSpring(rig.lungeY, tgtY, 160, 15, h);
            stepSpring(rig.vertJolt, 0, 240, 9.0, h);
            stepSpring(rig.headRot, tgtHeadRot, 130, 14, h);
            stepSpring(rig.wheelRot, tgtWheel, 170, 17, h);
            stepSpring(rig.shakeAmt, tgtShake, 90, 14, h);
            stepSpring(rig.shockShakeY, tgtShockY, 110, 11, h);
            stepSpring(rig.speedNorm, (f === 'descent' || (f === 'panicBraking' && spNorm > 0.35)) ? spNorm : 0, 45, 10, h);
        }

        function drawHead(ctx, frameName, alpha) {
            const rect = RIG_ATLAS.headFrames[frameName] || RIG_ATLAS.headFrames.ready;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(rig.layers.headsSheet, rect.x, rect.y, rect.w, rect.h, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
            ctx.restore();
        }

        function render(ctx, width = 240, height = Math.round(width * FRAME_HEIGHT / FRAME_WIDTH)) {
            if (!ctx) return;
            ctx.clearRect(0, 0, width, height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';

            // Fallback to static 5-frame sprite sheet while rig layers are still loading
            if (!rig.layers) {
                if (rig.fallbackSheet) drawDriver(ctx, rig.fallbackSheet, rig.frame, 0, 0, width, height);
                return;
            }

            const sx = width / FRAME_WIDTH;
            const sy = height / FRAME_HEIGHT;
            const sh = Math.max(0, rig.shakeAmt.v);
            const shY = Math.max(0, rig.shockShakeY.v);
            const impactY = Math.max(-52, Math.min(52,
                rig.vertJolt.v + (Math.sin(rig.t * 46.0) * 0.72 + Math.cos(rig.t * 71.0) * 0.38) * shY
            ));
            const impactX = Math.sin(rig.t * 33.0) * shY * 0.16;
            const jx = Math.sin(rig.t * 47.0) * sh * 0.72 + Math.cos(rig.t * 29.0) * sh * 0.35 + impactX;
            const jy = Math.cos(rig.t * 53.0) * sh * 0.65 + Math.sin(rig.t * 37.0) * sh * 0.35;

            ctx.save();
            ctx.scale(sx, sy);

            // Layer 0: Clean proving-ground backdrop with counter-parallax so cockpit & landing slam feel suspended
            ctx.save();
            const bgScale = 1.12;
            const bgOx = -rig.lungeX.v * 0.25 - jx * 0.35;
            const bgOy = Math.max(-34, Math.min(34, -rig.lungeY.v * 0.22 - jy * 0.35 - impactY * 0.55));
            ctx.translate(FRAME_WIDTH * 0.5 + bgOx, FRAME_HEIGHT * 0.5 + bgOy);
            ctx.scale(bgScale, bgScale);
            ctx.drawImage(rig.layers.bg, -FRAME_WIDTH * 0.5, -FRAME_HEIGHT * 0.5);
            ctx.restore();

            // Layer 0.5: Dynamic high-speed wind streaks BEHIND the Capybara (never obscures character art)
            if (rig.speedNorm.v > 0.12) {
                ctx.save();
                ctx.strokeStyle = `rgba(241, 245, 249, ${(0.36 * rig.speedNorm.v).toFixed(3)})`;
                ctx.lineCap = 'round';
                for (let i = 0; i < 9; i++) {
                    const phase = (rig.t * (3.2 + (i % 3) * 0.7) + i * 0.37) % 1;
                    const ly = 56 + i * 38;
                    const lx = FRAME_WIDTH + 90 - phase * (FRAME_WIDTH + 220);
                    const len = 65 + (i % 4) * 32;
                    ctx.lineWidth = 3.2 + (i % 2) * 1.8;
                    ctx.beginPath();
                    ctx.moveTo(lx, ly);
                    ctx.lineTo(lx + len, ly - 5);
                    ctx.stroke();
                }
                ctx.restore();
            }

            // Layer 1: Seat + Racing Suit Torso (follows 38% of head lunge/lean + strong vertical landing slam)
            const tPiv = RIG_ATLAS.pivots.torso;
            ctx.save();
            ctx.translate(tPiv.x + rig.lungeX.v * 0.36 + jx * 0.45, tPiv.y + rig.lungeY.v * 0.42 + jy * 0.55 + impactY * 0.65);
            ctx.rotate(rig.headRot.v * 0.32);
            ctx.drawImage(rig.layers.torso, -tPiv.x, -tPiv.y);
            ctx.restore();

            // Layer 2: Capybara Head + Helmet + Approved Expression (full braking lunge, roll lean & violent landing jolt!)
            const nPiv = RIG_ATLAS.pivots.neck;
            ctx.save();
            ctx.translate(nPiv.x + rig.lungeX.v + jx, nPiv.y + rig.lungeY.v + jy + impactY * 1.15);
            ctx.rotate(rig.headRot.v + impactY * 0.0045);
            ctx.translate(-nPiv.x, -nPiv.y);
            if (rig.fade < 1 && rig.prevFrame !== rig.frame) {
                drawHead(ctx, rig.prevFrame, 1 - rig.fade);
                drawHead(ctx, rig.frame, rig.fade);
            } else {
                drawHead(ctx, rig.frame, 1);
            }
            ctx.restore();

            // Layer 3: Steering Wheel + Gripping Paws (rotates with steering + ABS/panic/landing shudder!)
            const wPiv = RIG_ATLAS.pivots.wheel;
            const wheelRattle = (rig.frame === 'panicBraking' || shY > 1) ? Math.sin(rig.t * 62.0) * (0.025 + sh * 0.005 + shY * 0.004) : 0;
            const angle = Math.max(-0.64, Math.min(0.64, rig.wheelRot.v + wheelRattle));
            const cx = 282 + jx * 0.55, cy = 493 + jy * 0.65 + impactY * 0.55;
            const scale = 0.84;
            ctx.save();
            // Fill the newly exposed lower cockpit and connect sleeves to the moving grips.
            ctx.fillStyle = '#282433';
            ctx.beginPath();
            ctx.moveTo(0, 550);
            ctx.quadraticCurveTo(200, 465, 480, 485);
            ctx.lineTo(480, 640);
            ctx.lineTo(0, 640);
            ctx.fill();
            ctx.lineCap = 'round';
            for (const side of [1,-1]) {
                const x = side * 95, y = -65;
                const px = cx + scale * (x*Math.cos(angle) - y*Math.sin(angle));
                const py = cy + scale * (x*Math.sin(angle) + y*Math.cos(angle));
                for (const [width,color] of [[76,'#24171b'],[65,'#d7afa8'],[48,'#f8deda']]) {
                    ctx.lineWidth = width;
                    ctx.strokeStyle = color;
                    ctx.beginPath();
                    ctx.moveTo(side > 0 ? 325 : 130,side > 0 ? 421 : 454);
                    ctx.lineTo(px,py);
                    ctx.stroke();
                }
            }
            ctx.translate(cx,cy);
            ctx.scale(scale,scale);
            ctx.rotate(angle);
            ctx.lineCap = 'round';
            for (const [width, color] of [[45, '#17131b'], [32, '#413849']]) {
                ctx.strokeStyle = color;
                ctx.lineWidth = width;
                ctx.beginPath();
                for (const [x,y] of [[-101,-12],[101,-12],[0,101]]) {
                    ctx.moveTo(0,0);
                    ctx.lineTo(x,y);
                }
                ctx.stroke();
            }
            for (const [radius, color] of [[39,'#17131b'],[33,'#554956'],[24,'#302b39']]) {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(0,0,radius,0,2*Math.PI);
                ctx.fill();
            }
            for (const [width, color] of [[52,'#17131b'],[38,'#352d3b'],[22,'#504453']]) {
                ctx.strokeStyle = color;
                ctx.lineWidth = width;
                ctx.beginPath();
                ctx.arc(0,0,106,0,2*Math.PI);
                ctx.stroke();
            }
            // Mask the stray suit pixels above the original rim.
            ctx.beginPath();
            ctx.arc(0,0,131,0,2*Math.PI);
            for (const [x,y,r] of [[-94,-77,56],[93,-85,46]]) {
                ctx.moveTo(x+r,y);
                ctx.arc(x,y,r,0,2*Math.PI);
            }
            ctx.clip();
            ctx.drawImage(rig.layers.wheelPaws, -wPiv.x, -wPiv.y - 32);
            ctx.restore();

            // Layer 4: Foreground Dashboard Cowl + Right A-Pillar (frames cockpit with true 2.5D depth)
            ctx.save();
            ctx.translate(jx * 0.3, Math.max(-14, Math.min(18, jy * 0.42 + impactY * 0.38)));
            ctx.drawImage(rig.layers.dash, 0, 0);
            ctx.restore();

            ctx.restore();
        }

        rig.setSignal = setSignal;
        rig.step = step;
        rig.render = render;
        return rig;
    }

    const api = {
        FRAME_WIDTH,
        FRAME_HEIGHT,
        COLUMNS,
        ROWS,
        SPRITE_ATLAS,
        RIG_ATLAS,
        FRAMES,
        DEFAULT_THRESHOLDS: Object.freeze({...DEFAULT_THRESHOLDS}),
        thresholds,
        setThresholds,
        selectDriverFrame,
        loadDriverSprites,
        loadRigLayers,
        drawDriver,
        createRig
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.CapybaraDriver = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
