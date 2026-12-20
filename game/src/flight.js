// Aircraft flight model: throttle, pitch, bank/turn, crosswind drift, stall dynamics, flaps/gear/airbrake, fuel burn, per-part damage, and collisions.
import { FLIGHT_CFG, LANDING_CFG } from './config.js';
import { clamp } from './rng.js';
import { sampleRiverX, sampleTerrainHeight, sampleWaterLevel, sampleWind, emitParticles } from './world.js';

/** Create initial aircraft physical state at the valley entry point. */
export function createFlightState(world) {
  const { profile } = world;
  const startZ = 40;
  const startX = sampleRiverX(world, startZ);
  return {
    x: startX,
    y: 48,
    z: startZ,
    vx: 0,
    vy: 0,
    vz: profile.cruiseSpeed,
    airspeed: profile.cruiseSpeed,
    groundSpeed: profile.cruiseSpeed,
    throttle: 0.72,
    pitch: 0.0,
    bank: 0.0,
    heading: 0.0,        // radians relative to valley North (0 = straight down route)
    flaps: 0,            // 0, 1, 2, 3
    gearDown: false,
    gearPos: 0,          // 0 retracted -> 1 deployed
    airBrake: false,
    lampsOn: true,
    fuel: profile.tank,
    maxFuel: profile.tank,
    fuelBurnPerSec: 0,
    bingoTriggered: false,
    stallWarning: false,
    stalling: false,
    stallTimer: 0,
    stallCount: 0,
    crosswind: 0,
    gustMag: 0,
    verticalDraft: 0,
    parts: {
      leftWing: 100,
      rightWing: 100,
      engine: 100,
      tail: 100,
      flaps: 100,
      gear: 100,
    },
    maxHull: profile.hull,
    propAngle: 0,
    shake: 0,
    onGround: false,
    crashed: false,
    crashReason: '',
    landed: false,
    // Flight record telemetry for feats & debrief
    maxAlt: 48,
    maxCrosswindKt: 0,
    lowAltSec: 0,
    lampsUsedAllFlight: true,
    usedBrakeOnFinal: false,
    birdStrikes: 0,
    terraceScrapes: 0,
    smokeTimer: 0,
  };
}

/** Apply damage to a specific airframe part, scaled by aircraft hull durability. */
export function damagePart(flight, partId, rawAmount) {
  const armorScale = 100 / Math.max(80, flight.maxHull);
  const delta = rawAmount * armorScale;
  flight.parts[partId] = clamp(flight.parts[partId] - delta, 0, 100);
  flight.shake = Math.min(1.0, flight.shake + 0.35 + delta * 0.01);
  return delta;
}

/** Average health across all 6 parts (0..100). */
export function getOverallHull(flight) {
  const p = flight.parts;
  return (p.leftWing + p.rightWing + p.engine + p.tail + p.flaps + p.gear) / 6;
}

/** Minimum health among the 6 parts. */
export function getMinPartHealth(flight) {
  const p = flight.parts;
  return Math.min(p.leftWing, p.rightWing, p.engine, p.tail, p.flaps, p.gear);
}

/** Compute effective stall speed given aircraft profile, flaps stage, and wing damage. */
export function getEffectiveStallSpeed(flight, profile) {
  const flapDrop = FLIGHT_CFG.flapStallDrop[flight.flaps];
  const wingHealth = (flight.parts.leftWing + flight.parts.rightWing) * 0.005; // 0..1
  const damagePenalty = (1 - wingHealth) * 5.2;
  return profile.stallSpeed * (1 - flapDrop) + damagePenalty;
}

/** Cycle flaps 0->1->2->3->0 unless flaps mechanism is jammed by heavy damage. */
export function cycleFlaps(flight) {
  if (flight.parts.flaps < 38) {
    return { changed: false, jammed: true, flaps: flight.flaps };
  }
  flight.flaps = (flight.flaps + 1) % 4;
  return { changed: true, jammed: false, flaps: flight.flaps };
}

