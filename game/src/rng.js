// Deterministic seeded PRNG (Mulberry32) and smooth 1D/2D value noise for valleys, weather, and tables.

/** Hash any string into an unsigned 32-bit integer seed. */
export function hashString(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Mix two 32-bit integer seeds into a fresh uncorrelated seed. */
export function mixSeed(a, b) {
  let x = ((a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

/** Create a fast, deterministic random number generator with helper methods. */
export function createRng(seed) {
  let state = (seed >>> 0) || 0x1a2b3c4d;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function range(min, max) {
    return min + (max - min) * next();
  }

  function int(min, max) {
    return Math.floor(range(min, max + 1));
  }

  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }

  function chance(probability) {
    return next() < probability;
  }

  function gauss(mean = 0, spread = 1) {
    const u = Math.max(1e-6, next());
    const v = next();
    const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    return mean + z * spread;
  }

  return { next, range, int, pick, chance, gauss };
}

/** Deterministic integer hash to [0, 1) for stateless procedural noise. */
function hashInt(n, seed) {
  let x = (Math.imul(n, 374761393) + Math.imul(seed, 668265263)) >>> 0;
  x = (x ^ (x >>> 13)) >>> 0;
  x = Math.imul(x, 1274126177) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

/** Smooth 1D value noise in [-1, 1]. */
export function noise1D(x, seed = 101) {
  const xi = Math.floor(x);
  const xf = x - xi;
  const a = hashInt(xi, seed) * 2 - 1;
  const b = hashInt(xi + 1, seed) * 2 - 1;
  return a + (b - a) * smoothstep(xf);
}

/** Multi-octave 1D fractional Brownian motion in roughly [-1, 1]. */
export function fbm1D(x, seed = 101, octaves = 3) {
  let sum = 0;
  let amp = 0.58;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise1D(x * freq, seed + i * 7919) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

/** Smooth 2D value noise in [-1, 1]. */
export function noise2D(x, y, seed = 313) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = smoothstep(x - xi);
  const yf = smoothstep(y - yi);
  const h00 = hashInt(xi + Math.imul(yi, 57), seed);
  const h10 = hashInt(xi + 1 + Math.imul(yi, 57), seed);
  const h01 = hashInt(xi + Math.imul(yi + 1, 57), seed);
  const h11 = hashInt(xi + 1 + Math.imul(yi + 1, 57), seed);
  const nx0 = h00 + (h10 - h00) * xf;
  const nx1 = h01 + (h11 - h01) * xf;
  return (nx0 + (nx1 - nx0) * yf) * 2 - 1;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
