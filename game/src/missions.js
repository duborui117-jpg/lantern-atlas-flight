// Mission state machine: lantern gate evaluation, streaks, divert-or-press card, banners, radio log, landing grading, and score breakdown.
import { FLIGHT_CFG, GATE_CFG, LANDING_CFG } from './config.js';
import { damagePart, getMinPartHealth, getOverallHull } from './flight.js';
import { emitParticles, getFloodMarginSeconds } from './world.js';
import { evaluateFeats } from './catalog.js';

/** Create fresh mission tracking state for a sortie run. */
export function createMissionState(world) {
  const { sortie, reach } = world;
  return {
    score: 0,
    gateScore: 0,
    streak: 0,
    bestStreak: 0,
    multiplier: 1.0,
    gatesClean: 0,
    gatesGood: 0,
    gatesClipped: 0,
    gatesMissed: 0,
    bonusPassed: 0,
    bonusTotal: 0,
    nextGateIdx: 0,
    banner: null,          // { text, sub, tone, timer, maxTimer }
    bannerQueue: [],
    radioLog: [
      `${sortie.tower}: NIGHT POST ${sortie.code} CLEARED — ${reach.name.toUpperCase()}`,
    ],
    radioCurrent: `${sortie.tower}: THREAD LANTERN LINE — BEAT THE FLOOD TO ${sortie.destination.toUpperCase()}`,
    shortFinalAnnounced: false,
    floodWarn30: false,
    floodWarn15: false,
    overrunChecked: false,
    ended: false,
    won: false,
    lossReason: '',
    breakdown: null,
    unlockedFeats: [],
    mailIntact: sortie.mailSacks,
    mailTotal: sortie.mailSacks,
  };
}

/** Push a prominent visual event banner (e.g., LANTERN CLEAN x6, FLOOD RISING, SHORT FINAL). */
export function pushBanner(mission, text, sub = '', tone = 'gold', duration = 2.4) {
  mission.banner = { text, sub, tone, timer: duration, maxTimer: duration };
}

/** Append an atmospheric valley tower dispatch to the radio ticker. */
export function pushRadio(mission, line) {
  mission.radioCurrent = line;
  mission.radioLog.push(line);
  if (mission.radioLog.length > 16) mission.radioLog.shift();
}

/** Player chooses Divert (1) or Press Through (2) on the mid-route flood decision card. */
export function resolveDecision(choice, world, mission) {
  if (world.decision !== 'prompt') return false;
  world.decisionActive = false;

  if (choice === 'divert') {
    world.decision = 'divert';
    world.activeStrip = world.divertStrip;
    mission.multiplier = GATE_CFG.divertMultiplier;
    // Deactivate gates beyond the divert strip
    for (const g of world.gates) {
      if (g.z > world.divertStrip.z - 160) g.active = false;
    }
    pushBanner(mission, 'DIVERTING TO NEAR STRIP', 'SAFE POST DELIVERY · x1.0', 'jade', 2.8);
    pushRadio(mission, `${world.sortie.tower}: ROGER DIVERT — AMBER STRIP LANTERNS LIT ON SPUR`);
    return true;
  }

  world.decision = 'press';
  world.activeStrip = world.mainStrip;
  mission.multiplier = GATE_CFG.pressMultiplier;
  let bonusCount = 0;
  for (const g of world.gates) {
    if (g.bonusOnly) g.active = true;
    if (g.active && g.isBonus) bonusCount += 1;
  }
  mission.bonusTotal = bonusCount;
  pushBanner(mission, 'PRESSING THROUGH · x1.6', 'BONUS GATES LIT · WIND & FLOOD RISING', 'amber', 3.1);
  pushRadio(mission, `${world.sortie.tower}: COURAGEOUS CALL — BONUS LANTERNS LIT, FLOOD BORE SURGING`);
  return true;
}

