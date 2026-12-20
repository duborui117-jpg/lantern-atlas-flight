// Deterministic screenshot state staging for ?shot=play|divert|title|win|loss|hangar|feats&seed=N.
// Every shot builds genuine world, flight, and mission states from the real catalog and physics.
import { SCREEN } from './config.js';
import { SORTIES, FEATS, createDefaultCareer, computeAircraftProfile } from './catalog.js';
import { createWorld, sampleRiverX, stepWorld } from './world.js';
import { createFlightState } from './flight.js';
import { createMissionState, pushBanner, pushRadio } from './missions.js';

/** Stage a deterministic, static-frozen scene matching the requested ?shot name and seed. */
export function stageShot(name, seed) {
  const career = createDefaultCareer();
  // Give a lively seasoned career ledger for rich screens
  career.credits = 1460;
  career.ownedAircraft = ['swallow', 'reed_biplane', 'cormorant', 'terrace_courier'];
  career.selectedAircraft = 'terrace_courier';
  career.equippedRefits = {
    engine: 'engine_2',
    wings: 'wings_1',
    tanks: 'tanks_1',
    airframe: 'airframe_1',
    lamp: 'lamp_2',
    gear: 'gear_1',
  };
  career.ownedRefits.push('engine_2', 'wings_1', 'tanks_1', 'airframe_1', 'lamp_2', 'gear_1');
  for (let i = 0; i < 8; i += 1) {
    career.completedSorties[i] = true;
    career.bestScores[i] = 3600 + i * 420;
  }
  career.completedCount = 8;
  career.totalGates = 94;
  career.butterLandings = 4;
  career.pressWins = 3;
  career.reachesWon = ['plum_rain', 'jade_melt', 'lantern_tide', 'silt_bore'];
  career.unlockedFeats = ['first_post', 'clean_3', 'clean_6', 'butter_1', 'zero_damage', 'press_win', 'ch1_clear', 'score_3k', 'fleet_3', 'crosswind_12'];

  const key = (name || 'play').toLowerCase();

  // 1. COVER FRAME: ?shot=play&seed=7
  // Mid-flight over Lantern Tide Reach: banked courier, big glowing lantern gate right ahead,
  // terraces/river/villages/pagodas dense, full HUD, banner "LANTERN CLEAN x6", flood visible on chart & valley.
  if (key === 'play') {
    const sortie = SORTIES[9]; // Chapter II-3: Lantern Tide / Gorge
    const profile = computeAircraftProfile('terrace_courier', career.equippedRefits);
    const world = createWorld(sortie, profile, seed);
    world.time = 18.4;

    // Position player right before Gate 7 so 6 prior gates are cleanly passed and Gate 7 looms huge ahead!
    const targetGateIdx = Math.min(6, world.gates.length - 3);
    const nextGate = world.gates[targetGateIdx];
    const flight = createFlightState(world);
    flight.z = nextGate.z - 168;
    flight.x = nextGate.x - 16;
    flight.y = nextGate.y - 5;
    flight.bank = 0.29;       // Dynamic graceful bank into the lantern corridor
    flight.pitch = 0.05;
    flight.heading = 0.14;
    flight.throttle = 0.78;
    flight.airspeed = 52.5;
    flight.vz = 51.8;
    flight.vx = 5.4;
    flight.vy = 1.6;
    flight.flaps = 0;
    flight.gearDown = false;
    flight.gearPos = 0;
    flight.lampsOn = true;
    flight.fuel = profile.tank * 0.64;
    flight.fuelBurnPerSec = 1.2;
    flight.crosswind = 6.2;
    flight.gustMag = 2.8;
    flight.parts.rightWing = 88;
    flight.parts.engine = 94;
    flight.propAngle = 1.15;

    // Advance flood front so it's dramatically visible descending on the top of the mini-chart & in the distant valley
    world.floodZ = sortie.distance + 420;
    stepWorld(world, 0.016);

    const mission = createMissionState(world);
    for (let i = 0; i < targetGateIdx; i += 1) {
      world.gates[i].status = 'clean';
    }
    mission.nextGateIdx = targetGateIdx;
    mission.gatesClean = targetGateIdx;
    mission.streak = 6;
    mission.bestStreak = 6;
    mission.gateScore = 2480;
    mission.score = 2480;
    mission.multiplier = 1.0;
    pushBanner(mission, 'LANTERN CLEAN x6', '+340 PTS · SILK CORRIDOR', 'gold', 2.4);
    mission.banner.timer = 1.6;
    pushRadio(mission, `${sortie.tower}: FLOOD CREST AT KM ${(world.floodZ / 1000).toFixed(1)} — HOLD LANTERN LINE FOR ${sortie.destination.toUpperCase()}`);

    return { screen: SCREEN.PLAY, world, flight, mission, career, ui: { hangarSlot: 'engine' } };
  }

  // 2. DIVERT-OR-PRESS DECISION SHOT: ?shot=divert&seed=7
  if (key === 'divert') {
    const sortie = SORTIES[11]; // Chapter II-5
    const profile = computeAircraftProfile('swallow', career.equippedRefits);
    const world = createWorld(sortie, profile, seed);
    world.time = 31.2;
    world.decision = 'prompt';
    world.decisionActive = true;
    // Put flood front visibly close to Main Strip on chart & swallowing distant valley lanterns!
    world.floodZ = sortie.distance + 210;

    const flight = createFlightState(world);
    flight.z = world.divertStrip.z - 420;
    flight.x = sampleRiverX(world, flight.z) + 12;
    flight.y = 44;
    flight.bank = -0.18;
    flight.pitch = -0.02;
    flight.heading = -0.09;
    flight.throttle = 0.74;
    flight.airspeed = 48.2;
    flight.vz = 47.4;
    flight.vy = -0.6;
    flight.flaps = 1;
    flight.lampsOn = true;
    flight.fuel = profile.tank * 0.48;
    flight.fuelBurnPerSec = 1.1;
    flight.crosswind = 7.6;
    flight.gustMag = 4.1;
    flight.parts.leftWing = 82;
    flight.parts.engine = 91;

    const mission = createMissionState(world);
    let passed = 0;
    for (const g of world.gates) {
      if (g.z < flight.z) {
        g.status = 'clean';
        passed += 1;
      }
    }
    mission.nextGateIdx = world.gates.findIndex((g) => g.active && g.status === 'upcoming');
    mission.gatesClean = passed;
    mission.streak = 4;
    mission.bestStreak = 4;
    mission.gateScore = 1790;
    mission.score = 1790;
    pushBanner(mission, 'FLOOD RISING', '1: DIVERT NEAR STRIP  ·  2: PRESS x1.6', 'amber', 3.4);
    mission.banner.timer = 2.4;
    pushRadio(mission, `${sortie.tower}: BORE CLOSING MAIN STRIP — DIVERT TO SPUR [1] OR PRESS FOR x1.6 [2]`);

    return { screen: SCREEN.PLAY, world, flight, mission, career, ui: { hangarSlot: 'engine' } };
  }

  // 3. TITLE / ATLAS SCREEN: ?shot=title&seed=7
  if (key === 'title' || key === 'start') {
    career.selectedChapter = 1;
    career.selectedSortie = 9;
    const sortie = SORTIES[9];
    const profile = computeAircraftProfile(career.selectedAircraft, career.equippedRefits);
    const world = createWorld(sortie, profile, seed);
    world.time = 11.5;
    const flight = createFlightState(world);
    flight.z = 540;
    flight.x = sampleRiverX(world, flight.z) + 10;
    flight.y = 54;
    flight.bank = 0.14;
    const mission = createMissionState(world);
    return { screen: SCREEN.TITLE, world, flight, mission, career, ui: { hangarSlot: 'engine' } };
  }

  // 4. WIN / ARRIVAL MANIFEST SCREEN: ?shot=win&seed=7
  if (key === 'win' || key === 'end') {
    const sortie = SORTIES[9];
    const profile = computeAircraftProfile('terrace_courier', career.equippedRefits);
    const world = createWorld(sortie, profile, seed);
    world.time = 74.6;
    world.decision = 'press';
    world.floodZ = sortie.distance + 260;

    const flight = createFlightState(world);
    flight.z = world.mainStrip.z;
    flight.x = world.mainStrip.x + 1.8;
    flight.y = world.mainStrip.y;
    flight.gearDown = true;
    flight.gearPos = 1;
    flight.flaps = 3;
    flight.landed = true;
    flight.fuel = profile.tank * 0.34;
    flight.parts.rightWing = 92;
    flight.parts.engine = 96;

    const mission = createMissionState(world);
    mission.ended = true;
    mission.won = true;
    mission.gatesClean = 10;
    mission.gatesGood = 2;
    mission.bestStreak = 8;
    mission.gateScore = 3680;
    mission.score = 7640;
    mission.multiplier = 1.6;
    mission.breakdown = {
      grade: 'SILK BUTTER',
      stripName: world.mainStrip.name,
      diverted: false,
      pressed: true,
      pressMult: 1.6,
      touchSpeedKt: 58,
      sinkFpm: 280,
      offsetMeters: 1.8,
      gearDown: true,
      gateScore: 3680,
      streakBonus: 880,
      gradeBonus: 780,
      mailBonus: 760,
      floodBonus: 210,
      fuelBonus: 82,
      hullBonus: 252,
      totalScore: 7640,
      creditsEarned: 1490,
      floodMarginSec: 11.4,
      hullPct: 96,
      fuelPct: 34,
    };
    mission.unlockedFeats = [
      FEATS.find((f) => f.id === 'clean_6'),
      FEATS.find((f) => f.id === 'photo_finish'),
      FEATS.find((f) => f.id === 'score_6k'),
    ].filter(Boolean);

    return { screen: SCREEN.WIN, world, flight, mission, career, ui: { hangarSlot: 'engine' } };
  }

  // 5. LOSS / INCIDENT REPORT SCREEN: ?shot=loss&seed=7
  if (key === 'loss') {
    const sortie = SORTIES[14];
    const profile = computeAircraftProfile('swallow', career.equippedRefits);
    const world = createWorld(sortie, profile, seed);
    world.time = 68.0;
    world.floodZ = world.mainStrip.z - 20;
    world.mainStrip.closed = true;

    const flight = createFlightState(world);
    flight.z = world.mainStrip.z - 310;
    flight.x = sampleRiverX(world, flight.z);
    flight.y = 32;
    flight.fuel = profile.tank * 0.19;
    flight.maxCrosswindKt = 17.4;
    flight.crashed = true;
    flight.crashReason = 'STRIP CLOSED BY FLOOD';

    const mission = createMissionState(world);
    mission.ended = true;
    mission.won = false;
    mission.lossReason = 'STRIP CLOSED BY FLOOD';
    mission.gatesClean = 8;
    mission.gatesGood = 2;
    mission.gatesMissed = 1;
    mission.bestStreak = 5;
    mission.score = 2640;

    return { screen: SCREEN.LOSS, world, flight, mission, career, ui: { hangarSlot: 'engine' } };
  }

  // 6. Optional Hangar & Feats inspection shots
  const sortie = SORTIES[9];
  const profile = computeAircraftProfile(career.selectedAircraft, career.equippedRefits);
  const world = createWorld(sortie, profile, seed);
  const flight = createFlightState(world);
  const mission = createMissionState(world);
  const screen = key === 'hangar' ? SCREEN.HANGAR : key === 'feats' ? SCREEN.FEATS : SCREEN.TITLE;
  return { screen, world, flight, mission, career, ui: { hangarSlot: 'engine' } };
}
