// Rollamatic Procedural & Hybrid Web Audio Engine
// Self-contained, zero-dependency, click-free Web Audio mixer + physics-driven foley.
(function () {
    'use strict';

    function createGameAudio() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        let ctx = null;
        let master = null;
        let noiseBuffer = null;
        let continuous = null;
        let enabled = true;
        let lastCountdownBeep = null;
        let wasAirborne = false;
        let lastBumpTime = -1;

        function makeNoiseBuffer(audioCtx) {
            const len = audioCtx.sampleRate * 2;
            const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
            const data = buf.getChannelData(0);
            let b0 = 0, b1 = 0, b2 = 0;
            for (let i = 0; i < len; i++) {
                const white = Math.random() * 2 - 1;
                b0 = 0.997 * b0 + white * 0.029;
                b1 = 0.985 * b1 + white * 0.032;
                b2 = 0.950 * b2 + white * 0.048;
                data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
            }
            return buf;
        }

        function ensureContext() {
            if (!AudioCtx) return null;
            if (!ctx) {
                try {
                    ctx = new AudioCtx();
                    const comp = ctx.createDynamicsCompressor();
                    comp.threshold.value = -10;
                    comp.knee.value = 18;
                    comp.ratio.value = 6;
                    comp.attack.value = 0.005;
                    comp.release.value = 0.12;
                    master = ctx.createGain();
                    master.gain.value = enabled ? 0.85 : 0;
                    comp.connect(master);
                    master.connect(ctx.destination);
                    ctx._bus = comp;
                    noiseBuffer = makeNoiseBuffer(ctx);
                } catch {
                    return null;
                }
            }
            if (ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
            }
            return ctx;
        }

        // Tire Sound Lab V0.6 spectral-peak trajectories (Kind 'F') + seamless loop renderer
        const V06_TRACKS = [
            {
                f: [[0.05, 859], [0.15, 840], [0.25, 832], [0.35, 869], [0.45, 867], [0.55, 848], [0.65, 786], [0.75, 818], [0.85, 802], [0.95, 840]],
                a: [[0.05, 0.449], [0.15, 0.689], [0.25, 0.569], [0.35, 0.801], [0.45, 1.0], [0.55, 0.987], [0.65, 0.859], [0.75, 0.758], [0.85, 0.688], [0.95, 0.706]]
            },
            {
                f: [[0.05, 1626], [0.15, 1731], [0.25, 1698], [0.35, 1712], [0.45, 1682], [0.55, 1682], [0.65, 1717], [0.75, 1639], [0.85, 1494], [0.95, 1548]],
                a: [[0.05, 0.307], [0.15, 0.348], [0.25, 0.23], [0.35, 0.322], [0.45, 0.213], [0.55, 0.208], [0.65, 0.197], [0.75, 0.121], [0.85, 0.172], [0.95, 0.363]]
            },
            {
                f: [[0.05, 2393], [0.15, 2552], [0.25, 2667], [0.35, 2638], [0.45, 2544], [0.55, 2554], [0.65, 2328], [0.75, 2536], [0.85, 2441], [0.95, 2396]],
                a: [[0.05, 0.082], [0.15, 0.054], [0.25, 0.039], [0.35, 0.043], [0.45, 0.061], [0.55, 0.064], [0.65, 0.046], [0.75, 0.058], [0.85, 0.083], [0.95, 0.056]]
            }
        ];

        function v06Interp(arr, t) {
            let j = 0;
            while (j < arr.length - 2 && t > arr[j + 1][0]) j++;
            const q = Math.max(0, Math.min(1, (t - arr[j][0]) / (arr[j + 1][0] - arr[j][0])));
            return arr[j][1] * (1 - q) + arr[j + 1][1] * q;
        }

        function renderV06SquealLoop(c, cfg = {}) {
            // Renders a seamless 1.6s looping buffer using V0.6 Kind 'F' synthesis (equal-power crossfaded seam)
            const p = {
                pitch: 1.0, instability: 0.018, roughness: 0.28,
                noise: 0.025 * 0.5, harmonics: 0.32 * 0.35, ...cfg
            };
            const sr = c.sampleRate;
            const loopSec = 1.6;
            const xfadeSec = 0.14;
            const nLoop = Math.ceil(sr * loopSec);
            const nFade = Math.ceil(sr * xfadeSec);
            const nTotal = nLoop + nFade;
            const raw = new Float32Array(nTotal);
            const st = V06_TRACKS.map(() => ({phase: Math.random() * 6.28, j: 0, target: 0, flutter: 0, ft: 0}));
            const rand = () => Math.random() * 2 - 1;
            const jStep = Math.max(1, Math.round(sr * 0.009));
            const fStep = Math.max(1, Math.round(sr * 0.0043));
            let lp = 0, prev = 0;
            for (let i = 0; i < nTotal; i++) {
                // Ping-pong smoothly across the 0.10..0.90s sustain region of V06_TRACKS
                const cyc = (i / sr) / 0.80;
                const frac = cyc - Math.floor(cyc);
                const t = 0.10 + 0.80 * (Math.floor(cyc) % 2 === 0 ? frac : 1 - frac);
                let v = 0;
                for (let k = 0; k < V06_TRACKS.length; k++) {
                    const tr = V06_TRACKS[k], s = st[k];
                    if (i % jStep === 0) s.target = rand();
                    if (i % fStep === 0) s.ft = rand();
                    s.j += (s.target - s.j) * 0.012;
                    s.flutter += (s.ft - s.flutter) * 0.06;
                    const f = v06Interp(tr.f, t) * p.pitch * (1 + p.instability * s.j);
                    s.phase += (2 * Math.PI * f) / sr;
                    const ph = s.phase + p.roughness * 0.9 * s.flutter;
                    const tone = Math.sin(ph) + p.harmonics * 0.55 * Math.sin(2 * ph + 0.4) + p.harmonics * 0.20 * Math.sin(3 * ph + 1.1);
                    const bite = 1 - p.roughness * 0.55 * (0.5 + 0.5 * s.flutter);
                    v += v06Interp(tr.a, t) * tone * bite;
                }
                const w = rand();
                lp += 0.22 * (w - lp);
                const grit = lp - prev;
                prev = lp;
                v += p.noise * grit * 4;
                raw[i] = Math.tanh(v * 1.15) * 0.82;
            }
            const buf = c.createBuffer(1, nLoop, sr);
            const out = buf.getChannelData(0);
            for (let i = 0; i < nLoop; i++) {
                if (i < nFade) {
                    const u = i / nFade;
                    const fadeIn = Math.sin(u * Math.PI * 0.5);
                    const fadeOut = Math.cos(u * Math.PI * 0.5);
                    out[i] = raw[i] * fadeIn + raw[nLoop + i] * fadeOut;
                } else {
                    out[i] = raw[i];
                }
            }
            return buf;
        }

        function createV06RollingBuffer(c) {
            const sr = c.sampleRate;
            const buf = c.createBuffer(1, sr * 8, sr);
            const d = buf.getChannelData(0);
            let brown = 0, slow = 0;
            for (let i = 0; i < d.length; i++) {
                const w = Math.random() * 2 - 1;
                brown = 0.96 * brown + 0.04 * w;
                slow = 0.9993 * slow + 0.0007 * w;
                d[i] = (brown * 2.8 + w * 0.13) * (1 + slow * 5);
            }
            return buf;
        }

        function ensureContinuous() {
            const c = ensureContext();
            if (!c || continuous) return continuous;
            const makeLoop = (type, freq, q) => {
                const src = c.createBufferSource();
                src.buffer = noiseBuffer;
                src.loop = true;
                const filter = c.createBiquadFilter();
                filter.type = type;
                filter.frequency.value = freq;
                filter.Q.value = q;
                const gain = c.createGain();
                gain.gain.value = 0;
                src.connect(filter);
                filter.connect(gain);
                gain.connect(c._bus);
                src.start();
                return {src, filter, gain};
            };

            // 1. V0.6 Tire Rolling Layer (brown noise + slow road modulation -> 150 Hz body + speed texture)
            const rollBuf = createV06RollingBuffer(c);
            const rollSrc = c.createBufferSource();
            rollSrc.buffer = rollBuf;
            rollSrc.loop = true;
            const rollHp = c.createBiquadFilter(); rollHp.type = 'highpass'; rollHp.frequency.value = 48;
            const rollLp = c.createBiquadFilter(); rollLp.type = 'lowpass'; rollLp.frequency.value = 420;
            const rollBody = c.createBiquadFilter(); rollBody.type = 'peaking'; rollBody.frequency.value = 150; rollBody.Q.value = 0.85; rollBody.gain.value = 5;
            const rollTexFlt = c.createBiquadFilter(); rollTexFlt.type = 'lowpass'; rollTexFlt.frequency.value = 380; rollTexFlt.Q.value = 0.5;
            const rollTexGain = c.createGain(); rollTexGain.gain.value = 0.28 * 0.4;
            const rollGain = c.createGain(); rollGain.gain.value = 0;
            rollSrc.connect(rollHp).connect(rollLp).connect(rollBody).connect(rollGain);
            rollSrc.connect(rollTexFlt).connect(rollTexGain).connect(rollGain);
            rollGain.connect(c._bus);
            rollSrc.start();
            const roll = {src: rollSrc, body: rollBody, texFilter: rollTexFlt, gain: rollGain};

            // 2. Wind rush (bandpass, rises with ramp plunge speed)
            const wind = makeLoop('bandpass', 520, 1.1);
            // 3. Surface texture (wet spray / snow crunch / ice scrape / sand rush)
            const surface = makeLoop('bandpass', 1800, 1.5);

            // 4. V0.6 Continuous Multi-Wheel Tire Squeal Engine (dual detuned V0.6 'F' loops -> 5600 Hz LP -> ABS gate)
            const screechOut = c.createGain();
            screechOut.gain.value = 0;
            const screechMod = c.createGain();
            screechMod.gain.value = 1;
            const squealFilter = c.createBiquadFilter();
            squealFilter.type = 'lowpass';
            squealFilter.frequency.value = 5600;
            squealFilter.Q.value = 0.7;
            squealFilter.connect(screechMod);
            screechMod.connect(screechOut);
            screechOut.connect(c._bus);

            const v06BufA = renderV06SquealLoop(c, {pitch: 1.0});
            const v06BufB = renderV06SquealLoop(c, {pitch: 1.035});
            const makeSquealVoice = (buf, offset, baseGain) => {
                const src = c.createBufferSource();
                src.buffer = buf;
                src.loop = true;
                const g = c.createGain();
                g.gain.value = baseGain;
                src.connect(g);
                g.connect(squealFilter);
                src.start(0, offset);
                return {src, gain: g};
            };
            const voiceA = makeSquealVoice(v06BufA, 0.0, 0.72);
            const voiceB = makeSquealVoice(v06BufB, 0.71, 0.42);

            // 5. Warm hydraulic ABS valve thump (filtered noise pulse)
            const absNoise = c.createBufferSource();
            absNoise.buffer = noiseBuffer;
            absNoise.loop = true;
            const absFilter = c.createBiquadFilter();
            absFilter.type = 'bandpass';
            absFilter.frequency.value = 88;
            absFilter.Q.value = 2.4;
            const absOut = c.createGain();
            absOut.gain.value = 0;
            absNoise.connect(absFilter);
            absFilter.connect(absOut);
            absOut.connect(c._bus);
            absNoise.start(0, 0.41);

            continuous = {roll, wind, surface, voiceA, voiceB, squealFilter, screechOut, screechMod, absOut};
            return continuous;
        }

        function setEnabled(flag) {
            enabled = Boolean(flag);
            if (master && ctx) {
                master.gain.setTargetAtTime(enabled ? 0.85 : 0, ctx.currentTime, 0.03);
            }
            if (!enabled) silenceContinuous();
        }

        function unlock() {
            if (!enabled) return;
            ensureContext();
        }

        function silenceContinuous() {
            if (!continuous || !ctx) return;
            const now = ctx.currentTime;
            continuous.roll.gain.gain.setTargetAtTime(0, now, 0.04);
            continuous.wind.gain.gain.setTargetAtTime(0, now, 0.04);
            continuous.surface.gain.gain.setTargetAtTime(0, now, 0.04);
            continuous.screechOut.gain.setTargetAtTime(0, now, 0.035);
            continuous.absOut.gain.setTargetAtTime(0, now, 0.03);
            wasAirborne = false;
            lastBumpTime = -1;
        }

        function updateDrive(opts) {
            if (!enabled || document.hidden) {
                silenceContinuous();
                return;
            }
            const nodes = ensureContinuous();
            if (!nodes || ctx.state !== 'running') return;
            const now = ctx.currentTime;
            const speed = Math.max(0, opts.speedKph || 0);
            const speedNorm = Math.min(1.2, speed / 100);
            const slip = Math.max(0, Math.min(1, opts.slip || 0));
            const pressure = Math.max(0, Math.min(1, opts.pressure || 0));
            const airborne = Boolean(opts.airborne);
            const surf = opts.surface || 'dry';

            // Touchdown thump when transitioning from airborne to ground
            if (wasAirborne && !airborne && speed > 10) {
                playTouchdown();
            }
            wasAirborne = airborne;

            // Bump thump on Bumpy Asphalt
            if (!airborne && (opts.bumpHeight || 0) > 0.11 && (opts.elapsed || 0) - lastBumpTime > 0.18) {
                lastBumpTime = opts.elapsed || 0;
                playBump(Math.min(1, speedNorm * 0.9));
            }

            // V0.6 Tire roll rumble & road texture (drops to 0 in mid-air)
            const rollLevel = airborne ? 0 : Math.min(0.32, 0.22 * Math.pow(Math.max(0, speed) / 60, 0.8) * (surf === 'sand' ? 1.3 : 1));
            nodes.roll.texFilter.frequency.setTargetAtTime(180 + speed * 5, now, 0.05);
            nodes.roll.gain.gain.setTargetAtTime(rollLevel, now, 0.045);

            // Wind rush (scales strongly with speed — makes roller-coaster plunge feel fast)
            const windGain = Math.min(0.24, Math.pow(speedNorm, 1.55) * 0.17);
            nodes.wind.filter.frequency.setTargetAtTime(280 + speedNorm * 1050, now, 0.06);
            nodes.wind.gain.gain.setTargetAtTime(windGain, now, 0.06);

            // Surface-specific tire friction / spray / crunch texture
            let surfGain = 0, surfFreq = 1800, surfQ = 1.4;
            if (!airborne && speed > 2) {
                if (surf === 'wet') {
                    surfFreq = 2600 + speedNorm * 2200;
                    surfQ = 0.7;
                    surfGain = speedNorm * (0.09 + slip * 0.20);
                } else if (surf === 'snow') {
                    surfFreq = 1150 + slip * 900;
                    surfQ = 1.6;
                    surfGain = speedNorm * (0.07 + slip * 0.24);
                } else if (surf === 'ice') {
                    surfFreq = 2100 + slip * 1100;
                    surfQ = 4.5;
                    surfGain = speedNorm * (0.03 + slip * 0.16);
                } else if (surf === 'sand') {
                    surfFreq = 680 + speedNorm * 520;
                    surfQ = 0.9;
                    surfGain = speedNorm * (0.14 + slip * 0.24);
                }
            }
            nodes.surface.filter.frequency.setTargetAtTime(surfFreq, now, 0.05);
            nodes.surface.filter.Q.setTargetAtTime(surfQ, now, 0.05);
            nodes.surface.gain.gain.setTargetAtTime(surfGain, now, 0.05);

            // V0.6 multi-wheel tire squeal (braking slip AND lateral side-slide / cornering on dry & wet pavement)
            const paved = surf === 'dry' || surf === 'wet';
            const slipDrive = Math.max(0, Math.min(1, (slip - 0.03) / 0.22));
            const latSlip = Math.max(0, Math.min(1,
                Math.max(0, (Math.abs(opts.sideslip || 0) - 0.018) / 0.14) +
                Math.max(0, (Math.abs(opts.roll || 0) - 0.035) * 3.4)
            ));
            const activeSlip = Math.max(pressure > 0.02 ? slipDrive : 0, latSlip);
            const lockDrive = Math.max(0, Math.min(1, Math.max((slip - 0.25) / 0.55, latSlip * 0.85)));
            const speedDrive = Math.max(0, Math.min(1, (speed - 3) / 28));
            const absChatter = Boolean(opts.absActive) && !airborne && pressure > 0.05 && slip > 0.05 && speed > 4;

            // Organic jittered ABS valve cycle (~9.5–11.5 Hz non-uniform pulses, no robotic sine tremolo)
            let absBurst = 1.0;
            let absThump = 0.0;
            if (absChatter) {
                const t = opts.elapsed || now;
                const phase = t * 10.2 + Math.sin(t * 2.9) * 0.45 + Math.sin(t * 6.7) * 0.22;
                const cycle = phase - Math.floor(phase);
                absBurst = cycle < 0.52 ? (0.85 + 0.25 * Math.sin((cycle / 0.52) * Math.PI)) : 0.28;
                absThump = cycle < 0.26 ? 1.0 : 0.15;
            }

            if (paved && !airborne && activeSlip > 0 && speedDrive > 0) {
                const wetScale = surf === 'wet' ? 0.52 : 1.0;
                const intensity = (0.36 + 0.64 * Math.sqrt(activeSlip)) * speedDrive * wetScale;
                // Natural pitch glide with speed & slip applied to dual V0.6 'F' squeal loops
                const rate = (surf === 'wet' ? 0.88 : 1.0) * (0.86 + 0.24 * speedNorm + 0.08 * Math.max(slip, latSlip));
                nodes.voiceA.src.playbackRate.setTargetAtTime(rate, now, 0.04);
                nodes.voiceB.src.playbackRate.setTargetAtTime(rate * (1 + 0.025 * lockDrive), now, 0.04);
                // Multi-wheel swell: second tire voice rises more strongly as slip/lockup climbs
                nodes.voiceA.gain.gain.setTargetAtTime(0.75 * intensity, now, 0.03);
                nodes.voiceB.gain.gain.setTargetAtTime((0.25 + 0.45 * Math.max(activeSlip, lockDrive)) * intensity, now, 0.03);
                // Open low-pass filter up to V0.6's 5600 Hz ceiling under hard braking or cornering
                nodes.squealFilter.frequency.setTargetAtTime(2800 + 2800 * Math.min(1, activeSlip + lockDrive * 0.4), now, 0.04);

                nodes.screechMod.gain.setTargetAtTime(absBurst, now, 0.015);
                nodes.screechOut.gain.setTargetAtTime(absChatter ? 0.68 : 0.85, now, 0.025);
            } else {
                nodes.screechOut.gain.setTargetAtTime(0, now, 0.04);
            }

            // Warm hydraulic ABS valve thump synced to the jittered burst cycle
            nodes.absOut.gain.setTargetAtTime(absChatter ? 0.24 * absThump * Math.min(1, 0.4 + pressure) : 0, now, 0.014);
        }

        function tone(freq, startOffset, duration, gainPeak, type = 'sine', endFreq = null) {
            if (!enabled || document.hidden) return;
            const c = ensureContext();
            if (!c || c.state !== 'running') return;
            const t0 = c.currentTime + startOffset;
            const osc = c.createOscillator();
            const g = c.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t0);
            if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.012, duration * 0.25));
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
            osc.connect(g);
            g.connect(c._bus);
            osc.onended = () => { osc.disconnect(); g.disconnect(); };
            osc.start(t0);
            osc.stop(t0 + duration + 0.02);
        }

        function noiseBurst(startOffset, duration, gainPeak, freq, q = 1.0, filterType = 'bandpass') {
            if (!enabled || document.hidden) return;
            const c = ensureContext();
            if (!c || c.state !== 'running' || !noiseBuffer) return;
            const t0 = c.currentTime + startOffset;
            const src = c.createBufferSource();
            src.buffer = noiseBuffer;
            const flt = c.createBiquadFilter();
            flt.type = filterType;
            flt.frequency.setValueAtTime(freq, t0);
            flt.Q.value = q;
            const g = c.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.008);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
            src.connect(flt);
            flt.connect(g);
            g.connect(c._bus);
            src.onended = () => { src.disconnect(); flt.disconnect(); g.disconnect(); };
            src.start(t0, Math.random() * 0.8, duration + 0.02);
        }

        function playCountdown(step) {
            if (step === lastCountdownBeep) return;
            lastCountdownBeep = step;
            if (step > 0) {
                tone(520, 0, 0.13, 0.22, 'triangle');
            } else if (step === 0) {
                tone(880, 0, 0.24, 0.25, 'triangle');
                tone(1320, 0.02, 0.22, 0.14, 'sine');
            }
        }

        function resetCountdown() {
            lastCountdownBeep = null;
        }

        function playTimingLine() {
            tone(880, 0, 0.07, 0.14, 'sine', 1320);
        }

        function playBrakePedal() {
            // Tactile mechanical pedal clunk + crisp hydraulic bite
            tone(145, 0, 0.085, 0.30, 'triangle', 48);
            noiseBurst(0, 0.055, 0.16, 1600, 1.4, 'bandpass');
        }

        function playBump(intensity = 0.7) {
            tone(115, 0, 0.09, 0.20 * intensity, 'sine', 42);
            noiseBurst(0, 0.05, 0.08 * intensity, 420, 1.2, 'lowpass');
        }

        function playTouchdown() {
            tone(96, 0, 0.19, 0.36, 'sine', 34);
            noiseBurst(0, 0.12, 0.20, 520, 0.9, 'lowpass');
        }

        function playImpact(speedKph = 50) {
            // Wooden crate smash: bumper thump + sharp wood crack/splinter + staggered hollow wooden knocks
            const scale = Math.max(0.55, Math.min(1.25, speedKph / 55));
            // 1. Heavy bumper-to-crate body thud
            tone(108, 0, 0.20, 0.44 * scale, 'triangle', 34);
            noiseBurst(0, 0.14, 0.34 * scale, 520, 0.85, 'lowpass');
            // 2. Sharp wooden board crack / splinter transients
            noiseBurst(0.004, 0.065, 0.38 * scale, 1650, 1.8, 'bandpass');
            noiseBurst(0.028, 0.055, 0.28 * scale, 2900, 2.2, 'bandpass');
            // 3. Staggered hollow wooden crate knocks & tumbles bouncing on asphalt
            const knocks = [
                [0.015, 420, 0.26],
                [0.075, 540, 0.22],
                [0.145, 360, 0.19],
                [0.230, 480, 0.15],
                [0.335, 390, 0.12],
                [0.455, 330, 0.09]
            ];
            for (const [delay, pitch, vol] of knocks) {
                tone(pitch, delay, 0.065, vol * scale, 'triangle', pitch * 0.62);
                noiseBurst(delay, 0.042, vol * 0.9 * scale, pitch * 2.1, 2.5, 'bandpass');
            }
        }

        function playResult(outcome) {
            if (outcome === 'pass') {
                tone(523.25, 0.00, 0.18, 0.18, 'triangle');
                tone(659.25, 0.09, 0.20, 0.18, 'triangle');
                tone(783.99, 0.18, 0.34, 0.22, 'triangle');
            } else {
                tone(300, 0.00, 0.16, 0.20, 'sawtooth', 240);
                tone(220, 0.14, 0.26, 0.18, 'sawtooth', 165);
            }
        }

        function playPartClick() {
            tone(740, 0, 0.04, 0.12, 'triangle', 420);
            noiseBurst(0, 0.025, 0.09, 2600, 2.0, 'bandpass');
        }

        // Garage Bench Test SFX (Roll squeak, Tire burnout engine + V0.6 screech, Brake check V0.6 screech)
        let benchSquealBuf = null;
        const activeBenchNodes = new Set();

        function stopBenchAudio() {
            for (const entry of activeBenchNodes) {
                try {
                    if (entry.gain && ctx) {
                        const t = ctx.currentTime;
                        entry.gain.gain.cancelScheduledValues(t);
                        entry.gain.gain.setTargetAtTime(0.0001, t, 0.025);
                    }
                    if (entry.stopAt) entry.stopAt();
                } catch {}
            }
            activeBenchNodes.clear();
        }

        function trackBenchNode(node, gain, stopDelaySec) {
            const entry = {
                gain,
                stopAt: () => {
                    try { node.stop((ctx ? ctx.currentTime : 0) + 0.06); } catch {}
                }
            };
            activeBenchNodes.add(entry);
            node.onended = () => {
                activeBenchNodes.delete(entry);
                try { node.disconnect(); } catch {}
                try { gain.disconnect(); } catch {}
            };
            if (ctx) {
                try { node.stop(ctx.currentTime + stopDelaySec); } catch {}
            }
        }

        function ensureBenchSquealBuf(c) {
            if (!benchSquealBuf) benchSquealBuf = renderV06SquealLoop(c, {pitch: 1.0, roughness: 0.30});
            return benchSquealBuf;
        }

        function withRunningAudio(fn) {
            if (!enabled) return;
            const c = ensureContext();
            if (!c) return;
            if (c.state === 'running') {
                fn(c);
            } else {
                c.resume().then(() => {
                    if (enabled && c.state === 'running') fn(c);
                }).catch(() => {});
            }
        }

        function playBenchRoll(peakDeg = 6.0, peakTimes = [0.46, 1.36, 2.08]) {
            withRunningAudio(c => {
            stopBenchAudio();
            const now = c.currentTime;
            const scale = Math.max(0.65, Math.min(1.3, peakDeg / 6.0));
            const peaks = Array.isArray(peakTimes) && peakTimes.length ? peakTimes : [0.46, 1.36, 2.08];
            peaks.forEach((pTime, idx) => {
                // Start squeak slightly before each roll peak so peak loudness coincides with peak lean
                const dur = idx < 2 ? 0.42 : 0.32;
                const delay = Math.max(0.02, pTime - dur * 0.42);
                const amp = (idx === 0 ? 0.34 : idx === 1 ? 0.36 : 0.20) * scale;
                const fStart = idx % 2 === 0 ? 480 : 440;
                const fPeak = idx % 2 === 0 ? 760 : 700;
                const fEnd = idx % 2 === 0 ? 430 : 395;
                const t0 = now + delay;
                const osc = c.createOscillator();
                const osc2 = c.createOscillator();
                const lfo = c.createOscillator();
                const lfoGain = c.createGain();
                const bp = c.createBiquadFilter();
                const g = c.createGain();

                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(fStart, t0);
                osc.frequency.exponentialRampToValueAtTime(fPeak, t0 + dur * 0.46);
                osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);

                osc2.type = 'triangle';
                osc2.frequency.setValueAtTime(fStart * 2.02, t0);
                osc2.frequency.exponentialRampToValueAtTime(fPeak * 2.04, t0 + dur * 0.46);
                osc2.frequency.exponentialRampToValueAtTime(fEnd * 1.98, t0 + dur);

                // Rubber bushing stick-slip flutter
                lfo.type = 'sine';
                lfo.frequency.value = 24 + idx * 4;
                lfoGain.gain.value = 22;
                lfo.connect(lfoGain);
                lfoGain.connect(osc.frequency);

                bp.type = 'bandpass';
                bp.frequency.setValueAtTime(fPeak * 1.2, t0);
                bp.Q.value = 3.2;

                g.gain.setValueAtTime(0.0001, t0);
                g.gain.exponentialRampToValueAtTime(amp, t0 + dur * 0.38);
                g.gain.exponentialRampToValueAtTime(amp * 0.65, t0 + dur * 0.72);
                g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

                osc.connect(bp);
                osc2.connect(bp);
                bp.connect(g);
                g.connect(c._bus);

                osc.start(t0);
                osc2.start(t0);
                lfo.start(t0);
                trackBenchNode(osc, g, delay + dur + 0.04);
                trackBenchNode(osc2, g, delay + dur + 0.04);
                trackBenchNode(lfo, lfoGain, delay + dur + 0.04);
            });
            });
        }

        function playBenchBurnout(intensity = 1.0, duration = 1.85) {
            withRunningAudio(c => {
            stopBenchAudio();
            const now = c.currentTime;
            const lvl = Math.max(0.7, Math.min(1.3, intensity));

            // 1. Punchy SUV engine rev (sawtooth + sub-triangle + resonant lowpass)
            const engLp = c.createBiquadFilter();
            engLp.type = 'lowpass';
            engLp.Q.value = 2.6;
            engLp.frequency.setValueAtTime(300, now);
            engLp.frequency.exponentialRampToValueAtTime(1250, now + 0.34);
            engLp.frequency.setValueAtTime(1120, now + duration - 0.35);
            engLp.frequency.exponentialRampToValueAtTime(280, now + duration);

            const engGain = c.createGain();
            engGain.gain.setValueAtTime(0.0001, now);
            engGain.gain.exponentialRampToValueAtTime(0.34, now + 0.14);
            engGain.gain.setValueAtTime(0.30, now + duration - 0.35);
            engGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
            engLp.connect(engGain);
            engGain.connect(c._bus);

            for (const [type, mult] of [['sawtooth', 1.0], ['triangle', 0.5], ['sawtooth', 1.505]]) {
                const osc = c.createOscillator();
                osc.type = type;
                osc.frequency.setValueAtTime(66 * mult, now);
                osc.frequency.exponentialRampToValueAtTime(178 * mult, now + 0.36);
                osc.frequency.linearRampToValueAtTime(192 * mult, now + duration - 0.36);
                osc.frequency.exponentialRampToValueAtTime(74 * mult, now + duration);
                osc.connect(engLp);
                osc.start(now);
                trackBenchNode(osc, engGain, duration + 0.04);
            }

            // 2. V0.6 Tire screech layered over rear-wheel spin
            const sqBuf = ensureBenchSquealBuf(c);
            const sqSrc = c.createBufferSource();
            sqSrc.buffer = sqBuf;
            sqSrc.loop = true;
            sqSrc.playbackRate.setValueAtTime(0.92, now + 0.08);
            sqSrc.playbackRate.linearRampToValueAtTime(1.08, now + 0.55);
            sqSrc.playbackRate.linearRampToValueAtTime(0.96, now + duration);

            const sqFilter = c.createBiquadFilter();
            sqFilter.type = 'lowpass';
            sqFilter.frequency.value = 5400;

            const sqGain = c.createGain();
            sqGain.gain.setValueAtTime(0.0001, now);
            sqGain.gain.setValueAtTime(0.0001, now + 0.08);
            sqGain.gain.exponentialRampToValueAtTime(0.36 * lvl, now + 0.24);
            sqGain.gain.setValueAtTime(0.32 * lvl, now + duration - 0.35);
            sqGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

            sqSrc.connect(sqFilter);
            sqFilter.connect(sqGain);
            sqGain.connect(c._bus);
            sqSrc.start(now + 0.06);
            trackBenchNode(sqSrc, sqGain, duration + 0.04);
            });
        }

        function playBenchBrakeCheck(spinDuration = 0.85, stopDuration = 0.72) {
            withRunningAudio(c => {
            stopBenchAudio();
            const now = c.currentTime;
            const brakeAt = now + spinDuration;
            const stopDur = Math.max(0.28, Math.min(1.65, stopDuration));

            // 1. Dyno roller spin-up whirr before brake clamp
            const rollerSrc = c.createBufferSource();
            rollerSrc.buffer = noiseBuffer;
            rollerSrc.loop = true;
            const rollerBp = c.createBiquadFilter();
            rollerBp.type = 'bandpass';
            rollerBp.Q.value = 2.4;
            rollerBp.frequency.setValueAtTime(170, now);
            rollerBp.frequency.exponentialRampToValueAtTime(520, brakeAt);
            rollerBp.frequency.exponentialRampToValueAtTime(110, brakeAt + stopDur);

            const rollerGain = c.createGain();
            rollerGain.gain.setValueAtTime(0.0001, now);
            rollerGain.gain.exponentialRampToValueAtTime(0.18, now + 0.24);
            rollerGain.gain.setValueAtTime(0.18, brakeAt);
            rollerGain.gain.exponentialRampToValueAtTime(0.0001, brakeAt + stopDur);

            rollerSrc.connect(rollerBp);
            rollerBp.connect(rollerGain);
            rollerGain.connect(c._bus);
            rollerSrc.start(now);
            trackBenchNode(rollerSrc, rollerGain, spinDuration + stopDur + 0.04);

            // 2. V0.6 Tire screech right when brakes clamp until wheels stop
            const sqBuf = ensureBenchSquealBuf(c);
            const sqSrc = c.createBufferSource();
            sqSrc.buffer = sqBuf;
            sqSrc.loop = true;
            sqSrc.playbackRate.setValueAtTime(1.06, brakeAt);
            sqSrc.playbackRate.exponentialRampToValueAtTime(0.74, brakeAt + stopDur);

            const sqFilter = c.createBiquadFilter();
            sqFilter.type = 'lowpass';
            sqFilter.frequency.value = 5400;

            const sqGain = c.createGain();
            sqGain.gain.setValueAtTime(0.0001, brakeAt);
            sqGain.gain.exponentialRampToValueAtTime(0.38, brakeAt + 0.04);
            sqGain.gain.setValueAtTime(0.32, brakeAt + stopDur * 0.65);
            sqGain.gain.exponentialRampToValueAtTime(0.0001, brakeAt + stopDur);

            sqSrc.connect(sqFilter);
            sqFilter.connect(sqGain);
            sqGain.connect(c._bus);
            sqSrc.start(brakeAt);
            trackBenchNode(sqSrc, sqGain, spinDuration + stopDur + 0.04);
            });
        }

        return {
            unlock,
            setEnabled,
            updateDrive,
            silenceContinuous,
            stopBenchAudio,
            playCountdown,
            resetCountdown,
            playTimingLine,
            playBrakePedal,
            playBump,
            playTouchdown,
            playImpact,
            playResult,
            playPartClick,
            playBenchRoll,
            playBenchBurnout,
            playBenchBrakeCheck
        };
    }

    window.createGameAudio = createGameAudio;
})();
