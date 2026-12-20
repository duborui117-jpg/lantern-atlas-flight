// Procedural terraced river valley generator: winding river, stepped paddies, villages, pagodas, lantern gates, strips, birds, and flood front.
import { createRng, mixSeed, fbm1D, noise1D, clamp } from './rng.js';
import { FLIGHT_CFG, LANDING_CFG } from './config.js';
import { FLOOD_REACHES } from './catalog.js';

/** Sample the river centerline X coordinate at longitudinal distance z. */
export function sampleRiverX(world, z) {
  const c = world.curve;
  const s = z * 0.001;
  return (
    Math.sin(s * c.f1 + c.p1) * c.a1 +
    Math.sin(s * c.f2 + c.p2) * c.a2 +
    Math.cos(s * c.f3 + c.p3) * c.a3
  );
}

/** Sample river half-width at distance z (slightly widens near bends and lower basins). */
export function sampleRiverHalfWidth(world, z) {
  const base = FLIGHT_CFG.riverBaseHalfWidth;
  const wobble = noise1D(z * 0.0016, world.seed + 19) * 9;
  const floodExpand = z >= world.floodZ ? 18 : Math.max(0, 1 - (world.floodZ - z) / 260) * 14;
  return base + wobble + floodExpand;
}

/** Sample the rising flood water surface elevation at distance z. */
export function sampleWaterLevel(world, z) {
  const ahead = world.floodZ - z;
  if (ahead <= 0) {
    // Behind the advancing bore crest: deep flooded water swallowing lower lanterns
    const surge = Math.min(1, -ahead / 320);
    return 4.8 + surge * 4.4 + Math.sin(z * 0.03 + world.time * 2.4) * 0.35;
  }
  if (ahead < 280) {
    // Leading bore wave ramp
    const t = 1 - ahead / 280;
    return t * t * 4.8 + Math.sin(z * 0.05 - world.time * 3.2) * 0.25 * t;
  }
  return 0;
}

/**
 * Sample stepped terrace terrain elevation at world (z, x).
 * Returns 0 over the river channel, rising in 5 distinct stepped paddy terraces on both banks.
 */
export function sampleTerrainHeight(world, z, x) {
  const rx = sampleRiverX(world, z);
  const hw = sampleRiverHalfWidth(world, z);
  const distFromBank = Math.abs(x - rx) - hw;
  if (distFromBank <= 0) return 0;

  // Flatten terrain smoothly around both airstrips so approaches are fair and readable
  for (const strip of [world.divertStrip, world.mainStrip]) {
    if (Math.abs(z - strip.z) < strip.length * 0.72 && Math.abs(x - strip.x) < strip.halfWidth + 28) {
      return strip.y;
    }
  }

  const sideSeed = x < rx ? world.seed + 71 : world.seed + 157;
  const ridgeVar = 0.85 + 0.32 * noise1D(z * 0.0011, sideSeed);
  const stepWidth = 34;
  const rawStep = distFromBank / stepWidth;
  const tier = Math.min(5, Math.floor(rawStep));
  const frac = rawStep - tier;
  // Crisp terrace riser wall (first 16% of each terrace climbs steeply, then levels off into a paddy shelf)
  const riser = frac < 0.16 ? frac / 0.16 : 1;
  const baseH = (tier + riser) * 14.5 * ridgeVar;
  if (rawStep > 5) {
    return baseH + (rawStep - 5) * 18 * ridgeVar;
  }
  return Math.max(0, baseH);
}

/** Sample live valley crosswind vector (m/s, + right / - left) and vertical turbulence at (z, y, time). */
export function sampleWind(world, z, y, time) {
  const pressBoost = world.decision === 'press' ? 1.38 : 1.0;
  const reach = world.reach;
  const altFactor = clamp(0.62 + (y / 140) * 0.55, 0.55, 1.35);
  const base = world.sortie.windSpeed * world.sortie.windDir * pressBoost * altFactor;
  const gustWave = fbm1D(time * FLIGHT_CFG.windGustFreq + z * 0.0014, world.seed + 409, 3);
  const terraceShear = noise1D(z * 0.003 + time * 0.6, world.seed + 811) * 0.6;
  const gust = (gustWave + terraceShear * 0.45) * world.sortie.gustSpread * pressBoost;
  const crosswind = base + gust;
  const verticalDraft = noise1D(z * 0.0024 + time * 0.52, world.seed + 997) * (1.2 + reach.gustSpread * 0.25) * pressBoost;
  return { crosswind, verticalDraft, gustMag: Math.abs(gust) };
}

