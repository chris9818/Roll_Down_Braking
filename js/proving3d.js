// Rollamatic Real-Time 3D Proving Ground Engine (Three.js WebGL2/WebGL1)
// Driven directly by the existing deterministic simulation state in demo.html.
(function () {
    'use strict';
    if (typeof THREE === 'undefined') return;

    const RAMP_X_SCALE = 0.075;
    const RAMP_Y_SCALE = 0.068; // Tall ~13.8 m roller-coaster launch tower
    const TRACK_HALF_W = 2.65;
    const CURB_H = 0.72;
    const CURB_W = 0.55;
    const METERS_TO_3D = 0.75; // Balanced strip scale matched to true 3D arc-length exit speed
    const RAMP_END_X = 25 * RAMP_X_SCALE; // 1.875 (exact amber 0 m timing line)
    const AXLE_HALF = 1.38;
    const WHEEL_HALF_TRACK = 1.28;
    const TIRE_R = 0.62;

    function makeNoiseTexture(baseHex, grainAlpha, streakAlpha, repeatX, repeatY, wetSheen) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, 256, 256);
        let seed = 1337;
        const rand = () => {
            seed = (seed * 16807) % 2147483647;
            return (seed - 1) / 2147483646;
        };
        for (let i = 0; i < 4200; i++) {
            const x = rand() * 256;
            const y = rand() * 256;
            const s = 1 + rand() * 2.2;
            ctx.fillStyle = rand() > 0.5
                ? `rgba(255,255,255,${grainAlpha * rand()})`
                : `rgba(0,0,0,${grainAlpha * 1.35 * rand()})`;
            ctx.fillRect(x, y, s, s);
        }
        if (streakAlpha > 0) {
            for (let i = 0; i < 18; i++) {
                const y = rand() * 256;
                ctx.fillStyle = `rgba(0,0,0,${streakAlpha * (0.4 + 0.6 * rand())})`;
                ctx.fillRect(0, y, 256, 2 + rand() * 5);
            }
        }
        if (wetSheen) {
            const g = ctx.createLinearGradient(0, 0, 0, 256);
            g.addColorStop(0, 'rgba(180,220,255,0.08)');
            g.addColorStop(0.5, 'rgba(255,255,255,0.02)');
            g.addColorStop(1, 'rgba(160,205,245,0.09)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 256, 256);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = 4;
        tex.encoding = THREE.sRGBEncoding;
        return tex;
    }

    function makeSignageTexture() {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 384;
        const ctx = c.getContext('2d');
        // Matte steel industrial panel with subtle vertical seam & rivets
        const grad = ctx.createLinearGradient(0, 0, 0, 384);
        grad.addColorStop(0, '#36414e');
        grad.addColorStop(1, '#262f39');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 384);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 4;
        ctx.strokeRect(14, 14, 484, 356);
        // Corner bolts
        ctx.fillStyle = '#536273';
        for (const bx of [28, 484]) {
            for (const by of [28, 192, 356]) {
                ctx.beginPath();
                ctx.arc(bx, by, 5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        // Original Rollamatic geometric wheel + speed-chevron mark (no M-stripes)
        ctx.save();
        ctx.translate(256, 128);
        ctx.strokeStyle = '#5ca9ff';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(-28, 0, 32, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#e2ebf4';
        ctx.beginPath();
        ctx.arc(-28, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(4, -26);
        ctx.lineTo(44, -26);
        ctx.lineTo(68, 0);
        ctx.lineTo(44, 26);
        ctx.lineTo(4, 26);
        ctx.lineTo(28, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#f1f5f9';
        ctx.font = 'italic 900 54px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ROLLAMATIC', 256, 242);

        ctx.fillStyle = '#9bb0c4';
        ctx.font = '700 22px system-ui, -apple-system, sans-serif';
        ctx.fillText('—  PROVING GROUND  —', 256, 286);

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 4;
        return tex;
    }

    function makeCurbLabelTexture(text) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 96;
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 256, 96);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 54px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 128, 52);
        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 4;
        return tex;
    }

    function makeSkyDome(topHex, midHex, botHex) {
        const c = document.createElement('canvas');
        c.width = 32;
        c.height = 256;
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0.0, topHex);
        g.addColorStop(0.45, midHex);
        g.addColorStop(0.58, botHex);
        g.addColorStop(1.0, botHex);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 32, 256);
        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        return tex;
    }

    function build3DSuv() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);
        const suvShell = new THREE.Group();
        const vanShell = new THREE.Group();
        suvShell.visible = false; // Default vehicle is Test Van; Trail SUV unlocks via progression
        vanShell.visible = true;
        bodyGroup.add(suvShell);
        bodyGroup.add(vanShell);

        const whiteBody = new THREE.MeshStandardMaterial({color: 0xf1f5fa, roughness: 0.34, metalness: 0.12});
        const blueAccent = new THREE.MeshStandardMaterial({color: 0x2f6ea8, roughness: 0.42, metalness: 0.22});
        const vanBlue = new THREE.MeshStandardMaterial({color: 0x0462ef, roughness: 0.36, metalness: 0.14});
        const vanRed = new THREE.MeshStandardMaterial({color: 0xff0309, roughness: 0.40, metalness: 0.12});
        const redAccent = new THREE.MeshStandardMaterial({color: 0xe02832, roughness: 0.36, metalness: 0.16});
        const graphite = new THREE.MeshStandardMaterial({color: 0x2d3642, roughness: 0.62, metalness: 0.30});
        const darkMetal = new THREE.MeshStandardMaterial({color: 0x1e252e, roughness: 0.50, metalness: 0.50});
        const silverMetal = new THREE.MeshStandardMaterial({color: 0xc8d3de, roughness: 0.28, metalness: 0.78});
        const glassMat = new THREE.MeshStandardMaterial({color: 0x192a3d, roughness: 0.14, metalness: 0.58});
        const headlightMat = new THREE.MeshStandardMaterial({
            color: 0xfff8e6, emissive: 0xfff1c2, emissiveIntensity: 0.95, roughness: 0.15
        });
        const brakeMat = new THREE.MeshStandardMaterial({
            color: 0x991b1b, emissive: 0xdc2626, emissiveIntensity: 0.18, roughness: 0.25
        });
        const rubberMat = new THREE.MeshStandardMaterial({color: 0x181c22, roughness: 0.88, metalness: 0.05});
        const addMesh = (parent, geom, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) => {
            const m = new THREE.Mesh(geom, mat);
            m.position.set(x, y, z);
            m.rotation.set(rx, ry, rz);
            m.castShadow = shadow;
            m.receiveShadow = shadow;
            parent.add(m);
            return m;
        };

        // ── 1. UNLOCKABLE TRAIL SUV SHELL (higher ground clearance) ───────────────
        // Chassis ladder frame & skid plate
        addMesh(suvShell, new THREE.BoxGeometry(3.85, 0.28, 1.48), graphite, 0, 0.66, 0);
        addMesh(suvShell, new THREE.BoxGeometry(0.45, 0.26, 1.88), darkMetal, 2.02, 0.72, 0); // front bumper
        addMesh(suvShell, new THREE.BoxGeometry(0.32, 0.26, 1.86), darkMetal, -1.98, 0.74, 0); // rear bumper
        // Front red recovery tow hooks
        for (const sz of [-0.55, 0.55]) {
            addMesh(suvShell, new THREE.TorusGeometry(0.085, 0.03, 8, 14), redAccent, 2.24, 0.66, sz, 0, Math.PI / 2, 0);
        }

        // Main lower rocker (slate-blue accent) + upper off-white sculpted body
        addMesh(suvShell, new THREE.BoxGeometry(3.78, 0.34, 1.82), blueAccent, 0.02, 0.92, 0);
        addMesh(suvShell, new THREE.BoxGeometry(3.74, 0.44, 1.86), whiteBody, 0.02, 1.24, 0);
        // Sculpted hood & front nose slope
        addMesh(suvShell, new THREE.BoxGeometry(1.38, 0.14, 1.72), whiteBody, 1.18, 1.48, 0, 0, 0, -0.05);
        // Subtle red side stripe accent on door beltline (single horizontal accent)
        addMesh(suvShell, new THREE.BoxGeometry(2.1, 0.06, 1.89), redAccent, -0.15, 1.11, 0);

        // Fender flares over all 4 wheel arches (clear of wide tires & steering)
        for (const ax of [-AXLE_HALF, AXLE_HALF]) {
            for (const sz of [-1.08, 1.08]) {
                addMesh(suvShell, new THREE.BoxGeometry(1.24, 0.12, 0.36), graphite, ax, 1.30, sz);
            }
        }

        // Front grille & round headlights
        addMesh(suvShell, new THREE.BoxGeometry(0.12, 0.34, 1.46), darkMetal, 1.89, 1.22, 0);
        for (let g = -2; g <= 2; g++) {
            addMesh(suvShell, new THREE.BoxGeometry(0.14, 0.26, 0.07), silverMetal, 1.90, 1.22, g * 0.17);
        }
        for (const sz of [-0.62, 0.62]) {
            addMesh(suvShell, new THREE.CylinderGeometry(0.14, 0.14, 0.1, 16), headlightMat, 1.91, 1.23, sz, 0, 0, Math.PI / 2);
            addMesh(suvShell, new THREE.BoxGeometry(0.1, 0.18, 0.24), brakeMat, -1.86, 1.22, sz);
        }

        // Cabin greenhouse (sloped windshield, side windows, roof, pillars)
        addMesh(suvShell, new THREE.BoxGeometry(2.05, 0.64, 1.58), glassMat, -0.45, 1.76, 0);
        addMesh(suvShell, new THREE.BoxGeometry(0.12, 0.68, 1.56), glassMat, 0.64, 1.75, 0, 0, 0, 0.24);
        addMesh(suvShell, new THREE.BoxGeometry(2.12, 0.12, 1.66), whiteBody, -0.50, 2.10, 0);
        for (const sz of [-0.80, 0.80]) {
            addMesh(suvShell, new THREE.BoxGeometry(0.12, 0.68, 0.10), whiteBody, 0.62, 1.75, sz, 0, 0, 0.24);
            addMesh(suvShell, new THREE.BoxGeometry(0.12, 0.64, 0.10), graphite, -0.32, 1.76, sz);
            addMesh(suvShell, new THREE.BoxGeometry(0.16, 0.64, 0.10), whiteBody, -1.42, 1.76, sz);
            addMesh(suvShell, new THREE.BoxGeometry(0.18, 0.14, 0.16), whiteBody, 0.42, 1.56, sz * 1.18);
        }
        addMesh(suvShell, new THREE.BoxGeometry(0.18, 0.12, 1.26), darkMetal, 0.46, 2.22, 0);
        addMesh(suvShell, new THREE.BoxGeometry(0.06, 0.08, 1.16), headlightMat, 0.55, 2.22, 0);

        // Test van. Extrude simple side silhouettes across the vehicle width.
        function panel(points, depth, material, z = 0, bevel = 0) {
            const shape = new THREE.Shape(points.map(([x,y]) => new THREE.Vector2(x,y)));
            const geometry = new THREE.ExtrudeGeometry(shape, {
                depth, bevelEnabled: bevel > 0, bevelSegments: 1,
                bevelSize: bevel, bevelThickness: bevel
            });
            return addMesh(vanShell, geometry, material, 0, 0, z - depth / 2);
        }
        // Lower underbody frame & low-slung side rocker sill (visibly lower ground clearance than SUV!)
        addMesh(vanShell, new THREE.BoxGeometry(3.86, 0.19, 1.02), graphite, -0.02, 0.49, 0);
        addMesh(vanShell, new THREE.BoxGeometry(1.30, 0.14, 1.86), darkMetal, 0.0, 0.44, 0); // low center rocker step
        // Chunky dark charcoal front & rear bumpers + twin red-orange front tow rings
        addMesh(vanShell, new THREE.BoxGeometry(0.23, 0.28, 1.77), graphite, 2.115, 0.56, 0);
        addMesh(vanShell, new THREE.BoxGeometry(0.20, 0.28, 1.77), graphite, -2.08, 0.56, 0);
        for (const sz of [-0.56, 0.56]) {
            addMesh(vanShell, new THREE.TorusGeometry(0.09, 0.034, 8, 16), vanRed, 2.24, 0.53, sz, 0, Math.PI / 2, 0);
        }

        // Recess the wheel wells behind the paint. The arch lip overlaps the cut edge.
        const wellR = TIRE_R + 0.08;
        const wellX = y => AXLE_HALF - Math.sqrt(wellR ** 2 - (y - TIRE_R) ** 2);
        const wellTop = x => TIRE_R + Math.sqrt(wellR ** 2 - (Math.abs(x) - AXLE_HALF) ** 2);
        const crown = side => Array.from({length: 9}, (_, i) => {
            const x = side * AXLE_HALF + (i - 4) * 0.15;
            return [x, wellTop(x)];
        });
        for (const side of [-1,1]) {
            addMesh(vanShell, new THREE.BoxGeometry(1.24,0.72,1.10), graphite,
                side * 1.34, 0.92, 0);
        }
        addMesh(vanShell, new THREE.BoxGeometry(0.12,0.11,1.66), vanBlue, 1.94,0.75,0);
        // The stripe rises just before the rear opening.
        const belt = dy => [[-wellX(1.08+dy),1.08+dy],[-0.69,1.08+dy],
            [-0.49,1+dy],[wellX(1+dy),1+dy]];
        panel([[-wellX(0.54),0.54],[wellX(0.54),0.54],[wellX(0.75),0.75],
            ...belt(-0.10).reverse(),[-wellX(0.80),0.80]], 1.86, vanBlue);
        panel([...crown(-1).slice(0,-1),...belt(-0.10),[wellX(1.03),1.03],...crown(1),
            [1.98,1.29],[1.91,1.36],[1.32,1.46],[-1.92,1.46],[-1.98,1.40]], 1.86, whiteBody);
        panel([...belt(-0.035),...belt(0.055).reverse()], 1.87, vanRed);

        panel([[-1.93,1.44],[1.34,1.44],[1.03,2.26],[-1.78,2.26]], 1.81, whiteBody);
        panel([[-1.76,2.27],[1.01,2.27],[0.97,2.32],[-1.72,2.32]], 1.76, whiteBody, 0, 0.025);

        // Keep the trim inboard of the widest tire during vertical suspension travel.
        const trimDepth = 0.052;
        const trimZ = 0.925 + trimDepth / 2;
        for (const ax of [-AXLE_HALF, AXLE_HALF]) {
            const arc = radius => Array.from({length: 13}, (_, i) => {
                const angle = Math.PI * i / 12;
                return [ax + radius * Math.cos(angle), TIRE_R + radius * Math.sin(angle)];
            });
            const outline = [...arc(TIRE_R + 0.115), ...arc(TIRE_R + 0.055).reverse()];
            for (const side of [-1,1]) panel(outline, trimDepth, graphite, side * trimZ, 0.005);
        }

        // Van fascia: horizontal louvers, broad lenses and amber corner markers.
        const amberLens = new THREE.MeshStandardMaterial({
            color: 0xff7908, emissive: 0xff5200, emissiveIntensity: 0.45, roughness: 0.3
        });
        addMesh(vanShell, new THREE.BoxGeometry(0.14, 0.44, 1.74), whiteBody, 1.94, 1.02, 0);
        addMesh(vanShell, new THREE.BoxGeometry(0.06, 0.28, 1.78), darkMetal, 2.02, 1.065, 0);
        for (const y of [1.02, 1.11]) {
            addMesh(vanShell, new THREE.BoxGeometry(0.035, 0.028, 0.82), graphite, 2.06, y, 0);
        }
        for (const side of [-1, 1]) {
            const sz = side * 0.63;
            addMesh(vanShell, new THREE.BoxGeometry(0.045, 0.17, 0.30), headlightMat, 2.055, 1.065, side * 0.605);
            addMesh(vanShell, new THREE.BoxGeometry(0.075, 0.17, 0.09), amberLens, 2.04, 1.065, side * 0.84);
            addMesh(vanShell, new THREE.BoxGeometry(0.10, 0.28, 0.22), brakeMat, -1.96, 1.08, sz);
        }

        // Glass follows the rake of the cabin at both ends.
        addMesh(vanShell, new THREE.BoxGeometry(0.028, 0.74, 1.66), glassMat, 1.19, 1.85, 0, 0, 0, 0.361);
        addMesh(vanShell, new THREE.BoxGeometry(0.03, 0.62, 1.56), glassMat, -1.86, 1.85, 0, 0, 0, -0.181);
        for (const side of [-1,1]) {
            const z = side * 0.91;
            for (const [left,bottom,top,inset] of [[-1.75,-1.02,-1.02,0.10],
                    [-0.91,0.015,0.015,0],[0.23,1.17,0.96,0]]) {
                panel([[left,1.56],[bottom,1.56],[top,2.16],[left+inset,2.16]],
                    0.012, glassMat, z, 0.008);
            }
            for (const x of [-0.10,0.36])
                addMesh(vanShell, new THREE.BoxGeometry(0.24,0.065,0.05), darkMetal, x,1.33,side*0.95);
            addMesh(vanShell, new THREE.BoxGeometry(0.18,0.23,0.14), whiteBody, 1.07,1.62,side*1.10);
            addMesh(vanShell, new THREE.BoxGeometry(0.07,0.07,0.22), graphite, 1.07,1.54,side*1.0);
        }

        // Future levels can request vehicleType: 'vanLuggage' without changing the base van.
        const roofKit = new THREE.Group();
        roofKit.name = 'vanLuggage';
        roofKit.visible = false;
        vanShell.add(roofKit);

        // Roof rack tubular rails + stanchions + crossbars
        for (const sz of [-0.74, 0.74]) {
            addMesh(roofKit, new THREE.BoxGeometry(2.38, 0.075, 0.075), graphite, -0.54, 2.46, sz);
            for (const sx of [-1.66, -0.60, 0.56]) {
                addMesh(roofKit, new THREE.BoxGeometry(0.08, 0.20, 0.075), graphite, sx, 2.36, sz);
            }
        }
        for (const cx of [-1.42, -0.82, -0.22, 0.36]) {
            addMesh(roofKit, new THREE.BoxGeometry(0.07, 0.05, 1.46), darkMetal, cx, 2.43, 0);
        }

        // 3 warm-glowing rectangular roof auxiliary work lights at the front of the roof
        for (const sz of [-0.38, 0, 0.38]) {
            addMesh(roofKit, new THREE.BoxGeometry(0.20, 0.23, 0.30), graphite, 0.76, 2.46, sz);
            addMesh(roofKit, new THREE.BoxGeometry(0.05, 0.12, 0.24), headlightMat, 0.87, 2.46, sz, 0, 0, 0, false);
        }

        // Red strapped utility/fuel case + white chamfered roof cargo box on the rack
        addMesh(roofKit, new THREE.BoxGeometry(0.86, 0.28, 0.44), vanRed, -1.04, 2.54, 0.36);
        for (const sx of [-1.24, -0.84]) {
            addMesh(roofKit, new THREE.BoxGeometry(0.06, 0.30, 0.47), darkMetal, sx, 2.54, 0.36);
        }
        addMesh(roofKit, new THREE.BoxGeometry(1.06, 0.30, 0.62), whiteBody, -0.64, 2.56, -0.26);
        addMesh(roofKit, new THREE.BoxGeometry(0.94, 0.08, 0.50), whiteBody, -0.64, 2.74, -0.26);

        // Shared amber ESC intervention beacon bar
        const escMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0, roughness: 0.25
        });
        const escMesh = addMesh(bodyGroup, new THREE.BoxGeometry(0.24, 0.10, 0.92), escMat, -0.10, 2.39, 0, 0, 0, 0, false);
        escMesh.visible = false;

        // Coil-over suspension struts & axles (visible inside wheel wells)
        for (const ax of [-AXLE_HALF, AXLE_HALF]) {
            addMesh(root, new THREE.CylinderGeometry(0.07, 0.07, WHEEL_HALF_TRACK * 1.9, 10), darkMetal, ax, TIRE_R, 0, Math.PI / 2, 0, 0);
            for (const sz of [-0.72, 0.72]) {
                addMesh(bodyGroup, new THREE.CylinderGeometry(0.06, 0.06, 0.50, 8), silverMetal, ax, 0.86, sz);
                addMesh(bodyGroup, new THREE.CylinderGeometry(0.11, 0.11, 0.32, 8), redAccent, ax, 0.88, sz);
            }
        }

        // Sweep the tread cross-section around the axle. Rubber, groove walls and
        // groove floors are one continuous skin, including across the angular seam.
        const roadTreads = new Map();
        function roadTreadGeometry(type, width) {
            if (roadTreads.has(type)) return roadTreads.get(type);
            const winter = type === 'winter';
            const allSeason = type === 'allSeason';
            const sport = type === 'sport';
            const grooves = winter ? [0] : allSeason ? [-0.27, -0.09, 0.09, 0.27] : sport ? [-0.19, 0.19] : [-0.24, 0, 0.24];
            const profile = [[-0.5, 0.034], [-0.45, 0.008], [-0.39, 0],
                             [0.39, 0], [0.45, 0.008], [0.5, 0.034]];
            for (const center of grooves) {
                const half = winter ? 0.016 : allSeason ? 0.022 : 0.028;
                profile.push([center - half, 0], [center - half * 0.6, 0.022],
                             [center + half * 0.6, 0.022], [center + half, 0]);
            }
            profile.sort((a, b) => a[0] - b[0]);
            const repeats = winter ? 26 : allSeason ? 24 : sport ? 16 : 24;
            // Fraction of a tread pitch and local cut depth. Winter & All-season include secondary water/snow sipes.
            const cuts = [[0, 0.021], [0.07, 0], [0.44, 0], [0.49, winter ? 0.008 : allSeason ? 0.005 : 0],
                          [0.54, 0], [0.93, 0]];
            const positions = [], colors = [], indices = [];
            for (let pitch = 0; pitch < repeats; pitch++) {
                for (const [phase, cut] of cuts) {
                    for (const [across, groove] of profile) {
                        const shoulder = Math.min(1, Math.max(0, (Math.abs(across) - 0.25) / 0.14));
                        const sweep = winter ? Math.abs(across) * 1.5 : allSeason ? Math.abs(across) * 1.05 : across * 0.65;
                        const depth = winter ? cut : allSeason ? cut * (0.45 + 0.55 * shoulder) : sport ? cut * (1 - shoulder) * 0.45 : cut * shoulder;
                        const radius = TIRE_R - groove - depth;
                        const angle = 2 * Math.PI * (pitch + phase + sweep) / repeats;
                        positions.push(radius * Math.cos(angle), radius * Math.sin(angle), across * width);
                        const shade = 1 - Math.min(0.6, (depth + (Math.abs(across) < 0.4 ? groove : 0)) * 24);
                        colors.push(shade, shade, shade);
                    }
                }
            }
            const stride = profile.length, rows = repeats * cuts.length;
            for (let row = 0; row < rows; row++) {
                const next = (row + 1) % rows;
                for (let col = 0; col < stride - 1; col++) {
                    const a = row * stride + col, b = next * stride + col;
                    indices.push(a, b, a + 1, b, b + 1, a + 1);
                }
            }
            const mesh = new THREE.BufferGeometry();
            mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            mesh.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
            mesh.setIndex(indices);
            mesh.computeVertexNormals();
            roadTreads.set(type, mesh);
            return mesh;
        }

        function buildWheelVariant(type, rimMat, darkMat, capMat, caliperMat) {
            const group = new THREE.Group();
            const width = type === 'sport' ? 0.56 : type === 'offRoad' ? 0.53 : type === 'winter' ? 0.49 : type === 'allSeason' ? 0.485 : 0.48;
            const rubberHex = type === 'sport' ? 0x15181c : 0x101216;
            const sideMat = new THREE.MeshStandardMaterial({
                color: rubberHex,
                flatShading: type === 'offRoad',
                roughness: type === 'sport' ? 0.68 : 0.88,
                metalness: 0.04
            });
            const carcassR = TIRE_R - (type === 'offRoad' ? 0.032 : 0.038);
            const tire = new THREE.Mesh(
                new THREE.CylinderGeometry(carcassR, carcassR, width, 32, 1, false), sideMat
            );
            tire.rotation.x = Math.PI / 2;
            tire.castShadow = true;
            tire.receiveShadow = true;
            group.add(tire);

            // Rounded pneumatic shoulder bevels + recessed sidewall contour ring on all tire types
            const rimRatio = type === 'sport' ? 0.72 : type === 'offRoad' ? 0.50 : type === 'winter' ? 0.57 : type === 'allSeason' ? 0.60 : 0.61;
            const rimR = TIRE_R * rimRatio;
            const midSideR = (carcassR + rimR) * 0.52;
            for (const sz of [-1, 1]) {
                const shoulder = new THREE.Mesh(
                    new THREE.TorusGeometry(carcassR - 0.032, 0.036, 10, 32),
                    sideMat
                );
                shoulder.position.z = sz * (width * 0.455);
                group.add(shoulder);
                // Subtle pneumatic sidewall bulge ring so the sidewall never looks like a flat disc
                const bulge = new THREE.Mesh(
                    new THREE.TorusGeometry(midSideR, (carcassR - rimR) * 0.24, 10, 32),
                    sideMat
                );
                bulge.scale.set(1, 1, 0.42);
                bulge.position.z = sz * (width * 0.485);
                group.add(bulge);
            }

            if (type === 'offRoad') {
                // Mold two staggered rows into the casing. Each bar follows the crown
                // and tapers into the shoulder; all bars share one draw call.
                const positions = [];
                const indices = [];
                const pitch = 2 * Math.PI / 20;
                for (let row = 0; row < 20; row++) {
                    for (const side of [-1, 1]) {
                        const start = pitch * (row + (side > 0 ? 0.5 : 0));
                        const first = positions.length / 3;
                        // Cross-section stations: axial offset, radius, sweep, half-length in pitches.
                        for (const [z, radius, sweep, span] of [
                            [0.006, TIRE_R - 0.007, 0, 0.24],
                            [width * 0.17, TIRE_R, 0.12, 0.34],
                            [width * 0.40, TIRE_R - 0.003, 0.25, 0.34],
                            [width * 0.49, carcassR + 0.012, 0.29, 0.27],
                            [width * 0.51, carcassR - 0.014, 0.30, 0.21]
                        ]) {
                            for (const [r, halfSpan] of [
                                [carcassR - 0.026, span + 0.035],
                                [radius, span], [radius, -span],
                                [carcassR - 0.026, -span - 0.035]
                            ]) {
                                const angle = start + pitch * (sweep + halfSpan);
                                positions.push(r * Math.cos(angle), r * Math.sin(angle), side * z);
                            }
                        }
                        function quad(a, b, c, d) {
                            const face = side > 0 ? [a,c,b,a,d,c] : [a,b,c,a,c,d];
                            for (const vertex of face) indices.push(first + vertex);
                        }
                        for (let station = 0; station < 4; station++) {
                            for (let edge = 0; edge < 3; edge++) {
                                const v = station * 4 + edge;
                                quad(v, v + 1, v + 5, v + 4);
                            }
                        }
                        quad(3, 2, 1, 0);
                        quad(16, 17, 18, 19);
                    }
                }
                const geometry = new THREE.BufferGeometry();
                geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
                geometry.setIndex(indices);
                geometry.computeVertexNormals();
                const tread = new THREE.Mesh(geometry, sideMat);
                tread.castShadow = tread.receiveShadow = true;
                group.add(tread);
            } else {
                const rubber = sideMat.clone();
                rubber.vertexColors = true;
                const tread = new THREE.Mesh(roadTreadGeometry(type, width), rubber);
                tread.castShadow = tread.receiveShadow = true;
                group.add(tread);
            }

            // Distinct rim proportions & spoke geometry per tire class
            const rimW = width + 0.022;

            // Outer alloy lip
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, rimW, 24), rimMat);
            rim.rotation.x = Math.PI / 2;
            group.add(rim);

            // Recessed dark inner barrel
            const barrelR = rimR * (type === 'sport' ? 0.86 : 0.79);
            const rimCore = new THREE.Mesh(new THREE.CylinderGeometry(barrelR, barrelR, rimW + 0.012, 20), darkMat);
            rimCore.rotation.x = Math.PI / 2;
            group.add(rimCore);

            if (type === 'sport') {
                // Red performance brake caliper peeking behind thin low-profile sport spokes
                const cal = new THREE.Mesh(new THREE.BoxGeometry(rimR * 0.36, rimR * 0.52, rimW * 0.96), caliperMat);
                cal.position.set(rimR * 0.44, 0, 0);
                group.add(cal);
                // 6 sleek thin performance spokes
                for (let s = 0; s < 3; s++) {
                    const spoke = new THREE.Mesh(new THREE.BoxGeometry(rimR * 1.82, 0.068, rimW + 0.022), rimMat);
                    spoke.rotation.z = (s * Math.PI) / 3;
                    group.add(spoke);
                }
            } else if (type === 'allSeason') {
                // All-season: sleek split 5-twin-spoke touring alloy
                for (let s = 0; s < 5; s++) {
                    const baseA = (s / 5) * Math.PI * 2;
                    for (const off of [-0.14, 0.14]) {
                        const a = baseA + off;
                        const spoke = new THREE.Mesh(new THREE.BoxGeometry(rimR * 0.90, 0.056, rimW + 0.022), rimMat);
                        spoke.position.set(Math.cos(a) * rimR * 0.45, Math.sin(a) * rimR * 0.45, 0);
                        spoke.rotation.z = a;
                        group.add(spoke);
                    }
                }
            } else if (type === 'winter') {
                // 5 sturdy winter alloy spokes
                for (let s = 0; s < 5; s++) {
                    const a = (s / 5) * Math.PI * 2;
                    const spoke = new THREE.Mesh(new THREE.BoxGeometry(rimR * 0.92, 0.095, rimW + 0.022), rimMat);
                    spoke.position.set(Math.cos(a) * rimR * 0.44, Math.sin(a) * rimR * 0.44, 0);
                    spoke.rotation.z = a;
                    group.add(spoke);
                }
            } else if (type === 'offRoad') {
                // Rugged beadlock ring bolts + 6 thick off-road spokes
                for (let s = 0; s < 3; s++) {
                    const spoke = new THREE.Mesh(new THREE.BoxGeometry(rimR * 1.72, 0.105, rimW + 0.022), rimMat);
                    spoke.rotation.z = (s * Math.PI) / 3;
                    group.add(spoke);
                }
                for (let b = 0; b < 10; b++) {
                    const a = (b / 10) * Math.PI * 2;
                    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, rimW + 0.032, 6), darkMat);
                    bolt.rotation.x = Math.PI / 2;
                    bolt.position.set(Math.cos(a) * (rimR * 0.90), Math.sin(a) * (rimR * 0.90), 0);
                    group.add(bolt);
                }
            } else {
                // Summer: clean 6-spoke highway alloy
                for (let s = 0; s < 3; s++) {
                    const spoke = new THREE.Mesh(new THREE.BoxGeometry(rimR * 1.78, 0.088, rimW + 0.022), rimMat);
                    spoke.rotation.z = (s * Math.PI) / 3;
                    group.add(spoke);
                }
            }

            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, rimW + 0.04, 14), capMat);
            cap.rotation.x = Math.PI / 2;
            group.add(cap);
            return group;
        }

        // 4 Rotating 3D wheels with instant-switchable Summer / All-season / Winter / Off-road / Sport models
        const wheels = [];
        const wheelVariants = [];
        const frontWheelPivots = [];
        // One instanced mesh per wheel. Alternate the link tilt so adjacent rings interlock.
        function makeSnowChains() {
            const link = new THREE.TorusGeometry(0.024, 0.009, 4, 8);
            const steel = new THREE.MeshStandardMaterial({color: 0xc5d4e3, metalness: 0.4, roughness: 0.42});
            const runs = 10;
            const chains = new THREE.InstancedMesh(link, steel, runs * (8 + 9));
            chains.name = 'Snow chains';
            const pose = new THREE.Object3D();
            let index = 0;
            function span(a, b, normal, step) {
                const along = b.clone().sub(a);
                const length = along.length();
                along.normalize();
                const across = normal.clone().cross(along).normalize();
                pose.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
                    along, across, along.clone().cross(across)));
                pose.rotateX(step % 2 ? 0.82 : -0.55);
                pose.position.lerpVectors(a, b, 0.5);
                pose.scale.set(length / 0.043, 1, 1);
                pose.updateMatrix();
                chains.setMatrixAt(index++, pose.matrix);
            }
            const pitch = 2 * Math.PI / runs;
            const point = (angle, r, z) => new THREE.Vector3(r*Math.cos(angle), r*Math.sin(angle), z);
            for (let i = 0; i < runs; i++) {
                const angle = i * pitch;
                for (const side of [-1, 1]) {
                    const ring = j => point(angle + j*pitch/4, 0.49, side*0.274);
                    for (let j = 0; j < 4; j++)
                        span(ring(j), ring(j+1), new THREE.Vector3(0,0,side), j);
                }
                // Cross each shoulder, then the tread, in wheel-local coordinates.
                const path = [[0.49,-0.274],[0.565,-0.274],[0.625,-0.218],
                    [0.632,-0.132],[0.632,-0.044],[0.632,0.044],[0.632,0.132],
                    [0.625,0.218],[0.565,0.274],[0.49,0.274]];
                const points = path.map(([r,z]) => point(angle,r,z));
                for (let j = 0; j < points.length-1; j++)
                    span(points[j], points[j+1], point(angle,1,(path[j][1]+path[j+1][1])*2), j);
            }
            return chains;
        }
        let chainTemplate;
        const tireTypes = ['summer', 'allSeason', 'winter', 'offRoad', 'sport'];
        for (const ax of [-AXLE_HALF, AXLE_HALF]) {
            const isFront = ax === AXLE_HALF;
            for (const sz of [-WHEEL_HALF_TRACK, WHEEL_HALF_TRACK]) {
                const wGroup = new THREE.Group();
                if (isFront) {
                    const pivot = new THREE.Group();
                    pivot.position.set(ax, TIRE_R, sz);
                    root.add(pivot);
                    pivot.add(wGroup);
                    frontWheelPivots.push(pivot);
                } else {
                    wGroup.position.set(ax, TIRE_R, sz);
                    root.add(wGroup);
                }
                const variantMap = {};
                for (const tKey of tireTypes) {
                    const v = buildWheelVariant(tKey, silverMetal, darkMetal, graphite, redAccent);
                    v.visible = tKey === 'summer';
                    wGroup.add(v);
                    variantMap[tKey] = v;
                }
                wheelVariants.push(variantMap);
                wheels.push(wGroup);
            }
        }

        let currentTireType = 'summer';
        let currentVehicle = 'van';
        function setTireType(type, rimColor) {
            const chained = type === 'snowChains';
            const key = chained ? 'winter' : tireTypes.includes(type) ? type : 'summer';
            if (rimColor) silverMetal.color.set(rimColor);
            if (type === currentTireType) return;
            currentTireType = type;
            for (const vMap of wheelVariants) {
                if (chained && !vMap.chains) {
                    if (!chainTemplate) chainTemplate = makeSnowChains();
                    vMap.chains = chainTemplate.clone();
                    vMap.winter.add(vMap.chains);
                }
                if (vMap.chains) vMap.chains.visible = chained;
                for (const tKey of tireTypes) vMap[tKey].visible = (tKey === key);
            }
        }
        function setVehicle(type) {
            const key = type === 'suv' || type === 'vanLuggage' ? type : 'van';
            if (key === currentVehicle) return;
            currentVehicle = key;
            vanShell.visible = key !== 'suv';
            roofKit.visible = key === 'vanLuggage';
            suvShell.visible = key === 'suv';
            escMesh.position.set(vanShell.visible ? -0.10 : -0.55, vanShell.visible ? (roofKit.visible ? 2.52 : 2.39) : 2.21, 0);
        }

        return {root, bodyGroup, wheels, frontWheelPivots, brakeMat, escMat, escMesh, rimMat: silverMetal, setTireType, setVehicle};
    }

    function build3DMoose() {
        // Stylized low-poly faceted 3D moose matching the Rollamatic trees, rocks, and SUV
        const root = new THREE.Group();
        const furMat = new THREE.MeshStandardMaterial({color: 0x5c3d28, roughness: 0.88, flatShading: true});
        const darkFur = new THREE.MeshStandardMaterial({color: 0x3b2517, roughness: 0.90, flatShading: true});
        const antlerMat = new THREE.MeshStandardMaterial({color: 0xd6c3a0, roughness: 0.72, flatShading: true});
        const eyeMat = new THREE.MeshStandardMaterial({color: 0x111418, roughness: 0.25});

        const body = new THREE.Group();
        root.add(body);

        const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
            const m = new THREE.Mesh(geo, mat);
            m.position.set(x, y, z);
            m.rotation.set(rx, ry, rz);
            m.castShadow = true;
            m.receiveShadow = true;
            parent.add(m);
            return m;
        };

        // Barrel torso + characteristic high moose shoulder hump + short tail
        add(body, new THREE.BoxGeometry(1.52, 0.72, 0.72), furMat, 0, 1.32, 0);
        add(body, new THREE.DodecahedronGeometry(0.46, 0), furMat, 0.48, 1.62, 0);
        add(body, new THREE.BoxGeometry(0.22, 0.16, 0.14), darkFur, -0.82, 1.38, 0, 0, 0, -0.4);

        // Neck, elongated moose head, bulbous muzzle, throat bell, ears & eyes
        const headGroup = new THREE.Group();
        headGroup.position.set(0.76, 1.56, 0);
        body.add(headGroup);
        add(headGroup, new THREE.BoxGeometry(0.52, 0.56, 0.42), furMat, 0.14, 0.14, 0, 0, 0, -0.35);
        add(headGroup, new THREE.BoxGeometry(0.72, 0.34, 0.34), furMat, 0.52, 0.24, 0, 0, 0, -0.18);
        add(headGroup, new THREE.BoxGeometry(0.26, 0.30, 0.30), darkFur, 0.86, 0.16, 0); // overhanging nose
        add(headGroup, new THREE.ConeGeometry(0.10, 0.30, 5), darkFur, 0.34, -0.12, 0, 0, 0, Math.PI); // throat bell
        for (const sz of [-0.18, 0.18]) {
            add(headGroup, new THREE.BoxGeometry(0.10, 0.24, 0.10), furMat, 0.34, 0.46, sz, sz * 1.4, 0, -0.2);
            add(headGroup, new THREE.BoxGeometry(0.06, 0.06, 0.06), eyeMat, 0.56, 0.30, sz * 0.96);
        }

        // Broad palmate branching moose antlers (unmistakable silhouette!)
        for (const side of [-1, 1]) {
            const ant = new THREE.Group();
            ant.position.set(0.38, 0.42, side * 0.16);
            ant.rotation.set(side * 0.45, 0, -0.18);
            headGroup.add(ant);
            add(ant, new THREE.CylinderGeometry(0.04, 0.055, 0.46, 6), antlerMat, 0, 0.20, side * 0.14, side * 0.45, 0, 0);
            add(ant, new THREE.BoxGeometry(0.56, 0.09, 0.46), antlerMat, 0.02, 0.44, side * 0.38, side * 0.35, 0, 0.12);
            // 3 pointed tines along the outer edge of each antler palm
            for (const tx of [-0.20, 0.04, 0.26]) {
                add(ant, new THREE.ConeGeometry(0.045, 0.28, 5), antlerMat, tx, 0.58, side * 0.54, side * 0.35, 0, -tx * 0.6);
            }
        }

        // 4 tall slender moose legs with hooves
        const legs = [];
        for (const [lx, lz] of [[-0.54, -0.24], [-0.54, 0.24], [0.54, -0.24], [0.54, 0.24]]) {
            const leg = new THREE.Group();
            leg.position.set(lx, 1.02, lz);
            add(leg, new THREE.BoxGeometry(0.15, 0.96, 0.15), furMat, 0, -0.46, 0);
            add(leg, new THREE.BoxGeometry(0.17, 0.12, 0.18), darkFur, 0, -0.96, 0);
            body.add(leg);
            legs.push(leg);
        }

        return {root, body, headGroup, legs};
    }

    function createProving3D(canvas, helpers) {
        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({
                canvas,
                antialias: true,
                alpha: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: true
            });
        } catch {
            return null;
        }
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.setClearColor(0x9bc0e0, 1);

        const scene = new THREE.Scene();
        scene.fog = new THREE.Fog(0xb6d1e8, 85, 320);

        const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 520);
        const CAM_OFFSET_X = 25.5;
        const CAM_OFFSET_Z = 37.0;
        const LOOK_OFFSET_X = 9.0;
        camera.position.set(-14.5 + CAM_OFFSET_X, 14.5, CAM_OFFSET_Z);
        camera.lookAt(-14.5 + LOOK_OFFSET_X, 7.2, -2.0);

        // Lighting: crisp warm directional sun + cool sky/ground hemisphere fill
        const hemi = new THREE.HemisphereLight(0xc2e0ff, 0x3b4452, 0.68);
        scene.add(hemi);

        const sun = new THREE.DirectionalLight(0xfff4dc, 1.85);
        sun.position.set(-22, 32, 26);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.camera.near = 4;
        sun.shadow.camera.far = 120;
        sun.shadow.camera.left = -36;
        sun.shadow.camera.right = 48;
        sun.shadow.camera.top = 26;
        sun.shadow.camera.bottom = -20;
        sun.shadow.bias = -0.0005;
        scene.add(sun);
        scene.add(sun.target);

        // Sky dome
        const skyGeo = new THREE.SphereGeometry(380, 24, 16);
        const skyMat = new THREE.MeshBasicMaterial({
            map: makeSkyDome('#3675be', '#7cb5e3', '#c8dff0'),
            side: THREE.BackSide,
            fog: false
        });
        const skyMesh = new THREE.Mesh(skyGeo, skyMat);
        scene.add(skyMesh);

        // Surface materials cache
        const surfaces = {
            dry: {
                road: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#444b53', 0.09, 0.06, 8, 2, false), roughness: 0.82, metalness: 0.05}),
                apron: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#6e767e', 0.08, 0.03, 28, 28, false), roughness: 0.88, metalness: 0.02}),
                fog: 0xb6d1e8, fogNear: 72, fogFar: 265, sunColor: 0xfff4dc, sunInt: 1.85, hemiSky: 0xc2e0ff, hemiGnd: 0x3b4452,
                sky: makeSkyDome('#3675be', '#7cb5e3', '#c8dff0')
            },
            wet: {
                road: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#2c3842', 0.07, 0.08, 8, 2, true), roughness: 0.18, metalness: 0.22}),
                apron: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#3e4c58', 0.07, 0.05, 28, 28, true), roughness: 0.24, metalness: 0.18}),
                fog: 0x54687a, fogNear: 52, fogFar: 210, sunColor: 0xdbeafe, sunInt: 1.15, hemiSky: 0x8ea8c2, hemiGnd: 0x26313b,
                sky: makeSkyDome('#27394d', '#4c6278', '#6b8094')
            },
            snow: {
                road: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#c7d6e2', 0.09, 0.03, 8, 2, false), roughness: 0.82, metalness: 0.02}),
                apron: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#dde7ef', 0.06, 0.01, 28, 28, false), roughness: 0.88, metalness: 0.02}),
                fog: 0xcbdbe9, fogNear: 64, fogFar: 240, sunColor: 0xf4f9ff, sunInt: 1.45, hemiSky: 0xe2f0fb, hemiGnd: 0x8ca2b5,
                sky: makeSkyDome('#5b94c8', '#b8d5ec', '#e1edf7')
            },
            ice: {
                road: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#6e9ab3', 0.05, 0.06, 8, 2, true), roughness: 0.12, metalness: 0.26}),
                apron: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#93b7cc', 0.05, 0.04, 28, 28, true), roughness: 0.16, metalness: 0.22}),
                fog: 0xb2d2e8, fogNear: 68, fogFar: 250, sunColor: 0xeef8ff, sunInt: 1.55, hemiSky: 0xd4ecfc, hemiGnd: 0x678ba5,
                sky: makeSkyDome('#3c7ec0', '#9ac6e6', '#d3e7f5')
            },
            sand: {
                road: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#a47e4d', 0.11, 0.04, 8, 2, false), roughness: 0.94, metalness: 0.01}),
                apron: new THREE.MeshStandardMaterial({map: makeNoiseTexture('#c39e6b', 0.09, 0.02, 28, 28, false), roughness: 0.95, metalness: 0.01}),
                fog: 0xdccaa8, fogNear: 68, fogFar: 250, sunColor: 0xffeacc, sunInt: 1.8, hemiSky: 0xfbe7c6, hemiGnd: 0x7c5e3c,
                sky: makeSkyDome('#5a92be', '#d2bf98', '#ead9b7')
            }
        };

        // Ground tarmac apron (covers full 400m+ proving ground at 1:1 meter scale)
        const apronMesh = new THREE.Mesh(new THREE.PlaneGeometry(900, 420), surfaces.dry.apron);
        apronMesh.rotation.x = -Math.PI / 2;
        apronMesh.position.set(200, -0.02, -10);
        apronMesh.receiveShadow = true;
        scene.add(apronMesh);

        // Static Proving Ground Scenery: mountains, pines, control tower, floodlights
        const scenery = new THREE.Group();
        scene.add(scenery);

        // Snow-capped mountain range spanning the full proving ground horizon
        const mountainMat = new THREE.MeshStandardMaterial({color: 0x4b637c, roughness: 0.92, flatShading: true});
        const snowCapMat = new THREE.MeshStandardMaterial({color: 0xf3f7fb, roughness: 0.82, flatShading: true});
        const peaks = [
            [-55, -115, 44, 36], [-12, -128, 54, 48], [32, -120, 60, 52],
            [82, -118, 52, 42], [135, -125, 58, 48], [195, -122, 54, 44],
            [255, -126, 60, 50], [315, -120, 52, 42], [375, -122, 56, 46]
        ];
        for (const [mx, mz, mr, mh] of peaks) {
            const mtn = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 7), mountainMat);
            mtn.position.set(mx, mh * 0.45, mz);
            mtn.rotation.y = mx * 0.1;
            scenery.add(mtn);
            const cap = new THREE.Mesh(new THREE.ConeGeometry(mr * 0.38, mh * 0.38, 7), snowCapMat);
            cap.position.set(mx, mh * 0.76, mz);
            cap.rotation.y = mx * 0.1;
            scenery.add(cap);
        }

        // Rocky foothills & evergreen pine forest along the full strip
        const rockMat = new THREE.MeshStandardMaterial({color: 0x5c6670, roughness: 0.95, flatShading: true});
        const pineDark = new THREE.MeshStandardMaterial({color: 0x224432, roughness: 0.9, flatShading: true});
        const pineMid = new THREE.MeshStandardMaterial({color: 0x2f5841, roughness: 0.88, flatShading: true});
        const trunkMat = new THREE.MeshStandardMaterial({color: 0x4a382c, roughness: 0.95});
        for (let i = 0; i < 110; i++) {
            const tx = -42 + i * 4.2 + ((i * 17) % 5) * 0.45;
            const tz = -26 - ((i * 13) % 20);
            if (tx > 16 && tx < 35 && tz > -36) continue;
            const scale = 0.78 + ((i * 29) % 10) * 0.08;
            const tree = new THREE.Group();
            tree.position.set(tx, 0, tz);
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.24 * scale, 1.4 * scale, 6), trunkMat);
            trunk.position.y = 0.7 * scale;
            tree.add(trunk);
            const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.55 * scale, 3.6 * scale, 7), i % 2 ? pineDark : pineMid);
            c1.position.y = 2.8 * scale;
            c1.castShadow = true;
            tree.add(c1);
            const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.15 * scale, 3.0 * scale, 7), pineMid);
            c2.position.y = 4.5 * scale;
            tree.add(c2);
            scenery.add(tree);
        }
        for (const [rx, rz, rs] of [[-26, -16, 2.2], [8, -19, 2.6], [14, -18, 2.1], [52, -19, 2.5], [96, -18, 2.4], [148, -20, 2.6]]) {
            const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
            rock.position.set(rx, rs * 0.4, rz);
            rock.scale.set(1.4, 0.75, 1.1);
            scenery.add(rock);
        }

        // Control tower set well back in the proving ground skyline (clear of curved Fishhook & maneuvers)
        const tower = new THREE.Group();
        tower.position.set(25.5, 0, -29.5);
        const concreteMat = new THREE.MeshStandardMaterial({color: 0x7a838c, roughness: 0.82});
        const darkTrim = new THREE.MeshStandardMaterial({color: 0x2b3540, roughness: 0.65});
        const blueBand = new THREE.MeshStandardMaterial({color: 0x2f6ea8, roughness: 0.45});
        const redBand = new THREE.MeshStandardMaterial({color: 0xc82830, roughness: 0.45});
        const towerGlass = new THREE.MeshStandardMaterial({color: 0x1c2b3a, roughness: 0.15, metalness: 0.7});

        const tBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 5.4, 4.8), concreteMat);
        tBase.position.y = 2.7;
        tBase.castShadow = true; tBase.receiveShadow = true;
        tower.add(tBase);

        const tDoor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.15), darkTrim);
        tDoor.position.set(-1.1, 1.1, 2.4);
        tower.add(tDoor);

        // Clean Rollamatic architectural band on tower (solid slate-blue + thin red strip, no M-badge)
        const band1 = new THREE.Mesh(new THREE.BoxGeometry(5.32, 0.48, 4.92), blueBand);
        band1.position.y = 4.65;
        tower.add(band1);
        const band2 = new THREE.Mesh(new THREE.BoxGeometry(5.34, 0.16, 4.94), redBand);
        band2.position.y = 4.35;
        tower.add(band2);

        const tDeck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.4, 5.6), towerGlass);
        tDeck.position.y = 6.6;
        tDeck.castShadow = true;
        tower.add(tDeck);

        const tRoof = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.45, 6.2), darkTrim);
        tRoof.position.y = 7.95;
        tRoof.castShadow = true;
        tower.add(tRoof);
        scenery.add(tower);

        // Stadium floodlight masts (left, mid-distance, rooftop of tower)
        const mastMat = new THREE.MeshStandardMaterial({color: 0x56626e, roughness: 0.55, metalness: 0.45});
        const lampGlow = new THREE.MeshStandardMaterial({color: 0xffffff, emissive: 0xfff8e7, emissiveIntensity: 1.5});
        const addFloodlight = (x, yBase, z, height) => {
            const g = new THREE.Group();
            g.position.set(x, yBase, z);
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, height, 8), mastMat);
            pole.position.y = height / 2;
            pole.castShadow = true;
            g.add(pole);
            const bar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.35), mastMat);
            bar.position.y = height;
            g.add(bar);
            for (let k = -1; k <= 1; k++) {
                const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.52, 0.28), lampGlow);
                head.position.set(k * 0.9, height + 0.32, 0.08);
                g.add(head);
            }
            scenery.add(g);
        };
        addFloodlight(-19.5, 0, -10.5, 11.2);
        addFloodlight(12.5, 0, -24.5, 9.2);
        addFloodlight(25.5, 8.15, -29.5, 3.2);
        for (const fx of [58, 105, 160, 225, 295, 365]) {
            addFloodlight(fx, 0, -22.5, 9.5);
        }

        // Industrial Launch Bay & Curved 3D Ramp
        const rampGroup = new THREE.Group();
        scene.add(rampGroup);

        const baySteel = new THREE.MeshStandardMaterial({color: 0x303a45, roughness: 0.62, metalness: 0.35});
        const bayDark = new THREE.MeshStandardMaterial({color: 0x1d242c, roughness: 0.72, metalness: 0.28});
        const railMat = new THREE.MeshStandardMaterial({color: 0x677584, roughness: 0.45, metalness: 0.6});
        const curbMat = new THREE.MeshStandardMaterial({map: makeNoiseTexture('#6e7780', 0.08, 0.02, 12, 1, false), roughness: 0.88});

        const bayBackX = -255 * RAMP_X_SCALE;  // -15.3
        const bayFrontX = -145 * RAMP_X_SCALE; // -8.7
        const FLOOR_Y = 0.18;                  // top surface of flat roadDeck
        const bayH = 200 * RAMP_Y_SCALE + FLOOR_Y; // 6.38: continuous with curved ramp & roadDeck
        const bayLen = bayFrontX - bayBackX;   // 6.6
        const bayW = TRACK_HALF_W * 2 + 0.4;

        // Exact continuous 3D surface height, slope, and curvature matching the extruded ramp + deck + flat road
        function surfaceY3D(x3d) {
            if (x3d <= bayFrontX) return bayH;
            const simX = x3d / RAMP_X_SCALE;
            return FLOOR_Y + helpers.launchHeightAt(simX) * RAMP_Y_SCALE;
        }
        function surfaceSlope3D(x3d) {
            // Downhill positive grade (-dy/dx)
            if (x3d <= bayFrontX) return 0;
            const simX = x3d / RAMP_X_SCALE;
            return (helpers.launchGradeAt(simX) * RAMP_Y_SCALE) / RAMP_X_SCALE;
        }
        function surfaceCurvature3D(x3d) {
            // Positive curvature = concave bottom (G-out compression), negative = convex crest (unload)
            const h = 0.08;
            const y0 = surfaceY3D(x3d - h), y1 = surfaceY3D(x3d), y2 = surfaceY3D(x3d + h);
            const dydx = (y2 - y0) / (2 * h);
            const d2y = (y2 - 2 * y1 + y0) / (h * h);
            return d2y / Math.pow(1 + dydx * dydx, 1.5);
        }
        function wheelCenterOnSurface3D(contactX) {
            const slope = surfaceSlope3D(contactX);
            const invLen = 1 / Math.hypot(1, slope);
            return {
                x: contactX + TIRE_R * slope * invLen,
                y: surfaceY3D(contactX) + TIRE_R * invLen
            };
        }
        function solve3DRampPose(frontContactX) {
            const front = wheelCenterOnSurface3D(frontContactX);
            const wheelbase = 2 * AXLE_HALF;
            let lo = frontContactX - wheelbase - 2.2;
            let hi = frontContactX;
            for (let i = 0; i < 36; i++) {
                const mid = (lo + hi) * 0.5;
                const rear = wheelCenterOnSurface3D(mid);
                if (Math.hypot(front.x - rear.x, front.y - rear.y) > wheelbase) lo = mid;
                else hi = mid;
            }
            const rear = wheelCenterOnSurface3D((lo + hi) * 0.5);
            const midX = (front.x + rear.x) * 0.5;
            const midY = (front.y + rear.y) * 0.5;
            const pitch = Math.atan2(rear.y - front.y, front.x - rear.x);
            return {midX, midY, pitch, front, rear};
        }

        // Shared smooth Wavy Road surface & exact two-axle tangent wheel-contact solver (6..96 m, 18 m wavelength)
        const WAVY_START = 6, WAVY_END = 96, WAVY_LEN = 18, WAVY_AMP_3D = 0.42 * 1.45;
        function wavyY3D(x3d) {
            const d = (x3d - RAMP_END_X) / METERS_TO_3D;
            if (d <= WAVY_START || d >= WAVY_END) return FLOOR_Y;
            const s = Math.sin((d - WAVY_START) * Math.PI / WAVY_LEN);
            return FLOOR_Y + WAVY_AMP_3D * s * s;
        }
        function wavySlope3D(x3d) {
            // Downhill positive grade (-dy/dx), matching surfaceSlope3D sign convention
            const d = (x3d - RAMP_END_X) / METERS_TO_3D;
            if (d <= WAVY_START || d >= WAVY_END) return 0;
            const dhdd = WAVY_AMP_3D * (Math.PI / WAVY_LEN) * Math.sin(2 * (d - WAVY_START) * Math.PI / WAVY_LEN);
            return -(dhdd / METERS_TO_3D);
        }
        function wheelCenterOnWavy3D(contactX) {
            const slope = wavySlope3D(contactX);
            const invLen = 1 / Math.hypot(1, slope);
            return {
                x: contactX + TIRE_R * slope * invLen,
                y: wavyY3D(contactX) + TIRE_R * invLen
            };
        }
        function solve3DWavyPose(frontContactX) {
            const front = wheelCenterOnWavy3D(frontContactX);
            const wheelbase = 2 * AXLE_HALF;
            let lo = frontContactX - wheelbase - 1.2;
            let hi = frontContactX;
            for (let i = 0; i < 36; i++) {
                const mid = (lo + hi) * 0.5;
                const rear = wheelCenterOnWavy3D(mid);
                if (Math.hypot(front.x - rear.x, front.y - rear.y) > wheelbase) lo = mid;
                else hi = mid;
            }
            const rear = wheelCenterOnWavy3D((lo + hi) * 0.5);
            const midX = (front.x + rear.x) * 0.5;
            const midY = (front.y + rear.y) * 0.5;
            const pitch = Math.atan2(rear.y - front.y, front.x - rear.x);
            return {midX, midY, pitch, front, rear};
        }

        // Precompute exact 3D arc-length table along the ramp so ds/dt rises strictly monotonically
        // and matches the flat-strip speed (v_entry * METERS_TO_3D) at 0 m with zero slowdown dip.
        const rampArc = [{x: bayFrontX, s: 0}];
        const arcSteps = 200;
        for (let i = 1; i <= arcSteps; i++) {
            const prev = rampArc[i - 1];
            const x = bayFrontX + (RAMP_END_X - bayFrontX) * (i / arcSteps);
            const ds = Math.hypot(x - prev.x, surfaceY3D(x) - surfaceY3D(prev.x));
            rampArc.push({x, s: prev.s + ds});
        }
        const totalRampArc = rampArc[rampArc.length - 1].s;
        function rampXAtArc(targetS) {
            if (targetS <= 0) return bayFrontX;
            if (targetS >= totalRampArc) return RAMP_END_X;
            let lo = 0, hi = rampArc.length - 1;
            while (lo + 1 < hi) {
                const mid = (lo + hi) >> 1;
                if (rampArc[mid].s < targetS) lo = mid;
                else hi = mid;
            }
            const a = rampArc[lo], b = rampArc[hi];
            const frac = b.s === a.s ? 0 : (targetS - a.s) / (b.s - a.s);
            return a.x + frac * (b.x - a.x);
        }

        // Solid recessed core & structural columns
        const bayCore = new THREE.Mesh(new THREE.BoxGeometry(bayLen - 0.3, bayH - 0.25, bayW - 0.5), bayDark);
        bayCore.position.set((bayBackX + bayFrontX) / 2, (bayH - 0.25) / 2, 0);
        bayCore.castShadow = true; bayCore.receiveShadow = true;
        rampGroup.add(bayCore);

        // Top deck slab
        const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(bayLen + 0.4, 0.36, bayW + 0.3), baySteel);
        deckSlab.position.set((bayBackX + bayFrontX) / 2, bayH - 0.18, 0);
        deckSlab.castShadow = true; deckSlab.receiveShadow = true;
        rampGroup.add(deckSlab);

        // Heavy corner I-beam columns & multi-tier roller-coaster truss bracing
        for (const cx of [bayBackX + 0.25, bayFrontX - 0.25]) {
            for (const cz of [-bayW / 2 + 0.20, bayW / 2 - 0.20]) {
                const col = new THREE.Mesh(new THREE.BoxGeometry(0.48, bayH, 0.48), baySteel);
                col.position.set(cx, bayH / 2, cz);
                col.castShadow = true; col.receiveShadow = true;
                rampGroup.add(col);
            }
        }
        // Horizontal steel cross-girders at 3 tower tiers (clear of signage panel)
        for (const tierY of [bayH * 0.22, bayH * 0.44, bayH * 0.90]) {
            for (const cz of [-bayW / 2 + 0.18, bayW / 2 - 0.18]) {
                const girder = new THREE.Mesh(new THREE.BoxGeometry(bayLen, 0.34, 0.32), baySteel);
                girder.position.set((bayBackX + bayFrontX) / 2, tierY, cz);
                girder.castShadow = true;
                rampGroup.add(girder);
            }
        }

        // Front Rollamatic signage panel mounted cleanly on the upper-middle tower face
        const signMat = new THREE.MeshStandardMaterial({map: makeSignageTexture(), roughness: 0.58, metalness: 0.22});
        const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(bayLen - 1.1, (bayLen - 1.1) * 0.75), signMat);
        signPlane.position.set((bayBackX + bayFrontX) / 2, bayH * 0.66, bayW / 2 - 0.14);
        signPlane.receiveShadow = true;
        rampGroup.add(signPlane);

        // Diagonal X-bracing in the lower bay recess below the signage
        for (const cz of [-bayW / 2 + 0.26, bayW / 2 - 0.26]) {
            const b1 = new THREE.Mesh(new THREE.BoxGeometry(bayLen * 0.92, 0.24, 0.24), baySteel);
            b1.position.set((bayBackX + bayFrontX) / 2, bayH * 0.24, cz);
            b1.rotation.z = 0.42;
            b1.castShadow = true;
            rampGroup.add(b1);
            const b2 = new THREE.Mesh(new THREE.BoxGeometry(bayLen * 0.92, 0.24, 0.24), baySteel);
            b2.position.set((bayBackX + bayFrontX) / 2, bayH * 0.24, cz);
            b2.rotation.z = -0.42;
            b2.castShadow = true;
            rampGroup.add(b2);
        }

        // Top safety handrails along launch deck
        for (const rz of [-TRACK_HALF_W - 0.05, TRACK_HALF_W + 0.05]) {
            const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, bayLen, 8), railMat);
            topRail.rotation.z = Math.PI / 2;
            topRail.position.set((bayBackX + bayFrontX) / 2, bayH + 1.05, rz);
            rampGroup.add(topRail);
            const midRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, bayLen, 8), railMat);
            midRail.rotation.z = Math.PI / 2;
            midRail.position.set((bayBackX + bayFrontX) / 2, bayH + 0.55, rz);
            rampGroup.add(midRail);
            for (let p = 0; p <= 4; p++) {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.08, 8), railMat);
                post.position.set(bayBackX + (p / 4) * bayLen, bayH + 0.54, rz);
                rampGroup.add(post);
            }
        }

        // Curved 3D Extruded Ramp Deck (exact match to surfaceY3D, seamless join at FLOOR_Y = 0.18)
        const rampShape = new THREE.Shape();
        const rampPts = [];
        const rampSteps = 64;
        for (let i = 0; i <= rampSteps; i++) {
            const simX = -145 + (145 + 25) * (i / rampSteps);
            const rx = simX * RAMP_X_SCALE;
            const ry = surfaceY3D(rx);
            rampPts.push([rx, ry]);
        }
        rampShape.moveTo(rampPts[0][0], rampPts[0][1]);
        for (let i = 1; i < rampPts.length; i++) rampShape.lineTo(rampPts[i][0], rampPts[i][1]);
        rampShape.lineTo(rampPts[rampPts.length - 1][0], 0);
        rampShape.lineTo(rampPts[0][0], 0);
        rampShape.closePath();

        const rampExtrude = new THREE.ExtrudeGeometry(rampShape, {
            depth: TRACK_HALF_W * 2,
            bevelEnabled: false
        });
        rampExtrude.translate(0, 0, -TRACK_HALF_W);
        const rampMesh = new THREE.Mesh(rampExtrude, surfaces.dry.road);
        rampMesh.castShadow = true;
        rampMesh.receiveShadow = true;
        rampGroup.add(rampMesh);

        // Foreground props near ramp base: grey & red equipment crates + safety cone
        const greyCrateMat = new THREE.MeshStandardMaterial({color: 0x56606b, roughness: 0.65, metalness: 0.25});
        const redCrateMat = new THREE.MeshStandardMaterial({color: 0xc9282f, roughness: 0.52, metalness: 0.2});
        const addCrate = (x, y, z, w, h, d, mat) => {
            const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
            c.position.set(x, y + h / 2, z);
            c.castShadow = true; c.receiveShadow = true;
            rampGroup.add(c);
        };
        addCrate(bayBackX - 0.6, 0, 4.4, 2.2, 0.95, 1.4, greyCrateMat);
        addCrate(bayBackX - 0.55, 0.95, 4.4, 2.15, 0.92, 1.38, greyCrateMat);
        addCrate(bayBackX + 1.6, 0, 5.1, 1.65, 0.85, 1.15, redCrateMat);

        const coneGroup = new THREE.Group();
        coneGroup.position.set(bayBackX + 3.8, 0, 5.4);
        const orangeMat = new THREE.MeshStandardMaterial({color: 0xea580c, roughness: 0.45});
        const whiteMat = new THREE.MeshStandardMaterial({color: 0xf8fafc, roughness: 0.4});
        const cBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.95), orangeMat);
        cBase.position.y = 0.05; cBase.castShadow = true;
        coneGroup.add(cBase);
        const cBody = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.25, 14), orangeMat);
        cBody.position.y = 0.68; cBody.castShadow = true;
        coneGroup.add(cBody);
        const cStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.28, 14), whiteMat);
        cStripe.position.y = 0.72;
        coneGroup.add(cStripe);
        rampGroup.add(coneGroup);

        // Flat Proving Ground Track Deck + Concrete Curb + Jersey Barriers (330 units covers up to 400 m)
        const trackLen3D = 330;
        const roadDeck = new THREE.Mesh(new THREE.BoxGeometry(trackLen3D, 0.18, TRACK_HALF_W * 2), surfaces.dry.road);
        roadDeck.position.set(trackLen3D / 2 + RAMP_END_X - 3.0, 0.09, 0);
        roadDeck.receiveShadow = true;
        scene.add(roadDeck);

        const nearCurb = new THREE.Mesh(new THREE.BoxGeometry(trackLen3D, CURB_H, CURB_W), curbMat);
        nearCurb.position.set(trackLen3D / 2 + RAMP_END_X - 3.0, CURB_H / 2 - 0.16, TRACK_HALF_W + CURB_W / 2);
        nearCurb.castShadow = true; nearCurb.receiveShadow = true;
        scene.add(nearCurb);

        // Glowing Amber 0 m Timing Line
        const amberLine = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.04, TRACK_HALF_W * 2 + 0.1),
            new THREE.MeshStandardMaterial({color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.4})
        );
        amberLine.position.set(RAMP_END_X, 0.19, 0);
        scene.add(amberLine);

        // Far-side alternating red & white 3D Jersey barriers along the full strip (InstancedMesh)
        const barrierGroup = new THREE.Group();
        scene.add(barrierGroup);
        const jRed = new THREE.MeshStandardMaterial({color: 0xd62828, roughness: 0.58});
        const jWhite = new THREE.MeshStandardMaterial({color: 0xeff3f7, roughness: 0.65});
        const bGeo = new THREE.BoxGeometry(2.1, 0.95, 0.62);
        const bCount = 144;
        const redInst = new THREE.InstancedMesh(bGeo, jRed, Math.ceil(bCount / 2));
        const whiteInst = new THREE.InstancedMesh(bGeo, jWhite, Math.floor(bCount / 2));
        redInst.castShadow = redInst.receiveShadow = true;
        whiteInst.castShadow = whiteInst.receiveShadow = true;
        const dummy = new THREE.Object3D();
        let ri = 0, wi = 0;
        for (let i = 0; i < bCount; i++) {
            dummy.position.set(RAMP_END_X + i * 2.25, 0.47, -TRACK_HALF_W - 0.72);
            dummy.updateMatrix();
            if (i % 2 === 0) redInst.setMatrixAt(ri++, dummy.matrix);
            else whiteInst.setMatrixAt(wi++, dummy.matrix);
        }
        barrierGroup.add(redInst, whiteInst);

        // Distance curb tick markings & 3D labels
        const tickGroup = new THREE.Group();
        scene.add(tickGroup);
        let lastTickLen = null;
        function rebuildTicks(trackLength) {
            if (lastTickLen === trackLength) return;
            lastTickLen = trackLength;
            while (tickGroup.children.length) tickGroup.remove(tickGroup.children[0]);
            const tickMat = new THREE.MeshBasicMaterial({color: 0xf8fafc});
            const stepM = trackLength > 200 ? 50 : 25;
            for (let meters = 0; meters <= Math.max(trackLength, 125); meters += stepM) {
                const tx = RAMP_END_X + meters * METERS_TO_3D;
                const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.95), tickMat);
                dash.position.set(tx, 0.20, TRACK_HALF_W - 0.35);
                tickGroup.add(dash);

                const lblMat = new THREE.MeshBasicMaterial({
                    map: makeCurbLabelTexture(`${meters} m`),
                    transparent: true
                });
                const lbl = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.82), lblMat);
                lbl.position.set(tx, CURB_H * 0.46, TRACK_HALF_W + CURB_W + 0.03);
                tickGroup.add(lbl);
            }
        }

        // Red Target Line + Sign + 6 Padded Barrier Boxes (scatter in 3D on impact)
        const targetGroup = new THREE.Group();
        scene.add(targetGroup);
        const redLine = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.04, TRACK_HALF_W * 2 + 0.06),
            new THREE.MeshStandardMaterial({color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.3})
        );
        redLine.position.y = 0.19;
        targetGroup.add(redLine);

        const targetBoxes = [];
        const boxGeo = new THREE.BoxGeometry(0.86, 0.62, 0.86);
        function makeWoodCrateTexture(baseHex, frameHex) {
            const c = document.createElement('canvas');
            c.width = 128; c.height = 128;
            const g = c.getContext('2d');
            g.fillStyle = baseHex;
            g.fillRect(0, 0, 128, 128);
            // Horizontal wood planks + subtle grain
            g.strokeStyle = 'rgba(72,40,14,0.38)';
            g.lineWidth = 2;
            for (let y = 26; y < 128; y += 26) {
                g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke();
            }
            g.strokeStyle = 'rgba(95,55,20,0.16)';
            g.lineWidth = 1;
            for (let y = 6; y < 128; y += 7) {
                g.beginPath(); g.moveTo(0, y); g.lineTo(128, y + ((y % 14) - 7) * 0.3); g.stroke();
            }
            // Diagonal crate brace slat + perimeter wooden frame
            g.strokeStyle = frameHex;
            g.lineWidth = 12;
            g.beginPath(); g.moveTo(10, 118); g.lineTo(118, 10); g.stroke();
            g.lineWidth = 14;
            g.strokeRect(7, 7, 114, 114);
            // Dark nail dots in corners
            g.fillStyle = '#3b2412';
            for (const [nx, ny] of [[12,12],[116,12],[12,116],[116,116]]) {
                g.beginPath(); g.arc(nx, ny, 2.5, 0, Math.PI * 2); g.fill();
            }
            const tex = new THREE.CanvasTexture(c);
            tex.encoding = THREE.sRGBEncoding;
            return tex;
        }
        const woodMats = [
            new THREE.MeshStandardMaterial({map: makeWoodCrateTexture('#c89252', '#9c6830'), roughness: 0.78, metalness: 0.04}),
            new THREE.MeshStandardMaterial({map: makeWoodCrateTexture('#b88144', '#8c5a26'), roughness: 0.80, metalness: 0.04}),
            new THREE.MeshStandardMaterial({map: makeWoodCrateTexture('#d4a162', '#a87238'), roughness: 0.76, metalness: 0.04})
        ];
        for (let i = 0; i < 6; i++) {
            const bm = new THREE.Mesh(boxGeo, woodMats[i % 3]);
            bm.castShadow = true; bm.receiveShadow = true;
            targetGroup.add(bm);
            targetBoxes.push(bm);
        }

        // Guided Tire Experiment 3D "Run 1" front-axle marker (stripe + readable signpost)
        const run1Group = new THREE.Group();
        run1Group.visible = false;
        const run1Stripe = new THREE.Mesh(
            new THREE.BoxGeometry(0.26, 0.042, TRACK_HALF_W * 2),
            new THREE.MeshStandardMaterial({color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.95, roughness: 0.3})
        );
        run1Stripe.position.set(0, FLOOR_Y + 0.025, 0);
        run1Group.add(run1Stripe);

        const run1Pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.065, 0.065, 2.75, 10),
            new THREE.MeshStandardMaterial({color: 0x94a3b8, roughness: 0.4, metalness: 0.65})
        );
        run1Pole.position.set(0, FLOOR_Y + 1.38, -(TRACK_HALF_W + 0.58));
        run1Pole.castShadow = true;
        run1Group.add(run1Pole);

        const run1SignCanvas = document.createElement('canvas');
        run1SignCanvas.width = 256; run1SignCanvas.height = 128;
        const run1SignTex = new THREE.CanvasTexture(run1SignCanvas);
        run1SignTex.encoding = THREE.sRGBEncoding;
        const run1SignMat = new THREE.MeshBasicMaterial({map: run1SignTex});
        const run1SignFrame = new THREE.Mesh(
            new THREE.BoxGeometry(2.35, 1.18, 0.12),
            new THREE.MeshStandardMaterial({color: 0x0f172a, roughness: 0.45, metalness: 0.3})
        );
        run1SignFrame.position.set(0, FLOOR_Y + 2.55, -(TRACK_HALF_W + 0.58));
        run1SignFrame.rotation.y = 0.28; // angled cleanly toward the 45° chase camera
        run1Group.add(run1SignFrame);
        const run1SignFace = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 1.06), run1SignMat);
        run1SignFace.position.set(0, 0, 0.066);
        run1SignFrame.add(run1SignFace);
        scene.add(run1Group);
        let lastRun1Label = '';
        function updateRun1Marker(distMeters) {
            if (typeof distMeters !== 'number' || !Number.isFinite(distMeters)) {
                run1Group.visible = false;
                return;
            }
            run1Group.visible = true;
            run1Group.position.x = RAMP_END_X + distMeters * METERS_TO_3D;
            const lbl = `${distMeters.toFixed(1)} m`;
            if (lbl !== lastRun1Label) {
                lastRun1Label = lbl;
                const g = run1SignCanvas.getContext('2d');
                g.fillStyle = '#0c1624';
                g.fillRect(0, 0, 256, 128);
                g.strokeStyle = '#38bdf8';
                g.lineWidth = 8;
                g.strokeRect(4, 4, 248, 120);
                g.fillStyle = '#38bdf8';
                g.font = '900 44px system-ui, sans-serif';
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillText('RUN 1', 128, 44);
                g.fillStyle = '#f8fafc';
                g.font = '800 34px ui-monospace, monospace';
                g.fillText(lbl, 128, 92);
                run1SignTex.needsUpdate = true;
            }
        }

        // Dynamic wet/dry transition overlay strips & bumps
        const overlayGroup = new THREE.Group();
        scene.add(overlayGroup);
        let lastOverlayKey = '';

        // 3D Turning & ESC Maneuver Course (curved asphalt ribbon, cone corridors, 3D moose herd, finish gate)
        const maneuverGroup = new THREE.Group();
        maneuverGroup.visible = false;
        scene.add(maneuverGroup);
        let lastManeuverKey = '';
        const LAT_SCALE = METERS_TO_3D; // 1:1 isotropic scaling so 3D yaw matches physics dy/dx

        // Pool of 4 animated low-poly 3D moose for the Two-Lane Moose Test
        const mooseActors = Array.from({length: 4}, () => {
            const m = build3DMoose();
            m.root.visible = false;
            scene.add(m.root);
            return m;
        });

        // True arc-length parametric 2D Fishhook centerline (curls right -> 165° sweeping left U-hook like NHTSA diagram!)
        const fishhookTable = [];
        (() => {
            const ds = 0.5;
            let fx = RAMP_END_X, fz = 0, theta = 0; // theta > 0 turns right (+Z), theta < 0 turns left (-Z)
            for (let s = -1; s <= 88; s += ds) {
                let kappa = 0;
                if (s >= 6 && s < 24) {
                    // Phase 1: Initial rapid right turn (~+28°)
                    const u = (s - 6) / 18;
                    kappa = 0.048 * Math.sin(u * Math.PI);
                } else if (s >= 24 && s <= 68) {
                    // Phase 2: Deep sweeping left Fishhook curl (~165° total left reversal!)
                    const u = (s - 24) / 44;
                    const env = u < 0.12 ? u / 0.12 : 1;
                    kappa = -0.072 * env;
                }
                const nx = -Math.sin(theta), nz = Math.cos(theta);
                fishhookTable.push({s, x: fx, z: fz, theta, nx, nz});
                theta += kappa * ds;
                fx += Math.cos(theta) * ds * METERS_TO_3D;
                fz += Math.sin(theta) * ds * METERS_TO_3D;
            }
        })();

        const turnArcTables = new Map();
        function getTurnArcTable(road, setup) {
            if (turnArcTables.has(road)) return turnArcTables.get(road);
            const ta = setup.turnArc;
            const table = [];
            const ds = 0.5;
            const maxS = (setup.length || 80) + 28;
            let fx = RAMP_END_X, fz = 0, theta = 0;
            for (let s = -1; s <= maxS; s += ds) {
                let kappa = 0;
                if (s >= ta.rampStart) {
                    const env = Math.max(0, Math.min(1, (s - ta.rampStart) / Math.max(1, ta.rampEnd - ta.rampStart)));
                    // Smooth S-ramp into steady-state constant-G circular sweep (fishhook-like curve!)
                    const smooth = env * env * (3 - 2 * env);
                    kappa = ta.dir * ta.kappa * smooth;
                }
                const nx = -Math.sin(theta), nz = Math.cos(theta);
                table.push({s, x: fx, z: fz, theta, nx, nz});
                theta += kappa * ds;
                fx += Math.cos(theta) * ds * METERS_TO_3D;
                fz += Math.sin(theta) * ds * METERS_TO_3D;
            }
            turnArcTables.set(road, table);
            return table;
        }

        function samplePoseTable(table, d) {
            const idx = Math.max(0, Math.min(table.length - 2, Math.floor((d + 1) / 0.5)));
            const a = table[idx], b = table[idx + 1];
            const frac = Math.max(0, Math.min(1, (d - a.s) / (b.s - a.s)));
            const theta = a.theta + (b.theta - a.theta) * frac;
            return {
                x: a.x + (b.x - a.x) * frac,
                z: a.z + (b.z - a.z) * frac,
                theta,
                nx: -Math.sin(theta),
                nz: Math.cos(theta)
            };
        }

        function coursePoseAt(road, d) {
            const setup = helpers.maneuvers && helpers.maneuvers[road];
            if (setup && setup.fishhook) return samplePoseTable(fishhookTable, d);
            if (setup && setup.turnArc) return samplePoseTable(getTurnArcTable(road, setup), d);
            const c = helpers.maneuverCenter(road, d) * LAT_SCALE;
            const slope = (helpers.maneuverCenter(road, d + 0.5) - helpers.maneuverCenter(road, d - 0.5)) * LAT_SCALE / (1.0 * METERS_TO_3D);
            const theta = Math.atan(slope);
            return {
                x: RAMP_END_X + d * METERS_TO_3D,
                z: c,
                theta,
                nx: -Math.sin(theta),
                nz: Math.cos(theta)
            };
        }

        function buildCurvedRibbon(road, dStart, dEnd, step, halfWidth, yHeight, mat, latShift = 0) {
            const count = Math.max(2, Math.round((dEnd - dStart) / step) + 1);
            const positions = new Float32Array(count * 2 * 3);
            const uvs = new Float32Array(count * 2 * 2);
            const indices = [];
            for (let i = 0; i < count; i++) {
                const d = dStart + (dEnd - dStart) * (i / (count - 1));
                const pt = coursePoseAt(road, d);
                const cx = pt.x + pt.nx * latShift;
                const cz = pt.z + pt.nz * latShift;
                const vIdx = i * 6;
                positions[vIdx] = cx - pt.nx * halfWidth;
                positions[vIdx + 1] = yHeight;
                positions[vIdx + 2] = cz - pt.nz * halfWidth;
                positions[vIdx + 3] = cx + pt.nx * halfWidth;
                positions[vIdx + 4] = yHeight;
                positions[vIdx + 5] = cz + pt.nz * halfWidth;
                const uIdx = i * 4;
                uvs[uIdx] = d * 0.08; uvs[uIdx + 1] = 0;
                uvs[uIdx + 2] = d * 0.08; uvs[uIdx + 3] = 1;
                if (i < count - 1) {
                    const a = i * 2, b = a + 1, cc = a + 2, dd = a + 3;
                    indices.push(a, b, cc, b, dd, cc);
                }
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
            geo.setIndex(indices);
            geo.computeVertexNormals();
            const mesh = new THREE.Mesh(geo, mat);
            mesh.receiveShadow = true;
            return mesh;
        }

        function syncManeuverCourse(road) {
            const setup = helpers.maneuvers && helpers.maneuvers[road];
            if (!setup) return;
            if (lastManeuverKey === road) return;
            lastManeuverKey = road;
            while (maneuverGroup.children.length) maneuverGroup.remove(maneuverGroup.children[0]);

            const halfW = setup.twoLane
                ? 4.4 * LAT_SCALE
                : Math.max(3.6, (setup.limit + 1.8) * LAT_SCALE);
            // Main asphalt deck starts flush at 0 m (RAMP_END_X) so it joins seamlessly with the 3D launch ramp
            const ribbonEnd = setup.length + 18;
            const lineEnd = setup.length + 12;
            if (setup.splitMu) {
                // Split-μ road: Left half (-Z) = Dry Asphalt, Right half (+Z) = Glossy Wet Asphalt!
                const splitHalf = halfW * 0.5;
                maneuverGroup.add(buildCurvedRibbon(road, -0.5, ribbonEnd, 1.0, splitHalf, FLOOR_Y, surfaces.dry.road, -splitHalf));
                maneuverGroup.add(buildCurvedRibbon(road, -0.5, ribbonEnd, 1.0, splitHalf, FLOOR_Y + 0.004, surfaces.wet.road, splitHalf));
            } else {
                const roadSurf = helpers.surfaceAt(road, 0);
                const roadMat = (surfaces[roadSurf] && surfaces[roadSurf].road) || surfaces.dry.road;
                maneuverGroup.add(buildCurvedRibbon(road, -0.5, ribbonEnd, 1.0, halfW, FLOOR_Y, roadMat));
            }

            // Crisp white corridor edge lines
            const lineMat = new THREE.MeshBasicMaterial({color: 0xe2e8f0});
            const centerMat = new THREE.MeshBasicMaterial({color: setup.splitMu ? 0x38bdf8 : 0xf59e0b});
            const edgeOffset = setup.twoLane ? 3.75 * LAT_SCALE : Math.max(2.1, (setup.limit + 0.5) * LAT_SCALE);
            maneuverGroup.add(buildCurvedRibbon(road, 0, lineEnd, 1.0, 0.11, FLOOR_Y + 0.015, lineMat, -edgeOffset));
            maneuverGroup.add(buildCurvedRibbon(road, 0, lineEnd, 1.0, 0.11, FLOOR_Y + 0.015, lineMat, edgeOffset));

            // Dashed amber two-lane centerline / ideal-path centerline
            for (let d = 0; d < setup.length; d += 4.5) {
                maneuverGroup.add(buildCurvedRibbon(road, d, Math.min(setup.length, d + 2.2), 0.75, 0.09, FLOOR_Y + 0.018, centerMat, 0));
            }

            // Collect 3D traffic cone positions along gates or curved edges (omitted on open forest two-lane moose highway)
            const coneCoords = [];
            if (setup.gates) {
                for (const gate of setup.gates) {
                    const step = Math.max(4.5, (gate.spacing || 7.5) * 0.65);
                    for (let d = Math.max(2.5, gate.start); d <= gate.end + 0.1; d += step) {
                        const c = helpers.maneuverCenter(road, d) * LAT_SCALE;
                        const halfGate = Math.max(1.62, (gate.width * 0.5 + 0.95) * LAT_SCALE);
                        coneCoords.push([RAMP_END_X + d * METERS_TO_3D, c - halfGate]);
                        coneCoords.push([RAMP_END_X + d * METERS_TO_3D, c + halfGate]);
                    }
                }
            } else if (!setup.twoLane) {
                const coneOffset = (setup.fishhook || setup.turnArc) ? 3.55 : (setup.limit + 0.85) * LAT_SCALE;
                const step = (setup.fishhook || setup.turnArc) ? 4.0 : 5.0;
                for (let d = 4; d <= setup.length; d += step) {
                    const pt = coursePoseAt(road, d);
                    coneCoords.push([pt.x - pt.nx * coneOffset, pt.z - pt.nz * coneOffset]);
                    coneCoords.push([pt.x + pt.nx * coneOffset, pt.z + pt.nz * coneOffset]);
                }
            }

            if (coneCoords.length) {
                const baseGeo = new THREE.BoxGeometry(0.56, 0.07, 0.56);
                const bodyGeo = new THREE.ConeGeometry(0.22, 0.78, 12);
                const stripeGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.18, 12);
                const cBaseInst = new THREE.InstancedMesh(baseGeo, orangeMat, coneCoords.length);
                const cBodyInst = new THREE.InstancedMesh(bodyGeo, orangeMat, coneCoords.length);
                const cStripeInst = new THREE.InstancedMesh(stripeGeo, whiteMat, coneCoords.length);
                cBodyInst.castShadow = true;
                const dObj = new THREE.Object3D();
                for (let i = 0; i < coneCoords.length; i++) {
                    const [cx, cz] = coneCoords[i];
                    dObj.position.set(cx, FLOOR_Y + 0.035, cz);
                    dObj.updateMatrix();
                    cBaseInst.setMatrixAt(i, dObj.matrix);
                    dObj.position.set(cx, FLOOR_Y + 0.42, cz);
                    dObj.updateMatrix();
                    cBodyInst.setMatrixAt(i, dObj.matrix);
                    dObj.position.set(cx, FLOOR_Y + 0.46, cz);
                    dObj.updateMatrix();
                    cStripeInst.setMatrixAt(i, dObj.matrix);
                }
                maneuverGroup.add(cBaseInst, cBodyInst, cStripeInst);
            }

            // Moose Test 3D padded obstacle barrier at setup.obstacle (z = 0)
            if (setup.obstacle) {
                const ox = RAMP_END_X + setup.obstacle * METERS_TO_3D;
                const obsGroup = new THREE.Group();
                obsGroup.position.set(ox, FLOOR_Y, 0);
                for (let k = -1; k <= 1; k++) {
                    const block = new THREE.Mesh(
                        new THREE.BoxGeometry(0.95, 1.05, 0.78),
                        k === 0 ? jWhite : jRed
                    );
                    block.position.set(0, 0.525, k * 0.80);
                    block.castShadow = true; block.receiveShadow = true;
                    obsGroup.add(block);
                }
                const beaconMat = new THREE.MeshStandardMaterial({
                    color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.4
                });
                for (const bz of [-0.95, 0.95]) {
                    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.24, 10), beaconMat);
                    beacon.position.set(0, 1.17, bz);
                    obsGroup.add(beacon);
                }
                maneuverGroup.add(obsGroup);
            }

            // Fishhook Counter-Steer reversal trigger line (glowing cyan strip + edge beacons at setup.counterLine)
            if (setup.fishhook && setup.counterLine) {
                const cDist = setup.counterLine;
                const cpt = coursePoseAt(road, cDist);
                const cStrip = new THREE.Mesh(
                    new THREE.BoxGeometry(0.40, 0.048, edgeOffset * 2),
                    new THREE.MeshStandardMaterial({color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.8})
                );
                cStrip.position.set(cpt.x, FLOOR_Y + 0.024, cpt.z);
                cStrip.rotation.y = -cpt.theta;
                maneuverGroup.add(cStrip);
                const cBeaconMat = new THREE.MeshStandardMaterial({color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.2});
                for (const side of [-1, 1]) {
                    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.9, 10), cBeaconMat);
                    post.position.set(cpt.x + cpt.nx * side * (edgeOffset + 0.45), FLOOR_Y + 0.95, cpt.z + cpt.nz * side * (edgeOffset + 0.45));
                    post.castShadow = true;
                    maneuverGroup.add(post);
                }
                // Shaded amber "Tip-Up Zone" on the asphalt through the peak-roll Fishhook reversal (like the NHTSA diagram!)
                const tipZoneMat = new THREE.MeshBasicMaterial({color: 0xf59e0b, transparent: true, opacity: 0.26});
                maneuverGroup.add(buildCurvedRibbon(road, cDist + 2, Math.min(setup.length - 4, cDist + 22), 1.0, edgeOffset * 0.95, FLOOR_Y + 0.02, tipZoneMat, 0));
            }

            // Peak-G brake trigger line inside the sweeping bend (glowing amber strip + twin edge beacons)
            if (setup.braking && !setup.splitMu) {
                const bDist = setup.brakeLine || 18;
                const bpt = coursePoseAt(road, bDist);
                const strip = new THREE.Mesh(
                    new THREE.BoxGeometry(0.42, 0.048, edgeOffset * 2),
                    new THREE.MeshStandardMaterial({color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.85})
                );
                strip.position.set(bpt.x, FLOOR_Y + 0.024, bpt.z);
                strip.rotation.y = -bpt.theta;
                maneuverGroup.add(strip);
                const bBeaconMat = new THREE.MeshStandardMaterial({color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.15});
                for (const side of [-1, 1]) {
                    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.85, 10), bBeaconMat);
                    post.position.set(bpt.x + bpt.nx * side * (edgeOffset + 0.45), FLOOR_Y + 0.92, bpt.z + bpt.nz * side * (edgeOffset + 0.45));
                    post.castShadow = true;
                    maneuverGroup.add(post);
                }
            } else {
                // Checkered finish line + twin red/white gantry pylons at setup.length
                const fpt = coursePoseAt(road, setup.length);
                const squares = 8;
                const sqW = (edgeOffset * 2) / squares;
                for (let s = 0; s < squares; s++) {
                    const lat = -edgeOffset + (s + 0.5) * sqW;
                    const sq = new THREE.Mesh(
                        new THREE.BoxGeometry(0.65, 0.03, sqW),
                        s % 2 === 0 ? whiteMat : bayDark
                    );
                    sq.position.set(fpt.x + fpt.nx * lat, FLOOR_Y + 0.02, fpt.z + fpt.nz * lat);
                    sq.rotation.y = -fpt.theta;
                    maneuverGroup.add(sq);
                }
                for (const side of [-1, 1]) {
                    const lat = side * (edgeOffset + 0.5);
                    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.2, 10), side < 0 ? jRed : jWhite);
                    pylon.position.set(fpt.x + fpt.nx * lat, FLOOR_Y + 1.6, fpt.z + fpt.nz * lat);
                    pylon.castShadow = true;
                    maneuverGroup.add(pylon);
                }
            }
        }

        // 3D Skid marks / carved snow & sand ruts ribbon pool
        const skidGroup = new THREE.Group();
        scene.add(skidGroup);
        const skidMat = new THREE.MeshBasicMaterial({color: 0x101418, transparent: true, opacity: 0.55});
        const skidGeo = new THREE.PlaneGeometry(1, 0.44);
        const skidLeft = new THREE.Mesh(skidGeo, skidMat);
        const skidRight = new THREE.Mesh(skidGeo, skidMat);
        skidLeft.rotation.x = -Math.PI / 2;
        skidRight.rotation.x = -Math.PI / 2;
        skidLeft.position.y = 0.195;
        skidRight.position.y = 0.195;
        skidGroup.add(skidLeft, skidRight);

        // 4 Low-poly 3D Snow/Sand Bow-Wave Pile-Up Wedges right in front of each wheel
        const pileGroup = new THREE.Group();
        pileGroup.visible = false;
        scene.add(pileGroup);
        const snowPileMat = new THREE.MeshStandardMaterial({color: 0xf1f7fc, roughness: 0.92, flatShading: true});
        const sandPileMat = new THREE.MeshStandardMaterial({color: 0xd8b17b, roughness: 0.94, flatShading: true});
        const pileGeo = new THREE.DodecahedronGeometry(0.32, 0);
        const pileMeshes = [];
        for (let i = 0; i < 4; i++) {
            const pm = new THREE.Mesh(pileGeo, sandPileMat);
            pm.castShadow = true;
            pm.receiveShadow = true;
            pileGroup.add(pm);
            pileMeshes.push(pm);
        }

        // 3D Weather particles (rain streaks)
        const rainCount = 260;
        const rainGeo = new THREE.BufferGeometry();
        const rainPos = new Float32Array(rainCount * 6);
        for (let i = 0; i < rainCount; i++) {
            const rx = -20 + ((i * 73) % 62);
            const ry = ((i * 31) % 24);
            const rz = -14 + ((i * 47) % 34);
            rainPos[i * 6] = rx; rainPos[i * 6 + 1] = ry; rainPos[i * 6 + 2] = rz;
            rainPos[i * 6 + 3] = rx - 0.18; rainPos[i * 6 + 4] = ry - 0.9; rainPos[i * 6 + 5] = rz;
        }
        rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
        const rainLines = new THREE.LineSegments(
            rainGeo,
            new THREE.LineBasicMaterial({color: 0xcbe5f6, transparent: true, opacity: 0.42})
        );
        rainLines.visible = false;
        scene.add(rainLines);

        // Pooled 3D Wheel Particles (tire smoke, wet spray, snow plumes, sand dust, ice frost)
        const MAX_PARTICLES = 96;
        const pGeo = new THREE.IcosahedronGeometry(0.26, 1);
        const pMat = new THREE.MeshStandardMaterial({
            color: 0xffffff, roughness: 0.95, metalness: 0.0,
            transparent: true, opacity: 0.56, depthWrite: false
        });
        const particleInst = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
        particleInst.frustumCulled = false;
        const pColor = new THREE.Color();
        const pDummy = new THREE.Object3D();
        const particles = Array.from({length: MAX_PARTICLES}, () => ({
            age: 1, life: 1, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, baseScale: 0.5, grow: 1.5
        }));
        for (let i = 0; i < MAX_PARTICLES; i++) {
            pDummy.position.set(0, -10, 0);
            pDummy.scale.set(0, 0, 0);
            pDummy.updateMatrix();
            particleInst.setMatrixAt(i, pDummy.matrix);
            particleInst.setColorAt(i, pColor.setHex(0xe2e8f0));
        }
        particleInst.instanceMatrix.needsUpdate = true;
        if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;
        scene.add(particleInst);
        let pCursor = 0;
        let pLastElapsed = 0;
        let pSpawnAccum = 0;
        let pSeed = 17;
        const pRand = () => { pSeed = (pSeed * 1664525 + 1013904223) >>> 0; return pSeed / 4294967296; };

        const PARTICLE_THEMES = {
            dry:  {hex: 0xe2e8f0, vy: 1.8, spread: 0.45, base: 0.55, grow: 2.3, life: 0.65},
            wet:  {hex: 0xcbe8ff, vy: 2.9, spread: 0.65, base: 0.48, grow: 2.1, life: 0.52},
            snow: {hex: 0xf8fafc, vy: 2.3, spread: 0.72, base: 0.58, grow: 2.0, life: 0.62},
            sand: {hex: 0xd6b48a, vy: 2.1, spread: 0.80, base: 0.64, grow: 2.5, life: 0.78},
            ice:  {hex: 0xe0f2fe, vy: 1.4, spread: 0.40, base: 0.38, grow: 1.4, life: 0.45}
        };

        function updateWheelParticles(opts, liveSurf) {
            const {isApproach, speed, slip, sideslip, elapsed, distance} = opts;
            const nowT = elapsed || 0;
            const reset = isApproach || nowT < pLastElapsed - 0.08 || (distance || 0) < 0.05;
            const dt = reset ? 0 : Math.max(0, Math.min(0.05, nowT - pLastElapsed));
            pLastElapsed = nowT;
            if (reset) {
                for (let i = 0; i < MAX_PARTICLES; i++) particles[i].age = particles[i].life;
                pSpawnAccum = 0;
            }
            const spd = speed || 0;
            const slp = slip || 0;
            const ss = Math.abs(sideslip || 0);
            let intensity = 0;
            if (!isApproach && spd > 6 && (distance || 0) > 0.1) {
                if (liveSurf === 'wet' || liveSurf === 'snow' || liveSurf === 'sand') {
                    intensity = Math.min(1, (spd / 75) * 0.65 + slp * 0.9 + ss * 1.2);
                } else {
                    const smokeTrigger = Math.max(0, (slp - 0.13) * 1.9) + Math.max(0, (ss - 0.06) * 3.5);
                    intensity = Math.min(1, smokeTrigger * Math.min(1, spd / 28));
                }
            }
            if (intensity > 0.05 && dt > 0) {
                const theme = PARTICLE_THEMES[liveSurf] || PARTICLE_THEMES.dry;
                pSpawnAccum += dt * (24 + intensity * 68);
                const cosY = Math.cos(suv.root.rotation.y);
                const sinY = Math.sin(suv.root.rotation.y);
                const wheelOffsets = [
                    [-AXLE_HALF - 0.35, -WHEEL_HALF_TRACK],
                    [-AXLE_HALF - 0.35,  WHEEL_HALF_TRACK],
                    [ AXLE_HALF - 0.35, -WHEEL_HALF_TRACK],
                    [ AXLE_HALF - 0.35,  WHEEL_HALF_TRACK]
                ];
                while (pSpawnAccum >= 1) {
                    pSpawnAccum -= 1;
                    const slot = particles[pCursor];
                    const [lx, lz] = wheelOffsets[pCursor % 4];
                    const wx = suv.root.position.x + lx * cosY + lz * sinY;
                    const wz = suv.root.position.z - lx * sinY + lz * cosY;
                    slot.age = 0;
                    slot.life = theme.life * (0.75 + pRand() * 0.5);
                    slot.x = wx + (pRand() - 0.5) * 0.25;
                    slot.y = FLOOR_Y + 0.14 + pRand() * 0.18;
                    slot.z = wz + (pRand() - 0.5) * 0.22;
                    slot.vx = -(1.8 + (spd / 45) * 2.5) * cosY + (pRand() - 0.5) * theme.spread;
                    slot.vy = theme.vy * (0.55 + intensity * 0.65) * (0.7 + pRand() * 0.6);
                    slot.vz = (1.8 + (spd / 45) * 2.5) * sinY + (pRand() - 0.5) * theme.spread;
                    slot.baseScale = theme.base * (0.65 + intensity * 0.55);
                    slot.grow = theme.grow;
                    particleInst.setColorAt(pCursor, pColor.setHex(theme.hex));
                    pCursor = (pCursor + 1) % MAX_PARTICLES;
                }
                if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;
            }
            for (let i = 0; i < MAX_PARTICLES; i++) {
                const p = particles[i];
                if (p.age < p.life) {
                    p.age += dt;
                    p.x += p.vx * dt;
                    p.y += p.vy * dt;
                    p.z += p.vz * dt;
                    p.vy = Math.max(0.15, p.vy - 2.6 * dt);
                    const frac = Math.min(1, p.age / p.life);
                    const fade = frac < 0.2 ? frac / 0.2 : Math.max(0, 1 - (frac - 0.2) / 0.8);
                    const sc = (p.baseScale + frac * p.grow * 0.45) * fade;
                    pDummy.position.set(p.x, p.y, p.z);
                    pDummy.scale.set(sc, sc * 0.82, sc);
                } else {
                    pDummy.position.set(0, -10, 0);
                    pDummy.scale.set(0, 0, 0);
                }
                pDummy.updateMatrix();
                particleInst.setMatrixAt(i, pDummy.matrix);
            }
            particleInst.instanceMatrix.needsUpdate = true;
        }

        // 3D Articulated SUV
        const suv = build3DSuv();
        scene.add(suv.root);

        let currentSurface = 'dry';
        function applySurface(surf) {
            if (surf === currentSurface) return;
            currentSurface = surf;
            const s = surfaces[surf] || surfaces.dry;
            roadDeck.material = s.road;
            rampMesh.material = s.road;
            apronMesh.material = s.apron;
            scene.fog.color.setHex(s.fog);
            scene.fog.near = s.fogNear;
            scene.fog.far = s.fogFar;
            sun.color.setHex(s.sunColor);
            sun.intensity = s.sunInt;
            hemi.color.setHex(s.hemiSky);
            hemi.groundColor.setHex(s.hemiGnd);
            skyMat.map = s.sky;
            skyMat.needsUpdate = true;
            barrierGroup.visible = surf !== 'snow';
        }

        function syncOverlays(road, trackLength, timed) {
            const key = `${road}|${trackLength}|${timed}`;
            if (key === lastOverlayKey) return;
            lastOverlayKey = key;
            while (overlayGroup.children.length) overlayGroup.remove(overlayGroup.children[0]);
            const toX = m => RAMP_END_X + m * METERS_TO_3D;
            const seams = helpers.courseSeams[road] || [];
            for (let i = 0; i < seams.length; i++) {
                const sx = toX(seams[i]);
                const nextX = seams[i + 1] !== undefined ? toX(seams[i + 1]) : toX(Math.max(trackLength, 125) + 15);
                if (i % 2 === 0) {
                    const patch = new THREE.Mesh(
                        new THREE.PlaneGeometry(Math.max(0.2, nextX - sx), TRACK_HALF_W * 2),
                        surfaces.wet.road
                    );
                    patch.rotation.x = -Math.PI / 2;
                    patch.position.set((sx + nextX) / 2, 0.19, 0);
                    patch.receiveShadow = true;
                    overlayGroup.add(patch);
                }
                const seam = new THREE.Mesh(
                    new THREE.BoxGeometry(0.18, 0.04, TRACK_HALF_W * 2 + 0.06),
                    new THREE.MeshBasicMaterial({color: 0x60a5fa})
                );
                seam.position.set(sx, 0.20, 0);
                overlayGroup.add(seam);
            }
            if (road === 'bumpy') {
                const bumpMat = new THREE.MeshStandardMaterial({color: 0xc2a87a, roughness: 0.85});
                for (let d = 8.5; d < 90; d += 5) {
                    const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, TRACK_HALF_W * 1.92), bumpMat);
                    b.position.set(toX(d), 0.22, 0);
                    b.castShadow = true;
                    overlayGroup.add(b);
                }
            }
            if (road === 'wavy') {
                // Continuous extruded 3D rolling wave road (6..96 m, 18 m wavelength = 5 smooth hills) matching wavyY3D
                const wShape = new THREE.Shape();
                wShape.moveTo(toX(WAVY_START), FLOOR_Y);
                const wSteps = 220;
                for (let i = 0; i <= wSteps; i++) {
                    const d = WAVY_START + ((WAVY_END - WAVY_START) * i) / wSteps;
                    const x3d = toX(d);
                    wShape.lineTo(x3d, wavyY3D(x3d));
                }
                wShape.lineTo(toX(WAVY_END), FLOOR_Y);
                wShape.closePath();
                const wExt = new THREE.ExtrudeGeometry(wShape, {depth: TRACK_HALF_W * 1.94, bevelEnabled: false});
                wExt.translate(0, 0, -TRACK_HALF_W * 0.97);
                const wMesh = new THREE.Mesh(wExt, surfaces.dry.road);
                wMesh.castShadow = true; wMesh.receiveShadow = true;
                overlayGroup.add(wMesh);

                // Subtle amber crest stripes across each of the 5 wave peaks so the rolling hills read cleanly
                const crestMat = new THREE.MeshBasicMaterial({color: 0xf59e0b});
                for (let d = WAVY_START + WAVY_LEN * 0.5; d < WAVY_END; d += WAVY_LEN) {
                    const x3d = toX(d);
                    const cStrip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, TRACK_HALF_W * 1.96), crestMat);
                    cStrip.position.set(x3d, wavyY3D(x3d) + 0.02, 0);
                    overlayGroup.add(cStrip);
                }
            }
            if (road === 'airtime') {
                // 1. Tall curved 3D jump takeoff ramp (0..11 m, climbing smoothly to 2.65*1.45 ≈ 3.84 units lip!)
                const kickerLen = 11 * METERS_TO_3D;
                const lipH = 2.65 * 1.45;
                const kShape = new THREE.Shape();
                kShape.moveTo(RAMP_END_X, FLOOR_Y);
                for (let i = 1; i <= 20; i++) {
                    const u = i / 20;
                    kShape.lineTo(RAMP_END_X + u * kickerLen, FLOOR_Y + lipH * u * u);
                }
                kShape.lineTo(RAMP_END_X + kickerLen, FLOOR_Y);
                kShape.closePath();
                const kExt = new THREE.ExtrudeGeometry(kShape, {depth: TRACK_HALF_W * 1.94, bevelEnabled: false});
                kExt.translate(0, 0, -TRACK_HALF_W * 0.97);
                const kickerMat = new THREE.MeshStandardMaterial({color: 0x3b444f, roughness: 0.72, metalness: 0.25});
                const kickerMesh = new THREE.Mesh(kExt, kickerMat);
                kickerMesh.castShadow = true; kickerMesh.receiveShadow = true;
                overlayGroup.add(kickerMesh);

                // Amber glowing takeoff lip strip + twin side curb pillars (flush with lip)
                const hazardMat = new THREE.MeshStandardMaterial({color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45, roughness: 0.42});
                const lipStrip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, TRACK_HALF_W * 1.98), hazardMat);
                lipStrip.position.set(RAMP_END_X + kickerLen - 0.16, FLOOR_Y + lipH - 0.10, 0);
                lipStrip.rotation.z = 0.72;
                overlayGroup.add(lipStrip);
                for (const sz of [-(TRACK_HALF_W + 0.14), TRACK_HALF_W + 0.14]) {
                    const lipPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, lipH + 0.04, 0.24), hazardMat);
                    lipPost.position.set(RAMP_END_X + kickerLen - 0.14, FLOOR_Y + (lipH + 0.04) / 2, sz);
                    overlayGroup.add(lipPost);
                }

                // 2. Matching sloped 3D Landing Ramp (36..46 m, descending smoothly from 1.85*1.45 ≈ 2.68 units to flat tarmac)
                const landStartX = toX(36);
                const landEndX = toX(46);
                const landLen3D = landEndX - landStartX;
                const landH = 1.85 * 1.45;
                const lShape = new THREE.Shape();
                lShape.moveTo(landStartX, FLOOR_Y);
                lShape.lineTo(landStartX, FLOOR_Y + landH);
                for (let i = 1; i <= 20; i++) {
                    const frac = i / 20;
                    const u = 1 - frac;
                    lShape.lineTo(landStartX + frac * landLen3D, FLOOR_Y + landH * u * u);
                }
                lShape.lineTo(landEndX, FLOOR_Y);
                lShape.closePath();
                const lExt = new THREE.ExtrudeGeometry(lShape, {depth: TRACK_HALF_W * 1.94, bevelEnabled: false});
                lExt.translate(0, 0, -TRACK_HALF_W * 0.97);
                const landRampMat = new THREE.MeshStandardMaterial({color: 0x374151, roughness: 0.74, metalness: 0.22});
                const landRampMesh = new THREE.Mesh(lExt, landRampMat);
                landRampMesh.castShadow = true; landRampMesh.receiveShadow = true;
                overlayGroup.add(landRampMesh);

                // Glowing emerald-green touchdown strip & curb beacon pillars flush with the 36 m landing crest
                const greenGlowMat = new THREE.MeshStandardMaterial({color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.78, roughness: 0.3});
                const crestStrip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, TRACK_HALF_W * 2.00), greenGlowMat);
                crestStrip.position.set(landStartX + 0.22, FLOOR_Y + landH - 0.12, 0);
                crestStrip.rotation.z = -0.60;
                overlayGroup.add(crestStrip);
                for (const sz of [-(TRACK_HALF_W + 0.14), TRACK_HALF_W + 0.14]) {
                    const landPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, landH + 0.04, 0.24), greenGlowMat);
                    landPost.position.set(landStartX + 0.14, FLOOR_Y + (landH + 0.04) / 2, sz);
                    overlayGroup.add(landPost);
                }
                // Green landing zone overlay down the sloped landing deck (36..46 m)
                for (let i = 0; i < 6; i++) {
                    const f0 = i / 6, f1 = (i + 1) / 6;
                    const x0 = landStartX + f0 * landLen3D, x1 = landStartX + f1 * landLen3D;
                    const y0 = FLOOR_Y + landH * (1 - f0) * (1 - f0), y1 = FLOOR_Y + landH * (1 - f1) * (1 - f1);
                    const segLen = Math.hypot(x1 - x0, y1 - y0);
                    const segAng = Math.atan2(y1 - y0, x1 - x0);
                    const pad = new THREE.Mesh(
                        new THREE.PlaneGeometry(segLen + 0.05, TRACK_HALF_W * 1.88),
                        new THREE.MeshBasicMaterial({color: 0x10b981, transparent: true, opacity: 0.22})
                    );
                    pad.rotation.order = 'YXZ';
                    pad.rotation.x = -Math.PI / 2;
                    pad.rotation.y = 0;
                    const segHolder = new THREE.Group();
                    segHolder.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.025, 0);
                    segHolder.rotation.z = segAng;
                    segHolder.add(pad);
                    overlayGroup.add(segHolder);
                }
            }
            if (road === 'snow') {
                const bankMat = new THREE.MeshStandardMaterial({color: 0xedf4fa, roughness: 0.9, flatShading: true});
                for (const bz of [-TRACK_HALF_W - 0.9, TRACK_HALF_W + 1.2]) {
                    for (let bx = 1; bx < 185; bx += 4.2) {
                        const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), bankMat);
                        mound.position.set(bx, 0.25, bz);
                        mound.scale.set(2.1, 0.55, 0.95);
                        overlayGroup.add(mound);
                    }
                }
            }
        }

        let hasRendered = false;
        function resize(rerender = false) {
            const rect = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : canvas.getBoundingClientRect();
            const w = Math.max(320, Math.round(rect.width));
            const h = Math.max(200, Math.round(rect.height));
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
                renderer.setPixelRatio(dpr);
                renderer.setSize(w, h, false);
                camera.aspect = w / h;
                // Slightly widen FOV on narrow portrait viewports so ramp + 72m stay framed
                camera.fov = w / h < 1.1 ? 50 : 38;
                camera.updateProjectionMatrix();
                if (rerender && hasRendered) renderer.render(scene, camera);
            }
        }

        function renderState(opts) {
            resize();
            const {
                road, trackLength, timed, isApproach,
                simX, simHeight, frontContact, pitch, roll, yaw, lateral,
                wheelAngle, frontWheelAngle, rearWheelAngle, frontLoadRatio, pressure,
                distance, target, impactAge, elapsed, slip, speed, correction, sideslip
            } = opts;

            const maneuverSetup = helpers.maneuvers && helpers.maneuvers[road];
            if (opts.tireType || opts.rimColor) suv.setTireType(opts.tireType || 'summer', opts.rimColor);
            if (opts.vehicleType) suv.setVehicle(opts.vehicleType);
            updateRun1Marker(!maneuverSetup ? opts.run1Marker : null);
            const surf = helpers.surfaceAt(road, 0);
            applySurface(surf);

            if (maneuverSetup) {
                syncManeuverCourse(road);
                maneuverGroup.visible = true;
                roadDeck.visible = false;
                nearCurb.visible = false;
                amberLine.visible = Boolean(timed);
                barrierGroup.visible = false;
                tickGroup.visible = false;
                targetGroup.visible = false;
                rampGroup.visible = Boolean(timed);
                overlayGroup.visible = false;
            } else {
                maneuverGroup.visible = false;
                roadDeck.visible = true;
                nearCurb.visible = true;
                amberLine.visible = true;
                barrierGroup.visible = surf !== 'snow';
                tickGroup.visible = true;
                overlayGroup.visible = true;
                rebuildTicks(trackLength);
                syncOverlays(road, trackLength, timed);
                rampGroup.visible = Boolean(timed);
            }

            // Target line & 6 wooden target crates (straight braking courses AND curved sweeping Brake-in-Turn courses!)
            const activeTarget = maneuverSetup ? maneuverSetup.stopTarget : (timed ? target : undefined);
            if (activeTarget !== undefined) {
                targetGroup.visible = true;
                const tpt = maneuverSetup ? coursePoseAt(road, activeTarget) : {x: RAMP_END_X + activeTarget * METERS_TO_3D, z: 0, theta: 0, nx: 0, nz: 1};
                const fwdX = Math.cos(tpt.theta), fwdZ = Math.sin(tpt.theta);
                const lineSurfY = road === 'wavy' ? wavyY3D(tpt.x) : FLOOR_Y;
                redLine.position.set(tpt.x, lineSurfY + 0.015, tpt.z);
                redLine.rotation.set(0, -tpt.theta, road === 'wavy' ? Math.atan(-wavySlope3D(tpt.x)) : 0);
                const progress = Math.min(1, (impactAge || 0) / 0.85);
                const scatter = 1 - (1 - progress) ** 2;
                for (let i = 0; i < 6; i++) {
                    const row = i < 4 ? 0 : 1;
                    const lane = row ? (i - 4.5) * 0.92 : (i - 1.5) * 0.92;
                    const side = Math.sign(lane) || 1;
                    const flight = 4 * scatter * (1 - scatter);
                    const along = 1.45 + scatter * (5.8 + i * 1.4);
                    const across = lane + side * scatter * (1.9 + (i % 3) * 0.9);
                    const bx = tpt.x + fwdX * along + tpt.nx * across;
                    const boxGroundY = road === 'wavy' ? wavyY3D(bx) - FLOOR_Y : 0;
                    const bm = targetBoxes[i];
                    bm.position.set(
                        bx,
                        boxGroundY + 0.49 + row * 0.63 * (1 - scatter) + flight * (1.45 + i * 0.35),
                        tpt.z + fwdZ * along + tpt.nz * across
                    );
                    bm.rotation.set(scatter * (i + 1) * 1.1, -tpt.theta + scatter * side * 1.8, scatter * -1.4);
                }
            } else {
                targetGroup.visible = false;
            }

            // Keep background trees, boulders, light poles, and control tower clear of wide sweeping left hooks
            scenery.position.z = (maneuverSetup && (maneuverSetup.fishhook || (maneuverSetup.turnArc && maneuverSetup.turnArc.dir < 0)))
                ? (maneuverSetup.turnArc && maneuverSetup.turnArc.kappa < 0.03 ? -68 : -42) : 0;

            // Vehicle 3D pose: tall roller-coaster drop seamlessly matched to flat/maneuver strip exit speed
            const vz = maneuverSetup
                ? (isApproach ? 0 : (lateral || 0) * LAT_SCALE)
                : Math.max(-TRACK_HALF_W + 0.8, Math.min(TRACK_HALF_W - 0.8, (lateral || 0) * 0.45));
            let focusX = 0, focusY = 0, vzCam = vz;
            if (isApproach) {
                const fc = frontContact !== undefined ? frontContact : (simX + 25);
                let frontX3D;
                if (fc <= -145) {
                    // Roll smoothly across the tall launch deck
                    frontX3D = bayFrontX + ((fc + 145) / 80) * 2.8;
                } else {
                    // Parameterize by TRUE 3D arc length s(u) = totalRampArc * u^p so ds/dt rises strictly
                    // monotonically and hits exact flat/maneuver entry speed at u=1 (0 m).
                    const u = Math.max(0, Math.min(1, ((elapsed || 0) - 0.85) / 1.65));
                    const entryKph = maneuverSetup ? maneuverSetup.speed : 100;
                    const entrySpeed3D = (entryKph / 3.6) * METERS_TO_3D;
                    const pArc = Math.max(1.2, (entrySpeed3D * 1.65) / totalRampArc);
                    frontX3D = rampXAtArc(totalRampArc * Math.pow(u, pArc));
                }
                const solved = solve3DRampPose(frontX3D);
                suv.root.position.set(
                    solved.midX - TIRE_R * Math.sin(solved.pitch),
                    solved.midY - TIRE_R * Math.cos(solved.pitch),
                    vz
                );
                suv.root.rotation.set(0, -(yaw || 0), -solved.pitch);
                const v3d = ((speed || 0) / 3.6) * METERS_TO_3D;
                const kappa = surfaceCurvature3D(solved.midX);
                const gOut = Math.max(-0.22, Math.min(0.10, -(v3d * v3d * kappa) * 0.008));
                suv.bodyGroup.position.y = gOut;
                suv.bodyGroup.rotation.set(0, 0, 0);
                focusX = solved.midX - ((speed || 0) / 100) * 1.6;
                focusY = Math.max(0, solved.midY - FLOOR_Y);
            } else {
                let vx = RAMP_END_X - AXLE_HALF + (distance || 0) * METERS_TO_3D;
                let vzPose = vz;
                let yawPose = yaw || 0;
                if (maneuverSetup && (maneuverSetup.fishhook || maneuverSetup.turnArc)) {
                    const pt = coursePoseAt(road, distance || 0);
                    const rawLatErr = ((lateral || 0) - helpers.maneuverCenter(road, distance || 0)) * LAT_SCALE;
                    const latErr = Math.max(-7.5, Math.min(7.5, rawLatErr * (maneuverSetup.turnArc ? 0.90 : 0.55)));
                    vx = pt.x + pt.nx * latErr;
                    vzPose = pt.z + pt.nz * latErr;
                    const refHeading = (maneuverSetup.turnArc && helpers.turnArcHeading)
                        ? helpers.turnArcHeading(road, distance || 0)
                        : Math.atan(helpers.maneuverCenter(road, (distance || 0) + 0.5) - helpers.maneuverCenter(road, (distance || 0) - 0.5));
                    const slipYaw = (yaw || 0) - refHeading;
                    yawPose = pt.theta + slipYaw * (maneuverSetup.turnArc ? 1.35 : 1.0);
                }
                const isAirJump = road === 'airtime' && (simHeight || 0) > 0.01;
                const isSoftGround = (road === 'snow' || road === 'sand') && (distance || 0) > 0.05;
                // Wheels physically dig into loose sand & packed snow, deeper under braking slip & weight transfer
                const sinkDepth = isSoftGround
                    ? (road === 'sand' ? 0.11 : 0.075) + (slip || 0) * (road === 'sand' ? 0.14 : 0.09) + (pressure || 0) * 0.035
                    : 0;
                let vy = FLOOR_Y - sinkDepth + (isAirJump ? (simHeight / 52) * 1.45 : (simHeight || 0) * 0.035);
                // Pitch nose up on kicker ramp, level/slightly nose-down in flight, or solve exact 2-axle tangent contact on Wavy Road
                let airPitch = 0;
                if (road === 'wavy') {
                    const frontContactX = RAMP_END_X + (distance || 0) * METERS_TO_3D;
                    const solvedW = solve3DWavyPose(frontContactX);
                    vx = solvedW.midX - TIRE_R * Math.sin(solvedW.pitch);
                    vy = solvedW.midY - TIRE_R * Math.cos(solvedW.pitch);
                    airPitch = -solvedW.pitch;
                } else if (road === 'airtime' && (distance || 0) < 50.5) {
                    const d = distance || 0;
                    const fx = RAMP_END_X + d * METERS_TO_3D;
                    const rx = fx - 2 * AXLE_HALF;
                    const kickerLen = 11 * METERS_TO_3D;
                    const lipH = 2.65 * 1.45;
                    const landStartX = RAMP_END_X + 36 * METERS_TO_3D;
                    const landEndX = RAMP_END_X + 46 * METERS_TO_3D;
                    const landLen3D = landEndX - landStartX;
                    const landH = 1.85 * 1.45;
                    const takeoffY3D = x => {
                        if (x <= RAMP_END_X) return FLOOR_Y;
                        const u = Math.min(1, (x - RAMP_END_X) / kickerLen);
                        return FLOOR_Y + lipH * u * u;
                    };
                    const landY3D = x => {
                        if (x >= landEndX) return FLOOR_Y;
                        if (x < landStartX) {
                            // Extend crest tangent slightly backward so rear wheels clear the crest cleanly on touchdown
                            const crestSlope = -(2 * landH) / landLen3D;
                            return FLOOR_Y + landH + crestSlope * (x - landStartX);
                        }
                        const u = (landEndX - x) / landLen3D;
                        return FLOOR_Y + landH * u * u;
                    };
                    if (d <= 11.0) {
                        // Exact 2-axle contact climbing the curved takeoff kicker ramp
                        const fy = takeoffY3D(fx);
                        const ry = takeoffY3D(rx);
                        airPitch = Math.atan2(fy - ry, 2 * AXLE_HALF);
                        vx = fx - AXLE_HALF * Math.cos(airPitch);
                        vy = fy - AXLE_HALF * Math.sin(airPitch);
                    } else if (d < 36.0) {
                        // Big-air parabolic arc: nose-up launch -> level soaring apex -> nose-down matching landing ramp slope
                        const frac = (d - 11.0) / 25.0;
                        airPitch = 0.62 * (1 - frac) + (-0.60) * frac;
                        const fy = FLOOR_Y + ((simHeight || 0) / 52) * 1.45;
                        vx = fx - AXLE_HALF * Math.cos(airPitch);
                        vy = fy - AXLE_HALF * Math.sin(airPitch);
                    } else {
                        // Exact 2-axle contact descending the sloped landing ramp onto flat tarmac (36..50 m)
                        const fy = landY3D(fx);
                        const ry = landY3D(rx);
                        airPitch = Math.atan2(fy - ry, 2 * AXLE_HALF);
                        vx = fx - AXLE_HALF * Math.cos(airPitch);
                        vy = fy - AXLE_HALF * Math.sin(airPitch);
                    }
                }
                const rolloverAge = opts.rolloverAge || 0;
                if (rolloverAge > 0) {
                    // Dramatic 3D SUV rollover: lifts onto 2 wheels, rolls onto side & roof while tumbling outward
                    const rp = Math.min(1, rolloverAge / 1.15);
                    const dir = -(opts.rolloverDir || 1);
                    const lift = Math.sin(rp * Math.PI) * 1.15 + Math.min(0.62, rp * 0.85);
                    suv.root.position.set(vx, vy + lift, vzPose + dir * rp * 2.5);
                    suv.root.rotation.set(dir * (0.28 + rp * Math.PI * 1.12), -yawPose, 0);
                    suv.bodyGroup.position.y = 0;
                    suv.bodyGroup.rotation.set(0, 0, 0);
                } else {
                    suv.root.position.set(vx, vy, vzPose);
                    suv.root.rotation.set(0, -yawPose, airPitch);
                    const transfer = Math.max(0, (frontLoadRatio ?? 0.5) - 0.5);
                    // Allow full positive nose-dive AND negative rebound oscillation during 1s standstill settling
                    const dive = Math.max(-0.15, Math.min(0.18, (pitch || 0) * 1.65 + transfer * 0.15));
                    const bodyRoll = maneuverSetup ? -(roll || 0) * 1.45 : -(roll || 0);
                    suv.bodyGroup.position.y = -Math.abs(dive) * 0.30 - Math.abs(bodyRoll) * 0.22;
                    suv.bodyGroup.rotation.set(bodyRoll, 0, -dive);
                }
                focusX = vx - ((speed || 0) / 100) * 1.6;
                focusY = isAirJump ? Math.max(0, (vy - FLOOR_Y) * 0.52) : 0;
                if (maneuverSetup && (maneuverSetup.fishhook || maneuverSetup.turnArc)) {
                    focusX = vx;
                    vzCam = vzPose;
                }
            }

            // Camera: elevated overview for curling Fishhook & sweeping Brake-in-Turn arcs, 3/4 chase for other maneuvers
            if (maneuverSetup && (maneuverSetup.fishhook || maneuverSetup.turnArc) && !isApproach) {
                const arcDir = maneuverSetup.turnArc ? maneuverSetup.turnArc.dir : -1;
                const wideArc = Boolean(maneuverSetup.turnArc && maneuverSetup.turnArc.kappa < 0.03);
                const camH = wideArc ? 25.5 : 21.5;
                const camZ = wideArc ? (arcDir > 0 ? 44.0 : 40.0) : (arcDir > 0 ? 36.0 : 33.0);
                camera.position.set(focusX + (wideArc ? 10.0 : 8.0), camH, vzCam + camZ);
                camera.lookAt(focusX + (wideArc ? 6.0 : 4.0), 0.8, vzCam + (arcDir > 0 ? 5.0 : -6.0));
            } else if (maneuverSetup && !isApproach) {
                const focusZ = vz * 0.72;
                camera.position.set(focusX + 18.0, 11.8, focusZ + 29.0);
                camera.lookAt(focusX + 11.5, 1.2, focusZ * 0.85);
            } else {
                const camY = 8.2 + focusY * 0.44;
                const lookY = 2.4 + focusY * 0.36;
                camera.position.set(focusX + CAM_OFFSET_X, camY, CAM_OFFSET_Z + focusY * 0.45);
                camera.lookAt(focusX + LOOK_OFFSET_X, lookY, -2.0);
            }
            skyMesh.position.x = focusX;
            sun.position.set(focusX - 18, 36, 26);
            sun.target.position.set(focusX + 6, 0, maneuverSetup ? vz * 0.5 : 0);
            sun.target.updateMatrixWorld();

            suv.brakeMat.emissiveIntensity = pressure > 0.01 ? 0.4 + pressure * 1.6 : 0.18;
            // Amber ESC roof beacon lights up when stability control actively intervenes
            const escAct = Math.max(0, Math.min(1, correction || 0));
            suv.escMesh.visible = escAct > 0.04;
            suv.escMat.emissiveIntensity = escAct > 0.04 ? 0.65 + escAct * 2.4 : 0;

            // Front wheel steering angle on maneuver courses
            const steerAng = maneuverSetup
                ? Math.max(-0.42, Math.min(0.42, (yaw || 0) * 0.65 + (sideslip || 0) * 0.25))
                : 0;
            suv.frontWheelPivots[0].rotation.y = suv.frontWheelPivots[1].rotation.y = -steerAng;

            // Rear axle (indices 0,1) and front axle (indices 2,3) spin and lock independently
            const rAng = rearWheelAngle !== undefined ? rearWheelAngle : (wheelAngle || 0);
            const fAng = frontWheelAngle !== undefined ? frontWheelAngle : (wheelAngle || 0);
            suv.wheels[0].rotation.z = suv.wheels[1].rotation.z = -rAng;
            suv.wheels[2].rotation.z = suv.wheels[3].rotation.z = -fAng;

            // Skid marks (dry/wet) or deeply carved tire ruts (snow/sand) on straight flat track
            const softSurf = road === 'snow' || road === 'sand';
            if (!maneuverSetup && !isApproach && road !== 'wavy' && road !== 'airtime' && distance > 0.2 && (softSurf || slip > 0.12 || pressure > 0.05)) {
                const len = Math.max(0.1, distance * METERS_TO_3D);
                skidLeft.visible = skidRight.visible = true;
                skidMat.color.setHex(road === 'sand' ? 0x8f6b43 : road === 'snow' ? 0x90a8be : 0x101418);
                skidMat.opacity = road === 'sand' ? 0.78 : road === 'snow' ? 0.68 : 0.55;
                skidLeft.scale.set(len, softSurf ? 1.35 : 0.82, 1);
                skidRight.scale.set(len, softSurf ? 1.35 : 0.82, 1);
                skidLeft.position.x = skidRight.position.x = RAMP_END_X - AXLE_HALF + len / 2;
                skidLeft.position.z = vz - WHEEL_HALF_TRACK;
                skidRight.position.z = vz + WHEEL_HALF_TRACK;
            } else {
                skidLeft.visible = skidRight.visible = false;
            }

            // 3D Snow/Sand Bow-Wave Pile-Up Wedges ahead of all 4 wheels (larger on heavily loaded front tires)
            if (!maneuverSetup && !isApproach && softSurf && (distance || 0) > 0.35 && ((slip || 0) > 0.04 || (pressure || 0) > 0.02)) {
                pileGroup.visible = true;
                const pMat = road === 'sand' ? sandPileMat : snowPileMat;
                const baseGrow = Math.min(1.25, 0.32 + (slip || 0) * 0.95 + (pressure || 0) * 0.35);
                const sandBoost = road === 'sand' ? 1.18 : 0.92;
                const wheelSpecs = [
                    {ax: -AXLE_HALF, sz: -WHEEL_HALF_TRACK, mult: 0.78},
                    {ax: -AXLE_HALF, sz:  WHEEL_HALF_TRACK, mult: 0.78},
                    {ax:  AXLE_HALF, sz: -WHEEL_HALF_TRACK, mult: 1.16},
                    {ax:  AXLE_HALF, sz:  WHEEL_HALF_TRACK, mult: 1.16}
                ];
                for (let i = 0; i < 4; i++) {
                    const ws = wheelSpecs[i];
                    const pm = pileMeshes[i];
                    pm.material = pMat;
                    const s = baseGrow * sandBoost * ws.mult;
                    pm.position.set(suv.root.position.x + ws.ax + TIRE_R * 0.92, FLOOR_Y + 0.07 * s, vz + ws.sz);
                    pm.scale.set(1.15 * s, 0.68 * s, 1.05 * s);
                    pm.rotation.set(0.2 * i, 0.5 * i, -0.25);
                }
            } else {
                pileGroup.visible = false;
            }

            // Rain weather animation centered around camera X
            rainLines.visible = Boolean(surf === 'wet' || road === 'wet' || (helpers.courseSeams[road] && helpers.courseSeams[road].length > 0));
            if (rainLines.visible) {
                rainLines.position.x = focusX;
                const arr = rainGeo.attributes.position.array;
                const t = (elapsed || 0) * 18;
                for (let i = 0; i < rainCount; i++) {
                    const baseY = ((i * 31) % 24);
                    const y = ((baseY - t) % 24 + 24) % 24;
                    arr[i * 6 + 1] = y;
                    arr[i * 6 + 4] = y - 0.9;
                }
                rainGeo.attributes.position.needsUpdate = true;
            }

            // Animate 3D Moose herd stepping onto the two-lane road on Moose Test
            const mooseList = (maneuverSetup && maneuverSetup.twoLane && opts.mooseList) ? opts.mooseList : null;
            for (let i = 0; i < mooseActors.length; i++) {
                const actor = mooseActors[i];
                const spec = mooseList && mooseList[i];
                if (!spec) {
                    actor.root.visible = false;
                    continue;
                }
                const distAhead = spec.x - (isApproach ? 0 : (distance || 0));
                const revealDist = spec.revealDist || 38;
                // Keep moose hidden in the forest until the SUV enters its randomized revealDist window
                if (distAhead > revealDist && !(i === opts.mooseHitIndex && (opts.mooseHitAge || 0) > 0)) {
                    actor.root.visible = false;
                    continue;
                }
                const walkSpan = Math.max(8, revealDist * 0.36);
                const walkProgress = Math.max(0, Math.min(1, (revealDist - distAhead) / walkSpan));
                const laneZ = spec.lane * (maneuverSetup.laneOffset || 1.85) * LAT_SCALE;
                const edgeZ = spec.lane * 6.8;
                const mz = edgeZ + (laneZ - edgeZ) * (1 - (1 - walkProgress) ** 2);
                actor.root.visible = true;
                const hit = i === opts.mooseHitIndex && (opts.mooseHitAge || 0) > 0;
                if (hit) {
                    const p = Math.min(1, opts.mooseHitAge / 0.85);
                    const arc = 4 * p * (1 - p);
                    actor.root.position.set(
                        RAMP_END_X + spec.x * METERS_TO_3D + p * 14.5,
                        FLOOR_Y + arc * 5.8 + p * 1.1,
                        mz + spec.lane * p * 4.8
                    );
                    actor.root.rotation.set(spec.lane * p * 5.4, (spec.lane > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + p * 3.8, -p * 7.6);
                    actor.body.position.y = 0;
                } else {
                    actor.root.position.set(RAMP_END_X + spec.x * METERS_TO_3D, FLOOR_Y, mz);
                    // Face inward across the lane (right-side moose faces -Z/left, left-side moose faces +Z/right)
                    actor.root.rotation.set(0, spec.lane > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0);
                    // Subtle stride bob while walking onto the lane, calm head bob once standing
                    const stride = walkProgress > 0.02 && walkProgress < 0.98 ? Math.sin(walkProgress * Math.PI * 4) : 0;
                    actor.body.position.y = Math.abs(stride) * 0.09;
                    actor.headGroup.rotation.z = Math.sin((elapsed || 0) * 2.5 + i) * 0.06;
                    actor.legs[0].rotation.z = actor.legs[3].rotation.z = stride * 0.35;
                    actor.legs[1].rotation.z = actor.legs[2].rotation.z = -stride * 0.35;
                }
            }

            // 3D wheel smoke / wet spray / snow plumes / sand dust
            updateWheelParticles(opts, helpers.surfaceAt(road, Math.max(0, distance || 0)));

            hasRendered = true;
            renderer.render(scene, camera);
        }

        window.addEventListener('resize', () => resize(true));
        return {renderState, resize, active: true};
    }

    function createGarage3D(canvas) {
        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({
                canvas,
                antialias: true,
                alpha: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: true
            });
        } catch {
            return null;
        }
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        renderer.setClearColor(0x0f1821, 1);

        const scene = new THREE.Scene();
        scene.fog = new THREE.Fog(0x0f1821, 18, 42);

        const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.3, 80);
        const hemi = new THREE.HemisphereLight(0xb9dcff, 0x1b242d, 0.85);
        scene.add(hemi);
        const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.75);
        keyLight.position.set(6, 9, 7);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.left = -5; keyLight.shadow.camera.right = 5;
        keyLight.shadow.camera.top = 5; keyLight.shadow.camera.bottom = -5;
        scene.add(keyLight);
        const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
        rimLight.position.set(-7, 5, -6);
        scene.add(rimLight);

        // Engineering workshop bay floor, walls, overhead LED strips & tool cabinets
        const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(54, 54),
            new THREE.MeshStandardMaterial({color: 0x2a3542, roughness: 0.42, metalness: 0.28})
        );
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        scene.add(floor);

        // Low-poly workshop room backdrop (walls, pillars, overhead LED bars, tool chest, workbench)
        const bayGroup = new THREE.Group();
        const wallMat = new THREE.MeshStandardMaterial({color: 0x1a2533, roughness: 0.78, metalness: 0.16});
        const pillarMat = new THREE.MeshStandardMaterial({color: 0x121b26, roughness: 0.65, metalness: 0.32});
        const ledMat = new THREE.MeshStandardMaterial({color: 0xf8fafc, emissive: 0xdbeafe, emissiveIntensity: 1.85});
        const cabBlueMat = new THREE.MeshStandardMaterial({color: 0x1e40af, roughness: 0.42, metalness: 0.45});
        const drawerTrimMat = new THREE.MeshStandardMaterial({color: 0x94a3b8, roughness: 0.35, metalness: 0.7});

        const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 8.5, 0.4), wallMat);
        backWall.position.set(0, 4.25, -9.2);
        backWall.receiveShadow = true;
        bayGroup.add(backWall);

        for (const side of [-1, 1]) {
            const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8.5, 22), wallMat);
            sideWall.position.set(side * 13.8, 4.25, 1.5);
            bayGroup.add(sideWall);
        }
        // Structural columns & overhead LED light tubes along back wall
        for (const px of [-10, -4.6, 4.6, 10]) {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 8.5, 0.55), pillarMat);
            pillar.position.set(px, 4.25, -8.9);
            bayGroup.add(pillar);
        }
        for (const lx of [-7.3, 0, 7.3]) {
            const fixture = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.22), ledMat);
            fixture.position.set(lx, 5.15, -8.85);
            bayGroup.add(fixture);
        }
        // Left blue rolling tool chest
        const chest = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.55, 1.0), cabBlueMat);
        chest.position.set(-7.6, 0.92, -7.8);
        chest.castShadow = true; chest.receiveShadow = true;
        bayGroup.add(chest);
        for (let d = 0; d < 4; d++) {
            const handle = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.06), drawerTrimMat);
            handle.position.set(-7.6, 0.45 + d * 0.32, -7.27);
            bayGroup.add(handle);
        }
        // Right steel workbench + pegboard
        const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 1.05), pillarMat);
        bench.position.set(7.8, 0.68, -7.85);
        bench.castShadow = true; bench.receiveShadow = true;
        bayGroup.add(bench);
        const benchTop = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.10, 1.15), drawerTrimMat);
        benchTop.position.set(7.8, 1.40, -7.85);
        bayGroup.add(benchTop);
        const pegboard = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, 0.08), pillarMat);
        pegboard.position.set(7.8, 2.75, -8.92);
        bayGroup.add(pegboard);
        scene.add(bayGroup);

        const turntable = new THREE.Group();
        scene.add(turntable);
        const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(3.45, 3.62, 0.16, 48),
            new THREE.MeshStandardMaterial({color: 0x263240, roughness: 0.48, metalness: 0.38})
        );
        pad.position.y = 0.08;
        pad.receiveShadow = true;
        turntable.add(pad);

        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(3.48, 0.05, 10, 64),
            new THREE.MeshStandardMaterial({color: 0xdbeafe, emissive: 0x60a5fa, emissiveIntensity: 0.95, roughness: 0.22})
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.16;
        turntable.add(ring);

        const suv = build3DSuv();
        suv.root.position.set(0, 0.16, 0);
        turntable.add(suv.root);

        // Wide chassis-dyno roller drums beneath front & rear axles (independent front/rear materials & spin!)
        const rearRollerMat = new THREE.MeshStandardMaterial({
            color: 0x334155, emissive: 0x0ea5e9, emissiveIntensity: 0.0, roughness: 0.35, metalness: 0.72
        });
        const frontRollerMat = new THREE.MeshStandardMaterial({
            color: 0x334155, emissive: 0x0ea5e9, emissiveIntensity: 0.0, roughness: 0.35, metalness: 0.72
        });
        const rollerCapMat = new THREE.MeshStandardMaterial({color: 0x1e293b, roughness: 0.5, metalness: 0.65});
        const rollerGroup = new THREE.Group();
        rollerGroup.visible = false;
        const rollerLen = (WHEEL_HALF_TRACK + 0.52) * 2; // ~3.60, extending cleanly beyond outer tire edges (~3.12)
        const rollerGeo = new THREE.CylinderGeometry(0.115, 0.115, rollerLen, 16);
        rollerGeo.rotateX(Math.PI / 2);
        const capGeo = new THREE.BoxGeometry(0.68, 0.24, 0.14);
        const rearRollerBars = [];
        const frontRollerBars = [];
        for (const ax of [-AXLE_HALF, AXLE_HALF]) {
            const isFront = ax === AXLE_HALF;
            const rMat = isFront ? frontRollerMat : rearRollerMat;
            const targetList = isFront ? frontRollerBars : rearRollerBars;
            for (const dx of [-0.21, 0.21]) {
                const rMesh = new THREE.Mesh(rollerGeo, rMat);
                rMesh.position.set(ax + dx, 0.175, 0);
                rollerGroup.add(rMesh);
                targetList.push(rMesh);
            }
            for (const sz of [-1, 1]) {
                const cap = new THREE.Mesh(capGeo, rollerCapMat);
                cap.position.set(ax, 0.19, sz * (rollerLen * 0.5 + 0.05));
                rollerGroup.add(cap);
            }
        }
        turntable.add(rollerGroup);

        // Pooled 3D tire smoke puffs for rear-wheel burnout
        const SMOKE_COUNT = 28;
        const smokeGeo = new THREE.IcosahedronGeometry(0.24, 1);
        const smokeMat = new THREE.MeshStandardMaterial({
            color: 0xdbe6ef, roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.58, depthWrite: false
        });
        const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_COUNT);
        smokeInst.frustumCulled = false;
        turntable.add(smokeInst);
        const smokePool = Array.from({length: SMOKE_COUNT}, () => ({
            life: 0, maxLife: 0.7, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, scale: 1
        }));
        let smokeCursor = 0;
        const smokeDummy = new THREE.Object3D();
        function resetSmoke() {
            smokeDummy.scale.set(0, 0, 0);
            smokeDummy.updateMatrix();
            for (let i = 0; i < SMOKE_COUNT; i++) {
                smokePool[i].life = 0;
                smokeInst.setMatrixAt(i, smokeDummy.matrix);
            }
            smokeInst.instanceMatrix.needsUpdate = true;
        }
        resetSmoke();

        // Live bench-test physics state for Garage reactions (Bounce, Roll, Tire burnout, Brake check)
        const dyn = {
            yaw: 0.58, dragging: false, lastX: 0,
            heave: 0, heaveV: 0, heaveK: 42, heaveC: 6.5,
            roll: 0, rollV: 0, rollK: 34, rollC: 5.5,
            pitch: 0, pitchV: 0, pitchK: 38, pitchC: 6.5,
            frontAng: 0, rearAng: 0, frontOmega: 0, rearOmega: 0,
            brakeGlow: 0, escGlow: 0, platformZ: 0, jumpY: 0,
            mode: 'idle', modeTime: 0,
            bounceData: null, bounceLanded: false, onBounceLand: null,
            rollData: null, onComplete: null,
            burnout: {duration: 3.7, intensity: 1.0, emitAcc: 0},
            brakeCheck: {spinDuration: 1.85, frontStop: 0.65, rearStop: 0.80, braked: false},
            active: false, raf: null, lastTs: 0
        };

        function resize(rerender = false) {
            const rect = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : canvas.getBoundingClientRect();
            const w = Math.max(280, Math.round(rect.width));
            const h = Math.max(180, Math.round(rect.height));
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
                renderer.setPixelRatio(dpr);
                renderer.setSize(w, h, false);
                camera.aspect = w / h;
                camera.fov = w / h < 1.15 ? 43 : 34;
                if (w >= 960) {
                    // Frame the full SUV + turntable cleanly centered in the open left ~64% stage
                    camera.setViewOffset(w, h, Math.round(w * 0.19), Math.round(h * 0.03), w, h);
                } else {
                    camera.clearViewOffset();
                }
                camera.updateProjectionMatrix();
                if (rerender) drawFrame(0);
            }
        }

        function emitBurnoutSmoke(intensity) {
            for (const side of [-WHEEL_HALF_TRACK, WHEEL_HALF_TRACK]) {
                const p = smokePool[smokeCursor];
                smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
                p.life = 0.001;
                p.maxLife = 0.52 + Math.random() * 0.34;
                p.x = -1.38 - Math.random() * 0.25;
                p.y = 0.26 + Math.random() * 0.14;
                p.z = side + (Math.random() - 0.5) * 0.22;
                p.vx = -(1.4 + Math.random() * 1.4) * (0.7 + 0.4 * intensity);
                p.vy = 0.65 + Math.random() * 0.65;
                p.vz = (Math.random() - 0.5) * 0.55;
                p.scale = (0.45 + Math.random() * 0.45) * (0.75 + 0.35 * intensity);
            }
        }

        function updateSmoke(step) {
            let dirty = false;
            for (let i = 0; i < SMOKE_COUNT; i++) {
                const p = smokePool[i];
                if (p.life > 0) {
                    p.life += step;
                    if (p.life >= p.maxLife) {
                        p.life = 0;
                        smokeDummy.scale.set(0, 0, 0);
                        smokeDummy.updateMatrix();
                        smokeInst.setMatrixAt(i, smokeDummy.matrix);
                    } else {
                        const u = p.life / p.maxLife;
                        p.x += p.vx * step;
                        p.y += p.vy * step;
                        p.z += p.vz * step;
                        p.vx *= 0.96;
                        const s = p.scale * (0.65 + u * 1.65) * (1 - u * 0.65);
                        smokeDummy.position.set(p.x, p.y, p.z);
                        smokeDummy.rotation.set(u * 1.8, u * 1.3, 0);
                        smokeDummy.scale.set(s, s, s);
                        smokeDummy.updateMatrix();
                        smokeInst.setMatrixAt(i, smokeDummy.matrix);
                    }
                    dirty = true;
                }
            }
            if (dirty) smokeInst.instanceMatrix.needsUpdate = true;
        }

        function drawFrame(dt) {
            if (dt > 0) {
                const step = Math.min(0.033, dt);
                if (!dyn.dragging && dyn.mode !== 'roll') dyn.yaw += step * 0.18;
                dyn.modeTime += step;

                if (dyn.mode === 'bounce' && dyn.bounceData) {
                    const liftDur = 0.46;
                    if (dyn.modeTime < liftDur) {
                        // Smooth ballistic jump up & back onto turntable
                        const u = dyn.modeTime / liftDur;
                        dyn.jumpY = 4 * u * (1 - u) * 0.92;
                        dyn.heave = 0.06 * Math.sin(u * Math.PI);
                    } else {
                        dyn.jumpY = 0;
                        if (!dyn.bounceLanded) {
                            dyn.bounceLanded = true;
                            if (dyn.onBounceLand) dyn.onBounceLand();
                        }
                        const landT = dyn.modeTime - liftDur;
                        const settleCap = dyn.bounceData.settledAt ? Math.min(3.0, dyn.bounceData.settledAt + 0.18) : 2.6;
                        const idx = Math.min(dyn.bounceData.poses.length - 1, Math.floor(landT / dyn.bounceData.step));
                        dyn.heave = -(dyn.bounceData.poses[idx] || 0) * 2.25;
                        if (idx >= dyn.bounceData.poses.length - 1 || landT >= settleCap) {
                            dyn.mode = 'idle';
                            dyn.heave = 0; dyn.heaveV = 0;
                            const done = dyn.onComplete; dyn.onComplete = null;
                            if (done) done();
                        }
                    }
                    dyn.platformZ *= 0.85;
                    dyn.frontOmega *= 0.92; dyn.rearOmega *= 0.92;
                } else if (dyn.mode === 'roll' && dyn.rollData) {
                    const idx = Math.floor(dyn.modeTime / dyn.rollData.step);
                    if (idx < dyn.rollData.samples.length) {
                        const s = dyn.rollData.samples[idx];
                        dyn.platformZ = s.x * 0.0155;
                        dyn.roll = s.angle * 1.45;
                        dyn.escGlow = Math.min(1, Math.abs(s.angle) * 9.5);
                    } else {
                        dyn.mode = 'idle';
                        dyn.platformZ = 0;
                        dyn.roll = 0; dyn.rollV = 0;
                        const done = dyn.onComplete; dyn.onComplete = null;
                        if (done) done();
                    }
                    dyn.jumpY = 0;
                    dyn.frontOmega *= 0.92; dyn.rearOmega *= 0.92;
                } else if (dyn.mode === 'burnout') {
                    dyn.jumpY = 0;
                    dyn.platformZ *= 0.85;
                    const dur = dyn.burnout.duration;
                    if (dyn.modeTime < dur) {
                        const ramp = Math.min(1, dyn.modeTime / 0.28);
                        const tail = dyn.modeTime > dur - 0.40 ? Math.max(0, (dur - dyn.modeTime) / 0.40) : 1;
                        const spin = ramp * tail;
                        dyn.rearOmega = 38 * spin;
                        dyn.frontOmega = 0;
                        dyn.pitch = -0.052 * spin + Math.sin(dyn.modeTime * 34) * 0.004 * spin;
                        dyn.heave = -0.025 * spin;
                        dyn.brakeGlow = 0.55 * spin; // front brakes holding car in place
                        dyn.burnout.emitAcc += step;
                        if (dyn.burnout.emitAcc >= 0.045 && spin > 0.2) {
                            dyn.burnout.emitAcc = 0;
                            emitBurnoutSmoke(dyn.burnout.intensity * spin);
                        }
                    } else {
                        dyn.mode = 'idle';
                        dyn.rearOmega = 0;
                        const done = dyn.onComplete; dyn.onComplete = null;
                        if (done) done();
                    }
                } else if (dyn.mode === 'brakeCheck') {
                    dyn.jumpY = 0;
                    dyn.platformZ *= 0.85;
                    const bc = dyn.brakeCheck;
                    rollerGroup.visible = true;
                    if (dyn.modeTime < bc.spinDuration) {
                        const ramp = Math.min(1, dyn.modeTime / 0.65);
                        // Non-aliasing 20 rad/s spin makes front vs rear stopping order crystal-clear
                        dyn.frontOmega = 20 * ramp;
                        dyn.rearOmega = 20 * ramp;
                        dyn.brakeGlow = 0;
                        frontRollerMat.emissive.setHex(0x0ea5e9);
                        rearRollerMat.emissive.setHex(0x0ea5e9);
                        frontRollerMat.emissiveIntensity = 0.52 * ramp;
                        rearRollerMat.emissiveIntensity = 0.52 * ramp;
                        for (const rb of frontRollerBars) rb.rotation.z += step * 22 * ramp;
                        for (const rb of rearRollerBars) rb.rotation.z += step * 22 * ramp;
                    } else {
                        const bt = dyn.modeTime - bc.spinDuration;
                        const fFrac = Math.max(0, 1 - bt / Math.max(0.15, bc.frontStop));
                        const rFrac = Math.max(0, 1 - bt / Math.max(0.15, bc.rearStop));
                        dyn.frontOmega = 20 * fFrac;
                        dyn.rearOmega = 20 * rFrac;
                        const activeBrake = (fFrac > 0 || rFrac > 0) ? 1 : Math.max(0, 1 - (bt - Math.max(bc.frontStop, bc.rearStop)) * 2.5);
                        dyn.brakeGlow = 1.35 * activeBrake;
                        dyn.pitch = 0.068 * Math.max(fFrac, rFrac);
                        // Each axle's rollers spin & switch from cyan (spinning) to red (stopped) independently!
                        frontRollerMat.emissive.setHex(fFrac > 0 ? 0x0ea5e9 : 0xef4444);
                        frontRollerMat.emissiveIntensity = fFrac > 0 ? (0.25 + 0.35 * fFrac) : 0.72 * activeBrake;
                        rearRollerMat.emissive.setHex(rFrac > 0 ? 0x0ea5e9 : 0xef4444);
                        rearRollerMat.emissiveIntensity = rFrac > 0 ? (0.25 + 0.35 * rFrac) : 0.72 * activeBrake;
                        for (const rb of frontRollerBars) rb.rotation.z += step * 22 * fFrac;
                        for (const rb of rearRollerBars) rb.rotation.z += step * 22 * rFrac;
                        if (bt > Math.max(bc.frontStop, bc.rearStop) + 0.35) {
                            dyn.mode = 'idle';
                            rollerGroup.visible = false;
                            const done = dyn.onComplete; dyn.onComplete = null;
                            if (done) done();
                        }
                    }
                } else {
                    rollerGroup.visible = false;
                    dyn.jumpY = 0;
                    dyn.platformZ *= 0.86;
                    // Damped spring-mass idle settling
                    const ah = -dyn.heaveK * dyn.heave - dyn.heaveC * dyn.heaveV;
                    dyn.heaveV += ah * step; dyn.heave += dyn.heaveV * step;
                    const ar = -dyn.rollK * dyn.roll - dyn.rollC * dyn.rollV;
                    dyn.rollV += ar * step; dyn.roll += dyn.rollV * step;
                    const ap = -dyn.pitchK * dyn.pitch - dyn.pitchC * dyn.pitchV;
                    dyn.pitchV += ap * step; dyn.pitch += dyn.pitchV * step;
                    dyn.brakeGlow = Math.max(0, dyn.brakeGlow - step * 1.4);
                    dyn.escGlow = Math.max(0, dyn.escGlow - step * 1.4);
                    dyn.frontOmega *= 0.90;
                    dyn.rearOmega *= 0.90;
                }

                dyn.frontAng += dyn.frontOmega * step;
                dyn.rearAng += dyn.rearOmega * step;
                updateSmoke(step);
            }

            const r = 9.2;
            camera.position.set(Math.sin(dyn.yaw) * r, 3.35, Math.cos(dyn.yaw) * r);
            camera.lookAt(0, 0.95, 0);
            turntable.position.z = dyn.platformZ;
            suv.root.position.y = 0.16 + dyn.jumpY;
            suv.bodyGroup.position.y = Math.max(-0.34, Math.min(0.28, dyn.heave));
            suv.bodyGroup.rotation.set(
                Math.max(-0.26, Math.min(0.26, dyn.roll)),
                0,
                Math.max(-0.18, Math.min(0.18, -dyn.pitch))
            );
            suv.frontWheelPivots[0].rotation.y = suv.frontWheelPivots[1].rotation.y = -dyn.roll * 1.2;
            suv.wheels[0].rotation.z = suv.wheels[1].rotation.z = -dyn.rearAng;
            suv.wheels[2].rotation.z = suv.wheels[3].rotation.z = -dyn.frontAng;
            suv.brakeMat.emissiveIntensity = 0.22 + dyn.brakeGlow * 1.8;
            suv.escMesh.visible = dyn.escGlow > 0.05;
            suv.escMat.emissiveIntensity = dyn.escGlow * 2.4;
            renderer.render(scene, camera);
        }

        function tick(ts) {
            if (!dyn.active) return;
            const dt = dyn.lastTs ? (ts - dyn.lastTs) / 1000 : 0.016;
            dyn.lastTs = ts;
            resize(false);
            drawFrame(dt);
            dyn.raf = requestAnimationFrame(tick);
        }

        canvas.addEventListener('pointerdown', e => {
            dyn.dragging = true; dyn.lastX = e.clientX;
            try { canvas.setPointerCapture(e.pointerId); } catch {}
        });
        canvas.addEventListener('pointermove', e => {
            if (!dyn.dragging) return;
            dyn.yaw -= (e.clientX - dyn.lastX) * 0.01;
            dyn.lastX = e.clientX;
            drawFrame(0);
        });
        canvas.addEventListener('pointerup', () => { dyn.dragging = false; });
        canvas.addEventListener('pointercancel', () => { dyn.dragging = false; });
        window.addEventListener('resize', () => { if (dyn.active) resize(true); });

        return {
            setActive(flag) {
                dyn.active = Boolean(flag);
                if (dyn.active) {
                    resize(false);
                    dyn.lastTs = 0;
                    drawFrame(0);
                    if (dyn.raf) cancelAnimationFrame(dyn.raf);
                    dyn.raf = requestAnimationFrame(tick);
                } else if (dyn.raf) {
                    cancelAnimationFrame(dyn.raf);
                    dyn.raf = null;
                }
            },
            syncBuild({tireType = 'summer', rimColor, vehicleType = 'van', stiffness = 14000, damping = 2100, swayScale = 1.0} = {}) {
                suv.setTireType(tireType, rimColor);
                suv.setVehicle(vehicleType);
                dyn.heaveK = (stiffness / 14000) * 44;
                dyn.heaveC = (damping / 2100) * 6.8;
                dyn.rollK = 34 * swayScale;
                dyn.rollC = (damping / 2100) * 5.8;
                if (dyn.active) drawFrame(0);
            },
            triggerBounce(bounceData, onLand = null, onComplete = null) {
                dyn.onComplete = null;
                if (bounceData && bounceData.poses) {
                    dyn.mode = 'bounce';
                    dyn.modeTime = 0;
                    dyn.bounceData = bounceData;
                    dyn.bounceLanded = false;
                    dyn.onBounceLand = onLand;
                    dyn.onComplete = onComplete;
                    dyn.roll = 0; dyn.pitch = 0;
                    rollerGroup.visible = false;
                } else {
                    dyn.mode = 'idle';
                    dyn.heaveV = typeof bounceData === 'number' ? bounceData : -1.5;
                }
            },
            triggerRoll(rollData, onComplete = null) {
                dyn.onComplete = null;
                if (rollData && rollData.samples) {
                    dyn.mode = 'roll';
                    dyn.modeTime = 0;
                    dyn.rollData = rollData;
                    dyn.onComplete = onComplete;
                    dyn.jumpY = 0; dyn.heave = 0; dyn.pitch = 0;
                    rollerGroup.visible = false;
                } else {
                    dyn.mode = 'idle';
                    dyn.rollV = typeof rollData === 'number' ? rollData : 1.35;
                    dyn.escGlow = 1.0;
                }
            },
            triggerBurnout({intensity = 1.0, duration = 3.7, onComplete = null} = {}) {
                dyn.mode = 'burnout';
                dyn.modeTime = 0;
                dyn.onComplete = onComplete;
                dyn.burnout = {intensity, duration, emitAcc: 0};
                dyn.jumpY = 0; dyn.roll = 0;
                rollerGroup.visible = false;
                resetSmoke();
            },
            triggerBrakeCheck({frontStop = 0.65, rearStop = 0.80, spinDuration = 1.85, onComplete = null} = {}) {
                dyn.mode = 'brakeCheck';
                dyn.modeTime = 0;
                dyn.onComplete = onComplete;
                dyn.brakeCheck = {spinDuration, frontStop, rearStop, braked: false};
                dyn.jumpY = 0; dyn.roll = 0; dyn.heave = 0;
                rollerGroup.visible = true;
            },
            resize
        };
    }

    function createGarageRig3D(canvas, helpers) {
        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({
                canvas,
                antialias: true,
                alpha: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: true
            });
        } catch {
            return null;
        }
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        renderer.setClearColor(0x111c26, 1);

        const scene = new THREE.Scene();
        scene.fog = new THREE.Fog(0x111c26, 16, 48);

        const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.2, 90);
        const hemi = new THREE.HemisphereLight(0xc2e2ff, 0x1b2631, 0.88);
        scene.add(hemi);
        const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.75);
        keyLight.position.set(8, 12, 9);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.left = -8; keyLight.shadow.camera.right = 8;
        keyLight.shadow.camera.top = 8; keyLight.shadow.camera.bottom = -8;
        scene.add(keyLight);
        const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
        rimLight.position.set(-8, 6, -7);
        scene.add(rimLight);

        const suv = build3DSuv();
        scene.add(suv.root);

        const steelMat = new THREE.MeshStandardMaterial({color: 0x2b3a47, roughness: 0.55, metalness: 0.35});
        const darkMat = new THREE.MeshStandardMaterial({color: 0x19242e, roughness: 0.72, metalness: 0.2});
        const railMat = new THREE.MeshStandardMaterial({color: 0x64748b, roughness: 0.35, metalness: 0.72});
        const tealMat = new THREE.MeshStandardMaterial({color: 0x2dd4bf, emissive: 0x14b8a6, emissiveIntensity: 0.55, roughness: 0.35});
        const amberMat = new THREE.MeshStandardMaterial({color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.75, roughness: 0.3});

        // 1. GRIP RAMP RIG (sideways tire slide)
        const gripGroup = new THREE.Group();
        scene.add(gripGroup);
        const gripSurfMats = {
            dry:  new THREE.MeshStandardMaterial({color: 0x4b535b, roughness: 0.82}),
            wet:  new THREE.MeshStandardMaterial({color: 0x3b5868, roughness: 0.28, metalness: 0.22}),
            snow: new THREE.MeshStandardMaterial({color: 0xd8e6f0, roughness: 0.90}),
            ice:  new THREE.MeshStandardMaterial({color: 0x7cb6d8, roughness: 0.14, metalness: 0.28})
        };
        const GRIP_SCALE = 1.15;
        let gripRampMesh = null;
        if (helpers && helpers.rampProfile && helpers.rampPoint) {
            const pts = [...helpers.rampProfile, helpers.rampPoint(helpers.rampLimit || 24)];
            const shape = new THREE.Shape();
            shape.moveTo(pts[0].x * GRIP_SCALE, -pts[0].y * GRIP_SCALE);
            for (let i = 1; i < pts.length; i++) {
                shape.lineTo(pts[i].x * GRIP_SCALE, -pts[i].y * GRIP_SCALE);
            }
            const last = pts[pts.length - 1];
            shape.lineTo(last.x * GRIP_SCALE, -last.y * GRIP_SCALE - 0.55);
            shape.lineTo(pts[0].x * GRIP_SCALE, -last.y * GRIP_SCALE - 0.55);
            shape.closePath();
            const ext = new THREE.ExtrudeGeometry(shape, {depth: 4.8, bevelEnabled: false});
            ext.translate(0, 0, -2.4);
            gripRampMesh = new THREE.Mesh(ext, gripSurfMats.wet);
            gripRampMesh.receiveShadow = true;
            gripGroup.add(gripRampMesh);

            for (let m = 5; m < (helpers.rampLimit || 24); m += 5) {
                const pt = helpers.rampPoint(m);
                const tick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 4.85), tealMat);
                tick.position.set(pt.x * GRIP_SCALE, -pt.y * GRIP_SCALE + 0.02, 0);
                gripGroup.add(tick);
            }
        }

        // 2. DROP RIG (suspension drop test)
        const dropGroup = new THREE.Group();
        scene.add(dropGroup);
        const dropPad = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.26, 3.6), steelMat);
        dropPad.position.set(0, -0.13, 0);
        dropPad.receiveShadow = true;
        dropGroup.add(dropPad);
        const dropTrim = new THREE.Mesh(new THREE.BoxGeometry(6.06, 0.06, 3.66), tealMat);
        dropTrim.position.set(0, 0.01, 0);
        dropGroup.add(dropTrim);
        // Height gauge pillar behind vehicle
        const gaugePost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.4, 0.16), railMat);
        gaugePost.position.set(-2.5, 1.7, -1.55);
        dropGroup.add(gaugePost);
        for (let h = 0.5; h <= 3.0; h += 0.5) {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.06), h === 1.5 ? amberMat : tealMat);
            bar.position.set(-2.28, h, -1.55);
            dropGroup.add(bar);
        }
        const dustMat = new THREE.MeshBasicMaterial({color: 0xcbd5e1, transparent: true, opacity: 0});
        const dustRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.14, 8, 28), dustMat);
        dustRing.rotation.x = Math.PI / 2;
        dustRing.position.y = 0.12;
        dropGroup.add(dustRing);

        // 3. ROLL RIG (sway bar rolling platform)
        const rollGroup = new THREE.Group();
        scene.add(rollGroup);
        const rollBase = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 9.2), darkMat);
        rollBase.position.set(0, -0.25, 0);
        rollBase.receiveShadow = true;
        rollGroup.add(rollBase);
        for (const rx of [-1.4, 1.4]) {
            const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 8.8, 12), railMat);
            rail.rotation.x = Math.PI / 2;
            rail.position.set(rx, -0.10, 0);
            rollGroup.add(rail);
        }
        const rollSled = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.22, 3.0), steelMat);
        rollSled.position.set(0, 0.04, 0);
        rollSled.castShadow = true; rollSled.receiveShadow = true;
        rollGroup.add(rollSled);
        const sledTrim = new THREE.Mesh(new THREE.BoxGeometry(4.86, 0.05, 3.06), amberMat);
        sledTrim.position.set(0, 0.14, 0);
        rollSled.add(sledTrim);

        // 4. SWING RIG (brakes spinning test around front/rear axle shaft)
        const swingGroup = new THREE.Group();
        scene.add(swingGroup);
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, 0.18, 40), steelMat);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(0, 0, -1.35);
        dial.receiveShadow = true;
        swingGroup.add(dial);
        const targetStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 0.06), amberMat);
        targetStrip.position.set(0, -1.6, -1.24);
        swingGroup.add(targetStrip);
        const hubMat = new THREE.MeshStandardMaterial({color: 0xe2e8f0, emissive: 0xf59e0b, emissiveIntensity: 0.15, metalness: 0.6, roughness: 0.3});
        const shaftHub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.8, 16), hubMat);
        shaftHub.rotation.x = Math.PI / 2;
        shaftHub.position.set(0, 0, 0);
        swingGroup.add(shaftHub);

        function resize(targetCanvas) {
            const rect = targetCanvas ? targetCanvas.getBoundingClientRect() : canvas.getBoundingClientRect();
            const w = Math.max(200, Math.round(rect.width));
            const h = Math.max(140, Math.round(rect.height));
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
                renderer.setPixelRatio(dpr);
                renderer.setSize(w, h, false);
                camera.aspect = w / h;
                camera.updateProjectionMatrix();
            }
        }

        function render(mode, state, targetCanvas) {
            resize(targetCanvas);
            gripGroup.visible = mode === 'grip';
            dropGroup.visible = mode === 'drop';
            rollGroup.visible = mode === 'roll';
            swingGroup.visible = mode === 'swing';

            if (state.rimColor) suv.rimMat.color.set(state.rimColor);
            suv.frontWheelPivots[0].rotation.y = suv.frontWheelPivots[1].rotation.y = 0;
            suv.escMesh.visible = false;
            suv.brakeMat.emissiveIntensity = 0.2;
            suv.bodyGroup.position.set(0, 0, 0);
            suv.bodyGroup.rotation.set(0, 0, 0);
            suv.root.scale.set(1, 1, 1);
            suv.root.rotation.order = 'XYZ';

            if (mode === 'grip') {
                if (gripRampMesh && gripSurfMats[state.road]) gripRampMesh.material = gripSurfMats[state.road];
                const gx = (state.carX || 0) * GRIP_SCALE;
                const gy = -(state.carY || 0) * GRIP_SCALE;
                const ang = state.angle || 0;
                // Car slides sideways down the ramp: Y=90° first, then world-Z slope (-ang) via ZYX Euler order
                suv.root.scale.set(0.68, 0.68, 0.68);
                suv.root.rotation.order = 'ZYX';
                suv.root.position.set(gx, gy + 0.04, 0);
                suv.root.rotation.set(0, Math.PI / 2, -ang);
                camera.fov = 38;
                camera.updateProjectionMatrix();
                camera.position.set(gx + 5.6, gy + 4.2, 10.8);
                camera.lookAt(gx + 2.2, gy - 0.6, 0);
            } else if (mode === 'drop') {
                const liftY = (state.height || 0) * 4.2;
                const compY = (state.compression || 0) * 3.4;
                suv.root.position.set(0, liftY + 0.02, 0);
                suv.root.rotation.set(0, 0.38, 0);
                suv.bodyGroup.position.y = Math.max(-0.34, Math.min(0.25, -compY));
                if (state.impactAge >= 0 && state.impactAge < 0.65) {
                    const p = state.impactAge / 0.65;
                    dustRing.visible = true;
                    dustRing.scale.set(0.7 + p * 1.4, 0.7 + p * 1.4, 1);
                    dustMat.opacity = (1 - p) * 0.55;
                } else {
                    dustRing.visible = false;
                }
                camera.fov = 34;
                camera.updateProjectionMatrix();
                camera.position.set(4.6, 2.75, 6.2);
                camera.lookAt(0, 1.15, 0);
            } else if (mode === 'roll') {
                const sledZ = -(state.rollX || 0) * 0.032;
                rollSled.position.z = sledZ;
                suv.root.position.set(0, 0.15, sledZ);
                suv.root.rotation.set(0, 0, 0);
                suv.bodyGroup.rotation.x = -(state.rollAngle || 0) * 1.45;
                suv.escMesh.visible = Math.abs(state.rollAngle || 0) > 0.06;
                suv.escMat.emissiveIntensity = 1.8;
                camera.fov = 34;
                camera.updateProjectionMatrix();
                camera.position.set(6.4, 2.5, 4.2);
                camera.lookAt(0, 1.05, sledZ * 0.35);
            } else if (mode === 'swing') {
                const dir = state.pivot === 'front' ? -1 : 1;
                const axleOff = dir * AXLE_HALF; // shift car so anchored axle sits at (0,0,0)
                const ang = -(dir * (state.angle || 0));
                const cosA = Math.cos(ang), sinA = Math.sin(ang);
                // Rotate SUV around anchored axle at origin
                suv.root.scale.set(0.88, 0.88, 0.88);
                suv.root.position.set(axleOff * 0.88 * cosA, axleOff * 0.88 * sinA - TIRE_R * 0.88 * cosA, 0);
                suv.root.rotation.set(0, 0, ang);
                suv.brakeMat.emissiveIntensity = state.brake ? 2.2 : 0.22;
                hubMat.emissiveIntensity = state.brake ? 1.4 : 0.15;
                camera.fov = 38;
                camera.updateProjectionMatrix();
                camera.position.set(0.8, 0.8, 11.2);
                camera.lookAt(0, -0.35, 0);
            }

            renderer.render(scene, camera);
        }

        return {render, resize};
    }

    window.createProving3D = createProving3D;
    window.createGarage3D = createGarage3D;
    window.createGarageRig3D = createGarageRig3D;
})();
