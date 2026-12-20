// Deterministic generated catalogs: 7 flood reaches, 6 aircraft, 36 refits, 28 sorties (4 chapters), 48 feats.
import { createRng, hashString, clamp } from './rng.js';
import { REFIT_SLOTS } from './config.js';

/** 7 Flood Reaches / Seasons setting gust spread, flood speed, water colour, and night mist palette. */
export const FLOOD_REACHES = Object.freeze([
  {
    id: 'plum_rain',
    name: 'Plum Rain Reach',
    season: 'Early Monsoon',
    floodSpeedMult: 0.92,
    gustSpread: 2.2,
    windBase: 3.4,
    waterDeep: '#09242a',
    waterMid: '#133d43',
    waterSheen: '#30696d',
    floodFoam: '#a8d5cb',
    mistColor: 'rgba(138, 186, 178, 0.16)',
    mistDensity: 0.42,
    skyTop: '#061318',
    skyMid: '#0d252c',
    skyHorizon: '#183d42',
    moonTint: '#f5e7c2',
    rainIntensity: 0.28,
    summary: 'Warm spring drizzle over stepped paddies; gentle valley drift.',
  },
  {
    id: 'jade_melt',
    name: 'Jade Melt Reach',
    season: 'High Thaw',
    floodSpeedMult: 1.00,
    gustSpread: 2.9,
    windBase: 4.5,
    waterDeep: '#082728',
    waterMid: '#134644',
    waterSheen: '#377a74',
    floodFoam: '#b6e2d6',
    mistColor: 'rgba(148, 204, 192, 0.18)',
    mistDensity: 0.50,
    skyTop: '#07161a',
    skyMid: '#0f2b30',
    skyHorizon: '#1c4648',
    moonTint: '#f7ecc9',
    rainIntensity: 0.18,
    summary: 'Cold glacial runoff swells the jade river; crisp ridge crosswinds.',
  },
  {
    id: 'lantern_tide',
    name: 'Lantern Tide Reach',
    season: 'Equinox Surge',
    floodSpeedMult: 1.08,
    gustSpread: 3.4,
    windBase: 5.2,
    waterDeep: '#0a2129',
    waterMid: '#173a46',
    waterSheen: '#3c6f7a',
    floodFoam: '#c4dfd6',
    mistColor: 'rgba(190, 188, 162, 0.16)',
    mistDensity: 0.48,
    skyTop: '#08141c',
    skyMid: '#122834',
    skyHorizon: '#23444b',
    moonTint: '#f8dfae',
    rainIntensity: 0.22,
    summary: 'Tidal bore climbs against festival lantern lines; golden reflection haze.',
  },
  {
    id: 'silt_bore',
    name: 'Silt Bore Reach',
    season: 'Ochre Spate',
    floodSpeedMult: 1.15,
    gustSpread: 4.1,
    windBase: 6.1,
    waterDeep: '#102323',
    waterMid: '#1f3e3b',
    waterSheen: '#4d6f62',
    floodFoam: '#cbd7be',
    mistColor: 'rgba(182, 180, 152, 0.20)',
    mistDensity: 0.58,
    skyTop: '#091518',
    skyMid: '#14292b',
    skyHorizon: '#27433f',
    moonTint: '#f2d39c',
    rainIntensity: 0.36,
    summary: 'Heavy ochre silt bore surges fast; terrace eddies buffet low approaches.',
  },
  {
    id: 'monsoon_crest',
    name: 'Monsoon Crest Reach',
    season: 'Summer Squall',
    floodSpeedMult: 1.24,
    gustSpread: 5.0,
    windBase: 7.4,
    waterDeep: '#071d24',
    waterMid: '#103540',
    waterSheen: '#2c6470',
    floodFoam: '#9fd0cb',
    mistColor: 'rgba(122, 172, 176, 0.22)',
    mistDensity: 0.68,
    skyTop: '#051016',
    skyMid: '#0b212a',
    skyHorizon: '#163841',
    moonTint: '#e6dec4',
    rainIntensity: 0.62,
    summary: 'Driving monsoon sheets and violent ridge gusts; strips flood rapidly.',
  },
  {
    id: 'autumn_spate',
    name: 'Autumn Spate Reach',
    season: 'Harvest Flood',
    floodSpeedMult: 1.31,
    gustSpread: 5.5,
    windBase: 8.1,
    waterDeep: '#0b2025',
    waterMid: '#193940',
    waterSheen: '#456f70',
    floodFoam: '#d0d7c2',
    mistColor: 'rgba(196, 178, 146, 0.21)',
    mistDensity: 0.62,
    skyTop: '#081318',
    skyMid: '#15272d',
    skyHorizon: '#294042',
    moonTint: '#f7d598',
    rainIntensity: 0.44,
    summary: 'Amber mist clings to pagoda eaves while cold canyon katabatics cross the river.',
  },
  {
    id: 'winter_sluice',
    name: 'Winter Sluice Reach',
    season: 'Dam Release',
    floodSpeedMult: 1.40,
    gustSpread: 6.2,
    windBase: 9.0,
    waterDeep: '#061a21',
    waterMid: '#0f303c',
    waterSheen: '#366877',
    floodFoam: '#c5e4e5',
    mistColor: 'rgba(154, 198, 208, 0.24)',
    mistDensity: 0.72,
    skyTop: '#040f15',
    skyMid: '#0b202b',
    skyHorizon: '#183c48',
    moonTint: '#eef2e4',
    rainIntensity: 0.54,
    summary: 'High-sluice emergency release; freezing spray and fierce gorge crosswinds.',
  },
]);

