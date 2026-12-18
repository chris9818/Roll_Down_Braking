// Append this script to a temporary copy of demo.html and open it in a browser.
async function verifyPrototype() {
    const assert = (condition, message) => {
        if (!condition) throw new Error(message);
    };
    const click = id => {
        $(id).click();
        if (id === 'start-challenge' && approach.launchAt !== null) renderLaunchCountdown(approach.launchAt);
    };
    const change = (id, value) => {
        $(id).value = value;
        $(id).dispatchEvent(new Event('change'));
    };
    const fit = (slot, key) => {
        const card = $(`${slot}-cards`).querySelector(`[data-part="${key}"]`);
        card.click();
        assert(card.getAttribute('aria-pressed') === 'true' && readBuild()[slot] === key,
            `${slot} card fits ${key}`);
    };
    const tireStop = (road, tire) => {
        const run = createBrakingRun(road, .15, 6, 5, true, {...recommended, tire}, 100, 1);
        run.advanceTo(Infinity);
        return run.read().x;
    };
    for (const road of ['snow', 'ice']) {
        const distance = tireStop(road, 'snowChains');
        assert(distance > 0 && distance < tireStop(road, 'winter') &&
            distance === tireStop(road, 'snowChains'),
            'Snow Chains give a repeatable shorter stop than Winter on ' + road);
    }
    const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const result = () => $('result').textContent;
    const comparison = () => $('comparison').textContent;
    assert($('road').value === 'dry' && $('dry-round').getAttribute('aria-pressed') === 'true',
        'A fresh session stages Dry Asphalt first');
    selectTestRoad('wet');
    draw();
    const baseline = result();
    const visible = id => $(id).getBoundingClientRect().height > 0;
    if (visible('studio-splash')) click('studio-splash');
    assert(visible('entry-screen') && visible('entry-play') && !visible('studio-splash') &&
        $('title-hero-img')?.getAttribute('src') === 'assets/title-hero.jpg' &&
        $('entry-play-img')?.getAttribute('src') === 'assets/play-game-btn.png' &&
        sfx.getOpeningBgmSrc().includes('opening-idle.mp3') && sfx.getMusicState() === 'menu' &&
        document.querySelector('main').inert, 'Title opens with hero artwork, opening idle BGM, and gameplay controls inactive');
    const initialSound = soundEnabled();
    click('entry-sound');
    assert(soundEnabled() !== initialSound, 'Title sound control toggles game audio');
    click('entry-sound');
    click('entry-play');
    assert(!visible('entry-screen') && visible('start-challenge') && !visible('garage-screen') && !visible('brake-pedal') && !visible('finish-card'),
        'The game opens with the track and a single start action');
    click('campaign-link');
    assert(visible('campaign-screen') && visible('wet-round') && !visible('challenge-game') &&
        document.activeElement === $('campaign-title'), 'Campaign owns the course picker and its heading receives focus');
    click('dry-round');
    assert(!visible('campaign-screen') && visible('challenge-game') && visible('start-challenge'),
        'Selecting a campaign course returns to the staged Proving Ground');
    $('start-challenge').click();
    assert(visible('launch-countdown') && $('launch-countdown').textContent === '3' &&
        !visible('brake-pedal') && approach.attempt === null, 'The launch countdown appears before the physics clock starts');
    click('quit-run');
    assert(approach.launchAt === null && !visible('launch-countdown') && visible('start-challenge'),
        'Leaving during the countdown cancels the launch');
    selectTestRoad('wet');
    draw();
    if (document.documentElement.clientWidth <= 700) {
        assert(document.documentElement.scrollWidth <= document.documentElement.clientWidth &&
            $('start-challenge').getBoundingClientRect().bottom < window.innerHeight,
            'The phone layout fits the viewport with Start on screen');
    }
    assert(!$('qualification-round') && $('suv-unlock-card').dataset.unlocked === 'false' && $('suv-unlock-icon').querySelector('svg'),
        'Two-road qualifier is removed and Campaign shows the locked Trail SUV badge with lock icon');
    const first = simulate('wet', .15, 6, 5, true);
    const dryRegression = createBrakingRun('dry', .15, 6, 5, true, recommended, 100, 0);
    dryRegression.advanceTo(.1);
    dryRegression.setDemand(1);
    dryRegression.advanceTo(Infinity);
    const dryStop = dryRegression.read();
    assert(dryStop.stopped && Math.abs(dryStop.x - 63.594175) < 1e-4 &&
        Math.abs(dryStop.t - 3.901418) < 1e-4 && dryStop.a.length >= 78,
        'Dry Asphalt reproduces the pre-redesign 100 km/h stop with braking at 0.10 s');
    const wheelGroups = drySuvMesh.filter(part => part.rotating);
    assert(wheelGroups.map(part => part.name).sort().join(',') === 'Wheel_FL,Wheel_FR,Wheel_RL,Wheel_RR' &&
        wheelGroups.every(({pivot: [x, y, z], faces}) =>
            Math.abs(x) === frontAxle && wheelLanes.includes(y) && z === launchTireRadius &&
            faces.every(({vertices}) => vertices.every(([a, , c]) =>
                Math.hypot(a, c) <= launchTireRadius + 1e-10)) &&
            faces.some(({vertices}) => vertices.some(([a, , c]) =>
                Math.abs(Math.hypot(a, c) - launchTireRadius) < 1e-10))),
        'All four mesh wheels retain the launch contact radius and axle pivots');
    click('garage-link');
    click('inspect-suv');
    assert($('suv-studio').open && $('suv-degrees').textContent === '45°',
        'Garage opens the SUV in three-quarter view');
    const quarterView = $('suv-preview').toDataURL();
    click('suv-side');
    assert($('suv-degrees').textContent === '0°' && $('suv-preview').toDataURL() !== quarterView,
        'Turntable switches to a distinct side view');
    click('suv-spin');
    for (const timestamp of [100, 116]) {
        cancelAnimationFrame(previewSpin);
        drawSuvPreview(timestamp);
    }
    assert(previewWheelAngle > 0, 'Turntable animates the four wheels');
    click('suv-close');
    await new Promise(resolve => $('suv-studio').addEventListener('close', resolve, {once: true}));
    assert(!$('suv-studio').open && previewSpin === null, 'Closing the turntable stops animation');
    click('play-link');
    selectTestRoad('wet');
    draw();
    assert(baseline === '48.85 m · 4.15 s', 'Default browser result matches Python');
    assert(JSON.stringify(first) === JSON.stringify(simulate('wet', .15, 6, 5, true)),
        'Simulation and full telemetry are deterministic');
    assert(first.a[0][4] === 0 && first.a.at(-1)[0] === first.t &&
        Math.abs(first.a.at(-1)[1] - .18) < 1e-9, 'Telemetry includes aligned endpoints');
    const startPose = playbackAt(0);
    const brakingPose = playbackAt(first.t / 2);
    assert(startPose.pitch === 0 && brakingPose.pitch > 0,
        'Body pitches forward under braking');
    const afterStop = playback.samples.filter(sample => sample.time > first.t);
    assert(afterStop.length > 0 && afterStop.every(sample =>
        sample.distance === first.x && sample.speed === 0), 'Suspension settles with the car stationary');
    assert(Math.min(...afterStop.map(sample => sample.pitch)) < -.01,
        'Suspension rebounds past level after braking');
    assert(Math.abs(afterStop.at(-1).pitch) < .005, 'Damping brings the body back close to level');
    const unloaded = {angle: 0, rate: 0};
    advancePitch(unloaded, 0, .05);
    assert(unloaded.angle === 0 && unloaded.rate === 0, 'Unloaded suspension stays level');
    assert(startPose.wheelAngle === 0 && brakingPose.wheelAngle > 0, 'Wheel rotation follows telemetry');
    const track = $('track');
    for (const [x, y] of [project(-43, -53), project(-43, 53),
        project(trackTravel + 43, -53), project(trackTravel + 43, 53), project(trackTravel + 39, -21, 44)]) {
        assert(x >= 0 && x < track.width && y >= 0 && y < track.height,
            'Track and car fit in the angled frame');
    }
    const marks = document.createElement('canvas');
    marks.width = 720;
    marks.height = track.height;
    const marksContext = marks.getContext('2d');
    const hasMarks = () => marksContext.getImageData(0, 0, 720, track.height).data.some(value => value !== 0);
    const toRoadUnits = distance => distance * trackTravel / playback.trackLength;
    drawTread(marksContext, startPose, toRoadUnits, 'wet');
    assert(!hasMarks(), 'The track starts without tread marks');
    drawTread(marksContext, brakingPose, toRoadUnits, 'wet');
    assert(hasMarks(), 'Wheel slip leaves visible tread marks during playback');
    playback.elapsed = first.t / 2;
    renderTrack();
    const frame = $('track').toDataURL();
    renderTrack();
    assert($('track').toDataURL() === frame, 'Rendering the same playback time is deterministic');
    playback.elapsed = 0;
    renderTrack();

    click('run');
    click('run');
    assert(comparison().startsWith('0.00 m'), 'Same scenario reports zero difference');
    change('road', 'dry');
    await nextFrame();
    assert(result() !== baseline, 'Road changes update live preview');
    click('run');
    assert(comparison().startsWith('Run two tests'), 'A different road has its own history');
    change('road', 'wet');
    click('abs');
    await nextFrame();
    assert(result() !== baseline, 'ABS toggle updates live preview');
    click('run');
    assert(comparison().includes('farther'), 'Preview does not replace the previous recorded run');

    const presetName = 'Browser test calibration';
    click('reset');
    $('target').value = 12;
    $('gain').value = 30;
    $('preset-name').value = presetName;
    click('save-preset');
    assert(readPresets().some(({name}) => name === presetName), 'Named preset was stored');
    click('reset');
    showPresets(readPresets(), presetName);
    click('load-preset');
    assert($('target').value === '12' && $('gain').value === '30', 'Preset restores inputs');
    click('run');
    assert($('mission').textContent === 'Mission passed', 'Wet mission is achievable');
    click('run');
    assert(comparison().startsWith('0.00 m'), 'Reloaded settings produce repeatable results');

    $('curve').value = '0, 0\n100, 0';
    click('apply-curve');
    click('run');
    assert($('mission').textContent === 'Test timed out' && result().endsWith('90.00 s'),
        'A zero-grip curve reaches the exact timeout');
    assert(playback.duration === 90, 'A timeout does not trigger stationary settling');
    assert(comparison().includes('timed out'), 'Timed-out runs cannot be compared as stops');
    $('curve').value = '0, 2\n100, 2';
    click('apply-curve');
    click('run');
    assert($('mission').textContent === 'Practice test', 'Custom grip cannot pass the wet mission');
    click('restore-curve');
    click('reset');
    assert(result() === baseline && comparison().startsWith('Run two tests'),
        'Reset restores defaults and clears comparison history');
    click('run');
    const pressPedal = (seconds, keyboard = false) => {
        const event = keyboard ? new MouseEvent('click', {detail: 0}) :
            new PointerEvent('pointerdown', {isPrimary: true, button: 0, pointerType: 'touch'});
        Object.defineProperty(event, 'timeStamp', {value: approach.attempt.startedAt + seconds * 1000});
        $('brake-pedal').dispatchEvent(event);
    };
    const finishTimed = seconds => {
        pressPedal(seconds);
        if (approach.attempt) updateTimedBraking(approach.attempt, 91);
        if (approach.attempt?.impact !== undefined) {
            assert(!visible('finish-card'), 'The impact animation runs before the fault card opens');
            const contactFrame = $('track').toDataURL();
            updateTimedBraking(approach.attempt, approach.attempt.impact + .1);
            assert($('track').toDataURL() !== contactFrame && !visible('finish-card'),
                'The boxes move immediately after contact, before the fault card');
            updateTimedBraking(approach.attempt, 93);
        }
    };
    const progressBeforeSkipping = JSON.stringify(readCampaign());
    click('dry-round');
    click('start-challenge');
    click('skip-level');
    assert($('road').value === 'wet' && !approach.attempt && visible('start-challenge'),
        'Skipping an active dry run cancels it and stages wet');
    click('skip-level');
    assert($('road').value === 'snow', 'Skipping wet stages packed snow');
    click('skip-level');
    assert($('road').value === 'ice', 'Skipping snow stages Ice');
    click('skip-level');
    assert($('road').value === 'mixed' && $('apply-curve').disabled, 'Skipping Ice stages the fixed Dry → Wet course');
    click('skip-level');
    assert($('road').value === 'patches', 'Skipping Dry → Wet stages Grip Patches');
    click('skip-level');
    assert($('road').value === 'bumpy', 'Skip reaches Bumpy Asphalt');
    click('skip-level');
    assert($('road').value === 'airtime', 'Skip reaches Airborne Braking');
    click('skip-level');
    assert($('road').value === 'sand', 'Skip reaches Loose Sand');
    click('skip-level');
    assert($('road').value === 'brakeLeft', 'Skip reaches Brake in a Left Turn');
    click('skip-level');
    assert($('road').value === 'brakeRight', 'Skip reaches Brake in a Right Turn');
    click('skip-level');
    assert($('road').value === 'brakeWet', 'Skip reaches Wet Brake in Turn');
    click('skip-level');
    assert($('road').value === 'brakeSnow', 'Skip reaches Snow Brake in Turn');
    click('skip-level');
    assert($('road').value === 'brakeIce', 'Skip reaches Ice Brake in Turn');
    click('skip-level');
    assert($('road').value === 'singleLane', 'Skip reaches Single Lane Change');
    click('skip-level');
    assert($('road').value === 'doubleLane', 'Skip reaches Double Lane Change');
    click('skip-level');
    assert($('road').value === 'moose', 'Skip reaches the Moose Test');
    click('skip-level');
    assert($('road').value === 'jTurn', 'Skip reaches J-Turn');
    click('skip-level');
    assert($('road').value === 'splitMu', 'Skip reaches Split-μ Braking');
    click('skip-level');
    assert($('road').value === 'wavy', 'Skip reaches Wavy Road');
    click('skip-level');
    assert($('road').value === 'wetSummerChallenge', 'Skip reaches Wet Stop: Summer Only');
    click('skip-level');
    assert($('road').value === 'dryNoAbs', 'Skip reaches Threshold Stop: No ABS');
    click('skip-level');
    assert($('road').value === 'turnNoEsc', 'Skip reaches Raw Turn: No ESC');
    click('skip-level');
    assert($('road').value === 'dry' && visible('start-challenge') && JSON.stringify(readCampaign()) === progressBeforeSkipping,
        'Skipping the last level returns directly to Dry Asphalt without saving records');
    click('dry-round');
    click('start-challenge');
    assert(getComputedStyle(document.documentElement).overflowY === 'hidden' &&
        getComputedStyle($('challenge-game')).overflowY === 'hidden' &&
        !visible('campaign-status') && visible('brake-pedal') &&
        $('brake-pedal').getBoundingClientRect().bottom <= window.innerHeight &&
        $('garage-screen').inert,
        'The active race locks page scroll and keeps the pedal in view');
    click('quit-run');
    assert(visible('start-challenge') && !approach.attempt &&
        visible('campaign-link') && getComputedStyle($('challenge-game')).overflowY === 'hidden',
        'Leaving a race restores navigation without recording it');
    click('start-challenge');
    const originalTimer = window.setTimeout;
    let nextRound;
    window.setTimeout = (callback, milliseconds) => {
        if (milliseconds === 3000) nextRound = callback;
        else return originalTimer(callback, milliseconds);
    };
    try {
        finishTimed(launchSeconds + .1);
    } finally {
        window.setTimeout = originalTimer;
    }
    assert(coursePassed('dry') && nextRound === undefined && visible('finish-card') && visible('advance-campaign'),
        'A passing Dry run stays on the result screen without auto-advancing');
    click('advance-campaign');
    assert($('road').value === 'wet' && visible('start-challenge') && !approach.attempt,
        'Choosing Next round stages Wet and waits for Start');

    const reference = course => simulate(course, .15, 6, 5, true, recommended, 100);
    const dry = reference('dry');
    const wet = reference('wet');
    const mixed = reference('mixed');
    assert(JSON.stringify(dry.a.filter(sample => sample[5] < 30)) ===
        JSON.stringify(mixed.a.filter(sample => sample[5] < 30)),
        'Mixed course matches dry telemetry before the 30 m seam');
    assert(mixed.x > dry.x && Math.abs(mixed.x - wet.x) > .005 &&
        JSON.stringify(mixed) === JSON.stringify(reference('mixed')),
        `Wet grip changes the stop after the seam (${dry.x}, ${mixed.x}, ${wet.x})`);
    click('ice-round');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(coursePassed('ice') && readCampaign().best.ice <= 360 && /Pass!$/.test($('finish-title').textContent),
        'Ice records a passing 100 km/h stop');
    click('advance-campaign');
    assert($('road').value === 'mixed' && !approach.attempt, 'Passing Ice offers Dry → Wet as the next round');
    click('start-challenge');
    pressPedal(launchSeconds + .1);
    const mixedAttempt = approach.attempt;
    updateTimedBraking(mixedAttempt, .5);
    assert($('timing-status').textContent.includes('Dry Asphalt'), 'The HUD starts on dry pavement');
    updateTimedBraking(mixedAttempt, 1.8);
    assert($('timing-status').textContent.includes('Wet Asphalt'), 'The HUD switches to wet when the car crosses the seam');
    updateTimedBraking(mixedAttempt, 91);
    assert(coursePassed('mixed') && readCampaign().best.mixed <= 78,
        'The mixed round records a passing stop');

    click('advance-campaign');
    assert($('road').value === 'patches' && !approach.attempt && $('apply-curve').disabled,
        'Passing Dry → Wet stages Grip Patches with its built-in surfaces');
    assert([0, 15, 30, 45, 60, 75].map(distance => surfaceAt('patches', distance)).join(',') ===
        'dry,wet,dry,wet,dry,wet', 'Grip changes at every patch seam');
    const patches = reference('patches');
    assert(JSON.stringify(patches.a.filter(sample => sample[5] < 15)) ===
        JSON.stringify(dry.a.filter(sample => sample[5] < 15)) &&
        JSON.stringify(patches) === JSON.stringify(reference('patches')) &&
        Math.abs(patches.x - mixed.x) > .005,
        'The patch run matches dry grip until the first seam and repeats deterministically');
    const patchCanvas = document.createElement('canvas');
    patchCanvas.width = 720;
    patchCanvas.height = track.height;
    const patchContext = patchCanvas.getContext('2d');
    drawRoad(patchContext, 'dry', 125, trackTravel, true);
    const unpatched = patchCanvas.toDataURL();
    patchContext.clearRect(0, 0, 720, track.height);
    drawRoad(patchContext, 'patches', 125, trackTravel, true);
    assert(patchCanvas.toDataURL() !== unpatched, 'The replay canvas draws the visible patch markings');
    click('start-challenge');
    pressPedal(launchSeconds + .1);
    const patchAttempt = approach.attempt;
    updateTimedBraking(patchAttempt, .75);
    assert($('timing-status').textContent.includes('Wet Asphalt') &&
        playback.samples.at(-1).pedal === 1 && playback.samples.at(-1).pressure > 0,
        'The car enters the first wet patch with the brake still applied');
    updateTimedBraking(patchAttempt, 1.6);
    assert($('timing-status').textContent.includes('Dry Asphalt') && playback.samples.at(-1).pedal === 1,
        'The next dry patch carries the same pedal demand through the grip change');
    updateTimedBraking(patchAttempt, 91);
    assert(coursePassed('patches') && readCampaign().best.patches <= 78,
        'Grip Patches supports a passing stop and saves its own record');

    click('advance-campaign');
    assert($('road').value === 'bumpy', 'Bumpy Asphalt follows Grip Patches');
    assert(!$('countdown-goal').querySelector('.cg-note'),
        'Level target card omits spoiler hint text before Start on all levels');
    const bumpyComfort = simulate('bumpy', .15, 6, 5, true, {...recommended, suspension: 'comfort'}, 100);
    const bumpySport = simulate('bumpy', .15, 6, 5, true, {...recommended, suspension: 'sport'}, 100);
    const bumpyBalanced = simulate('bumpy', .15, 6, 5, true, recommended, 100);
    const bumpyComfortSportTire = simulate('bumpy', .15, 6, 5, true, {...recommended, suspension: 'comfort', tire: 'sport'}, 100);
    assert(bumpHeight(8.5) > .15 && bumpHeight(88.5) > .15,
        'Bumpy Asphalt washboard bumps extend densely all the way to the 90 m boxes');
    assert(bumpyComfort.stopped && bumpyComfort.x > dry.x && bumpyComfort.x < bumpySport.x &&
        bumpContact(8.5, 'comfort') > bumpContact(8.5, 'sport') &&
        !bumpyComfort.vertExceeded && bumpyBalanced.vertExceeded && bumpySport.vertExceeded && bumpyComfortSportTire.vertExceeded,
        'Bumpy Asphalt enforces vertical vibration <= 1.0 g (requires Comfort suspension and a non-Sport tire)');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(!coursePassed('bumpy') && $('finish-title').textContent === 'Too Rough!' &&
        /Comfort/i.test($('finish-coach').textContent) && /non-Sport/i.test($('finish-coach').textContent),
        'Default Balanced suspension fails Bumpy Asphalt on vibration and coaches Comfort suspension + non-Sport tire');
    fit('suspension', 'comfort');
    fit('tire', 'sport');
    click('retry-challenge');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(!coursePassed('bumpy') && $('finish-title').textContent === 'Too Rough!' &&
        /Sport/i.test($('finish-coach').textContent),
        'Sport tires still fail Bumpy Asphalt vibration even with Comfort suspension');
    fit('tire', 'summer');
    click('retry-challenge');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(coursePassed('bumpy') && /Pass!$/.test($('finish-title').textContent),
        'Bumpy Asphalt passes with Comfort suspension and a non-Sport tire');
    fit('suspension', 'balanced');

    click('advance-campaign');
    assert($('road').value === 'airtime', 'Airborne Braking follows Bumpy Asphalt');
    // Verify full 18-configuration matrix (3 suspensions x 6 tires): ONLY Comfort + non-Sport tires stay <= 1.8 g
    for (const suspId of Object.keys(parts.suspension)) {
        for (const tireId of Object.keys(parts.tire)) {
            const sim = simulate('airtime', .15, 6, 5, true, {...recommended, suspension: suspId, tire: tireId}, 100);
            const expectPassVert = suspId === 'comfort' && tireId !== 'sport';
            assert(sim.vertLimit === airtimeVertLimitG && sim.vertExceeded === !expectPassVert,
                `Airborne landing shock (${suspId}/${tireId}: ${sim.peakVertG.toFixed(2)} g vs ${airtimeVertLimitG} g) matches expected ${expectPassVert ? 'PASS' : 'FAIL'}`);
            if (expectPassVert && tireId !== 'snowChains') {
                assert(sim.stopped && sim.x <= 110,
                    `Airborne passing setup (${suspId}/${tireId}) stops inside 110 m (${sim.x.toFixed(1)} m)`);
            }
        }
    }
    click('start-challenge');
    pressPedal(launchSeconds + .5);
    assert($('finish-card').dataset.outcome === 'fault' && $('finish-title').textContent === 'Too Early!' && /touch down/.test($('finish-detail').textContent),
        'Braking in mid-air before touchdown faults the run');
    click('retry-challenge');
    click('start-challenge');
    finishTimed(launchSeconds + flightSeconds + .05);
    assert(!coursePassed('airtime') && $('finish-title').textContent === 'Too Rough!' &&
        /Comfort/i.test($('finish-coach').textContent) && /non-Sport/i.test($('finish-coach').textContent),
        'Default Balanced suspension fails Airborne Braking on landing shock (> 1.8 g) and coaches Comfort + non-Sport tire');
    fit('suspension', 'comfort');
    fit('tire', 'sport');
    click('retry-challenge');
    click('start-challenge');
    finishTimed(launchSeconds + flightSeconds + .05);
    assert(!coursePassed('airtime') && $('finish-title').textContent === 'Too Rough!' &&
        /Sport/i.test($('finish-coach').textContent),
        'Sport tires still fail Airborne Braking landing shock even with Comfort suspension');
    fit('tire', 'summer');
    click('retry-challenge');
    click('start-challenge');
    const flightAttempt = approach.attempt;
    updateTimedBraking(flightAttempt, .6);
    assert(flightAttempt.engine.read().a.at(-1)[1] === 100 && flightHeight(.8) > 3.8 &&
        flightHeight(flightSeconds, 36) > 1.5 && flightHeight(flightSeconds + .5, 46) === 0,
        'The car launches off the tall ramp into big-air flight (>3.8 m apex) and descends the sloped landing ramp');
    pressPedal(launchSeconds + flightSeconds + .05);
    updateTimedBraking(flightAttempt, flightSeconds + .2);
    assert(flightAttempt.engine.read().a.at(-1)[1] < 100 &&
        flightAttempt.engine.read().a.at(-1)[6] === 1,
        'Braking right after touchdown restores grip and decelerates');
    updateTimedBraking(flightAttempt, 91);
    assert(coursePassed('airtime') && /Pass!$/.test($('finish-title').textContent),
        'Airborne Braking passes with Comfort suspension and a non-Sport tire when braking on landing');
    const flightBest = campaign.best.airtime;
    click('retry-challenge');
    click('start-challenge');
    finishTimed(launchSeconds + flightSeconds + .65);
    assert($('finish-card').dataset.outcome === 'fault' && $('finish-title').textContent === 'Boxes Hit!' && campaign.best.airtime === flightBest,
        'Braking too late after touchdown hits the boxes without changing the record');
    fit('suspension', 'balanced');

    click('sand-round');
    const sand = reference('sand');
    const sandOffRoad = simulate('sand', .15, 6, 5, true, {...recommended, tire: 'offRoad'}, 100);
    assert(sand.stopped && sand.x > 130 && sandOffRoad.x < 130,
        'Loose Sand (<= 130 m) requires Off-road tires on default settings');
    for (const tireId of Object.keys(parts.tire)) {
        const sim = simulate('sand', .15, 6, 5, true, {...recommended, tire: tireId}, 100);
        assert(tireId === 'offRoad' ? sim.x <= 130 : sim.x > 130,
            `Loose Sand <= 130 m: ${tireId} stops in ${sim.x.toFixed(1)} m`);
    }
    fit('tire', 'offRoad');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(coursePassed('sand'), `Loose Sand is playable and achievable on Off-road tires (${result()})`);
    fit('tire', 'summer');

    const normalCalibration = {abs: true, esc: true, target: .15, gain: 6, release: 5};
    function driveManeuver(road, build = recommended, calibration = normalCalibration, brake = true) {
        const engine = createManeuverRun(road, build, calibration, 0);
        if (maneuvers[road].braking && brake) {
            engine.advanceTo(.69);
            engine.setDemand(1);
        }
        engine.advanceTo(18);
        return engine.read();
    }

    function verifyManeuver(road) {
        click(`${road}-round`);
        click('start-challenge');
        const attempt = approach.attempt;
        assert(visible('brake-pedal') === Boolean(attempt.maneuver.braking),
            `${road} shows the brake only for turning stops`);
        if (attempt.maneuver.braking) {
            const brakeAt = attempt.maneuver.turnArc && attempt.maneuver.brakeLine
                ? attempt.maneuver.brakeLine / (attempt.maneuver.speed / 3.6)
                : .69;
            pressPedal(launchSeconds + brakeAt);
        }
        if (attempt.maneuver.twoLane) {
            assert(visible('steer-left') && visible('steer-right') && !visible('steer-button'), `${road} shows separate Steer Left and Steer Right buttons`);
            for (const m of attempt.mooseList) {
                updateTimedBraking(attempt, Math.max(.2, (m.x - 16) / (attempt.maneuver.speed / 3.6)));
                attempt.engine.setLane(-m.lane);
                attempt.targetLane = -m.lane;
                updateTimedBraking(attempt, Math.max(.25, (m.x - 14) / (attempt.maneuver.speed / 3.6)));
                assert($('driver-reaction').dataset.frame === 'panicBraking',
                    'When a moose appears ahead, the Capybara driver switches to the panicked expression');
            }
        }
        if (attempt.maneuver.fishhook) {
            assert(visible('steer-button'), `${road} shows the Counter-Steer button`);
            updateTimedBraking(attempt, Math.max(.2, (attempt.maneuver.counterLine - 1) / (attempt.maneuver.speed / 3.6)));
            attempt.engine.steerToggle();
        }
        updateTimedBraking(attempt, 91);
        const result = attempt.engine.read();
        assert(result.passed && coursePassed(road) && /Pass!$/.test($('finish-title').textContent),
            `${road} passes under the automatic driver (${result.peakError.toFixed(2)} m, ${(result.peakRoll * 180 / Math.PI).toFixed(2)}°, ${result.x.toFixed(2)} m)`);
        assert(result.a.some(sample => Math.abs(sample[7]) > 1) && result.a.some(sample => Math.abs(sample[8]) > .05),
            `${road} records lateral motion and heading under automatic steering`);
        return result;
    }
    const leftTurn = verifyManeuver('brakeLeft');
    assert($('advance-campaign').textContent.includes('Right Turn'), 'The left turn offers the right turn next');
    const rightTurn = verifyManeuver('brakeRight');
    assert(rightTurn.a.find(sample => sample[7] > .05)[9] > 0 &&
        leftTurn.a.find(sample => sample[7] < -.05)[9] < 0,
        'Right and left turn entries load the outside of the body');
    assert(leftTurn.a.at(-1)[7] < 0 && rightTurn.a.at(-1)[7] > 0 &&
        Math.abs(leftTurn.x - rightTurn.x) < 1e-8,
        'The driver follows each intended direction under identical brake input');
    assert(!driveManeuver('brakeLeft', recommended, normalCalibration, false).passed,
        'An unbraked turn still fails the stopping objective');
    click('brakeLeft-round');
    click('start-challenge');
    pressPedal(launchSeconds + .15);
    assert($('finish-card').dataset.outcome === 'fault' && $('finish-title').textContent === 'Too Early!' && /peak lateral G/.test($('finish-detail').textContent),
        'Braking before the amber peak-G line faults a brake-in-turn attempt');
    fit('tire', 'winter');
    const wetTurn = verifyManeuver('brakeWet');
    const snowTurn = verifyManeuver('brakeSnow');
    const iceTurn = verifyManeuver('brakeIce');
    assert(iceTurn.x > snowTurn.x && snowTurn.x > wetTurn.x,
        'Low-grip brake-in-turn courses require progressively longer stopping distances');
    click('recommended-parts');

    const singleLane = verifyManeuver('singleLane');
    assert($('track').getAttribute('aria-label').includes('45°') &&
        Math.abs(3.5 * lateralScale('singleLane') / (2 * (wheelLanes[1] + tireHalfWidth)) -
            3.5 / laneVehicleWidth) < 1e-9,
        'Lane-change view uses 45° and draws the offset to scale with the tire width');
    assert(!singleLane.stopped && singleLane.x === maneuvers.singleLane.length &&
        singleLane.a.at(-1)[7] > 2.5, 'The driver finishes the single change in the adjacent lane');
    const doubleLane = verifyManeuver('doubleLane');
    const alongScale = courseTravel('doubleLane') / maneuvers.doubleLane.length;
    const acrossScale = lateralScale('doubleLane');
    for (const road of ['singleLane', 'doubleLane']) {
        const setup = maneuvers[road];
        const travel = courseTravel(road);
        drawRoad($('track').getContext('2d'), road, setup.length, travel, true);
        const edge = (setup.limit + 1.5) * lateralScale(road);
        assert(travel > trackTravel, 'The lane-change overview uses a longer drawing span');
        for (const [x, center, z] of [
            [-launchLength - launchDeckLength, 0, launchHeight],
            [0, 0, 0],
            [travel + frontAxle + 2 * travel / setup.length, maneuverCenter(road, setup.length), 0]
        ]) {
            for (const side of [-edge, edge]) {
                const [px, py] = project(x, center * lateralScale(road) + side, z);
                assert(px >= 0 && px <= $('track').width && py >= 0 && py <= $('track').height,
                    'The ramp and finish fit in the fixed overview');
            }
        }
    }
    for (const direction of [-1, 1]) {
        const heading = renderedHeading(direction * .1, alongScale, acrossScale);
        assert(Math.abs(Math.tan(heading) - Math.tan(direction * .1) * acrossScale / alongScale) < 1e-9 &&
            doubleLane.a.some(sample => sample[8] * direction > .05),
            'The drawn car yaws with the scaled path in both lane-change directions');
    }
    assert(doubleLane.a.some(sample => sample[7] > 2.5) && Math.abs(doubleLane.a.at(-1)[7]) < 1,
        'The driver moves over and back through the double change');
    const moose = verifyManeuver('moose');
    assert(!moose.hitObstacle, 'The driver steers around the obstacle');
    const jTurn = verifyManeuver('jTurn');
    assert(jTurn.a.some(s => s[7] > 3.5) && jTurn.a.at(-1)[7] < -2.5 && jTurn.peakRoll <= maneuvers.jTurn.rollLimit,
        'The recommended build follows the Fishhook right-then-left reversal below the roll limit');

    const softBuild = {...recommended, suspension: 'comfort', swayBar: 'soft'};
    const hardBuild = {...recommended, swayBar: 'hard'};
    const soft = driveManeuver('jTurn', softBuild);
    const hard = driveManeuver('jTurn', hardBuild);
    assert(!soft.passed && soft.peakRoll > maneuvers.jTurn.rollLimit && hard.passed &&
        hard.peakRoll < soft.peakRoll,
        `The same automatic J-Turn exposes excessive roll with soft chassis tuning (${soft.peakRoll}, ${hard.peakRoll})`);
    const ceramic = {...recommended, brake: 'ceramic'};
    const poorCalibration = {...normalCalibration, target: .35, gain: 30, release: 1, esc: false};
    const poorBrake = driveManeuver('brakeLeft', ceramic, poorCalibration);
    const goodBrake = driveManeuver('brakeLeft', ceramic);
    assert(!poorBrake.passed && (poorBrake.unstable || poorBrake.offCourse) && goodBrake.passed &&
        poorBrake.peakSideslip > goodBrake.peakSideslip,
        `Poor ABS tuning destabilizes the same automatic turn (${poorBrake.passed}, ${poorBrake.unstable}, ${poorBrake.peakSideslip}; ${goodBrake.passed}, ${goodBrake.peakSideslip})`);
    assert(JSON.stringify(goodBrake) === JSON.stringify(driveManeuver('brakeLeft', ceramic)),
        'The automatic driver and the same setup produce identical telemetry');
    fit('brake', 'ceramic');
    $('target').value = 35;
    $('gain').value = 30;
    $('release').value = 1;
    $('esc').checked = false;
    click('brakeLeft-round');
    click('start-challenge');
    finishTimed(launchSeconds + .69);
    assert($('finish-card').dataset.outcome === 'miss' &&
        $('finish-detail').textContent.includes('Peak sideslip') &&
        /Sustained skid|ran wide/.test($('finish-detail').textContent),
        'Garage brake tuning changes the live turning result and the result card explains the miss');
    $('esc').checked = true;
    click('reset');
    assert(escYawAssist(.2, .05, 2, 0) > 0 && escYawAssist(-.2, -.05, 2, 0) < 0 &&
        escYawAssist(.1, .25, 0, 2) < 0 && escYawAssist(-.1, -.25, 0, 2) > 0 &&
        escYawAssist(.2, .05, 0, 2) === 0 && escYawAssist(.1, .25, 2, 0) === 0,
        'ESC gains act independently and mirror left and right');
    const underOnly = driveManeuver('doubleLane', recommended, {...normalCalibration, understeerGain: 2, oversteerGain: 0});
    const overOnly = driveManeuver('doubleLane', recommended, {...normalCalibration, understeerGain: 0, oversteerGain: 2});
    assert(underOnly.a.some((sample, i) => Math.abs(sample[8] - (overOnly.a[i]?.[8] ?? sample[8])) > .001),
        'ESC gains affect simulated heading during a maneuver');
    const escOn = driveManeuver('doubleLane');
    const escOff = driveManeuver('doubleLane', recommended, {...normalCalibration, esc: false});
    assert(escOn.a.some(sample => sample[10] > 0) && escOff.a.every(sample => sample[10] === 0) &&
        escOn.peakError < escOff.peakError, 'ESC correction reduces lane error under the same automatic path');
    fit('suspension', 'comfort');
    click('wavy-round');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(coursePassed('wavy'), 'Comfort (soft) suspension passes Wavy Road within 84 m');
    click('recommended-parts');
    // Verify Split-μ Braking: no counter-steer pulls left off-course; balanced counter-steering right passes!
    const splitNoSteer = createManeuverRun('splitMu', recommended, normalCalibration, 1, {interactive: true});
    splitNoSteer.advanceTo(10);
    assert(splitNoSteer.read().offCourse && splitNoSteer.read().a.at(-1)[7] < -2,
        'Split-μ braking without counter-steering pulls left toward the dry side and fails');
    click('splitMu-round');
    click('start-challenge');
    const smAtt = approach.attempt;
    assert(visible('brake-pedal') && visible('steer-button'), 'Split-μ shows both Brake and Counter-Steer buttons');
    pressPedal(launchSeconds + .15);
    for (let t = .25; t <= 5.5; t += .1) {
        if (!approach.attempt) break;
        const cur = smAtt.engine.read().a.at(-1);
        smAtt.engine.setManualSteer(cur[7] < 0 || cur[8] < -.02 ? 1 : 0);
        updateTimedBraking(smAtt, t);
    }
    if (approach.attempt) updateTimedBraking(smAtt, 91);
    assert(coursePassed('splitMu'), 'Split-μ braking passes when counter-steering right by judgment');

    // Verify constrained Advanced Challenges: Wet Summer Only, Dry No ABS, Raw Turn No ESC
    fit('tire', 'winter');
    click('wetSummerChallenge-round');
    assert(readBuild().tire === 'summer' &&
        $('tire-cards').querySelector('[data-part="winter"]').disabled &&
        $('hud-assist-badges').textContent.includes('Summer tires locked'),
        'Wet Stop: Summer Only locks Summer tires and disables other compounds');
    $('target').value = 12;
    $('gain').value = 25;
    $('release').value = 25;
    fit('brake', 'ceramic');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(coursePassed('wetSummerChallenge'), 'Wet Stop: Summer Only passes under 70 m via ABS tuning + Ceramic brakes');
    click('dryNoAbs-round');
    assert(!$('abs').checked && $('abs').disabled && $('garage-abs-toggle').disabled &&
        !$('tire-cards').querySelector('[data-part="winter"]').disabled,
        'Threshold Stop: No ABS locks ABS OFF and restores tire selection');
    fit('brake', 'rubber');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(coursePassed('dryNoAbs'), 'Threshold Stop: No ABS passes under 52 m with Rubber threshold braking');
    click('turnNoEsc-round');
    assert($('abs').checked && !$('abs').disabled && !$('esc').checked && $('esc').disabled && $('garage-esc-toggle').disabled,
        'Raw Turn: No ESC restores ABS and locks ESC OFF');
    fit('tire', 'sport');
    fit('suspension', 'sport');
    fit('swayBar', 'hard');
    fit('brake', 'ceramic');
    $('target').value = 12;
    $('gain').value = 20;
    $('release').value = 20;
    verifyManeuver('turnNoEsc');
    click('reset');
    assert($('abs').checked && $('esc').checked && !$('abs').disabled && !$('esc').disabled,
        'Leaving constrained challenges restores all assists and controls');

    await window.driverSpritesReady;
    click('snow-round');
    assert($('road').value === 'snow' && $('brake-pedal').disabled &&
        !approach.attempt && $('playback-readout').textContent === '0 km/h',
        'Challenge selection stages the car without starting the clock');
    assert(visible('driver-reaction') && $('driver-reaction').dataset.frame === 'ready',
        'Waiting on the launch platform shows the Ready capybara expression');
    const portraitRectReady = $('driver-portrait').getBoundingClientRect();
    assert(Math.abs(portraitRectReady.width / portraitRectReady.height - 0.75) < 0.02,
        'Driver portrait maintains the exact 3:4 sprite aspect ratio without stretching');
    click('start-challenge');
    assert(!$('brake-pedal').disabled && $('start-challenge').disabled, 'Start launches the car and arms the pedal');
    assert(visible('driver-reaction') && $('driver-reaction').dataset.frame === 'rolling',
        'The driver switches to Rolling when the car starts moving on the launch deck');
    renderApproach(approach.attempt.startedAt + (launchDeckSeconds + 0.9) * 1000);
    assert($('driver-reaction').dataset.frame === 'descent',
        'The driver switches to Descent when speed crosses descentSpeed down the ramp');
    const portraitRectDescent = $('driver-portrait').getBoundingClientRect();
    assert(Math.abs(portraitRectDescent.width - portraitRectReady.width) < 0.5 &&
        Math.abs(portraitRectDescent.height - portraitRectReady.height) < 0.5,
        'Driver portrait keeps a consistent size across expression changes');
    assert(visible('brake-pedal') && !visible('start-challenge') &&
        $('snow-round').getAttribute('aria-pressed') === 'true' &&
        $('course-title').textContent.includes('115 m'), 'Start gives way to the pedal on the selected course');
    const driverInHud = () => {
        const driver = $('driver-reaction').getBoundingClientRect();
        const track = $('track').getBoundingClientRect();
        const speed = $('track-hud').getBoundingClientRect();
        return driver.top >= track.top && driver.bottom < track.bottom &&
            (driver.right <= speed.left || driver.top >= speed.bottom);
    };
    assert(driverInHud() && !visible('launch-countdown'), 'The driver portrait appears after the launch countdown clears');
    assert(approachAt(0, 150).pitch === 0 && approachAt(0, 150).height === launchHeight &&
        approachAt(0, 150).position + frontAxle < -launchLength &&
        Math.abs(Math.atan(launchGradeAt(-launchLength + crestLength)) * 180 / Math.PI - 80) < 1e-9 &&
        project(0, 0)[0] < project(frontAxle, 0)[0] &&
        project(0, 0)[1] < project(frontAxle, 0)[1], 'Launch starts level before descending the 80° ramp toward the lower right');
    const crest = approachAt(launchDeckSeconds, 150);
    const descent = approachAt(launchDeckSeconds + .8, 150);
    assert(crest.height === launchHeight && crest.pitch === 0 && descent.pitch > 0 &&
        descent.height < crest.height && descent.speed > crest.speed &&
        approachAt(launchSeconds - .01, 150).speed > descent.speed,
        'The descent starts tangent to the deck and gathers speed as the vehicle loses height');
    let previousFrontContact = -Infinity;
    for (let frame = 0; frame <= 1000; frame++) {
        const pose = approachAt(launchSeconds * frame / 1000, 150);
        assert(pose.frontContact >= previousFrontContact, 'The front contact advances through the launch');
        previousFrontContact = pose.frontContact;
        for (const [axle, contact] of [[frontAxle, pose.frontContact], [-frontAxle, pose.rearContact]]) {
            const [x, , z] = pitchAbout(axle, 0, launchTireRadius, pose.pitch, 0, launchTireRadius);
            const dx = pose.position + x - contact;
            const dz = pose.height + z - launchHeightAt(contact);
            assert(Math.abs(Math.hypot(dx, dz) - launchTireRadius) < 1e-5 &&
                Math.abs(dx - dz * launchGradeAt(contact)) < 1e-5,
                'Each rendered tire is tangent to the road throughout the launch');
        }
    }
    const beforeTimingLine = approachAt(launchSeconds - .00001, 150);
    assert(Math.abs(beforeTimingLine.position) < .01 && beforeTimingLine.pitch < 1e-5,
        'The approach joins the flat-road pose at the timing line');
    for (const [length, speed, travel] of [[125, 100, 490], [400, 100, 490], [70, 60, 545]]) {
        const step = .001;
        const before = approachAt(launchSeconds - step, length, speed, travel);
        const after = approachAt(launchSeconds + step, length, speed, travel);
        assert(Math.abs(before.position + after.position) / after.position < .001,
            'The displayed launch speed joins the flat-road speed continuously');
    }
    assert(!approachAt(launchSeconds - .001, 150).canBrake && approachAt(launchSeconds, 150).canBrake && approachAt(launchSeconds, 150).speed === 100,
        'The front axle crossing opens the brake window');
    finishTimed(launchSeconds - .02);
    assert($('mission').textContent === 'Attempt faulted' && /False start/.test($('finish-detail').textContent) &&
        $('brake-pedal').disabled && !previousRuns.has('timed-snow'), 'Early braking faults without saving a result');
    assert($('driver-reaction').dataset.frame === 'annoyed' && $('driver-reaction').dataset.frame !== 'relief',
        'A fault switches the Capybara driver to the Annoyed expression and never maps to Relief');
    assert(visible('finish-card') && visible('retry-challenge') && !visible('view-replay'),
        'Fault card offers a retry and hides the unavailable replay');
    assert(driverInHud() && !visible('driver-controls') &&
        $('finish-card').getBoundingClientRect().bottom <= $('track-scene').getBoundingClientRect().bottom,
        'The fault result fits over the stage without a vacant control row');
    click('retry-challenge');
    assert(!visible('finish-card') && visible('start-challenge') && $('road').value === 'snow',
        'Retry stages the selected course again');
    click('snow-round');
    click('start-challenge');
    updateTimedBraking(approach.attempt, reactionLimit + .5);
    assert(!visible('finish-card') && approach.attempt && approach.attempt.impact === undefined,
        'Not braking does not show the fail message before the car hits the boxes');
    updateTimedBraking(approach.attempt, 5.0);
    assert(!visible('finish-card') && approach.attempt.impact !== undefined,
        'Box impact scatters the crates before the fault card appears');
    updateTimedBraking(approach.attempt, approach.attempt.impact + barrierScatterSeconds + .1);
    assert(visible('finish-card') && /boxes/i.test($('finish-detail').textContent), 'Not braking shows the fail message only after hitting the boxes');
    fit('tire', 'snowChains');
    click('snow-round');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    const snowResult = result();
    assert(Math.abs(parseFloat(snowResult) - (simulate('snow', .15, 6, 5, true, {...recommended, tire: 'snowChains'}, 100).x + entrySpeed * .1)) < .01 && $('mission').textContent === 'Mission passed',
        'A valid brake press adds the reaction distance to the packed-snow stop');
    assert($('driver-reaction').dataset.frame === 'relief' && driverInHud() && !visible('driver-controls'),
        'A passing stop shows Relief in the HUD with no empty control row');
    assert(visible('finish-card') && /Pass!$/.test($('finish-title').textContent) &&
        $('finish-distance').textContent.endsWith(' m') && $('finish-delta').textContent.includes('inside') &&
        !$('finish-bar-wrap').hidden && $('finish-bar-fill').classList.contains('is-charging') &&
        parseFloat($('finish-bar-fill').dataset.targetPct) > 4 && !$('finish-coach-details').open && $('finish-coach').hidden &&
        $('finish-coach-details').contains($('finish-chips')) && $('finish-coach-details').contains($('finish-detail')) &&
        $('finish-coach-details').getBoundingClientRect().top >= document.querySelector('#finish-card .finish-actions').getBoundingClientRect().bottom - 2,
        'The redesigned game finish card starts charging the stopping-distance bar from the left, collapses Coach note, and hides failure hint text on pass');
    for (let i = 0; i < 32 && $('finish-bar-fill').classList.contains('is-charging'); i++) {
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert(!$('finish-bar-fill').classList.contains('is-charging') &&
        $('finish-bar-fill').style.width === `${$('finish-bar-fill').dataset.targetPct}%` &&
        $('finish-distance').textContent === `${$('finish-bar-fill').dataset.targetMeters} m`,
        'Stopping-distance bar finishes charging cleanly to the exact measured distance');
    click('view-replay');
    assert($('replay-panel').open && playback.elapsed === 0 && playback.frame !== null,
        'View replay opens the recorded telemetry and plays from the line');
    click('tune-challenge');
    const onScreen = id => {
        const bounds = $(id).getBoundingClientRect();
        return bounds.top >= 0 && bounds.bottom <= window.innerHeight;
    };
    assert(visible('garage-screen') && document.activeElement === $('garage-title') &&
        onScreen('garage-title') && onScreen('back-to-course') && playback.frame === null,
        'Tune car scrolls into view, opens the garage, and pauses replay');
    assert(visible('row-tires') && visible('row-suspension') && visible('row-sway') && visible('row-brakes'),
        'Unified Garage shows all four hardware rows at once');
    assert(!$('g3d-brake') && $('g3d-bounce') && $('g3d-roll') && $('g3d-burnout') && $('g3d-brake-check'),
        'Garage 3D view exposes Bounce, Roll, Tire burnout, and Brake check without Brake dive');
    click('tune-esc');
    assert(visible('esc-panel') && !visible('abs-panel'), 'ESC has a separate controller panel');
    const escTab = $('tune-esc');
    escTab.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft', bubbles: true}));
    assert(visible('abs-panel') && !visible('esc-panel') && document.activeElement === $('tune-abs'),
        'Controller tabs support keyboard navigation');
    click('back-to-course');
    assert($('road').value === 'snow' && onScreen('start-challenge') && visible('start-challenge'),
        'Back to course stages the same challenge and reveals Start');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(result() === snowResult && comparison().startsWith('0.00 m'),
        'Equal pedal timing repeats deterministically and compares against timed snow');
    $('abs').checked = false;
    click('snow-round');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert($('finish-card').dataset.outcome === 'fault' && $('finish-title').textContent === 'Boxes Hit!' && /hit the boxes/.test($('finish-detail').textContent) &&
        $('driver-reaction').dataset.frame !== 'relief',
        'Locked wheels miss the snow target and never trigger Relief');
    $('curve').value = '0, 2\n100, 2';
    click('apply-curve');
    click('snow-round');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert($('mission').textContent === 'Practice test', 'Edited snow grip is practice only');
    click('restore-curve');

    click('reset');
    fit('tire', 'winter');
    $('target').value = 13;
    $('gain').value = 30;
    $('release').value = 30;
    click('wet-round');
    click('start-challenge');
    finishTimed(launchSeconds + .25);
    assert($('mission').textContent === 'Mission passed' && previousRuns.has('timed-wet') &&
        playback.samples[0].speed === 100 && playback.samples[1].speed === 100,
        'A tuned wet build can qualify with a quarter-second pedal response');

    assert(readCampaign().best.wet <= 70 && readCampaign().best.snow <= 115,
        'Course records persist in browser storage');
    click('wet-round');
    $('target').value = 13;

    $('abs').checked = false;
    click('start-challenge');
    const buttonAttempt = approach.attempt;
    updateTimedBraking(buttonAttempt, .1);
    assert(playback.samples.at(-1).pressure === 0 && playback.samples.at(-1).speed === 100,
        'The live trace stays at zero pressure and 100 km/h before braking');
    const portraitSnapshot = () => {
        try { return $('driver-portrait').toDataURL(); }
        catch { return `${driverPanel.frame}:${driverPanel.image?.naturalWidth}x${driverPanel.image?.naturalHeight}`; }
    };
    assert(driverPanel.image && driverPanel.image.naturalWidth === 1440 && driverPanel.image.naturalHeight === 1280,
        'Capybara sprite sheet PNG (1440x1280) loads cleanly');
    assert($('driver-reaction').dataset.frame === 'descent',
        'High-speed coasting at 100 km/h before braking shows Descent');
    const descentFrame = portraitSnapshot();
    const dispatchKey = (type, seconds, key = ' ') => {
        const event = new KeyboardEvent(type, {key, code: key === ' ' ? 'Space' : key, cancelable: true});
        Object.defineProperty(event, 'timeStamp', {value: approach.attempt.startedAt + seconds * 1000});
        window.dispatchEvent(event);
    };
    const releasePedal = seconds => {
        const event = new PointerEvent('pointerup', {isPrimary: true, button: 0, pointerType: 'touch'});
        Object.defineProperty(event, 'timeStamp', {value: approach.attempt.startedAt + seconds * 1000});
        $('brake-pedal').dispatchEvent(event);
    };
    dispatchKey('keydown', launchSeconds + .12, ' ');
    assert($('driver-reaction').dataset.frame === 'panicBraking',
        'Emergency brake immediately interrupts Descent and prioritizes Panic braking');
    const panicFrame = portraitSnapshot();
    assert($('driver-portrait').tagName === 'CANVAS' && panicFrame !== descentFrame,
        'Panic braking renders a distinct capybara sprite frame from Descent');
    assert(!$('brake-pedal').disabled && $('brake-pedal').textContent === 'Braking' &&
        $('brake-pedal').getAttribute('aria-pressed') === 'true' &&
        playback.samples.at(-1).pedal === 1 && playback.samples.at(-1).pressure === 0,
        'Holding Space applies full brake demand while keeping the pedal enabled for manual release');
    updateTimedBraking(buttonAttempt, .17);
    assert(playback.samples.at(-1).pedal === 1 &&
        playback.samples.at(-1).pressure > 0 && playback.samples.at(-1).pressure < 1,
        'Applied pressure builds separately from button demand');
    dispatchKey('keyup', launchSeconds + .18, ' ');
    assert(!$('brake-pedal').disabled && $('brake-pedal').textContent === 'Hold Brake' &&
        $('brake-pedal').getAttribute('aria-pressed') === 'false' &&
        playback.samples.at(-1).pedal === 0,
        'Releasing Space drops pedal demand to 0 so the player can modulate braking');
    updateTimedBraking(buttonAttempt, .32);
    assert(playback.samples.at(-1).pedal === 0 && playback.samples.at(-1).pressure < 0.05,
        'Releasing the brake vents hydraulic pressure while the car coasts');
    pressPedal(launchSeconds + .34);
    assert(Math.abs(buttonAttempt.firstPedal - .12) < 1e-6 && playback.samples.at(-1).pedal === 1 &&
        $('brake-pedal').getAttribute('aria-pressed') === 'true',
        'Re-holding the brake re-applies demand without overwriting first braking time');
    updateTimedBraking(buttonAttempt, 91);
    assert(playback.samples.some(sample => sample.pedal === 0) &&
        playback.samples.some(sample => sample.pedal === 1 && sample.pressure > 0),
        'Replay records coasting, manual release, and re-applied braking');

    // Verify manual threshold/cadence braking on dryNoAbs (Composite brakes, ABS OFF) shortens stop vs locked hold
    click('reset');
    click('dryNoAbs-round');
    click('start-challenge');
    finishTimed(launchSeconds + .10);
    const lockedDryNoAbsDist = playback.samples.at(-1).distance;
    click('retry-challenge');
    click('start-challenge');
    const cadAttempt = approach.attempt;
    let cadT = .10;
    while (approach.attempt === cadAttempt && !cadAttempt.engine.done() && cadT < 6) {
        pressPedal(launchSeconds + cadT);
        cadT += .12;
        if (approach.attempt === cadAttempt && !cadAttempt.engine.done()) {
            updateTimedBraking(cadAttempt, cadT);
            releasePedal(launchSeconds + cadT);
            cadT += .08;
            if (approach.attempt === cadAttempt && !cadAttempt.engine.done()) updateTimedBraking(cadAttempt, cadT);
        }
    }
    if (approach.attempt === cadAttempt) {
        pressPedal(launchSeconds + cadT);
        updateTimedBraking(cadAttempt, 91);
    }
    const cadenceDryNoAbsDist = playback.samples.at(-1).distance;
    assert(cadenceDryNoAbsDist < lockedDryNoAbsDist - 3.0,
        `Manual threshold pulsing on dryNoAbs cuts stopping distance (${cadenceDryNoAbsDist.toFixed(1)} m vs locked ${lockedDryNoAbsDist.toFixed(1)} m)`);
    // Verify releasing brake mid-run and rolling past target boxes still triggers crash stop and fault
    click('dry-round');
    click('start-challenge');
    const releaseHitAttempt = approach.attempt;
    pressPedal(launchSeconds + .10);
    updateTimedBraking(releaseHitAttempt, .20);
    releasePedal(launchSeconds + .20);
    updateTimedBraking(releaseHitAttempt, 4.5);
    assert(releaseHitAttempt.impact !== undefined && !releaseHitAttempt.noBrakeImpact,
        'Releasing the brake and coasting past the target triggers box impact');
    updateTimedBraking(releaseHitAttempt, releaseHitAttempt.impact + barrierScatterSeconds + 5);
    assert(visible('finish-card') && !approach.attempt,
        'Post-release box impact decelerates to a stop and opens the fault card');

    click('wet-round');
    assert(visible('driver-reaction') && $('driver-reaction').dataset.frame === 'ready',
        'Staging a course resets the capybara driver immediately to Ready');
    const readyFrame = portraitSnapshot();
    click('start-challenge');
    const rollingFrame = portraitSnapshot();
    assert($('driver-reaction').dataset.frame === 'rolling' && rollingFrame !== panicFrame &&
        rollingFrame !== readyFrame,
        'Rolling renders a distinct capybara sprite frame from Ready and Panic braking');
    // Verify configurable speed and braking thresholds + 60 fps layered physics rig channels
    assert(CapybaraDriver.selectDriverFrame({phase: 'running', speed: 6, brake: 0}, {descentSpeed: 5}) === 'descent' &&
        CapybaraDriver.selectDriverFrame({phase: 'running', speed: 6, brake: 0}, {descentSpeed: 12}) === 'rolling' &&
        CapybaraDriver.selectDriverFrame({phase: 'running', speed: 25, brake: 0.5}, {descentSpeed: 10, panicBrake: 0.4}) === 'panicBraking' &&
        CapybaraDriver.selectDriverFrame({phase: 'running', speed: 25, brake: 0.5}, {descentSpeed: 10, panicBrake: 0.8}) === 'descent' &&
        CapybaraDriver.selectDriverFrame({phase: 'fault', speed: 0, brake: 0}) === 'annoyed',
        'CapybaraDriver speed, braking, and fault thresholds map all 6 expressions including Annoyed');
    assert(driverPanel.rigLayers && driverPanel.rigLayers.bg && driverPanel.rigLayers.torso &&
        driverPanel.rigLayers.headsSheet && driverPanel.rigLayers.headsSheet.naturalWidth === 2880 &&
        driverPanel.rigLayers.wheelPaws && driverPanel.rigLayers.dash,
        'All 5 layered Capybara rig PNGs (6-expression heads_sheet 2880x640) load cleanly');
    const probeRig = CapybaraDriver.createRig();
    probeRig.setSignal({phase: 'running', speed: 24, brake: 1, emergencyBrake: true, pressure: 1, pitch: 0.12, steer: 0.8, slip: 0.4, bump: 0.3, absActive: true});
    for (let i = 0; i < 20; i++) probeRig.step(0.016);
    assert(probeRig.frame === 'panicBraking' && probeRig.lungeX.v > 5 && probeRig.wheelRot.v < -0.15 && probeRig.shakeAmt.v > 3,
        'Layered Capybara rig responds dynamically to braking lunge, steering angle, and shaking');
    probeRig.setSignal({phase: 'running', speed: 18, brake: 0, steer: -1});
    for (let i = 0; i < 20; i++) probeRig.step(0.016);
    const leftWheelRot = probeRig.wheelRot.v;
    probeRig.setSignal({phase: 'running', speed: 18, brake: 0, steer: 1});
    for (let i = 0; i < 20; i++) probeRig.step(0.016);
    const rightWheelRot = probeRig.wheelRot.v;
    assert(leftWheelRot > 0.35 && rightWheelRot < -0.35,
        `Capybara rig steers wheel left (${leftWheelRot.toFixed(2)}) and right (${rightWheelRot.toFixed(2)}) cleanly`);
    const slamRig = CapybaraDriver.createRig();
    slamRig.setSignal({phase: 'running', speed: 27.8, brake: 0, airborne: true, landingShock: 0});
    for (let i = 0; i < 8; i++) slamRig.step(0.016);
    const airY = slamRig.lungeY.v;
    slamRig.setSignal({phase: 'running', speed: 27.8, brake: 0, airborne: false, landingShock: 1.8});
    let maxVertJolt = 0, maxShockY = 0;
    for (let i = 0; i < 12; i++) {
        slamRig.step(0.016);
        maxVertJolt = Math.max(maxVertJolt, Math.abs(slamRig.vertJolt.v));
        maxShockY = Math.max(maxShockY, Math.abs(slamRig.shockShakeY.v));
    }
    assert(slamRig.frame === 'panicBraking' && airY < -4 && maxVertJolt > 18 && maxShockY > 18,
        `Capybara rig floats in mid-air (${airY.toFixed(1)}) and shakes violently vertically on landing (jolt ${maxVertJolt.toFixed(1)}, shockY ${maxShockY.toFixed(1)})`);
    assert(!$('replay-panel').open && $('replay-panel').getBoundingClientRect().height < 72,
        'Closed Replay & telemetry panel stays compact');
    click('run');
    assert($('driver-reaction').hidden, 'Quick tests hide the driver reaction');

    const snowCanvas = document.createElement('canvas');
    snowCanvas.width = 720;
    snowCanvas.height = track.height;
    const snowContext = snowCanvas.getContext('2d');
    drawSnowbanks(snowContext, trackTravel);
    drawRain(snowContext, .5);
    const rain = snowCanvas.toDataURL();
    snowContext.clearRect(0, 0, 720, track.height);
    drawRain(snowContext, 1);
    assert(snowCanvas.toDataURL() !== rain, 'The rain streaks move with simulation time');
    snowContext.clearRect(0, 0, 720, track.height);
    drawSnowbanks(snowContext, trackTravel);
    const banks = snowCanvas.toDataURL();
    snowContext.clearRect(0, 0, 720, track.height);
    assert(snowCanvas.toDataURL() !== banks, 'The snowbanks draw on the replay canvas');
    drawSnowbanks(snowContext, trackTravel);
    assert(snowCanvas.toDataURL() === banks, 'Snowbank placement is deterministic');
    drawSnowSpray(snowContext, {speed: 0, slip: .5}, 100, .5);
    assert(snowCanvas.toDataURL() === banks, 'A stationary car produces no snow spray');
    drawSnowSpray(snowContext, {speed: 25, slip: .5}, 100, .5);
    assert(snowCanvas.toDataURL() !== banks, 'Moving and slipping tires produce visible spray');
    click('reset');
    click('run');
    const baselineBody = $('body-result').textContent;
    click('garage-link');
    const sportCard = $('row-suspension').querySelector('[data-part="sport"]');
    assert(sportCard && !$('drop-rig') && !$('grip-bay') && !$('roll-rig') && !$('swing-rig'),
        'Hardware cards sit in unified rows and old mini-rigs are removed');
    sportCard.click();
    assert(sportCard.getAttribute('aria-pressed') === 'true' && readBuild().suspension === 'sport',
        'The part card fits the selected suspension');
    click('garage-link');
    assert(visible('garage-screen') && !visible('challenge-game'), 'Garage opens in its own screen');
    selectTestRoad('wet');
    draw(true);
    assert(visible('lab-replay'), 'A garage test exposes its replay shortcut');
    assert(result() === baseline && $('body-result').textContent !== baselineBody,
        'Suspension changes body motion while preserving the braking result');
    assert($('build-comparison').textContent.includes('Summer / Composite / Balanced / Medium'),
        'The build comparison identifies the previous parts');
    fit('tire', 'winter');
    click('run');
    assert(comparison().includes('shorter'), 'Winter tires improve the wet stop');
    const upgraded = result();
    fit('brake', 'ceramic');
    click('run');
    assert(result() !== upgraded, 'Ceramic brakes change the simulated stop');
    click('recommended-parts');
    // Verify 1. Bounce bench test (jump & land settle time)
    const comfortDrop = simulateDrop(.25, parts.suspension.comfort);
    const sportDrop = simulateDrop(.25, parts.suspension.sport);
    assert(Math.abs(comfortDrop.arrival - Math.sqrt(.5 / 9.81)) < 1e-12,
        'Drop reaches the platform at the free-fall time');
    assert(comfortDrop.peak > sportDrop.peak && comfortDrop.settledAt > sportDrop.settledAt,
        'Sport compresses less and settles faster than Comfort at the same height');
    click('g3d-bounce');
    assert($('garage-3d-readout').textContent.includes('Bounce') && $('garage-3d-readout').textContent.includes('Settle'),
        'Bounce bench test reports suspension settle time');
    fit('suspension', 'sport');
    click('g3d-bounce');
    assert($('garage-3d-readout').textContent.includes('Sport') && $('garage-3d-readout').textContent.includes('prev Balanced'),
        'Bounce bench test compares settle time after suspension change');
    // Verify 2. Roll bench test (platform shake max roll angle)
    click('recommended-parts');
    const softRoll = simulateBenchRoll(parts.suspension.balanced, parts.swayBar.soft);
    const hardRoll = simulateBenchRoll(parts.suspension.balanced, parts.swayBar.hard);
    assert(hardRoll.peakDeg < softRoll.peakDeg, 'Hard sway bar reduces max roll angle');
    click('g3d-roll');
    assert($('garage-3d-readout').textContent.includes('Roll') && $('garage-3d-readout').textContent.includes('Max roll'),
        'Roll bench test reports max roll angle');
    // Verify 3. Tire burnout bench test (rear-wheel burnout max traction force)
    const summerDry = simulateBenchBurnout('summer', 'dry');
    const sportDry = simulateBenchBurnout('sport', 'dry');
    assert(sportDry.maxForceKN > summerDry.maxForceKN, 'Sport tires produce higher dry burnout force than Summer');
    const summerWet = simulateBenchBurnout('summer', 'wet');
    const winterWet = simulateBenchBurnout('winter', 'wet');
    assert(winterWet.maxForceKN > summerWet.maxForceKN, 'Winter tires produce higher wet burnout force than Summer');
    click('g3d-burnout');
    assert($('garage-3d-readout').textContent.includes('Tire burnout') && $('garage-3d-readout').textContent.includes('Max force'),
        'Tire burnout bench test reports max traction force');
    // Verify 4. Brake check bench test (4-wheel roller spin & brake)
    const rubberCheck = simulateBenchBrakeCheck('rubber', 0.62);
    const ceramicCheck = simulateBenchBrakeCheck('ceramic', 0.62);
    assert(ceramicCheck.stopTime < rubberCheck.stopTime && ceramicCheck.torqueKNm > rubberCheck.torqueKNm,
        'Ceramic brakes stop roller wheels faster with higher torque than Rubber');
    click('g3d-brake-check');
    assert($('garage-3d-readout').textContent.includes('Front stop') &&
        $('garage-3d-readout').textContent.includes('Rear stop') &&
        $('garage-3d-readout').textContent.includes('Max brake torque') &&
        $('bench-bars').children.length === 3 &&
        ceramicCheck.frontStop < ceramicCheck.rearStop,
        'Brake check reports front/rear wheel stop times, max brake torque, and renders 3 metric bars');
    // Verify 40:60 rear-heavy bias makes rear wheels stop faster than front wheels, and 50:50 ties cleanly
    const equalBiasCheck = simulateBenchBrakeCheck('composite', 0.50);
    const rearBiasCheck = simulateBenchBrakeCheck('composite', 0.40);
    assert(Math.abs(equalBiasCheck.frontStop - equalBiasCheck.rearStop) < 1e-6 &&
        rearBiasCheck.rearStop < rearBiasCheck.frontStop - 0.25,
        'At 40:60 bias rear wheels stop meaningfully faster than front wheels (and 50:50 ties)');
    $('brake-bias').value = 40;
    $('brake-bias').dispatchEvent(new Event('input', {bubbles: true}));
    click('g3d-brake-check');
    assert($('garage-3d-readout').textContent.includes('40% front / 60% rear') &&
        $('garage-3d-readout').textContent.includes(`${rearBiasCheck.frontStop.toFixed(2)} s / ${rearBiasCheck.rearStop.toFixed(2)} s`),
        'Live Brake check at 40:60 bias reports shorter rear stop time than front');
    $('brake-bias').value = 62;
    $('brake-bias').dispatchEvent(new Event('input', {bubbles: true}));
    // Verify Garage ABS/ESC switches and rear-bias oversteer physics
    assert(visible('row-assists') && $('garage-abs-toggle').getAttribute('aria-checked') === 'true' &&
        $('garage-esc-toggle').getAttribute('aria-checked') === 'true',
        'Garage exposes accessible ABS and ESC on/off switches');
    click('garage-abs-toggle');
    click('garage-esc-toggle');
    assert(!$('abs').checked && !$('esc').checked &&
        $('garage-abs-toggle').getAttribute('aria-checked') === 'false' &&
        $('garage-esc-toggle').getAttribute('aria-checked') === 'false' &&
        $('garage-3d-specs').textContent.includes('ABS OFF') &&
        $('garage-3d-specs').textContent.includes('ESC OFF') &&
        $('hud-assist-badges').textContent.includes('ABS OFF') &&
        $('hud-assist-badges').textContent.includes('ESC OFF'),
        'Garage ABS and ESC switches disable assists and update Garage and HUD badges');
    const rearBiasTurn = driveManeuver('brakeLeft', recommended, {...normalCalibration, abs: false, esc: false, brakeBias: .38});
    const balancedTurn = driveManeuver('brakeLeft', recommended, {...normalCalibration, abs: true, esc: true, brakeBias: .62});
    assert(rearBiasTurn.oversteer && !rearBiasTurn.passed && rearBiasTurn.peakSideslip > balancedTurn.peakSideslip * 3,
        'Rear-heavy brake bias with ABS/ESC off triggers oversteer in a turn');
    const rearSpinDry = createBrakingRun('dry', .15, 6, 5, false, recommended, 100, 1, null, .38, false);
    rearSpinDry.advanceTo(Infinity);
    const rearEscDry = createBrakingRun('dry', .15, 6, 5, false, recommended, 100, 1, null, .38, true);
    rearEscDry.advanceTo(Infinity);
    assert(rearSpinDry.read().oversteerSpin && rearSpinDry.read().peakYaw > .5 &&
        !rearEscDry.read().oversteerSpin && rearEscDry.read().peakYaw < .15,
        'Rear-bias lockup spins out without ESC and is stabilized when ESC is enabled');
    click('garage-abs-toggle');
    click('garage-esc-toggle');
    assert($('abs').checked && $('esc').checked && $('hud-assist-badges').hidden,
        'Re-enabling ABS and ESC restores assists and clears HUD warning badges');
    click('recommended-parts');
    click('run');
    assert(readBuild().suspension === 'balanced', 'Fitting recommended parts restores Balanced suspension');
    assert(!$('brake-sound') && !document.querySelector('.sound-toggle'),
        'Tire squeal toggle button is removed from the HUD');
    // Verify Test Van default and Trail SUV unlock progression (unlocks at 3 passed courses)
    assert(selectedVehicle === 'van' &&
        $('vehicle-cards').querySelector('[data-vehicle="van"]').getAttribute('aria-pressed') === 'true',
        'Test Van is the default active vehicle');
    const suvBtn = $('vehicle-cards').querySelector('[data-vehicle="suv"]');
    const savedBest = {...campaign.best};
    campaign.best = {};
    renderCampaign();
    assert(suvBtn.dataset.locked === 'true' && suvBtn.querySelector('svg.veh-lock-svg') &&
        !selectVehicle('suv') && selectedVehicle === 'van',
        'Trail SUV displays a lock icon and cannot be equipped until 3 courses are passed');
    suvBtn.click();
    assert(!$('vehicle-lock-overlay').hidden && $('vehicle-lock-overlay').querySelector('svg') &&
        selectedVehicle === 'van',
        'Clicking locked Trail SUV previews it with a prominent lock overlay without equipping it');
    click('vlo-back-van');
    assert($('vehicle-lock-overlay').hidden, 'Back to Test Van clears the locked SUV preview');
    campaign.best = {dry: 60, wet: 65, snow: 110};
    renderCampaign();
    assert(suvBtn.dataset.locked === 'false' && $('suv-unlock-card').dataset.unlocked === 'true' &&
        selectVehicle('suv') && selectedVehicle === 'suv' &&
        suvBtn.getAttribute('aria-pressed') === 'true' && $('vehicle-lock-overlay').hidden &&
        $('garage-3d-specs').textContent.includes('Trail SUV'),
        'Passing 3 courses unlocks Trail SUV and allows switching to it in Garage');
    selectVehicle('van');
    campaign.best = savedBest;
    renderCampaign();
    const tireBtns = [...$('tire-cards').children];
    const summerRect = tireBtns[0].getBoundingClientRect();
    const chainsRect = tireBtns[3].getBoundingClientRect();
    assert(chainsRect.top >= summerRect.bottom - 1 &&
        tireBtns.every(btn => btn.scrollWidth <= btn.clientWidth + 2),
        'Tire options wrap cleanly into two rows with zero horizontal text overflow');
    assert([...$('tire-cards').children].map(card => card.textContent).join(', ') === 'Summer, All-season, Winter, Snow Chains, Off-road, Sport',
        'Tire choices include separate Winter and Snow Chains options');
    // Verify All-season wet grip improvement (cuts >10 m vs Summer and passes 70 m even with 0.25 s reaction)
    const drySummerStop = createBrakingRun('dry', .15, 6, 5, true, {...recommended, tire: 'summer'}, 100, 1);
    drySummerStop.advanceTo(Infinity);
    const summerWetStop = createBrakingRun('wet', .15, 6, 5, true, {...recommended, tire: 'summer'}, 100, 1);
    summerWetStop.advanceTo(Infinity);
    const allSeasonWetStop = createBrakingRun('wet', .15, 6, 5, true, {...recommended, tire: 'allSeason'}, 100, 1);
    allSeasonWetStop.advanceTo(Infinity);
    const allSeasonWetWithReaction = allSeasonWetStop.read().x + (100 / 3.6) * 0.25;
    assert(allSeasonWetStop.read().x < summerWetStop.read().x - 10 &&
        allSeasonWetStop.read().x > drySummerStop.read().x &&
        allSeasonWetWithReaction <= 70,
        `All-season cuts >10 m on Wet Asphalt (${allSeasonWetStop.read().x.toFixed(1)} m vs Summer ${summerWetStop.read().x.toFixed(1)} m) and passes <=70 m with 0.25 s reaction (${allSeasonWetWithReaction.toFixed(1)} m)`);
    assert(!$('start-tire-exp') && !$('exp-try-tire') && !$('exp-banner') && !$('repeat-exp-run'),
        'Tire experiment UI is removed; only direct Wet Tire Guidance remains');
    click('back-to-course');
    chooseCourse('wet');
    fit('tire', 'summer');
    wetGuide.step = 'idle';
    prepareChallenge('wet', true);
    finishTimed(launchSeconds + .15);
    assert(visible('finish-card') && $('tune-challenge').classList.contains('guide-pointer') && wetGuide.step === 'tune',
        'Failing Wet Asphalt on Summer tires highlights Tune car with a direct guide pointer');
    click('tune-challenge');
    const allSeasonBtn = $('tire-cards').querySelector('[data-part="allSeason"]');
    assert(visible('garage-screen') && allSeasonBtn.classList.contains('guide-pointer') && wetGuide.step === 'pickAllSeason',
        'Opening Tune car from Wet Asphalt fail guides the player directly to All-season tires');
    allSeasonBtn.click();
    assert(readBuild().tire === 'allSeason' && $('confirm-garage-setup').classList.contains('guide-pointer') && wetGuide.step === 'confirm',
        'Selecting All-season moves the guide pointer to the confirm button to retry Wet Asphalt');
    click('confirm-garage-setup');
    assert(visible('challenge-game') && $('start-challenge').classList.contains('guide-pointer') && wetGuide.step === 'retry',
        'Confirming All-season returns to Wet Asphalt with the guide pointer on Start run');
    wetGuide.step = 'idle';
    syncWetGuidePointers();
    click('garage-link');
    click('recommended-parts');
    selectTestRoad('wet');
    click('run');
    assert(result() === baseline && $('body-result').textContent === baselineBody,
        'Recommended parts restore the baseline result and body motion');
    // Verify canvas-only Record button in Proving Ground HUD
    click('back-to-course');
    assert(visible('record-video') && $('record-video').getAttribute('aria-pressed') === 'false' &&
        $('record-video').getAttribute('aria-label').toLowerCase().includes('record'),
        'Canvas-only Record button is visible and labeled in the Proving Ground HUD');
    if (typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function') {
        if ($('challenge-game').dataset.webgl === 'on') {
            assert(proving3D?.active === true && activeRecordCanvas() === $('track-3d'),
                'Active record canvas targets the live 3D WebGL view (#track-3d), not the hidden 2D fallback');
        }
        $('record-video').click();
        assert(canvasRecorder.active && $('record-video').getAttribute('aria-pressed') === 'true' &&
            /^\d+:\d\d$/.test($('record-label').textContent) &&
            ($('challenge-game').dataset.webgl !== 'on' || canvasRecorder.sourceCanvas === $('track-3d')),
            'Clicking Rec starts live 3D game-view recording and shows elapsed timer');
        await new Promise(resolve => setTimeout(resolve, 120));
        $('record-video').click();
        await new Promise(resolve => setTimeout(resolve, 120));
        assert(!canvasRecorder.active && $('record-video').getAttribute('aria-pressed') === 'false' &&
            /^rollamatic-.*\.(webm|mp4)$/.test(canvasRecorder.lastFilename),
            'Stopping Rec cleanly ends stream and prepares a downloadable video clip');
        $('record-video').click();
        assert(canvasRecorder.active, 'Recording can be restarted for a second clip');
        showGameScreen('campaign');
        assert(!canvasRecorder.active,
            'Leaving Proving Ground automatically stops active canvas recording');
        showGameScreen('ground');
        click('garage-link');
    }
    // Verify adaptive background music bus, toggle, persistence, and screen states
    assert(visible('music-toggle') && $('music-toggle').getAttribute('aria-label') === 'Background music' &&
        $('music-toggle').getAttribute('aria-pressed') === 'true' && sfx.isMusicEnabled(),
        'Music toggle button is visible, labeled, and enabled by default');
    assert(sfx.getMusicState() === 'garage', 'Garage screen uses the Workshop Lounge music state');
    $('music-toggle').click();
    assert(!sfx.isMusicEnabled() && $('music-toggle').getAttribute('aria-pressed') === 'false' &&
        localStorage.getItem('rollamatic-music') === '0',
        'Clicking Music toggle mutes music independently and persists to storage');
    $('music-toggle').click();
    assert(sfx.isMusicEnabled() && $('music-toggle').getAttribute('aria-pressed') === 'true' &&
        localStorage.getItem('rollamatic-music') === '1',
        'Clicking Music toggle again re-enables music');
    showGameScreen('ground');
    assert(sfx.getMusicState() === 'ground', 'Proving Ground ready state uses ground music state');
    prepareChallenge('dry', true);
    assert(sfx.getMusicState() === 'driving', 'Active run switches music to driving state');
    $('quit-run').click();
    assert(sfx.getMusicState() === 'ground', 'Exiting a run returns music smoothly to ground state');
    click('garage-link');
    assert(document.querySelector('label[for="target"]').textContent === 'Target slip',
        'The target slider has an explicit text label');
    assert([...document.querySelectorAll('summary')].some(summary =>
        summary.textContent.includes('How to read a braking test')), 'Guidance can be opened');
}

const testReport = document.createElement('pre');
testReport.id = 'browser-test';
document.body.append(testReport);
verifyPrototype().then(() => {
    testReport.textContent = 'PASS Closed Loop browser checks';
}).catch(error => {
    testReport.textContent = `FAIL ${error.message}`;
});