/** Build the complete deterministic world for a sortie, aircraft profile, and seed. */
export function createWorld(sortie, profile, seed) {
  const worldSeed = mixSeed(sortie.seed, seed);
  const rng = createRng(worldSeed);
  const reach = FLOOD_REACHES[sortie.reachIndex];

  const curveAmp = 95 * sortie.valleyCurve;
  const curve = {
    a1: curveAmp * rng.range(0.75, 1.15),
    f1: rng.range(0.55, 0.92),
    p1: rng.range(0, Math.PI * 2),
    a2: curveAmp * 0.48 * rng.range(0.7, 1.1),
    f2: rng.range(1.25, 1.85),
    p2: rng.range(0, Math.PI * 2),
    a3: curveAmp * 0.22,
    f3: rng.range(2.2, 3.0),
    p3: rng.range(0, Math.PI * 2),
  };

  // Flood bore starts beyond the main strip and marches back toward the player, closing Main Strip first, then Divert Strip!
  const estCruise = Math.max(41, profile.cruiseSpeed * 0.94);
  const flightTimeToMain = sortie.distance / estCruise;
  // Give a fair, tense margin (~16-28s depending on chapter) so skillful flying beats the flood
  const baseMarginSec = Math.max(15, 29 - sortie.chapter * 3.4);
  const floodLeadMeters = Math.round(sortie.floodSpeed * (flightTimeToMain + baseMarginSec));
  const initialFloodZ = sortie.distance + floodLeadMeters;

  const world = {
    seed: worldSeed,
    sortie,
    reach,
    profile,
    curve,
    time: 0,
    floodZ: initialFloodZ,
    initialFloodZ,
    floodSpeedBase: sortie.floodSpeed,
    decision: 'none',       // 'none' | 'prompt' | 'divert' | 'press'
    decisionActive: false,
    divertStrip: null,
    mainStrip: null,
    activeStrip: null,
    gates: [],
    villages: [],
    pagodas: [],
    lanternStrings: [],
    barges: [],
    birds: [],
    mistBands: [],
    stars: [],
    particles: [],
    floodClosedMain: false,
    floodClosedDivert: false,
  };

  // Build Divert Strip (near strip on a raised river terrace spur) & Main Strip (destination valley strip)
  const divertSide = rng.chance(0.5) ? -1 : 1;
  const divertRiverX = sampleRiverX(world, sortie.divertZ);
  world.divertStrip = {
    id: 'divert',
    name: `${sortie.origin.split(' ')[0]} Emergency Strip`,
    z: sortie.divertZ,
    x: divertRiverX + divertSide * 56,
    y: 11,
    length: LANDING_CFG.stripLength - 30,
    halfWidth: LANDING_CFG.stripHalfWidth,
    side: divertSide,
    isDivert: true,
    closed: false,
  };

  const mainRiverX = sampleRiverX(world, sortie.distance);
  world.mainStrip = {
    id: 'main',
    name: sortie.destination,
    z: sortie.distance,
    x: mainRiverX,
    y: 9,
    length: LANDING_CFG.stripLength,
    halfWidth: LANDING_CFG.stripHalfWidth,
    side: 0,
    isDivert: false,
    closed: false,
  };
  world.activeStrip = world.mainStrip;

  // Generate Lantern Gates along the river route
  populateGates(world, rng);
  // Generate dense scenic elements: villages, pagodas, lantern strings, barges, birds, mist, stars
  populateScenery(world, rng);

  return world;
}

function populateGates(world, rng) {
  const { sortie } = world;
  const totalMain = sortie.gateCount;
  const startZ = 370;
  const endZ = sortie.distance - 440;
  const span = Math.max(800, endZ - startZ);
  const step = span / Math.max(1, totalMain - 1);

  for (let i = 0; i < totalMain; i += 1) {
    const z = Math.round(startZ + i * step + rng.range(-step * 0.12, step * 0.12));
    // Keep clear of the immediate divert strip deck
    const rx = sampleRiverX(world, z);
    const sway = Math.sin(i * 1.15 + rng.range(-0.3, 0.3)) * 28;
    const alt = clamp(34 + Math.sin(i * 0.92 + 0.5) * 16 + rng.range(-6, 9), 23, 66);
    const radius = Math.max(15.5, 20.5 - sortie.chapter * 1.1);

    // Gates after divertZ become bonus x1.6 amber-vermilion lantern rings when pressing!
    const isPostDivert = z > sortie.divertZ + 120;

    world.gates.push({
      index: i,
      z,
      x: rx + sway,
      y: alt,
      radius,
      isBonus: isPostDivert,
      active: true,
      status: 'upcoming', // 'upcoming' | 'clean' | 'good' | 'clip' | 'miss'
      lanternCount: isPostDivert ? 12 : 10,
      ribbonPhase: rng.range(0, Math.PI * 2),
      submerged: false,
    });
  }

  // Add extra dedicated high-value bonus gates between divertZ and mainStrip when Press is chosen
  const bonusStart = sortie.divertZ + 220;
  const bonusEnd = sortie.distance - 500;
  if (bonusEnd > bonusStart + 260) {
    const extraCount = Math.min(sortie.bonusGates, 3);
    for (let b = 0; b < extraCount; b += 1) {
      const t = (b + 0.5) / extraCount;
      const z = Math.round(bonusStart + t * (bonusEnd - bonusStart));
      // Offset slightly from any existing gate
      if (world.gates.some((g) => Math.abs(g.z - z) < 120)) continue;
      const rx = sampleRiverX(world, z);
      world.gates.push({
        index: world.gates.length,
        z,
        x: rx + (b % 2 === 0 ? 34 : -34),
        y: clamp(44 + b * 7, 30, 72),
        radius: Math.max(14.5, 18.5 - sortie.chapter * 0.9),
        isBonus: true,
        bonusOnly: true,
        active: false, // Activated when player chooses PRESS (2)
        status: 'upcoming',
        lanternCount: 12,
        ribbonPhase: rng.range(0, Math.PI * 2),
        submerged: false,
      });
    }
  }

  world.gates.sort((a, b) => a.z - b.z);
  world.gates.forEach((g, idx) => { g.index = idx; });
}