/** 6 Aircraft with distinct flight models, silhouettes, and mail capacities. */
export const AIRCRAFT = Object.freeze([
  {
    id: 'swallow',
    name: 'Swallow Post-IV',
    role: 'Balanced Night Mailplane',
    cost: 0,
    unlockedDefault: true,
    cruiseSpeed: 46,
    maxSpeed: 64,
    stallSpeed: 21,
    climbRate: 14.5,
    turnRate: 1.48,
    tank: 110,
    burnRate: 1.05,
    hull: 100,
    lampRadius: 1.0,
    brakePower: 1.0,
    gearTolerance: 1.0,
    mailBonus: 1.0,
    style: 'monoplane',
    wingspan: 1.0,
    fuselageColor: '#d9caa8',
    wingColor: '#b9693d',
    trimColor: '#c99345',
    blurb: 'Dependable cedar-and-linen mailplane with honest stall manners and steady lantern trim.',
  },
  {
    id: 'reed_biplane',
    name: 'Reed Wren Biplane',
    role: 'Agile Gorge Threader',
    cost: 0,
    unlockedDefault: true,
    cruiseSpeed: 42,
    maxSpeed: 57,
    stallSpeed: 17.5,
    climbRate: 16.8,
    turnRate: 1.82,
    tank: 98,
    burnRate: 0.96,
    hull: 92,
    lampRadius: 1.05,
    brakePower: 1.15,
    gearTolerance: 1.18,
    mailBonus: 0.96,
    style: 'biplane',
    wingspan: 0.94,
    fuselageColor: '#c95c3c',
    wingColor: '#e5d5b3',
    trimColor: '#d7a552',
    blurb: 'Twin-wing short-strip specialist; slows to a whisper on final and carves tight bends.',
  },
  {
    id: 'cormorant',
    name: 'Cormorant Float-Scout',
    role: 'River Amphibian',
    cost: 650,
    unlockedDefault: false,
    cruiseSpeed: 45,
    maxSpeed: 61,
    stallSpeed: 19.5,
    climbRate: 13.8,
    turnRate: 1.42,
    tank: 132,
    burnRate: 1.08,
    hull: 122,
    lampRadius: 1.18,
    brakePower: 0.95,
    gearTolerance: 1.32,
    mailBonus: 1.10,
    style: 'floatplane',
    wingspan: 1.08,
    fuselageColor: '#3f6d6c',
    wingColor: '#e0d2b2',
    trimColor: '#d29747',
    blurb: 'Twin copper-shod pontoons forgive rough flood strips and carry extra valley post.',
  },
  {
    id: 'terrace_courier',
    name: 'Terrace Courier VII',
    role: 'Express Dispatch Monoplane',
    cost: 1200,
    unlockedDefault: false,
    cruiseSpeed: 53,
    maxSpeed: 73,
    stallSpeed: 24.5,
    climbRate: 15.8,
    turnRate: 1.56,
    tank: 126,
    burnRate: 1.24,
    hull: 108,
    lampRadius: 1.12,
    brakePower: 1.08,
    gearTolerance: 0.96,
    mailBonus: 1.18,
    style: 'sleek',
    wingspan: 1.02,
    fuselageColor: '#dfd3b8',
    wingColor: '#2c5b5d',
    trimColor: '#d99a44',
    blurb: 'Streamlined cowl outruns rising bores across long gorges; demands disciplined landing speed.',
  },
  {
    id: 'brass_heron',
    name: 'Brass Heron Twin',
    role: 'Heavy Flood-Weather Hauler',
    cost: 1950,
    unlockedDefault: false,
    cruiseSpeed: 50,
    maxSpeed: 69,
    stallSpeed: 22.8,
    climbRate: 17.5,
    turnRate: 1.34,
    tank: 158,
    burnRate: 1.32,
    hull: 146,
    lampRadius: 1.30,
    brakePower: 1.12,
    gearTolerance: 1.24,
    mailBonus: 1.28,
    style: 'twin',
    wingspan: 1.16,
    fuselageColor: '#b77f42',
    wingColor: '#30494c',
    trimColor: '#f1d497',
    blurb: 'Twin-engine copper cowls laugh off crosswind gusts and haul double mail sacks through storms.',
  },
  {
    id: 'monsoon_clipper',
    name: 'Monsoon Clipper IX',
    role: 'Gull-Wing Night Racer',
    cost: 2800,
    unlockedDefault: false,
    cruiseSpeed: 58,
    maxSpeed: 80,
    stallSpeed: 25.0,
    climbRate: 19.2,
    turnRate: 1.72,
    tank: 148,
    burnRate: 1.36,
    hull: 128,
    lampRadius: 1.36,
    brakePower: 1.25,
    gearTolerance: 1.12,
    mailBonus: 1.38,
    style: 'gull',
    wingspan: 1.10,
    fuselageColor: '#223f44',
    wingColor: '#c98842',
    trimColor: '#f5e2b5',
    blurb: 'Inverted gull wings and twin brass spotlights built for Chapter IV sluice-release runs.',
  },
]);