/** Update mission state each simulation tick: gates, decision card, flood warnings, landing/loss checks. */
export function stepMission(mission, world, flight, flightEvents, career, dt, audio) {
  if (mission.ended) return;

  if (mission.banner) {
    mission.banner.timer -= dt;
    if (mission.banner.timer <= 0) mission.banner = null;
  }

  // Handle physical flight events first
  for (const ev of flightEvents) {
    if (ev.type === 'bingo_fuel') {
      pushBanner(mission, 'BINGO FUEL', 'THROTTLE BACK TO CRUISE', 'crimson', 3.0);
      pushRadio(mission, `${world.sortie.tower}: FUEL RESERVE LOW — LEAN THROTTLE FOR FINAL`);
      audio?.playWarning('bingo');
    } else if (ev.type === 'stall_start') {
      pushBanner(mission, 'STALL WARNING', 'NOSE DOWN · ADD POWER', 'crimson', 1.8);
      audio?.playWarning('stall');
    } else if (ev.type === 'terrace_scrape') {
      mission.mailIntact = Math.max(1, mission.mailIntact - 1);
      pushBanner(mission, 'TERRACE SCRAPE', 'WING & GEAR SCORED', 'crimson', 2.0);
      pushRadio(mission, `${world.sortie.tower}: CAREFUL ON THE PADDY WALL — CHECK ROLL TRIM`);
      audio?.playClip();
    } else if (ev.type === 'pagoda_clip') {
      mission.mailIntact = Math.max(1, mission.mailIntact - 1);
      pushBanner(mission, 'PAGODA EAVE CLIP', 'WING & TAIL DAMAGED', 'crimson', 2.3);
      pushRadio(mission, `${world.sortie.tower}: YOU CLIPPED THE BELFRY FINIAL — WATCH RIDGE ALTITUDE`);
      audio?.playClip();
    } else if (ev.type === 'bird_strike') {
      pushBanner(mission, 'BIRD FLOCK STRIKE', 'ENGINE COWL DAMAGED', 'amber', 2.2);
      pushRadio(mission, `${world.sortie.tower}: NIGHT EGRETS IN THE MIST — ENGINE POWER REDUCED`);
      audio?.playClip();
    } else if (ev.type === 'water_skim') {
      pushBanner(mission, 'PONTOON SKIM', 'PULL UP CLEAR OF CREST', 'amber', 1.8);
      audio?.playClip();
    } else if (ev.type === 'touchdown') {
      evaluateLanding(mission, world, flight, ev, career, audio);
      return;
    } else if (ev.type === 'crash') {
      finishLoss(mission, world, flight, career, ev.reason, audio);
      return;
    }
  }

  // Check if active strip was swallowed by the advancing flood front
  if (world.activeStrip.closed) {
    finishLoss(mission, world, flight, career, 'STRIP CLOSED BY FLOOD', audio);
    return;
  }

  // Trigger Divert-or-Press decision card in the mid-valley window
  if (world.decision === 'none' && flight.z >= world.sortie.decisionZ) {
    world.decision = 'prompt';
    world.decisionActive = true;
    pushBanner(mission, 'FLOOD RISING', '1: DIVERT NEAR STRIP  ·  2: PRESS x1.6', 'amber', 3.4);
    pushRadio(mission, `${world.sortie.tower}: FLOOD BORE ACCELERATING — [1] DIVERT OR [2] PRESS FOR x1.6`);
    audio?.playDecisionBell();
  } else if (world.decision === 'prompt' && flight.z >= world.divertStrip.z - 220) {
    // Passed the divert turnoff without diverting -> automatically committed to Press
    resolveDecision('press', world, mission);
  }

  // Evaluate lantern gates as aircraft crosses each gate's z plane
  for (const gate of world.gates) {
    if (!gate.active || gate.status !== 'upcoming') continue;
    if (flight.z >= gate.z) {
      const dx = flight.x - gate.x;
      const dy = flight.y - gate.y;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / gate.radius;

      if (ratio <= GATE_CFG.cleanRatio) {
        gate.status = 'clean';
        mission.gatesClean += 1;
        mission.streak += 1;
        if (mission.streak > mission.bestStreak) mission.bestStreak = mission.streak;
        if (gate.isBonus) mission.bonusPassed += 1;
        const streakBonus = 1 + (mission.streak - 1) * GATE_CFG.streakStep;
        const pts = Math.round(GATE_CFG.cleanPoints * streakBonus * mission.multiplier * (gate.isBonus ? 1.25 : 1));
        mission.gateScore += pts;
        mission.score += pts;
        const label = mission.streak >= 2 ? `LANTERN CLEAN x${mission.streak}` : 'LANTERN CLEAN';
        pushBanner(mission, label, `+${pts} PTS${gate.isBonus ? ' · BONUS RING' : ''}`, gate.isBonus ? 'amber' : 'gold', 2.2);
        emitParticles(world, { x: gate.x, y: gate.y, z: gate.z, count: 16, color: '#ffe5a3', speed: 14, size: 4, life: 0.9, gravity: -1.2 });
        audio?.playGateChime(mission.streak, gate.isBonus);
        if (mission.streak % 3 === 0) {
          pushRadio(mission, `${world.sortie.tower}: CLEAN THREAD x${mission.streak} — HOLD CENTERLINE`);
        }
      } else if (ratio <= GATE_CFG.goodRatio) {
        gate.status = 'good';
        mission.gatesGood += 1;
        mission.streak += 1;
        if (mission.streak > mission.bestStreak) mission.bestStreak = mission.streak;
        if (gate.isBonus) mission.bonusPassed += 1;
        const pts = Math.round(GATE_CFG.goodPoints * (1 + (mission.streak - 1) * 0.1) * mission.multiplier);
        mission.gateScore += pts;
        mission.score += pts;
        pushBanner(mission, 'GATE THREADED', `+${pts} PTS`, 'gold', 1.6);
        audio?.playGateChime(Math.max(1, mission.streak - 1), false);
      } else if (ratio <= GATE_CFG.clipRatio) {
        gate.status = 'clip';
        mission.gatesClipped += 1;
        mission.streak = 0;
        const hitPart = dx < 0 ? 'rightWing' : 'leftWing';
        damagePart(flight, hitPart, 16);
        mission.mailIntact = Math.max(1, mission.mailIntact - 1);
        pushBanner(mission, 'RING CLIP', `${hitPart === 'leftWing' ? 'LEFT' : 'RIGHT'} WING SCORED · STREAK LOST`, 'crimson', 2.1);
        emitParticles(world, { x: flight.x, y: flight.y, z: gate.z, count: 14, color: '#f29e4c', speed: 15, size: 3.5, life: 0.85, gravity: -5 });
        audio?.playClip();
      } else {
        gate.status = 'miss';
        mission.gatesMissed += 1;
        mission.streak = 0;
        pushBanner(mission, 'GATE MISSED', 'STREAK RESET', 'crimson', 1.6);
        audio?.playMiss();
      }
    }
  }

  // Update next upcoming gate index
  mission.nextGateIdx = world.gates.findIndex((g) => g.active && g.status === 'upcoming');

  // Short Final banner & gear reminder
  const distToStrip = world.activeStrip.z - flight.z;
  if (!mission.shortFinalAnnounced && distToStrip <= LANDING_CFG.shortFinalDist && distToStrip > 0) {
    mission.shortFinalAnnounced = true;
    const gearHint = flight.gearDown ? 'GEAR DOWN · ALIGN LANTERNS' : 'DROP GEAR [G] · FLAPS [F]';
    pushBanner(mission, 'SHORT FINAL', gearHint, 'jade', 2.9);
    pushRadio(mission, `${world.sortie.tower}: ${world.activeStrip.name.toUpperCase()} IN SIGHT — ${gearHint}`);
  }

  // Flood countdown warnings
  const floodMargin = getFloodMarginSeconds(world);
  if (!mission.floodWarn30 && floodMargin <= 28 && floodMargin > 14) {
    mission.floodWarn30 = true;
    pushBanner(mission, 'FLOOD RISING', `STRIP CLOSES IN ${Math.ceil(floodMargin)}s`, 'amber', 2.4);
    pushRadio(mission, `${world.sortie.tower}: WATER SWALLOWING LOWER LANTERNS — ${Math.ceil(floodMargin)}s TO CLOSURE`);
    audio?.playWarning('flood');
  } else if (!mission.floodWarn15 && floodMargin <= 14 && floodMargin > 0) {
    mission.floodWarn15 = true;
    pushBanner(mission, 'FLOOD AT THE APRON', `${Math.ceil(floodMargin)}s BEFORE STRIP CLOSES`, 'crimson', 2.6);
    audio?.playWarning('flood');
  }

  // Runway overrun check (flew past active strip without landing)
  if (flight.z > world.activeStrip.z + world.activeStrip.length * 0.72) {
    finishLoss(mission, world, flight, career, 'MISSED APPROACH / OVERRUN', audio);
  }
}