function populateScenery(world, rng) {
  const maxZ = world.sortie.distance + 1500;

  // 1. Starfield (85 warm/cool stars)
  for (let i = 0; i < 85; i += 1) {
    world.stars.push({
      u: rng.next(),
      v: rng.range(0.03, 0.44),
      size: rng.range(0.7, 2.0),
      phase: rng.range(0, Math.PI * 2),
      warm: rng.chance(0.35),
    });
  }

  // 2. Riverbank Villages (stilt houses & terraced clusters every ~105m on alternating banks)
  for (let z = 120; z < maxZ; z += rng.range(88, 135)) {
    const rx = sampleRiverX(world, z);
    const hw = sampleRiverHalfWidth(world, z);
    for (const side of [-1, 1]) {
      if (!rng.chance(0.76)) continue;
      const houseCount = rng.int(2, 5);
      const bankOffset = hw + rng.range(6, 56);
      const baseX = rx + side * bankOffset;
      const baseY = sampleTerrainHeight(world, z, baseX);
      const houses = [];
      for (let h = 0; h < houseCount; h += 1) {
        const hx = baseX + side * h * rng.range(9, 17) + rng.range(-5, 5);
        const hz = z + rng.range(-24, 24);
        const hy = sampleTerrainHeight(world, hz, hx);
        houses.push({
          x: hx,
          y: hy,
          z: hz,
          w: rng.range(11, 19),
          h: rng.range(6.5, 11.5),
          roofCurve: rng.range(2.2, 4.0),
          windows: rng.int(2, 4),
          litMask: rng.int(1, 15),
          hasPierLantern: h === 0 && rng.chance(0.75),
          roofTone: rng.chance(0.5) ? '#1b2c30' : '#2a2420',
        });
      }
      world.villages.push({ z, x: baseX, y: baseY, side, houses });
    }
  }

  // 3. Multi-tiered Hillside Pagodas (distinct silhouettes + collideable ridge hazards!)
  const pagodaStep = (world.sortie.distance - 400) / Math.max(3, world.sortie.pagodaCount);
  for (let i = 0; i < world.sortie.pagodaCount + 3; i += 1) {
    const z = Math.round(340 + i * pagodaStep + rng.range(-90, 90));
    const side = i % 2 === 0 ? 1 : -1;
    const rx = sampleRiverX(world, z);
    const hw = sampleRiverHalfWidth(world, z);
    const x = rx + side * (hw + rng.range(48, 118));
    const y = sampleTerrainHeight(world, z, x);
    world.pagodas.push({
      z,
      x,
      y,
      tiers: rng.int(3, 5),
      height: rng.range(24, 38),
      baseRadius: rng.range(8.5, 12.5),
      lit: true,
      hit: false,
    });
  }

  // 4. Overhead Lantern Strings draped across river bends & village wharves
  for (let z = 190; z < maxZ - 300; z += rng.range(160, 235)) {
    // Keep clear of gates
    if (world.gates.some((g) => Math.abs(g.z - z) < 55)) continue;
    const rx = sampleRiverX(world, z);
    const hw = sampleRiverHalfWidth(world, z);
    world.lanternStrings.push({
      z,
      xLeft: rx - hw - 10,
      xRight: rx + hw + 10,
      yEnds: rng.range(13, 21),
      sag: rng.range(4.5, 7.5),
      bulbs: rng.int(7, 11),
      phase: rng.range(0, Math.PI * 2),
    });
  }

  // 5. Floating River Barges / Sampans with warm bow lanterns
  for (let z = 240; z < maxZ - 200; z += rng.range(190, 310)) {
    const rx = sampleRiverX(world, z);
    world.barges.push({
      z,
      x: rx + rng.range(-24, 24),
      length: rng.range(16, 26),
      speed: rng.range(1.6, 3.8) * (rng.chance(0.5) ? 1 : -1),
      lanternPhase: rng.range(0, Math.PI * 2),
    });
  }

  // 6. Wheeling Night Bird Flocks (collideable mid-air hazards)
  const flockStep = (world.sortie.distance - 500) / Math.max(2, world.sortie.birdFlocks);
  for (let i = 0; i < world.sortie.birdFlocks; i += 1) {
    const z = Math.round(520 + i * flockStep + rng.range(-100, 100));
    const rx = sampleRiverX(world, z);
    const count = rng.int(5, 9);
    const offsets = [];
    for (let b = 0; b < count; b += 1) {
      offsets.push({
        dx: rng.range(-14, 14),
        dy: rng.range(-6, 6),
        dz: rng.range(-10, 10),
        phase: rng.range(0, Math.PI * 2),
      });
    }
    world.birds.push({
      z,
      baseX: rx + rng.range(-44, 44),
      x: rx,
      y: rng.range(26, 74),
      driftAmp: rng.range(18, 38),
      driftSpeed: rng.range(0.35, 0.72),
      phase: rng.range(0, Math.PI * 2),
      radius: 13,
      offsets,
      struck: false,
    });
  }

  // 7. Layered Valley Mist Bands drifting over terraces
  for (let z = 180; z < maxZ; z += rng.range(150, 220)) {
    const rx = sampleRiverX(world, z);
    world.mistBands.push({
      z,
      x: rx + rng.range(-120, 120),
      y: rng.range(9, 44),
      width: rng.range(140, 260),
      height: rng.range(12, 24),
      alpha: rng.range(0.08, 0.19) * (0.6 + world.reach.mistDensity * 0.7),
      drift: rng.range(2, 6),
    });
  }
}