/** 36 Refits (6 slots x 6 distinct parts) modifying real flight physics & lamp systems. */
function buildRefits() {
  const defs = {
    engine: [
      ['Brass Carburetor', 0, { climb: 0.0, burn: -0.03, speed: 0.0 }, 'Stock valley jetting (-3% burn)'],
      ['Teak Prop Pitch', 260, { climb: 1.4, speed: 1.8, burn: 0.02 }, '+1.4 climb, +1.8 spd'],
      ['Copper Supercharger', 520, { climb: 2.6, speed: 4.0, burn: 0.08 }, '+2.6 climb, +4.0 spd'],
      ['Lean Mist Mixture', 440, { burn: -0.14, speed: -0.8, climb: 0.6 }, '-14% fuel burn'],
      ['Twin Magneto Loom', 780, { climb: 2.2, speed: 3.2, hull: 8, burn: -0.04 }, '+3.2 spd, -4% burn, +8 hull'],
      ['Sluice Radial Mk.V', 1180, { climb: 3.8, speed: 6.0, burn: 0.05 }, '+3.8 climb, +6.0 spd'],
    ],
    wings: [
      ['Linen Rib Dope', 0, { turn: 0.0, stall: 0.0 }, 'Standard lacquered linen'],
      ['Slotted Leading Edge', 280, { stall: -2.2, climb: 0.9 }, '-2.2 stall spd, +0.9 climb'],
      ['Cedar Aileron Spars', 460, { turn: 0.22, speed: 0.8 }, '+0.22 turn authority'],
      ['Split Terrace Flaps', 640, { stall: -3.2, brake: 0.16 }, '-3.2 stall, +16% brake'],
      ['Swept Silk Tips', 880, { speed: 2.8, turn: 0.18, burn: -0.05 }, '+2.8 spd, +0.18 turn, -5% burn'],
      ['Cantilever Gull Kit', 1240, { stall: -2.8, turn: 0.28, climb: 1.8 }, '+0.28 turn, -2.8 stall, +1.8 climb'],
    ],
    tanks: [
      ['Soldered Tin Cell', 0, { tank: 0 }, 'Factory valley reserve'],
      ['Baffled Copper Tank', 240, { tank: 20, burn: -0.03 }, '+20L tank, -3% burn'],
      ['Underwing Ferry Drums', 490, { tank: 42, speed: -1.2 }, '+42L tank, slight drag'],
      ['Gravity Feed Manifold', 620, { tank: 26, burn: -0.11 }, '+26L tank, -11% burn'],
      ['Self-Sealing Bladder', 860, { tank: 34, hull: 12 }, '+34L tank, +12 hull'],
      ['Long-Reach Aux Reserve', 1160, { tank: 60, burn: -0.06 }, '+60L tank, -6% burn'],
    ],
    airframe: [
      ['Ash Longerons', 0, { hull: 0 }, 'Standard timber fuselage'],
      ['Riveted Brass Cowling', 280, { hull: 18, speed: 0.6 }, '+18 hull, +0.6 spd'],
      ['Waxed Hemp Skin', 450, { hull: 10, burn: -0.07, speed: 1.8 }, '+10 hull, +1.8 spd, -7% burn'],
      ['Double Bulkhead Frame', 680, { hull: 34, climb: -0.4 }, '+34 hull protection'],
      ['Damped Tail Fin', 900, { hull: 20, turn: 0.16, stall: -1.0 }, '+20 hull, +0.16 turn, -1 stall'],
      ['Monocoque Copper Shell', 1320, { hull: 46, speed: 2.2 }, '+46 hull, +2.2 spd'],
    ],
    lamp: [
      ['Oil Wick Nose Lamp', 0, { lamp: 0.0 }, 'Standard warm beam'],
      ['Parabolic Brass Mirror', 220, { lamp: 0.22 }, '+22% lamp cone reach'],
      ['Amber Fog Filter', 420, { lamp: 0.34, stall: -0.6 }, '+34% mist penetration'],
      ['Twin Wingtip Beacons', 620, { lamp: 0.45, turn: 0.06 }, '+45% beam width & reach'],
      ['Quartz Lantern Lens', 880, { lamp: 0.60, speed: 0.8 }, '+60% luminous beam'],
      ['Dual Arc Searchlight', 1200, { lamp: 0.82, hull: 8 }, '+82% valley illumination'],
    ],
    gear: [
      ['Bungee Wire Struts', 0, { gearTol: 0.0, brake: 0.0 }, 'Standard bush gear'],
      ['Oleo Brass Shock', 260, { gearTol: 0.22, brake: 0.08 }, '+22% landing soak, +8% brake'],
      ['Wide Mud Tires', 480, { gearTol: 0.34, brake: 0.18, speed: -0.6 }, '+34% soak, +18% brake'],
      ['Spatted Fairings', 660, { speed: 2.4, burn: -0.05, gearTol: 0.12 }, '+2.4 spd, -5% burn'],
      ['Tailhook Skid Brake', 890, { brake: 0.34, gearTol: 0.28 }, '+34% air/strip braking'],
      ['Retractable Hydro-Skid', 1260, { speed: 3.4, gearTol: 0.42, brake: 0.24 }, '+3.4 spd, +42% soak, +24% brake'],
    ],
  };

  const list = [];
  for (const slot of REFIT_SLOTS) {
    const entries = defs[slot.id];
    entries.forEach((entry, idx) => {
      const [name, cost, mods, spec] = entry;
      list.push(Object.freeze({
        id: `${slot.id}_${idx}`,
        slot: slot.id,
        tier: idx,
        name,
        cost,
        unlockedDefault: idx === 0,
        mods: Object.freeze(mods),
        spec,
      }));
    });
  }
  return Object.freeze(list);
}