/** Evaluate touchdown speed, sink rate, alignment, bank, and gear status to grade landing & compute score breakdown. */
function evaluateLanding(mission, world, flight, touch, career, audio) {
  const { profile } = world;
  const soak = profile.gearTolerance * (0.55 + 0.45 * (flight.parts.gear / 100));
  const effSink = touch.sinkRate / soak;
  const maxSafeTouchSpeed = profile.cruiseSpeed * 1.18;
  const tooFast = touch.airspeed > maxSafeTouchSpeed;
  const badBank = touch.bank > LANDING_CFG.maxSafeBank;

  // Crash landing conditions
  if (!touch.gearDown && profile.style !== 'floatplane' && (effSink > 3.6 || touch.airspeed > profile.stallSpeed * 1.65)) {
    finishLoss(mission, world, flight, career, 'GEAR-UP BELLY CRASH', audio);
    return;
  }
  if (effSink > LANDING_CFG.hardSink || (tooFast && effSink > LANDING_CFG.firmSink) || badBank) {
    finishLoss(mission, world, flight, career, badBank ? 'WINGTIP GROUND LOOP' : 'HARD IMPACT CRASH', audio);
    return;
  }

  let grade = 'FIRM TOUCHDOWN';
  let gradeBonus = 420;
  if (!touch.gearDown && profile.style !== 'floatplane') {
    grade = 'BELLY SLIDE';
    gradeBonus = 180;
    damagePart(flight, 'gear', 35);
    damagePart(flight, 'engine', 18);
  } else if (effSink <= LANDING_CFG.smoothSink && touch.offset <= LANDING_CFG.smoothCenterOffset && !tooFast) {
    grade = 'SILK BUTTER';
    gradeBonus = 780;
  } else if (effSink <= LANDING_CFG.firmSink && touch.offset <= LANDING_CFG.firmCenterOffset) {
    grade = 'FIRM TOUCHDOWN';
    gradeBonus = 460;
  } else {
    grade = 'HARD ARRIVAL';
    gradeBonus = 240;
    damagePart(flight, 'gear', 24);
  }

  flight.landed = true;
  mission.ended = true;
  mission.won = true;

  const floodMarginSec = Math.max(0, getFloodMarginSeconds(world));
  const fuelRatio = flight.fuel / Math.max(1, flight.maxFuel);
  const hullPct = Math.round(getOverallHull(flight));
  const activeGatesTotal = world.gates.filter((g) => g.active).length;

  const streakBonus = mission.bestStreak * 110;
  const mailBonus = Math.round(world.sortie.reward * (mission.mailIntact / mission.mailTotal) * profile.mailBonus);
  const floodBonus = Math.round(Math.min(45, floodMarginSec) * 14);
  const fuelBonus = Math.round(fuelRatio * 240);
  const hullBonus = Math.round((hullPct / 100) * 280);
  const subtotal = mission.gateScore + streakBonus + gradeBonus + mailBonus + floodBonus + fuelBonus + hullBonus;
  const pressMult = world.decision === 'press' ? GATE_CFG.pressMultiplier : 1.0;
  const totalScore = Math.round(subtotal * (world.decision === 'press' ? 1.15 : 1.0));
  const creditsEarned = Math.round(world.sortie.reward * (world.decision === 'press' ? 1.45 : 0.95) + totalScore * 0.08);

  mission.score = totalScore;
  mission.breakdown = {
    grade,
    stripName: touch.strip.name,
    diverted: world.decision === 'divert',
    pressed: world.decision === 'press',
    pressMult,
    touchSpeedKt: Math.round(touch.airspeed * FLIGHT_CFG.speedToKnots),
    sinkFpm: Math.round(touch.sinkRate * FLIGHT_CFG.vsToFpm),
    offsetMeters: Number(touch.offset.toFixed(1)),
    gearDown: touch.gearDown,
    gateScore: mission.gateScore,
    streakBonus,
    gradeBonus,
    mailBonus,
    floodBonus,
    fuelBonus,
    hullBonus,
    totalScore,
    creditsEarned,
    floodMarginSec: Number(floodMarginSec.toFixed(1)),
    hullPct,
    fuelPct: Math.round(fuelRatio * 100),
  };

  // Update career records & check all 48 feats
  const record = buildFlightRecord(mission, world, flight, touch, floodMarginSec, activeGatesTotal, true);
  if (career) {
    career.credits += creditsEarned;
    career.totalGates += mission.gatesClean + mission.gatesGood;
    if (grade === 'SILK BUTTER') career.butterLandings += 1;
    if (world.decision === 'press') career.pressWins += 1;
    if (!career.completedSorties[world.sortie.index]) {
      career.completedSorties[world.sortie.index] = true;
      career.completedCount = Object.keys(career.completedSorties).length;
    }
    const prevBest = career.bestScores[world.sortie.index] ?? 0;
    if (totalScore > prevBest) career.bestScores[world.sortie.index] = totalScore;
    if (!career.reachesWon.includes(world.reach.id)) career.reachesWon.push(world.reach.id);
    mission.unlockedFeats = evaluateFeats(record, career);
  }

  pushBanner(mission, grade, `POST DELIVERED · +${totalScore} PTS`, 'gold', 4.0);
  pushRadio(mission, `${world.sortie.tower}: MAIL SECURED AT ${touch.strip.name.toUpperCase()} — ${grade}`);
  audio?.playWinChord();
}

