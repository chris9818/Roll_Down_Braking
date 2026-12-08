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
    const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const result = () => $('result').textContent;
    const comparison = () => $('comparison').textContent;
    assert($('road').value === 'dry' && $('dry-round').getAttribute('aria-pressed') === 'true',
        'A fresh session stages Dry Asphalt first');
    selectTestRoad('wet');
    draw();
    const baseline = result();
    const visible = id => $(id).getBoundingClientRect().height > 0;
    assert(visible('start-challenge') && !visible('garage-screen') && !visible('brake-pedal') && !visible('finish-card'),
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
    assert($('qualification-round').disabled, 'Qualifier starts locked on a fresh profile');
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
    assert(qualification?.debug && $('road').value === 'wet' && $('qualification-round').disabled,
        'Skipping Grip Patches opens a debug qualifier while normal qualification stays locked');
    click('skip-level');
    assert(qualification?.debug && qualification.leg === 1 && $('road').value === 'snow',
        'Skipping the wet qualifier stages its snow leg');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert($('finish-title').textContent === 'Debug run complete' && JSON.stringify(readCampaign()) === progressBeforeSkipping,
        'Passing a skipped qualifier does not save records or completion');
    click('skip-level');
    assert(!qualification && $('road').value === 'dry' && visible('start-challenge'),
        'Skipping the last level returns to the first course');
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
    assert(coursePassed('ice') && readCampaign().best.ice <= 360 && $('finish-title').textContent === 'Mission passed',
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
    const bumpyComfort = simulate('bumpy', .15, 6, 5, true, {...recommended, suspension: 'comfort'}, 100);
    const bumpySport = simulate('bumpy', .15, 6, 5, true, {...recommended, suspension: 'sport'}, 100);
    assert(bumpyComfort.stopped && bumpyComfort.x > dry.x && bumpyComfort.x < bumpySport.x &&
        bumpContact(11.5, 'comfort') > bumpContact(11.5, 'sport'),
        'Bumps reduce contact and the suspension affects the stopping distance');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(coursePassed('bumpy'), 'Bumpy Asphalt is playable and achievable');

    click('advance-campaign');
    assert($('road').value === 'airtime', 'Airborne Braking follows Bumpy Asphalt');
    click('start-challenge');
    pressPedal(launchSeconds + .5);
    assert($('finish-title').textContent === 'Attempt faulted' && /touch down/.test($('finish-detail').textContent),
        'Braking in mid-air before touchdown faults the run');
    click('retry-challenge');
    click('start-challenge');
    const flightAttempt = approach.attempt;
    updateTimedBraking(flightAttempt, .6);
    assert(flightAttempt.engine.read().a.at(-1)[1] === 100 && flightHeight(.6) > 0,
        'The car launches off the kicker ramp into airborne flight');
    pressPedal(launchSeconds + flightSeconds + .05);
    updateTimedBraking(flightAttempt, flightSeconds + .2);
    assert(flightAttempt.engine.read().a.at(-1)[1] < 100 &&
        flightAttempt.engine.read().a.at(-1)[6] === 1,
        'Braking right after touchdown restores grip and decelerates');
    updateTimedBraking(flightAttempt, 91);
    assert(coursePassed('airtime'), 'Airborne Braking is playable and achievable when braking on landing');
    const flightBest = campaign.best.airtime;
    click('retry-challenge');
    click('start-challenge');
    finishTimed(launchSeconds + flightSeconds + .65);
    assert($('finish-title').textContent === 'Attempt faulted' && campaign.best.airtime === flightBest,
        'Braking too late after touchdown hits the boxes without changing the record');

    click('sand-round');
    const sand = reference('sand');
    const sandOffRoad = simulate('sand', .15, 6, 5, true, {...recommended, tire: 'offRoad'}, 100);
    assert(sand.stopped && sand.x > dry.x && sandOffRoad.x < sand.x,
        'Loose Sand changes stopping distance and rewards off-road tires');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    assert(coursePassed('sand'), `Loose Sand is playable and achievable (${result()})`);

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
            assert(visible('steer-button'), `${road} shows the Steer button`);
            for (const m of attempt.mooseList) {
                updateTimedBraking(attempt, Math.max(.2, (m.x - 16) / (attempt.maneuver.speed / 3.6)));
                attempt.engine.steerToggle();
            }
        }
        if (attempt.maneuver.fishhook) {
            assert(visible('steer-button'), `${road} shows the Counter-Steer button`);
            updateTimedBraking(attempt, Math.max(.2, (attempt.maneuver.counterLine - 1) / (attempt.maneuver.speed / 3.6)));
            attempt.engine.steerToggle();
        }
        updateTimedBraking(attempt, 91);
        const result = attempt.engine.read();
        assert(result.passed && coursePassed(road) && $('finish-title').textContent === 'Mission passed',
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
    assert($('finish-title').textContent === 'Attempt faulted' && /peak lateral G/.test($('finish-detail').textContent),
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
    assert($('finish-title').textContent === 'Target missed' &&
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

    click('snow-round');
    assert($('road').value === 'snow' && $('brake-pedal').disabled &&
        !approach.attempt && $('playback-readout').textContent === '0 km/h',
        'Challenge selection stages the car without starting the clock');
    click('start-challenge');
    assert(!$('brake-pedal').disabled && $('start-challenge').disabled, 'Start launches the car and arms the pedal');
    assert(visible('driver-reaction') && $('driver-reaction').dataset.expression === 'excited',
        'The driver pops up excited as the car launches');
    assert(visible('brake-pedal') && !visible('start-challenge') &&
        $('snow-round').getAttribute('aria-pressed') === 'true' &&
        $('course-title').textContent.includes('155 m'), 'Start gives way to the pedal on the selected course');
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
    assert($('driver-reaction').dataset.expression === 'sad', 'A fault makes the driver disappointed');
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
    finishTimed(launchSeconds + reactionLimit + .1);
    assert(/Missed/.test($('finish-detail').textContent), 'Missing the window faults the attempt');
    click('snow-round');
    click('start-challenge');
    finishTimed(launchSeconds + .1);
    const snowResult = result();
    assert(Math.abs(parseFloat(snowResult) - (simulate('snow', .15, 6, 5, true, recommended, 100).x + entrySpeed * .1)) < .01 && $('mission').textContent === 'Mission passed',
        'A valid brake press adds the reaction distance to the packed-snow stop');
    assert($('driver-reaction').dataset.expression === 'relief' && driverInHud() && !visible('driver-controls'),
        'A passing stop shows relief in the HUD with no empty control row');
    assert(visible('finish-card') && $('finish-title').textContent === 'Mission passed' &&
        $('finish-distance').textContent.endsWith(' m') && $('finish-detail').textContent.includes('inside the target'),
        'The result card shows the stop and margin');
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
    assert($('finish-title').textContent === 'Attempt faulted' && /hit the boxes/.test($('finish-detail').textContent) &&
        $('driver-reaction').dataset.expression === 'sad',
        'Locked wheels miss the snow target and disappoint the driver');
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

    assert(!$('qualification-round').disabled && $('campaign-status').textContent.includes('unlocked'),
        'Passing both standalone courses unlocks qualification');
    assert(readCampaign().best.wet <= 70 && readCampaign().best.snow <= 155,
        'Course records persist in browser storage');

    fit('tire', 'summer');
    click('qualification-round');
    assert($('course-title').textContent.includes('Qualifier 1/2') &&
        $('timing-status').textContent.includes('Setup locked'), 'Qualification stages wet and locks the setup');
    const lockedInputs = qualification.inputs;
    click('start-challenge');
    finishTimed(launchSeconds + .05);
    assert(!$('advance-campaign').hidden && $('advance-campaign').textContent === 'Continue to snow',
        'A qualifying wet stop unlocks the second leg');
    click('advance-campaign');
    $('abs').checked = false;
    $('target').value = 2;
    click('start-challenge');
    assert(approach.attempt.road === 'snow' &&
        JSON.stringify(approach.attempt.args.slice(1)) === JSON.stringify(lockedInputs),
        'Changing garage inputs between legs preserves the locked setup');
    pressPedal(launchSeconds - .02);
    assert(!readCampaign().qualified && $('retry-challenge').textContent === 'Restart qualifier',
        'A second-leg fault does not complete the campaign');
    click('retry-challenge');
    assert($('road').value === 'wet' && qualification.inputs === lockedInputs,
        'Qualifier retry starts with the wet leg and keeps the setup');
    click('start-challenge');
    finishTimed(launchSeconds + .05);
    click('advance-campaign');
    click('start-challenge');
    finishTimed(launchSeconds + .05);
    assert($('finish-title').textContent === 'Campaign complete' && readCampaign().qualified &&
        campaignRoads.every(coursePassed),
        'Two passing stops with one setup complete and persist the campaign');
    click('wet-round');
    $('target').value = 13;

    $('abs').checked = false;
    click('start-challenge');
    const buttonAttempt = approach.attempt;
    updateTimedBraking(buttonAttempt, .1);
    assert(playback.samples.at(-1).pressure === 0 && playback.samples.at(-1).speed === 100,
        'The live trace stays at zero pressure and 100 km/h before braking');
    pressPedal(launchSeconds + .12, true);
    assert($('driver-reaction').dataset.expression === 'panic',
        'The driver panics on the first brake input, before reaching the target marker');
    const panicFrame = $('driver-portrait').toDataURL();
    assert($('driver-portrait').tagName === 'CANVAS' && panicFrame.length > 500,
        'Panic renders the live animated driver portrait');
    assert($('brake-pedal').disabled && $('brake-pedal').textContent === 'Braking' &&
        playback.samples.at(-1).pedal === 1 && playback.samples.at(-1).pressure === 0,
        'Keyboard activation applies full demand immediately and disables further presses');
    pressPedal(launchSeconds + .15);
    assert(Math.abs(buttonAttempt.firstPedal - .12) < 1e-6, 'A second activation cannot change braking time');
    updateTimedBraking(buttonAttempt, .17);
    assert(playback.samples.at(-1).pedal === 1 &&
        playback.samples.at(-1).pressure > 0 && playback.samples.at(-1).pressure < 1,
        'Applied pressure builds separately from button demand');
    updateTimedBraking(buttonAttempt, 91);
    assert(playback.samples.some(sample => sample.pedal === 0) &&
        playback.samples.some(sample => sample.pedal === 1 && sample.pressure > 0),
        'Replay records coasting and the resulting full-demand stop');

    click('wet-round');
    assert($('driver-reaction').hidden, 'Staging a course clears the previous reaction');
    click('start-challenge');
    assert($('driver-portrait').toDataURL() !== panicFrame,
        'Excited renders a distinct animated driver expression');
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
    assert([...$('tire-cards').children].map(card => card.textContent).join(', ') === 'Summer, Winter, Off-road, Sport',
        'Tires row shows all four tire compounds');
    assert(result() === baseline && $('body-result').textContent === baselineBody,
        'Recommended parts restore the baseline result and body motion');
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