export const REFITS = buildRefits();

/** 4 Chapters covering 28 seeded sorties (7 per chapter). */
export const CHAPTERS = Object.freeze([
  { id: 0, roman: 'I', name: 'Lower Terraces', subtitle: 'Calm dusk paddies & rising plum rains', baseDist: 2800, baseGates: 8, baseWind: 3.6, baseFlood: 17.5, baseReward: 340 },
  { id: 1, roman: 'II', name: 'Mist Gorges', subtitle: 'Winding lantern canyons & tidal bores', baseDist: 3600, baseGates: 11, baseWind: 5.2, baseFlood: 22.0, baseReward: 520 },
  { id: 2, roman: 'III', name: 'Pagoda Rapids', subtitle: 'Crosswind cliffs & ochre spate surges', baseDist: 4500, baseGates: 14, baseWind: 6.9, baseFlood: 26.8, baseReward: 740 },
  { id: 3, roman: 'IV', name: 'High Sluice', subtitle: 'Dam-release floods & monsoon night dashes', baseDist: 5400, baseGates: 17, baseWind: 8.6, baseFlood: 31.8, baseReward: 1020 },
]);

const ORIGIN_PLACES = [
  'Willow Weir', 'Silt Bend', 'Reed Ferry', 'Ochre Step', 'Cedar Lock', 'Jade Shallows', 'Lantern Wharf',
  'Misty Ford', 'Lotus Terrace', 'Bell Point', 'Paddy Basin', 'Crane Landing', 'Copper Bridge', 'Plum Shoal',
  'Gorge Pier', 'Barge Eddy', 'Slate Bluff', 'Bamboo Reach', 'River Mill', 'Stone Causeway', 'Eave Village',
  'Pagoda Spur', 'Sluice Gate', 'Cloud Step', 'Iron Dam', 'Heron Quay', 'Cypress Bend', 'High Spillway',
];