function finishLoss(mission, world, flight, career, reason, audio) {
  flight.crashed = true;
  flight.crashReason = reason;
  mission.ended = true;
  mission.won = false;
  mission.lossReason = reason;

  const floodMarginSec = getFloodMarginSeconds(world);
  const activeGatesTotal = world.gates.filter((g) => g.active).length;
  const record = buildFlightRecord(mission, world, flight, null, floodMarginSec, activeGatesTotal, false);
  if (career) {
    career.totalGates += mission.gatesClean + mission.gatesGood;
    mission.unlockedFeats = evaluateFeats(record, career);
  }
  pushBanner(mission, reason, 'SORTIE ABORTED', 'crimson', 4.0);
  pushRadio(mission, `${world.sortie.tower}: EMERGENCY BEACON — ${reason}`);
  audio?.playLossTone();
}

function buildFlightRecord(mission, world, flight, touch, floodMarginSec, activeGatesTotal, won) {
  return {
    won,
    score: mission.score,
    bestStreak: mission.bestStreak,
    gatesClean: mission.gatesClean,
    gatesGood: mission.gatesGood,
    gatesClipped: mission.gatesClipped,
    gatesMissed: mission.gatesMissed,
    gatesTotal: activeGatesTotal,
    bonusPassed: mission.bonusPassed,
    bonusTotal: mission.bonusTotal,
    landingGrade: mission.breakdown?.grade ?? '',
    touchdownOffset: touch ? touch.offset : 99,
    touchdownFlaps: flight.flaps,
    minPartHealth: getMinPartHealth(flight),
    parts: { ...flight.parts },
    reachedBingo: flight.bingoTriggered,
    fuelRatio: flight.fuel / Math.max(1, flight.maxFuel),
    usedBrakeOnFinal: flight.usedBrakeOnFinal,
    diverted: world.decision === 'divert',
    pressed: world.decision === 'press',
    floodMarginSec: Math.max(0, floodMarginSec),
    maxCrosswindKt: flight.maxCrosswindKt,
    lampsUsedAllFlight: flight.lampsUsedAllFlight,
    lowAltSec: flight.lowAltSec,
    maxAlt: flight.maxAlt,
    stallCount: flight.stallCount,
    birdStrikes: flight.birdStrikes,
    upgradedSlots: world.profile.upgradedSlots,
  };
}
