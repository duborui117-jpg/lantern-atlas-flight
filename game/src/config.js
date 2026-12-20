// Core constants, virtual coordinate layout, material palette, and simulation tuning for Lantern Atlas.

export const GAME_TITLE = 'LANTERN ATLAS';
export const GAME_SUBTITLE = 'Night post over the terraced river before the water takes the strip';
export const SCALE_TAGLINE = '28 sorties · 6 aircraft · 36 refits · 48 feats · 7 flood reaches';

/** Fixed simulation step (60 Hz) and catch-up clamp. */
export const STEP = 1 / 60;
export const MAX_FRAME_DT = 0.1;

/** Logical viewport coordinates; renderer scales cleanly with DPR to fill any desktop aspect ratio. */
export const VIEW = Object.freeze({
  width: 1280,
  height: 720,
  hudTop: 56,
  hudBottom: 112,
  hudLeft: 214,
  hudRight: 226,
});

/** Screen state identifiers. */
export const SCREEN = Object.freeze({
  TITLE: 'title',
  PLAY: 'play',
  PAUSED: 'paused',
  HANGAR: 'hangar',
  FEATS: 'feats',
  WIN: 'win',
  LOSS: 'loss',
});

/** Airframe component keys tracked for individual damage and flight effects. */
export const PARTS = Object.freeze([
  { id: 'leftWing', label: 'L-WING', short: 'LW', effect: 'ROLL PULL' },
  { id: 'rightWing', label: 'R-WING', short: 'RW', effect: 'ROLL PULL' },
  { id: 'engine', label: 'ENGINE', short: 'EN', effect: 'PWR/BURN' },
  { id: 'tail', label: 'TAIL', short: 'TL', effect: 'SLUGGISH' },
  { id: 'flaps', label: 'FLAPS', short: 'FL', effect: 'JAM RISK' },
  { id: 'gear', label: 'GEAR', short: 'GR', effect: 'COLLAPSE' },
]);

/** Six refit slots shared by all aircraft. */
export const REFIT_SLOTS = Object.freeze([
  { id: 'engine', label: 'Engine' },
  { id: 'wings', label: 'Wings' },
  { id: 'tanks', label: 'Tanks' },
  { id: 'airframe', label: 'Airframe' },
  { id: 'lamp', label: 'Lamp' },
  { id: 'gear', label: 'Gear' },
]);

/** Tactile material palette: deep teal night, warm cream lanterns, copper/brass bezels, rice-paper panels. */
export const PALETTE = Object.freeze({
  nightDeep: '#071519',
  nightMid: '#0d252b',
  nightHorizon: '#173b40',
  riverDeep: '#092227',
  riverMid: '#12383e',
  riverSheen: '#2b5e63',
  terraceDark: '#0b1e21',
  terraceMid: '#133034',
  terraceRim: '#285254',
  terraceWater: '#1c474c',

  lanternCore: '#fff6d8',
  lanternWarm: '#f6d28b',
  lanternAmber: '#e59a46',
  lanternVermilion: '#cf613a',
  lanternBonus: '#f4b04e',

  paperLight: '#f3ead5',
  paperMid: '#e7dac0',
  paperAged: '#d7c5a3',
  paperShadow: '#b8a27c',
  paperStitch: '#8b7352',

  inkDark: '#1f1811',
  inkMid: '#463829',
  inkSoft: '#6d5b44',

  brassBright: '#e3b870',
  brassMid: '#b9823c',
  brassDark: '#6b451c',
  copperMid: '#a86238',
  copperDark: '#59301a',
  panelSlate: '#18272b',
  panelEbony: '#0e181b',

  jadeSafe: '#4ea384',
  jadeSoft: '#2e6b58',
  amberWarn: '#d98f32',
  crimsonAlert: '#c24936',
  floodFoam: '#a9d7ce',
  floodCrest: '#438987',
  floodDeep: '#184246',
});

/** Typography stacks (strictly local system fonts; zero network requests). */
export const FONTS = Object.freeze({
  serif: 'Georgia, "Times New Roman", serif',
  sans: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
});

/** Physical flight tuning constants. */
export const FLIGHT_CFG = Object.freeze({
  gravity: 9.81,
  minAlt: 0,
  maxAlt: 260,
  maxBank: 0.72,       // ~41 deg
  maxPitch: 0.44,      // ~25 deg
  flapDrag: [0, 0.08, 0.19, 0.34],
  flapLift: [0, 0.14, 0.27, 0.40],
  flapStallDrop: [0, 0.10, 0.19, 0.27],
  gearDrag: 0.14,
  brakeDrag: 0.42,
  bingoRatio: 0.22,
  windGustFreq: 0.37,
  speedToKnots: 1.94384,
  altToFeet: 3.28084,
  vsToFpm: 196.85,
  valleyHalfWidth: 265,
  riverBaseHalfWidth: 46,
});

/** Gate evaluation radii (multipliers of gate.radius) and base point awards. */
export const GATE_CFG = Object.freeze({
  cleanRatio: 0.64,
  goodRatio: 0.98,
  clipRatio: 1.28,
  cleanPoints: 160,
  goodPoints: 95,
  streakStep: 0.16,
  pressMultiplier: 1.6,
  divertMultiplier: 1.0,
});

/** Landing evaluation thresholds (SI units: m/s, m, radians). */
export const LANDING_CFG = Object.freeze({
  smoothSink: 2.3,
  firmSink: 4.4,
  hardSink: 6.8,
  maxSafeBank: 0.24,
  smoothCenterOffset: 7.5,
  firmCenterOffset: 15.0,
  stripHalfWidth: 22,
  stripLength: 360,
  shortFinalDist: 720,
});

/** Local storage persistence key. */
export const STORAGE_KEY = 'lantern_atlas_career_v1';

/** Default control hint summary displayed on title, pause, and bottom console. */
export const CONTROL_HINTS = Object.freeze([
  { key: 'W/S · ↑/↓', label: 'Pitch Climb / Descend' },
  { key: 'A/D · ←/→', label: 'Bank & Turn / Drag' },
  { key: 'Shift/Ctrl · Wheel', label: 'Throttle Up / Down' },
  { key: 'F / G / Spc / L', label: 'Flaps · Gear · Brake · Lamps' },
  { key: '1 / 2', label: 'Divert / Press x1.6' },
  { key: 'H · B · P · M · R', label: 'Hangar · Feats · Pause · Mute' },
]);