const DEST_PLACES = [
  'Mulberry Strip', 'South Mill Field', 'Kite Meadow', 'East Lantern Pier', 'Twin Arch Strip', 'Tea Ridge Field', 'Red Tile Quay',
  'Echo Gorge Strip', 'Belfry Terrace', 'Fog Bend Field', 'Cinnabar Wharf', 'Nine-Step Strip', 'Old Kiln Field', 'Moon Pool Quay',
  'Bell Tower Strip', 'Three-Pagoda Field', 'Silt Crest Strip', 'Red Bridge Quay', 'Cliffside Post', 'Gorge Crown Field', 'Windlass Strip',
  'High Sluice Strip', 'Reservoir Post', 'Monsoon Beacon', 'Upper Weir Field', 'Copper Dam Strip', 'Summit Lantern Quay', 'Grand Atlas Post',
];

const TOWER_CALLSIGNS = [
  'WILLOW TOWER', 'MULBERRY POST', 'BELL PIER', 'GORGE DISPATCH', 'PAGODA CONTROL', 'SLUICE WATCH', 'ATLAS CENTRAL',
];

/** Deterministically generate all 28 sorties across 4 chapters. */
function buildSorties() {
  const rng = createRng(hashString('lantern-atlas-sorties-2026'));
  const sorties = [];
  for (let i = 0; i < 28; i += 1) {
    const chIdx = Math.floor(i / 7);
    const localIdx = i % 7;
    const ch = CHAPTERS[chIdx];
    const reachIdx = (chIdx * 2 + localIdx) % FLOOD_REACHES.length;
    const reach = FLOOD_REACHES[reachIdx];
    const progress = localIdx / 6;

    const distance = Math.round((ch.baseDist + progress * 820 + rng.range(-120, 160)) / 50) * 50;
    const gateCount = ch.baseGates + Math.floor(progress * 3.2);
    const bonusGates = 3 + chIdx;
    const windSpeed = Number((ch.baseWind + progress * 2.2 + reach.windBase * 0.25 + rng.range(-0.4, 0.7)).toFixed(1));
    const gustSpread = Number((reach.gustSpread + chIdx * 0.7 + progress * 0.9).toFixed(1));
    const floodSpeed = Number(((ch.baseFlood + progress * 4.5) * reach.floodSpeedMult).toFixed(1));
    // Flood starts behind/along valley so ETA is tense but fair (approx 72-125s depending on sortie length)
    const targetFlightSec = distance / (43 + chIdx * 2.4);
    const floodLead = Math.round(distance * 0.34 + floodSpeed * (targetFlightSec * 0.72 + (22 - chIdx * 2.6)));
    const divertZ = Math.round(distance * rng.range(0.54, 0.60));
    const decisionZ = Math.round(divertZ - 640);
    const mailSacks = 4 + chIdx * 2 + Math.floor(localIdx / 2);
    const reward = Math.round((ch.baseReward + localIdx * (55 + chIdx * 25)) / 10) * 10;
    const valleyCurve = Number((0.65 + chIdx * 0.16 + rng.range(0, 0.24)).toFixed(2));
    const birdFlocks = 3 + chIdx * 2 + Math.floor(localIdx / 2);
    const pagodaCount = 4 + chIdx * 2 + Math.floor(localIdx / 3);

    sorties.push(Object.freeze({
      index: i,
      code: `${ch.roman}-${localIdx + 1}`,
      chapter: chIdx,
      chapterName: ch.name,
      origin: ORIGIN_PLACES[i],
      destination: DEST_PLACES[i],
      name: `${ORIGIN_PLACES[i]} to ${DEST_PLACES[i]}`,
      tower: TOWER_CALLSIGNS[(i + chIdx) % TOWER_CALLSIGNS.length],
      reachIndex: reachIdx,
      reachId: reach.id,
      reachName: reach.name,
      distance,
      gateCount,
      bonusGates,
      windSpeed,
      windDir: rng.chance(0.5) ? 1 : -1,
      gustSpread,
      floodSpeed,
      floodStartZ: -Math.max(550, Math.round(floodLead - distance * 0.42)),
      divertZ,
      decisionZ,
      mailSacks,
      reward,
      valleyCurve,
      birdFlocks,
      pagodaCount,
      seed: hashString(`sortie-${i}-${ORIGIN_PLACES[i]}`),
      difficulty: Math.min(5, 1 + chIdx + (localIdx >= 4 ? 1 : 0)),
    }));
  }
  return Object.freeze(sorties);
}

export const SORTIES = buildSorties();