/** Advance dynamic world systems (flood front, barges, birds, particles) by dt seconds. */
export function stepWorld(world, dt) {
  world.time += dt;

  // Advance flood front down-route toward Main Strip and then Divert Strip
  const pressFloodBoost = world.decision === 'press' ? 1.26 : 1.0;
  const floodSpeed = world.floodSpeedBase * pressFloodBoost;
  world.floodZ -= floodSpeed * dt;

  // Check if flood wall has reached Main Strip or Divert Strip
  if (!world.floodClosedMain && world.floodZ <= world.mainStrip.z + 25) {
    world.floodClosedMain = true;
    world.mainStrip.closed = true;
  }
  if (!world.floodClosedDivert && world.floodZ <= world.divertStrip.z + 25) {
    world.floodClosedDivert = true;
    world.divertStrip.closed = true;
  }

  // Mark gates whose lower poles are being swallowed by the flood bore
  for (const g of world.gates) {
    g.submerged = g.z >= world.floodZ - 40;
  }

  // Drift barges and wheeling bird flocks
  for (const barge of world.barges) {
    barge.z += barge.speed * dt;
  }
  for (const flock of world.birds) {
    flock.x = flock.baseX + Math.sin(world.time * flock.driftSpeed + flock.phase) * flock.driftAmp;
  }

  // Update active particles (lantern embers, smoke, rain/spray, feathers)
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      world.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy += (p.gravity ?? 0) * dt;
  }
}

/** Emit a burst of 3D world-space particles. */
export function emitParticles(world, opts) {
  const { x, y, z, count, color, speed = 12, size = 3, life = 0.9, gravity = -3 } = opts;
  for (let i = 0; i < count; i += 1) {
    if (world.particles.length > 260) world.particles.shift();
    const ang = (i / Math.max(1, count)) * Math.PI * 2 + (world.time * 7.1 + i);
    const elev = ((i % 5) - 2) * 0.25;
    world.particles.push({
      x: x + Math.cos(ang) * 1.4,
      y: y + Math.sin(ang) * 1.4,
      z,
      vx: Math.cos(ang) * speed * (0.5 + (i % 3) * 0.28),
      vy: Math.sin(ang) * speed * 0.6 + elev * speed,
      vz: ((i % 4) - 1.5) * speed * 0.35,
      color,
      size,
      life,
      maxLife: life,
      gravity,
    });
  }
}

/** Compute remaining seconds until the advancing flood wall closes the currently active target strip. */
export function getFloodMarginSeconds(world) {
  const strip = world.activeStrip;
  const pressBoost = world.decision === 'press' ? 1.26 : 1.0;
  const speed = Math.max(1, world.floodSpeedBase * pressBoost);
  return (world.floodZ - (strip.z + 25)) / speed;
}