/** Toggle landing gear unless gear actuator is jammed by damage. */
export function toggleGear(flight) {
  if (flight.parts.gear < 35) {
    return { changed: false, jammed: true, gearDown: flight.gearDown };
  }
  flight.gearDown = !flight.gearDown;
  return { changed: true, jammed: false, gearDown: flight.gearDown };
}

/** Toggle nose/wing landing lamps. */
export function toggleLamps(flight) {
  flight.lampsOn = !flight.lampsOn;
  if (!flight.lampsOn) flight.lampsUsedAllFlight = false;
  return flight.lampsOn;
}

/**
 * Step full flight physics, wind drift, stall dynamics, fuel consumption, and hazard collisions.
 * Returns an array of notable flight event tokens for missions/audio.
 */
export function stepFlight(flight, world, controls, dt) {
  const events = [];
  if (flight.crashed || flight.landed) return events;

  const { profile } = world;
  const p = flight.parts;

  // Throttle control
  if (controls.throttleDelta !== 0) {
    flight.throttle = clamp(flight.throttle + controls.throttleDelta * dt * 0.72, 0, 1);
  }
  flight.airBrake = Boolean(controls.airBrake);

  // Gear extension animation
  const gearTarget = flight.gearDown ? 1 : 0;
  flight.gearPos += clamp(gearTarget - flight.gearPos, -dt * 1.6, dt * 1.6);

  // Damage multipliers
  const engineFactor = clamp(0.32 + (p.engine / 100) * 0.68, 0.25, 1.0);
  const tailFactor = clamp(0.45 + (p.tail / 100) * 0.55, 0.4, 1.0);
  const wingImbalance = (p.rightWing - p.leftWing) / 100; // + pulls left if leftWing damaged
  const wingLiftFactor = clamp(0.58 + ((p.leftWing + p.rightWing) / 200) * 0.42, 0.5, 1.0);

  // Fuel burn (engine damage leaks extra fuel)
  const leakMult = 1 + (1 - p.engine / 100) * 0.65;
  const burnPerSec = (0.28 + flight.throttle * 1.12) * profile.burnRate * leakMult;
  flight.fuelBurnPerSec = flight.fuel > 0 ? burnPerSec : 0;
  flight.fuel = Math.max(0, flight.fuel - burnPerSec * dt);
  const hasFuel = flight.fuel > 0.01;
  if (!flight.bingoTriggered && flight.fuel / flight.maxFuel <= FLIGHT_CFG.bingoRatio) {
    flight.bingoTriggered = true;
    events.push({ type: 'bingo_fuel' });
  }

  // Pitch & Bank steering (with tail damage sluggishness & wing damage roll pull)
  const bankInput = clamp(controls.roll, -1, 1);
  const pitchInput = clamp(controls.pitch, -1, 1);
  const rollPull = -wingImbalance * 0.26;
  const targetBank = clamp(bankInput * FLIGHT_CFG.maxBank * tailFactor + rollPull, -FLIGHT_CFG.maxBank, FLIGHT_CFG.maxBank);
  const bankResponse = (4.0 + profile.turnRate * 1.5) * tailFactor;
  flight.bank += (targetBank - flight.bank) * clamp(bankResponse * dt, 0, 1);

  const effectiveStall = getEffectiveStallSpeed(flight, profile);
  const wasStalling = flight.stalling;
  flight.stallWarning = flight.airspeed < effectiveStall * 1.14;
  flight.stalling = flight.airspeed < effectiveStall;

  if (flight.stalling) {
    flight.stallTimer += dt;
    if (!wasStalling) {
      flight.stallCount += 1;
      events.push({ type: 'stall_start' });
    }
    // Stall nose drop + shuddering wing dip
    flight.pitch += (-0.34 - flight.pitch) * clamp(dt * 2.8, 0, 1);
    flight.bank += Math.sin(world.time * 13) * 0.16 * dt;
    flight.shake = Math.max(flight.shake, 0.22);
  } else {
    flight.stallTimer = Math.max(0, flight.stallTimer - dt * 2);
    const targetPitch = clamp(pitchInput * FLIGHT_CFG.maxPitch * tailFactor, -FLIGHT_CFG.maxPitch, FLIGHT_CFG.maxPitch);
    const pitchResponse = 4.4 * tailFactor;
    flight.pitch += (targetPitch - flight.pitch) * clamp(pitchResponse * dt, 0, 1);
  }

  // Thrust vs aerodynamic drag (airframe + flaps + gear + air brake + gravity pitch component)
  const flapDrag = FLIGHT_CFG.flapDrag[flight.flaps];
  const gearDrag = flight.gearPos * FLIGHT_CFG.gearDrag;
  const brakeDrag = flight.airBrake ? FLIGHT_CFG.brakeDrag * profile.brakePower : 0;
  const totalDragCoeff = 0.24 + flapDrag + gearDrag + brakeDrag;

  const thrustRatio = hasFuel ? flight.throttle * engineFactor : 0;
  // Target steady airspeed balances throttle against drag & climb angle
  const minGlide = effectiveStall * 0.86;
  const maxAvail = profile.maxSpeed * (0.48 + 0.52 * engineFactor);
  const thrustSpeed = minGlide + thrustRatio * (maxAvail - minGlide) * 1.12;
  const dragLimited = thrustSpeed / (1 + totalDragCoeff * 0.68);
  const pitchAccel = -Math.sin(flight.pitch) * 16.5;
  const speedTarget = clamp(dragLimited + pitchAccel * 0.55, 12, profile.maxSpeed * 1.12);
  const accelRate = flight.airBrake ? 2.1 : 1.08;
  flight.airspeed += (speedTarget - flight.airspeed) * clamp(accelRate * dt, 0, 1);

  // Sample crosswind & gusts
  const wind = sampleWind(world, flight.z, flight.y, world.time);
  flight.crosswind = wind.crosswind;
  flight.gustMag = wind.gustMag;
  flight.verticalDraft = wind.verticalDraft;
  const xwKt = Math.abs(wind.crosswind) * FLIGHT_CFG.speedToKnots;
  if (xwKt > flight.maxCrosswindKt) flight.maxCrosswindKt = xwKt;

  // Lateral steering from bank + valley crosswind drift
  const turnLateral = Math.sin(flight.bank) * flight.airspeed * (0.58 + profile.turnRate * 0.22);
  // Slight stability assist toward valley heading while letting crosswind truly push you
  const windPush = wind.crosswind * (1.0 - Math.min(0.28, flight.airspeed / 180));
  flight.vx = turnLateral + windPush;

  // Vertical speed from pitch, lift excess/deficit, flap lift, and stall sink
  const flapLift = FLIGHT_CFG.flapLift[flight.flaps];
  const speedRatio = flight.airspeed / Math.max(16, effectiveStall);
  const liftFactor = clamp(speedRatio * speedRatio * (0.85 + flapLift * 0.65) * wingLiftFactor, 0.22, 1.45);
  let climbVel = Math.sin(flight.pitch) * flight.airspeed * (0.46 + profile.climbRate * 0.018);
  const sinkBias = flight.stalling ? -9.8 : (1 - Math.min(1, liftFactor)) * -7.2;
  // Slight extra sink when air brakes are popped
  const brakeSink = flight.airBrake ? -2.2 : 0;
  // Gentle banking sink when turning steeply
  const bankSink = -Math.abs(Math.sin(flight.bank)) * 1.6;
  flight.vy = clamp(climbVel + sinkBias + brakeSink + bankSink + wind.verticalDraft * 0.35, -18, profile.climbRate);

  // Forward velocity along valley route
  flight.vz = Math.max(11, Math.cos(flight.pitch) * flight.airspeed * Math.cos(flight.bank * 0.45));
  flight.groundSpeed = Math.hypot(flight.vx, flight.vz);
  flight.heading = Math.atan2(flight.vx, flight.vz);

  // Integrate position
  flight.x += flight.vx * dt;
  flight.y = clamp(flight.y + flight.vy * dt, -2, FLIGHT_CFG.maxAlt);
  flight.z += flight.vz * dt;

  // Keep aircraft inside outer canyon walls
  const rx = sampleRiverX(world, flight.z);
  const maxOffset = FLIGHT_CFG.valleyHalfWidth;
  if (flight.x < rx - maxOffset) {
    flight.x = rx - maxOffset;
    flight.bank = Math.max(0.18, flight.bank);
  } else if (flight.x > rx + maxOffset) {
    flight.x = rx + maxOffset;
    flight.bank = Math.min(-0.18, flight.bank);
  }

  // Track telemetry for feats
  if (flight.y > flight.maxAlt) flight.maxAlt = flight.y;
  if (flight.y < 22) flight.lowAltSec += dt;
  if (flight.airBrake && world.activeStrip.z - flight.z < LANDING_CFG.shortFinalDist) {
    flight.usedBrakeOnFinal = true;
  }

  // Propeller spin & shake decay
  const propSpeed = hasFuel ? 18 + flight.throttle * 34 : 5 + flight.airspeed * 0.2;
  flight.propAngle = (flight.propAngle + propSpeed * dt) % (Math.PI * 2);
  flight.shake = Math.max(0, flight.shake - dt * 1.6);

  // Engine damage smoke plume
  if (p.engine < 78) {
    flight.smokeTimer -= dt;
    if (flight.smokeTimer <= 0) {
      flight.smokeTimer = p.engine < 45 ? 0.05 : 0.11;
      emitParticles(world, {
        x: flight.x,
        y: flight.y - 0.5,
        z: flight.z - 2,
        count: 1,
        color: p.engine < 45 ? '#3a342e' : '#65615a',
        speed: 3.5,
        size: p.engine < 45 ? 5.5 : 4.0,
        life: 0.75,
        gravity: 1.5,
      });
    }
  }

  // Check collisions: active airstrip touchdown first, then water, terraces, pagodas, birds
  const strip = world.activeStrip;
  const distAlongStrip = flight.z - (strip.z - strip.length * 0.45);
  const overStripLen = distAlongStrip >= -18 && distAlongStrip <= strip.length + 22;
  const overStripWidth = Math.abs(flight.x - strip.x) <= strip.halfWidth + 5;

  if (overStripLen && overStripWidth && flight.y <= strip.y + 1.8) {
    if (strip.closed) {
      flight.crashed = true;
      flight.crashReason = 'FLOODED STRIP IMPACT';
      events.push({ type: 'crash', reason: flight.crashReason });
      return events;
    }
    flight.y = strip.y;
    flight.onGround = true;
    events.push({
      type: 'touchdown',
      strip,
      sinkRate: Math.abs(Math.min(0, flight.vy)),
      airspeed: flight.airspeed,
      offset: Math.abs(flight.x - strip.x),
      bank: Math.abs(flight.bank),
      gearDown: flight.gearPos > 0.75,
    });
    return events;
  }

  // Water contact
  const waterY = sampleWaterLevel(world, flight.z);
  const terrainY = sampleTerrainHeight(world, flight.z, flight.x);
  const floorY = Math.max(waterY, terrainY);

  if (flight.y <= floorY + 0.8) {
    if (waterY >= terrainY) {
      // River ditching (floatplane survives gentle skim with hull damage; others crash)
      if (profile.style === 'floatplane' && Math.abs(flight.vy) < 4.5 && Math.abs(flight.bank) < 0.25) {
        flight.y = waterY + 2.4;
        flight.vy = 3.2;
        damagePart(flight, 'gear', 14);
        emitParticles(world, { x: flight.x, y: waterY + 1, z: flight.z, count: 14, color: '#bfe2db', speed: 14, size: 4, life: 0.7, gravity: -9 });
        events.push({ type: 'water_skim' });
      } else {
        flight.crashed = true;
        flight.crashReason = 'RIVER DITCHING';
        emitParticles(world, { x: flight.x, y: waterY + 1, z: flight.z, count: 24, color: '#b8e0d8', speed: 18, size: 5, life: 1.0, gravity: -10 });
        events.push({ type: 'crash', reason: flight.crashReason });
        return events;
      }
    } else {
      // Terrace hillside contact: shallow graze scrapes wings/gear and bounces; steep impact crashes
      const impact = Math.abs(Math.min(0, flight.vy)) + Math.abs(flight.bank) * 8;
      if (impact < 6.2 && getOverallHull(flight) > 30) {
        flight.y = terrainY + 4.2;
        flight.vy = Math.max(4.5, flight.vy + 6.5);
        flight.terraceScrapes += 1;
        const wingPart = flight.x < rx ? 'leftWing' : 'rightWing';
        damagePart(flight, wingPart, 20);
        damagePart(flight, 'gear', 16);
        emitParticles(world, { x: flight.x, y: terrainY + 1, z: flight.z, count: 14, color: '#d8b982', speed: 15, size: 4, life: 0.7, gravity: -8 });
        events.push({ type: 'terrace_scrape', part: wingPart });
      } else {
        flight.crashed = true;
        flight.crashReason = 'TERRACE HILLSIDE IMPACT';
        emitParticles(world, { x: flight.x, y: terrainY + 1, z: flight.z, count: 26, color: '#f0b662', speed: 20, size: 5, life: 1.0, gravity: -9 });
        events.push({ type: 'crash', reason: flight.crashReason });
        return events;
      }
    }
  }

  // Pagoda tower collisions
  for (const pag of world.pagodas) {
    if (pag.hit || Math.abs(pag.z - flight.z) > 14) continue;
    const dx = Math.abs(flight.x - pag.x);
    if (dx < pag.baseRadius + 5.5 && flight.y < pag.y + pag.height + 2 && flight.y > pag.y - 3) {
      pag.hit = true;
      if (dx < pag.baseRadius * 0.55 && flight.y < pag.y + pag.height * 0.65) {
        flight.crashed = true;
        flight.crashReason = 'PAGODA TOWER COLLISION';
        emitParticles(world, { x: flight.x, y: flight.y, z: flight.z, count: 26, color: '#f2a54b', speed: 19, size: 5, life: 1.0, gravity: -8 });
        events.push({ type: 'crash', reason: flight.crashReason });
        return events;
      }
      const part = flight.x < pag.x ? 'rightWing' : 'leftWing';
      damagePart(flight, part, 26);
      damagePart(flight, 'tail', 14);
      emitParticles(world, { x: flight.x, y: flight.y, z: flight.z, count: 16, color: '#f5d288', speed: 16, size: 4, life: 0.85, gravity: -7 });
      events.push({ type: 'pagoda_clip', part });
    }
  }

  // Bird flock collisions
  for (const flock of world.birds) {
    if (flock.struck || Math.abs(flock.z - flight.z) > 15) continue;
    const dist = Math.hypot(flight.x - flock.x, flight.y - flock.y);
    if (dist < flock.radius) {
      flock.struck = true;
      flight.birdStrikes += 1;
      damagePart(flight, 'engine', 20);
      damagePart(flight, 'leftWing', 10);
      emitParticles(world, { x: flight.x, y: flight.y, z: flight.z, count: 18, color: '#efe5cf', speed: 13, size: 3.5, life: 1.0, gravity: -3 });
      events.push({ type: 'bird_strike' });
    }
  }

  // Total hull failure check
  if (getOverallHull(flight) <= 8) {
    flight.crashed = true;
    flight.crashReason = 'AIRFRAME STRUCTURAL FAILURE';
    events.push({ type: 'crash', reason: flight.crashReason });
  }

  return events;
}