/** 48 Feats checked against flight record and cumulative career stats. */
export const FEATS = Object.freeze([
  // Gate & Streak mastery (12)
  { id: 'first_post', cat: 'Gates', title: 'First Post', desc: 'Complete your first night post delivery.', check: (r, c) => c.completedCount >= 1 },
  { id: 'clean_3', cat: 'Gates', title: 'Lantern Thread x3', desc: 'Hit 3 clean lantern gate centers in a row.', check: (r) => r.bestStreak >= 3 },
  { id: 'clean_6', cat: 'Gates', title: 'Silk Corridor x6', desc: 'Hit 6 clean lantern gate centers in a row.', check: (r) => r.bestStreak >= 6 },
  { id: 'clean_10', cat: 'Gates', title: 'Paper Needle x10', desc: 'Hit 10 clean lantern gate centers in a row.', check: (r) => r.bestStreak >= 10 },
  { id: 'clean_14', cat: 'Gates', title: 'Unbroken Line x14', desc: 'Hit 14 clean lantern gate centers in a row.', check: (r) => r.bestStreak >= 14 },
  { id: 'all_gates', cat: 'Gates', title: 'Not One Missed', desc: 'Finish a sortie without missing a single gate.', check: (r) => r.won && r.gatesMissed === 0 && r.gatesClipped === 0 },
  { id: 'all_clean', cat: 'Gates', title: 'Golden Centerline', desc: 'Thread every gate cleanly on a completed sortie.', check: (r) => r.won && r.gatesClean === r.gatesTotal && r.gatesTotal >= 8 },
  { id: 'bonus_sweep', cat: 'Gates', title: 'Bonus Sweep', desc: 'Pass every bonus gate after pressing through.', check: (r) => r.won && r.pressed && r.bonusPassed >= r.bonusTotal && r.bonusTotal > 0 },
  { id: 'gates_50', cat: 'Gates', title: 'Valley Regular', desc: 'Thread 50 lantern gates across your career.', check: (r, c) => c.totalGates >= 50 },
  { id: 'gates_150', cat: 'Gates', title: 'Master Courier', desc: 'Thread 150 lantern gates across your career.', check: (r, c) => c.totalGates >= 150 },
  { id: 'gates_300', cat: 'Gates', title: 'Lantern Keeper', desc: 'Thread 300 lantern gates across your career.', check: (r, c) => c.totalGates >= 300 },
  { id: 'clipped_recover', cat: 'Gates', title: 'Torn Linen', desc: 'Clip a gate ring and still deliver the post safely.', check: (r) => r.won && r.gatesClipped >= 1 },

  // Landing & Airframe craft (12)
  { id: 'butter_1', cat: 'Landing', title: 'Silk Butter', desc: 'Earn a Silk Butter smooth touchdown.', check: (r) => r.won && r.landingGrade === 'SILK BUTTER' },
  { id: 'butter_5', cat: 'Landing', title: 'Velvet Wheels', desc: 'Score 5 Silk Butter landings across your career.', check: (r, c) => c.butterLandings >= 5 },
  { id: 'zero_damage', cat: 'Landing', title: 'Unscratched Cedar', desc: 'Deliver a sortie with 100% health on all 6 parts.', check: (r) => r.won && r.minPartHealth >= 100 },
  { id: 'centerline_ace', cat: 'Landing', title: 'Dead Center', desc: 'Touch down within 3m of runway centerline.', check: (r) => r.won && r.touchdownOffset <= 3.0 },
  { id: 'full_flaps', cat: 'Landing', title: 'Barn Door Drag', desc: 'Land smoothly with Flaps Stage 3 deployed.', check: (r) => r.won && r.touchdownFlaps === 3 },
  { id: 'clean_wing_land', cat: 'Landing', title: 'Clean Wing Arrival', desc: 'Complete a safe landing with Flaps Stage 0.', check: (r) => r.won && r.touchdownFlaps === 0 },
  { id: 'limp_home', cat: 'Landing', title: 'Wing and a Prayer', desc: 'Land safely with at least one part under 55% health.', check: (r) => r.won && r.minPartHealth < 55 },
  { id: 'engine_limp', cat: 'Landing', title: 'Sputtering Cowl', desc: 'Finish a sortie despite engine damage under 70%.', check: (r) => r.won && r.parts.engine < 70 },
  { id: 'bingo_save', cat: 'Landing', title: 'Vapor Fumes', desc: 'Touch down safely after entering Bingo Fuel.', check: (r) => r.won && r.reachedBingo },
  { id: 'fumes_finish', cat: 'Landing', title: 'Last Drop', desc: 'Land with less than 10% fuel remaining.', check: (r) => r.won && r.fuelRatio < 0.10 },
  { id: 'frugal_burn', cat: 'Landing', title: 'Thrifty Trim', desc: 'Finish a sortie with over 55% fuel left in tank.', check: (r) => r.won && r.fuelRatio >= 0.55 },
  { id: 'brake_master', cat: 'Landing', title: 'Short Rollout', desc: 'Use air brake on final and score Silk Butter.', check: (r) => r.won && r.usedBrakeOnFinal && r.landingGrade === 'SILK BUTTER' },

  // Flood, Wind & Decisions (12)
  { id: 'divert_safe', cat: 'Flood', title: 'Prudent Captain', desc: 'Divert to the near strip and save the mail.', check: (r) => r.won && r.diverted },
  { id: 'press_win', cat: 'Flood', title: 'Press the Bore', desc: 'Choose Press x1.6 and beat the flood to the main strip.', check: (r) => r.won && r.pressed },
  { id: 'press_5', cat: 'Flood', title: 'Storm Gambler', desc: 'Win 5 Press-Through sorties across your career.', check: (r, c) => c.pressWins >= 5 },
  { id: 'photo_finish', cat: 'Flood', title: 'Water on the Apron', desc: 'Touch down with under 12s before the flood closes the strip.', check: (r) => r.won && r.floodMarginSec <= 12 },
  { id: 'outpace_flood', cat: 'Flood', title: 'Ahead of the Crest', desc: 'Beat the flood to the strip with over 35s to spare.', check: (r) => r.won && r.floodMarginSec >= 35 },
  { id: 'crosswind_12', cat: 'Flood', title: 'Crab Angle', desc: 'Land safely in crosswinds of 12 knots or stronger.', check: (r) => r.won && r.maxCrosswindKt >= 12 },
  { id: 'crosswind_18', cat: 'Flood', title: 'Gorge Gale', desc: 'Land safely in crosswinds of 18 knots or stronger.', check: (r) => r.won && r.maxCrosswindKt >= 18 },
  { id: 'lamps_dark', cat: 'Flood', title: 'Moonlight Eyes', desc: 'Complete a sortie with nose lamps switched off.', check: (r) => r.won && !r.lampsUsedAllFlight },
  { id: 'low_skimmer', cat: 'Flood', title: 'River Skimmer', desc: 'Spend 12+ seconds below 22m above the water and win.', check: (r) => r.won && r.lowAltSec >= 12 },
  { id: 'high_crest', cat: 'Flood', title: 'Ridge Climber', desc: 'Climb past 145m altitude during a valley sortie.', check: (r) => r.maxAlt >= 145 },
  { id: 'stall_recover', cat: 'Flood', title: 'Nose Down Save', desc: 'Recover from a stall warning and complete the flight.', check: (r) => r.won && r.stallCount >= 1 },
  { id: 'bird_survivor', cat: 'Flood', title: 'Feathers in the Prop', desc: 'Survive a bird flock strike and land safely.', check: (r) => r.won && r.birdStrikes >= 1 },

  // Campaign, Fleet & Reaches (12)
  { id: 'ch1_clear', cat: 'Atlas', title: 'Lower Terraces', desc: 'Complete all 7 sorties in Chapter I.', check: (r, c) => chapterCleared(c, 0) },
  { id: 'ch2_clear', cat: 'Atlas', title: 'Mist Gorges', desc: 'Complete all 7 sorties in Chapter II.', check: (r, c) => chapterCleared(c, 1) },
  { id: 'ch3_clear', cat: 'Atlas', title: 'Pagoda Rapids', desc: 'Complete all 7 sorties in Chapter III.', check: (r, c) => chapterCleared(c, 2) },
  { id: 'ch4_clear', cat: 'Atlas', title: 'High Sluice', desc: 'Complete all 7 sorties in Chapter IV.', check: (r, c) => chapterCleared(c, 3) },
  { id: 'all_reaches', cat: 'Atlas', title: 'Seven Seasons', desc: 'Win a sortie in all 7 Flood Reaches.', check: (r, c) => c.reachesWon.length >= 7 },
  { id: 'score_3k', cat: 'Atlas', title: 'Brass Seal 3,000', desc: 'Score 3,000+ points in a single sortie.', check: (r) => r.won && r.score >= 3000 },
  { id: 'score_6k', cat: 'Atlas', title: 'Imperial Post 6,000', desc: 'Score 6,000+ points in a single sortie.', check: (r) => r.won && r.score >= 6000 },
  { id: 'score_10k', cat: 'Atlas', title: 'Lantern Legend 10k', desc: 'Score 10,000+ points in a single sortie.', check: (r) => r.won && r.score >= 10000 },
  { id: 'fleet_3', cat: 'Atlas', title: 'Growing Hangar', desc: 'Own 3 or more distinct mail aircraft.', check: (r, c) => c.ownedAircraft.length >= 3 },
  { id: 'fleet_6', cat: 'Atlas', title: 'Full Squadron', desc: 'Own all 6 aircraft in the Lantern Atlas fleet.', check: (r, c) => c.ownedAircraft.length >= 6 },
  { id: 'refit_full', cat: 'Atlas', title: 'Custom Rigged', desc: 'Fly a sortie with upgraded refits in all 6 slots.', check: (r) => r.upgradedSlots >= 6 },
  { id: 'refit_12', cat: 'Atlas', title: 'Master Rigger', desc: 'Acquire 12 or more refit parts in the Hangar.', check: (r, c) => c.ownedRefits.length >= 18 },
]);

function chapterCleared(career, chIdx) {
  for (let i = chIdx * 7; i < chIdx * 7 + 7; i += 1) {
    if (!career.completedSorties[i]) return false;
  }
  return true;
}

export function getAircraft(id) {
  return AIRCRAFT.find((a) => a.id === id) ?? AIRCRAFT[0];
}

export function getRefit(id) {
  return REFITS.find((r) => r.id === id) ?? REFITS[0];
}

export function getRefitsBySlot(slotId) {
  return REFITS.filter((r) => r.slot === slotId);
}

/** Combine an aircraft base flight model with its 6 equipped refit slots. */
export function computeAircraftProfile(aircraftId, equippedRefits) {
  const base = getAircraft(aircraftId);
  let speedAdd = 0;
  let climbAdd = 0;
  let turnAdd = 0;
  let stallAdd = 0;
  let tankAdd = 0;
  let burnAdd = 0;
  let hullAdd = 0;
  let lampAdd = 0;
  let brakeAdd = 0;
  let gearTolAdd = 0;
  let upgradedSlots = 0;

  for (const slot of REFIT_SLOTS) {
    const rid = equippedRefits?.[slot.id] ?? `${slot.id}_0`;
    const refit = getRefit(rid);
    if (refit.tier > 0) upgradedSlots += 1;
    const m = refit.mods;
    if (m.speed) speedAdd += m.speed;
    if (m.climb) climbAdd += m.climb;
    if (m.turn) turnAdd += m.turn;
    if (m.stall) stallAdd += m.stall;
    if (m.tank) tankAdd += m.tank;
    if (m.burn) burnAdd += m.burn;
    if (m.hull) hullAdd += m.hull;
    if (m.lamp) lampAdd += m.lamp;
    if (m.brake) brakeAdd += m.brake;
    if (m.gearTol) gearTolAdd += m.gearTol;
  }

  return {
    ...base,
    cruiseSpeed: clamp(base.cruiseSpeed + speedAdd * 0.72, 34, 72),
    maxSpeed: clamp(base.maxSpeed + speedAdd, 48, 92),
    stallSpeed: clamp(base.stallSpeed + stallAdd, 13.5, 30),
    climbRate: clamp(base.climbRate + climbAdd, 10, 26),
    turnRate: clamp(base.turnRate + turnAdd, 1.0, 2.5),
    tank: clamp(base.tank + tankAdd, 70, 240),
    burnRate: clamp(base.burnRate * (1 + burnAdd), 0.55, 2.0),
    hull: clamp(base.hull + hullAdd, 70, 210),
    lampRadius: clamp(base.lampRadius + lampAdd, 0.7, 2.4),
    brakePower: clamp(base.brakePower + brakeAdd, 0.7, 2.0),
    gearTolerance: clamp(base.gearTolerance + gearTolAdd, 0.7, 2.1),
    upgradedSlots,
  };
}

/** Create fresh initial career progression state. */
export function createDefaultCareer() {
  const defaultEquipped = {};
  const defaultOwnedRefits = [];
  for (const slot of REFIT_SLOTS) {
    defaultEquipped[slot.id] = `${slot.id}_0`;
    defaultOwnedRefits.push(`${slot.id}_0`);
  }
  return {
    credits: 480,
    selectedSortie: 0,
    selectedChapter: 0,
    selectedAircraft: 'swallow',
    ownedAircraft: ['swallow', 'reed_biplane'],
    ownedRefits: defaultOwnedRefits,
    equippedRefits: defaultEquipped,
    completedSorties: {},
    bestScores: {},
    unlockedFeats: [],
    reachesWon: [],
    totalGates: 0,
    butterLandings: 0,
    pressWins: 0,
    completedCount: 0,
    muted: false,
  };
}

/** Check all 48 feats against a completed/ended flight record and career; returns newly unlocked feat objects. */
export function evaluateFeats(record, career) {
  const newlyUnlocked = [];
  for (const feat of FEATS) {
    if (career.unlockedFeats.includes(feat.id)) continue;
    if (feat.check(record, career)) {
      career.unlockedFeats.push(feat.id);
      newlyUnlocked.push(feat);
    }
  }
  return newlyUnlocked;
}
