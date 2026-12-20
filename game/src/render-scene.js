// Painterly 2.5D chase-view scene renderer: night sky, moon, terraced river valley, reflective water,
// advancing flood bore wall, villages, pagodas, lantern strings, birds, gates, strips, and hero aircraft.
import { VIEW, PALETTE, FONTS } from './config.js';
import { clamp, lerp } from './rng.js';
import { sampleRiverX, sampleRiverHalfWidth, sampleTerrainHeight, sampleWaterLevel } from './world.js';

const NEAR_Z = 14;
const FAR_Z = 1520;
const FOCAL = 540;

function seg(ctx, x1, y1, x2, y2, color, lw = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function quad(ctx, p1, p2, p3, p4, fill) {
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.lineTo(p4.x, p4.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Pre-bake soft radial glow sprites on tiny offscreen canvases for 60fps lantern richness. */
function buildGlowSprites() {
  const specs = {
    warm: ['rgba(255,246,214,0.95)', 'rgba(246,206,126,0.52)', 'rgba(229,148,66,0.16)', 'rgba(229,148,66,0)'],
    bonus: ['rgba(255,236,192,0.96)', 'rgba(244,158,72,0.56)', 'rgba(207,88,52,0.18)', 'rgba(207,88,52,0)'],
    jade: ['rgba(220,252,240,0.92)', 'rgba(98,204,168,0.45)', 'rgba(54,146,122,0.14)', 'rgba(54,146,122,0)'],
    red: ['rgba(255,224,210,0.92)', 'rgba(218,86,64,0.48)', 'rgba(180,56,42,0.12)', 'rgba(180,56,42,0)'],
    moon: ['rgba(255,246,218,0.72)', 'rgba(232,224,190,0.24)', 'rgba(130,178,176,0.08)', 'rgba(130,178,176,0)'],
  };
  const sprites = {};
  for (const [key, stops] of Object.entries(specs)) {
    const size = key === 'moon' ? 128 : 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.26, stops[1]);
    grad.addColorStop(0.62, stops[2]);
    grad.addColorStop(1, stops[3]);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    sprites[key] = c;
  }
  return sprites;
}

/** Create a reusable scene renderer with cached glow stamps and smooth chase camera. */
export function createSceneRenderer() {
  const glows = typeof document !== 'undefined' ? buildGlowSprites() : {};

  function drawGlow(ctx, kind, x, y, radius, alpha = 1) {
    const sprite = glows[kind] ?? glows.warm;
    if (!sprite || radius < 1.5 || alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  /** Build trailing chase camera transform behind the aircraft. */
  function makeCamera(flight, world, opts = {}) {
    const trail = opts.trail ?? 46;
    const lift = opts.lift ?? 15.5;
    const shakeX = flight.shake > 0.01 ? Math.sin(world.time * 57) * flight.shake * 7 : 0;
    const shakeY = flight.shake > 0.01 ? Math.cos(world.time * 49) * flight.shake * 5 : 0;
    const roll = flight.bank * 0.22;
    return {
      x: flight.x - Math.sin(flight.heading) * 6,
      y: Math.max(15, flight.y + lift),
      z: flight.z - trail,
      pitch: flight.pitch * 0.38 - 0.055,
      roll,
      cx: VIEW.width * 0.5 + shakeX,
      cy: 256 + shakeY,
      cosR: Math.cos(-roll),
      sinR: Math.sin(-roll),
    };
  }

  /** Project 3D world (wx, wy, wz) into logical 2D canvas coordinates. */
  function project(wx, wy, wz, cam) {
    const dz = wz - cam.z;
    if (dz < NEAR_Z || dz > FAR_Z) return null;
    const dx = wx - cam.x;
    // Camera tilting UP (pitch > 0) lowers horizon in view -> subtract dz*sin(pitch)
    const dy = wy - cam.y - dz * Math.sin(cam.pitch);
    const scale = FOCAL / dz;
    const rx = dx * cam.cosR - dy * cam.sinR;
    const ry = dx * cam.sinR + dy * cam.cosR;
    return { x: cam.cx + rx * scale, y: cam.cy - ry * scale, scale, dz };
  }

  function drawScene(ctx, world, flight, mission, opts = {}) {
    const cam = makeCamera(flight, world, opts);
    const reach = world.reach;

    ctx.save();
    drawSkyAndMountains(ctx, world, cam, reach, drawGlow);
    drawTerracedValley(ctx, world, cam, reach, project);
    drawSortedWorldProps(ctx, world, flight, mission, cam, project, drawGlow);
    drawParticles(ctx, world, cam, project);
    if (!opts.hideAircraft) drawPlayerAircraft(ctx, world, flight, drawGlow);
    drawAtmosphere(ctx, world, flight, reach);
    if (!opts.hideBanner && mission?.banner) drawEventBanner(ctx, mission.banner);
    ctx.restore();
  }

  return { drawScene, drawGlow, drawAircraftIcon };
}

function drawSkyAndMountains(ctx, world, cam, reach, drawGlow) {
  const w = VIEW.width;
  const horizonY = clamp(cam.cy + Math.sin(cam.pitch) * FOCAL, 145, 340);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 130);
  skyGrad.addColorStop(0, reach.skyTop);
  skyGrad.addColorStop(0.56, reach.skyMid);
  skyGrad.addColorStop(1, reach.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, VIEW.height);

  // Twinkling stars
  const swayX = -cam.x * 0.08;
  for (const s of world.stars) {
    const sx = ((s.u * w + swayX) % w + w) % w;
    const sy = s.v * (horizonY + 18);
    if (sy > horizonY + 8) continue;
    const tw = 0.45 + 0.55 * Math.sin(world.time * 1.9 + s.phase);
    dot(ctx, sx, sy, s.size, s.warm ? `rgba(248,226,178,${0.75 * tw})` : `rgba(210,236,234,${0.65 * tw})`);
  }

  // Luminous Moon with misty rings
  const moonX = w * 0.65 + clamp(-cam.x * 0.04, -55, 55);
  const moonY = Math.max(88, horizonY - 104);
  drawGlow(ctx, 'moon', moonX, moonY, 128, 0.88);
  dot(ctx, moonX, moonY, 24, reach.moonTint);
  dot(ctx, moonX - 7, moonY - 4, 21, 'rgba(13,37,44,0.24)');

  // Drifting night cloud bands
  ctx.fillStyle = 'rgba(204,224,214,0.07)';
  for (let i = 0; i < 6; i += 1) {
    const cx = ((i * 255 + world.time * (3 + i * 0.6) - cam.x * 0.06) % (w + 260)) - 130;
    ctx.beginPath();
    ctx.ellipse(cx, 92 + (i % 3) * 32, 110 + (i % 2) * 55, 11 + (i % 3) * 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Three layered distant mountain silhouettes with valley mist seams
  const ridges = [
    ['#0d262c', 64, horizonY + 18, 0.0042, 0.05, 1.2],
    ['#0a1f24', 48, horizonY + 34, 0.0064, 0.11, 2.8],
    ['#08191e', 34, horizonY + 48, 0.0092, 0.19, 4.5],
  ];
  for (let r = 0; r < ridges.length; r += 1) {
    const [color, amp, base, freq, shift, seed] = ridges[r];
    ctx.beginPath();
    ctx.moveTo(0, VIEW.height);
    for (let x = 0; x <= w; x += 22) {
      const wx = x + cam.x * shift + world.seed * 0.01;
      const h = Math.sin(wx * freq + seed) * amp * 0.55 + Math.sin(wx * freq * 2.1 + seed * 2) * amp * 0.3 + Math.cos(wx * freq * 0.45) * amp * 0.25;
      const dip = Math.exp(-Math.pow((x - w * 0.5) / 210, 2)) * 28;
      ctx.lineTo(x, base - Math.abs(h) + dip);
    }
    ctx.lineTo(w, VIEW.height);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();

    if (r < 2) {
      const mg = ctx.createLinearGradient(0, base - 24, 0, base + 24);
      mg.addColorStop(0, 'rgba(130,178,174,0)');
      mg.addColorStop(0.5, reach.mistColor);
      mg.addColorStop(1, 'rgba(130,178,174,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, base - 24, w, 48);
    }
  }
}

/** Draw the winding reflective river, 5 stepped rice-paddy terraces per bank, and advancing flood bore crest. */
function drawTerracedValley(ctx, world, cam, reach, project) {
  const count = 46;
  const slices = [];
  for (let i = 0; i <= count; i += 1) {
    slices.push(cam.z + NEAR_Z + Math.pow(i / count, 2.05) * (FAR_Z - NEAR_Z));
  }
  const tierWidths = [0, 34, 68, 102, 138, 176, 260];

  for (let i = count; i >= 1; i -= 1) {
    const zFar = slices[i];
    const zNear = slices[i - 1];
    const fog = clamp((zFar - cam.z) / FAR_Z, 0, 1);

    const rxF = sampleRiverX(world, zFar);
    const rxN = sampleRiverX(world, zNear);
    const hwF = sampleRiverHalfWidth(world, zFar);
    const hwN = sampleRiverHalfWidth(world, zNear);
    const wyF = sampleWaterLevel(world, zFar);
    const wyN = sampleWaterLevel(world, zNear);

    const rLF = project(rxF - hwF, wyF, zFar, cam);
    const rRF = project(rxF + hwF, wyF, zFar, cam);
    const rLN = project(rxN - hwN, wyN, zNear, cam);
    const rRN = project(rxN + hwN, wyN, zNear, cam);
    if (!rLF || !rRF || !rLN || !rRN) continue;

    const isFlooded = zFar >= world.floodZ - 40;
    const riverGrad = ctx.createLinearGradient(rLN.x, rLN.y, rRN.x, rRN.y);
    if (isFlooded) {
      riverGrad.addColorStop(0, '#17484b');
      riverGrad.addColorStop(0.5, '#3b8280');
      riverGrad.addColorStop(1, '#17484b');
    } else {
      riverGrad.addColorStop(0, reach.waterDeep);
      riverGrad.addColorStop(0.32, reach.waterMid);
      riverGrad.addColorStop(0.5, reach.waterSheen);
      riverGrad.addColorStop(0.68, reach.waterMid);
      riverGrad.addColorStop(1, reach.waterDeep);
    }
    quad(ctx, rLF, rRF, rRN, rLN, riverGrad);

    // Moon shimmer, warm lantern reflections & river surface ripples
    if (i % 2 === 0) {
      const mxN = lerp(rLN.x, rRN.x, 0.56 + Math.sin(zNear * 0.015 + world.time) * 0.08);
      const myN = lerp(rLN.y, rRN.y, 0.5);
      const span = Math.max(4, (rRN.x - rLN.x) * (isFlooded ? 0.42 : 0.24));
      const col = isFlooded ? `rgba(176,224,214,${(1 - fog) * 0.44})` : `rgba(244,228,186,${(1 - fog) * 0.30})`;
      seg(ctx, mxN - span * 0.5, myN, mxN + span * 0.5, myN, col, Math.max(1, 2.3 * (1 - fog)));
    }
    if (!isFlooded && fog < 0.72) {
      // Warm lantern reflections dancing in the dark foreground/midground river centre
      const wave = Math.sin(zNear * 0.032 + world.time * 2.1);
      const reflU = 0.28 + ((i * 37) % 10) * 0.048 + wave * 0.04;
      const rxRef = lerp(rLN.x, rRN.x, clamp(reflU, 0.14, 0.86));
      const ryRef = lerp(rLN.y, rRN.y, 0.52);
      const rSpan = Math.max(5, (rRN.x - rLN.x) * (0.09 + (i % 3) * 0.045) * (1 - fog * 0.5));
      const rAlpha = (1 - fog) * (i < 16 ? 0.36 : 0.24);
      seg(ctx, rxRef - rSpan * 0.5, ryRef, rxRef + rSpan * 0.5, ryRef, `rgba(244,196,112,${rAlpha})`, Math.max(1.1, 2.4 * (1 - fog)));
      if (i % 3 === 1 && i < 20) {
        const rx2 = lerp(rLN.x, rRN.x, clamp(1 - reflU, 0.16, 0.84));
        seg(ctx, rx2 - rSpan * 0.35, ryRef + 2, rx2 + rSpan * 0.35, ryRef + 2, `rgba(229,154,74,${rAlpha * 0.72})`, Math.max(1, 1.8 * (1 - fog)));
      }
    }
    // Subtle riverbank water edge contour strokes
    if (fog < 0.78) {
      const bankCol = `rgba(104,162,158,${(1 - fog) * 0.36})`;
      seg(ctx, rLF.x, rLF.y, rLN.x, rLN.y, bankCol, Math.max(0.9, 1.8 * (1 - fog)));
      seg(ctx, rRF.x, rRF.y, rRN.x, rRN.y, bankCol, Math.max(0.9, 1.8 * (1 - fog)));
    }

    // Advancing Flood Bore Foam Crest!
    if (Math.abs(zFar - world.floodZ) < 160 && zNear <= world.floodZ && zFar >= world.floodZ - 48) {
      ctx.strokeStyle = reach.floodFoam;
      ctx.lineWidth = Math.max(2.5, 9 * (1 - fog));
      ctx.beginPath();
      ctx.moveTo(rLN.x - 16 * (1 - fog), rLN.y - 2);
      for (let s = 1; s <= 6; s += 1) {
        const u = s / 6;
        ctx.lineTo(lerp(rLN.x, rRN.x, u), lerp(rLN.y, rRN.y, u) - Math.sin(u * Math.PI * 3 + world.time * 5.2) * (5 * (1 - fog)));
      }
      ctx.stroke();
      seg(ctx, rLF.x, rLF.y, rRF.x, rRF.y, 'rgba(218,245,238,0.55)', Math.max(1.5, 4.5 * (1 - fog)));
    }

    // 5 Stepped Paddy Terraces on both left (-1) and right (+1) valley banks
    for (const side of [-1, 1]) {
      for (let tier = 0; tier < tierWidths.length - 1; tier += 1) {
        const xInF = rxF + side * (hwF + tierWidths[tier]);
        const xOutF = rxF + side * (hwF + tierWidths[tier + 1]);
        const xInN = rxN + side * (hwN + tierWidths[tier]);
        const xOutN = rxN + side * (hwN + tierWidths[tier + 1]);

        const yInF = Math.max(wyF, sampleTerrainHeight(world, zFar, xInF + side * 4));
        const yOutF = Math.max(wyF, sampleTerrainHeight(world, zFar, xOutF - side * 2));
        const yInN = Math.max(wyN, sampleTerrainHeight(world, zNear, xInN + side * 4));
        const yOutN = Math.max(wyN, sampleTerrainHeight(world, zNear, xOutN - side * 2));
        const baseF = tier === 0 ? wyF : sampleTerrainHeight(world, zFar, xInF - side * 4);
        const baseN = tier === 0 ? wyN : sampleTerrainHeight(world, zNear, xInN - side * 4);

        const pInF = project(xInF, yInF, zFar, cam);
        const pOutF = project(xOutF, yOutF, zFar, cam);
        const pInN = project(xInN, yInN, zNear, cam);
        const pOutN = project(xOutN, yOutN, zNear, cam);
        const pBF = project(xInF, baseF, zFar, cam);
        const pBN = project(xInN, baseN, zNear, cam);
        if (!pInF || !pOutF || !pInN || !pOutN || !pBF || !pBN) continue;

        quad(ctx, pBF, pInF, pInN, pBN, tier % 2 === 0 ? '#0a1c20' : '#0d2227');
        const floodedStep = isFlooded && tier === 0;
        const shelfCol = floodedStep
          ? '#20595c'
          : tier === 0 || tier === 2 ? (fog > 0.65 ? '#123136' : '#163d42')
            : tier === 1 || tier === 3 ? (fog > 0.65 ? '#0e282d' : '#113035') : '#0b2126';
        quad(ctx, pInF, pOutF, pOutN, pInN, shelfCol);

        // Crisp illuminated paddy terrace contour rim + foreground cross-bund strokes
        if (fog < 0.88 && tier < 5) {
          const rimCol = floodedStep
            ? `rgba(170,224,214,${(1 - fog) * 0.68})`
            : `rgba(84,148,144,${(1 - fog) * (tier === 0 ? 0.62 : 0.42)})`;
          seg(ctx, pInF.x, pInF.y, pInN.x, pInN.y, rimCol, Math.max(0.9, (2.1 - tier * 0.22) * (1 - fog * 0.45)));
          if (i % 2 === 0 && fog < 0.68 && tier < 4) {
            const bundCol = `rgba(74,132,128,${(1 - fog) * 0.34})`;
            seg(ctx, pInN.x, pInN.y, pOutN.x, pOutN.y, bundCol, Math.max(0.8, 1.5 * (1 - fog)));
          }
          if (i % 3 === 0 && fog < 0.55 && tier < 2 && !floodedStep) {
            // Subtle warm lantern glint on wet paddy shelf
            const gx1 = lerp(pInN.x, pOutN.x, 0.24);
            const gx2 = lerp(pInN.x, pOutN.x, 0.58);
            const gy = lerp(pInN.y, pOutN.y, 0.4);
            seg(ctx, gx1, gy, gx2, gy, `rgba(232,188,112,${(1 - fog) * 0.22})`, Math.max(0.9, 1.4 * (1 - fog)));
          }
        }
      }
    }

    if (i === 36 || i === 28) {
      ctx.fillStyle = reach.mistColor;
      ctx.fillRect(0, Math.min(rLF.y, rRF.y) - 18, VIEW.width, 36);
    }
  }
}

/** Depth-sort and draw all visible valley objects back-to-front (60–110+ visible elements per frame). */
function drawSortedWorldProps(ctx, world, flight, mission, cam, project, drawGlow) {
  const drawList = [];
  const minZ = cam.z + NEAR_Z;
  const maxZ = cam.z + FAR_Z;

  for (const m of world.mistBands) if (m.z > minZ && m.z < maxZ) drawList.push({ z: m.z, k: 'mist', d: m });
  for (const v of world.villages) if (v.z > minZ && v.z < maxZ) drawList.push({ z: v.z, k: 'village', d: v });
  for (const p of world.pagodas) if (p.z > minZ && p.z < maxZ) drawList.push({ z: p.z, k: 'pagoda', d: p });
  for (const s of world.lanternStrings) if (s.z > minZ && s.z < maxZ) drawList.push({ z: s.z, k: 'string', d: s });
  for (const b of world.barges) if (b.z > minZ && b.z < maxZ) drawList.push({ z: b.z, k: 'barge', d: b });
  for (const fl of world.birds) if (!fl.struck && fl.z > minZ && fl.z < maxZ - 260) drawList.push({ z: fl.z, k: 'birds', d: fl });
  for (const st of [world.divertStrip, world.mainStrip]) {
    if (st.z + st.length * 0.6 > minZ && st.z - st.length * 0.6 < maxZ) drawList.push({ z: st.z + st.length * 0.2, k: 'strip', d: st });
  }
  const nextIdx = mission?.nextGateIdx ?? -1;
  for (const g of world.gates) {
    if (g.active && g.z > minZ && g.z < maxZ) drawList.push({ z: g.z, k: 'gate', d: g, next: g.index === nextIdx });
  }

  drawList.sort((a, b) => b.z - a.z);
  const stripTags = [];
  for (const it of drawList) {
    if (it.k === 'mist') drawMistBand(ctx, world, it.d, cam, project);
    else if (it.k === 'village') drawVillage(ctx, world, it.d, cam, project, drawGlow);
    else if (it.k === 'pagoda') drawPagoda(ctx, it.d, cam, project, drawGlow);
    else if (it.k === 'string') drawLanternString(ctx, world, it.d, cam, project, drawGlow);
    else if (it.k === 'barge') drawBarge(ctx, world, it.d, cam, project, drawGlow);
    else if (it.k === 'birds') drawBirdFlock(ctx, world, it.d, cam, project);
    else if (it.k === 'strip') {
      drawRunwayStrip(ctx, world, flight, it.d, cam, project, drawGlow);
      stripTags.push(it.d);
    }
    else if (it.k === 'gate') drawLanternGate(ctx, world, flight, it.d, it.next, cam, project, drawGlow);
  }
  // Draw strip labels last so gate glows never obscure them
  for (const st of stripTags) {
    drawRunwayStripTag(ctx, world, flight, st, cam, project);
  }
}

function drawMistBand(ctx, world, m, cam, project) {
  const p = project(m.x + Math.sin(world.time * 0.35 + m.z * 0.01) * 18, m.y, m.z, cam);
  if (!p) return;
  const rx = m.width * p.scale * 0.65;
  const ry = m.height * p.scale * 0.55;
  if (rx < 12) return;
  const a = m.alpha * clamp(1 - p.dz / FAR_Z, 0.1, 1);
  const grad = ctx.createRadialGradient(p.x, p.y, rx * 0.1, p.x, p.y, rx);
  grad.addColorStop(0, `rgba(168,206,198,${a})`);
  grad.addColorStop(0.6, `rgba(134,180,176,${a * 0.45})`);
  grad.addColorStop(1, 'rgba(134,180,176,0)');
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1, Math.max(0.14, ry / rx));
  dot(ctx, 0, 0, rx, grad);
  ctx.restore();
}

function drawVillage(ctx, world, village, cam, project, drawGlow) {
  const waterY = sampleWaterLevel(world, village.z);
  const fog = clamp((village.z - cam.z) / FAR_Z, 0, 1);

  for (const h of village.houses) {
    const p = project(h.x, Math.max(h.y, waterY - 1.5), h.z, cam);
    if (!p) continue;
    const sw = h.w * p.scale;
    const sh = h.h * p.scale;
    if (sw < 3) continue;
    const submerged = waterY > h.y + 2.2;

    // Timber stilts & house walls
    seg(ctx, p.x - sw * 0.36, p.y, p.x - sw * 0.36, p.y + sh * 0.35, '#181410', Math.max(1, sw * 0.06));
    seg(ctx, p.x + sw * 0.36, p.y, p.x + sw * 0.36, p.y + sh * 0.35, '#181410', Math.max(1, sw * 0.06));
    ctx.fillStyle = '#1a2324';
    ctx.fillRect(p.x - sw * 0.46, p.y - sh, sw * 0.92, sh);

    // Curved ceramic tiled roof & moonlit ridge
    const eaveX = sw * 0.66;
    const roofPeak = sh * 1.48;
    const eaveLift = h.roofCurve * p.scale * 0.25;
    ctx.fillStyle = h.roofTone;
    ctx.beginPath();
    ctx.moveTo(p.x - eaveX, p.y - sh - eaveLift);
    ctx.quadraticCurveTo(p.x - sw * 0.22, p.y - sh * 1.05, p.x, p.y - roofPeak);
    ctx.quadraticCurveTo(p.x + sw * 0.22, p.y - sh * 1.05, p.x + eaveX, p.y - sh - eaveLift);
    ctx.lineTo(p.x + sw * 0.52, p.y - sh * 0.9);
    ctx.lineTo(p.x - sw * 0.52, p.y - sh * 0.9);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = `rgba(116,152,148,${(1 - fog) * 0.42})`;
    ctx.lineWidth = Math.max(0.8, p.scale * 0.45);
    ctx.beginPath();
    ctx.moveTo(p.x - eaveX, p.y - sh - eaveLift);
    ctx.quadraticCurveTo(p.x, p.y - roofPeak, p.x + eaveX, p.y - sh - eaveLift);
    ctx.stroke();

    // Lit warm rice-paper windows
    if (!submerged) {
      const winW = Math.max(1.6, sw * 0.15);
      const winH = Math.max(1.8, sh * 0.28);
      for (let wi = 0; wi < h.windows; wi += 1) {
        if (!((h.litMask >> wi) & 1)) continue;
        const wx = p.x - sw * 0.3 + (wi / Math.max(1, h.windows - 1)) * sw * 0.6 - winW * 0.5;
        const wy = p.y - sh * 0.66;
        ctx.fillStyle = PALETTE.lanternWarm;
        ctx.fillRect(wx, wy, winW, winH);
        if (sw > 14) drawGlow(ctx, 'warm', wx + winW * 0.5, wy + winH * 0.5, winW * 2.5, 0.35 * (1 - fog));
      }
    }

    // Waterfront pier lantern + golden river reflection column (or flood ripples when swallowed!)
    if (h.hasPierLantern) {
      const lx = p.x - village.side * sw * 0.62;
      const ly = p.y - sh * 0.45;
      if (!submerged) {
        drawGlow(ctx, 'warm', lx, ly, Math.max(4, sw * 0.58), 0.78 * (1 - fog * 0.6));
        dot(ctx, lx, ly, Math.max(1.2, sw * 0.09), PALETTE.lanternCore);
        const refLen = sh * 1.4;
        const rg = ctx.createLinearGradient(lx, p.y + 2, lx, p.y + refLen);
        rg.addColorStop(0, `rgba(246,206,126,${0.42 * (1 - fog)})`);
        rg.addColorStop(1, 'rgba(246,206,126,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(lx - Math.max(1, sw * 0.08), p.y + 2, Math.max(2, sw * 0.16), refLen);
      } else {
        ctx.strokeStyle = `rgba(176,224,214,${0.48 * (1 - fog)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(lx, p.y, sw * 0.35, sw * 0.1, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
}

function drawPagoda(ctx, pag, cam, project, drawGlow) {
  const base = project(pag.x, pag.y, pag.z, cam);
  if (!base) return;
  const totalH = pag.height * base.scale;
  const baseW = pag.baseRadius * 2 * base.scale;
  if (totalH < 8) return;
  const fog = clamp(base.dz / FAR_Z, 0, 1);
  const tierH = totalH / pag.tiers;

  for (let t = 0; t < pag.tiers; t += 1) {
    const w = baseW * (1 - t * 0.15);
    const yBot = base.y - t * tierH;
    const yTop = yBot - tierH;

    ctx.fillStyle = '#0d1b20';
    ctx.fillRect(base.x - w * 0.34, yTop + tierH * 0.25, w * 0.68, tierH * 0.78);
    if (t === 0 || t === pag.tiers - 1) {
      const ww = Math.max(1.5, w * 0.16);
      ctx.fillStyle = PALETTE.lanternAmber;
      ctx.fillRect(base.x - ww * 0.5, yTop + tierH * 0.45, ww, Math.max(2, tierH * 0.35));
    }

    ctx.fillStyle = '#182b30';
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.68, yTop + tierH * 0.22);
    ctx.quadraticCurveTo(base.x, yTop + tierH * 0.45, base.x + w * 0.68, yTop + tierH * 0.22);
    ctx.lineTo(base.x + w * 0.42, yTop + tierH * 0.04);
    ctx.lineTo(base.x - w * 0.42, yTop + tierH * 0.04);
    ctx.closePath();
    ctx.fill();
  }

  const spireY = base.y - totalH;
  seg(ctx, base.x, spireY, base.x, spireY - tierH * 0.75, PALETTE.brassMid, Math.max(1, base.scale * 0.5));
  drawGlow(ctx, 'warm', base.x, spireY - tierH * 0.75, Math.max(6, baseW * 0.42), 0.8 * (1 - fog * 0.5));
}

function drawLanternString(ctx, world, ls, cam, project, drawGlow) {
  const waterY = sampleWaterLevel(world, ls.z);
  const pL = project(ls.xLeft, ls.yEnds, ls.z, cam);
  const pR = project(ls.xRight, ls.yEnds, ls.z, cam);
  const pMid = project((ls.xLeft + ls.xRight) * 0.5, ls.yEnds - ls.sag, ls.z, cam);
  if (!pL || !pR || !pMid) return;
  const fog = clamp(pL.dz / FAR_Z, 0, 1);

  const pLB = project(ls.xLeft, waterY, ls.z, cam);
  const pRB = project(ls.xRight, waterY, ls.z, cam);
  if (pLB && pRB) {
    const col = `rgba(54,42,30,${0.85 * (1 - fog * 0.5)})`;
    seg(ctx, pLB.x, pLB.y, pL.x, pL.y, col, Math.max(1, pL.scale * 0.6));
    seg(ctx, pRB.x, pRB.y, pR.x, pR.y, col, Math.max(1, pL.scale * 0.6));
  }

  ctx.strokeStyle = `rgba(116,92,64,${0.65 * (1 - fog * 0.6)})`;
  ctx.lineWidth = Math.max(0.8, pMid.scale * 0.32);
  ctx.beginPath();
  ctx.moveTo(pL.x, pL.y);
  ctx.quadraticCurveTo(pMid.x, pMid.y + (pMid.y - (pL.y + pR.y) * 0.5) * 0.5, pR.x, pR.y);
  ctx.stroke();

  for (let i = 1; i <= ls.bulbs; i += 1) {
    const t = i / (ls.bulbs + 1);
    const wx = lerp(ls.xLeft, ls.xRight, t);
    const sway = Math.sin(world.time * 2.2 + ls.phase + i) * 0.55;
    const wy = ls.yEnds - 4 * t * (1 - t) * ls.sag + sway * 0.25;
    const p = project(wx + sway, wy, ls.z, cam);
    if (!p) continue;
    const rad = Math.max(1.4, p.scale * 1.15);

    if (wy > waterY + 1.2) {
      drawGlow(ctx, 'warm', p.x, p.y, rad * 5.2, 0.72 * (1 - fog * 0.6));
      ctx.fillStyle = PALETTE.lanternCore;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad * 0.85, rad * 1.1, 0, 0, Math.PI * 2);
      ctx.fill();

      const pw = project(wx + sway, waterY, ls.z, cam);
      if (pw && i % 2 === 1) {
        const rh = Math.max(4, p.scale * 10);
        const rg = ctx.createLinearGradient(pw.x, pw.y, pw.x, pw.y + rh);
        rg.addColorStop(0, `rgba(246,208,128,${0.36 * (1 - fog)})`);
        rg.addColorStop(1, 'rgba(246,208,128,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(pw.x - rad * 0.8, pw.y, rad * 1.6, rh);
      }
    } else {
      ctx.strokeStyle = `rgba(182,232,222,${0.55 * (1 - fog)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad * 3.5, rad * 1.1, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawBarge(ctx, world, barge, cam, project, drawGlow) {
  const p = project(barge.x, sampleWaterLevel(world, barge.z) + 0.6, barge.z, cam);
  if (!p) return;
  const len = barge.length * p.scale;
  if (len < 4) return;
  const fog = clamp(p.dz / FAR_Z, 0, 1);

  ctx.fillStyle = '#151717';
  ctx.beginPath();
  ctx.moveTo(p.x - len * 0.55, p.y - len * 0.08);
  ctx.lineTo(p.x + len * 0.55, p.y - len * 0.08);
  ctx.lineTo(p.x + len * 0.36, p.y + len * 0.14);
  ctx.lineTo(p.x - len * 0.36, p.y + len * 0.14);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#25211c';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - len * 0.12, len * 0.26, len * 0.14, 0, Math.PI, 0);
  ctx.fill();
  drawGlow(ctx, 'warm', p.x + len * 0.42, p.y - len * 0.18, Math.max(4, len * 0.32), 0.78 * (1 - fog * 0.5));
  dot(ctx, p.x + len * 0.42, p.y - len * 0.18, Math.max(1.2, len * 0.05), PALETTE.lanternCore);
}

function drawBirdFlock(ctx, world, flock, cam, project) {
  const center = project(flock.x, flock.y, flock.z, cam);
  if (!center) return;
  const fog = clamp(center.dz / FAR_Z, 0, 1);
  ctx.strokeStyle = `rgba(222,214,194,${0.78 * (1 - fog * 0.7)})`;
  ctx.lineWidth = Math.max(1.2, center.scale * 0.55);
  for (const b of flock.offsets) {
    const p = project(flock.x + b.dx, flock.y + b.dy, flock.z + b.dz, cam);
    if (!p) continue;
    const span = Math.max(3, p.scale * 2.5);
    const flap = Math.sin(world.time * 9.5 + b.phase) * span * 0.52;
    ctx.beginPath();
    ctx.moveTo(p.x - span, p.y + flap);
    ctx.quadraticCurveTo(p.x - span * 0.4, p.y - span * 0.35, p.x, p.y);
    ctx.quadraticCurveTo(p.x + span * 0.4, p.y - span * 0.35, p.x + span, p.y + flap);
    ctx.stroke();
  }
}

/** Draw the iconic suspended Lantern Gate Ring with twin masts, glowing paper lanterns, ribbons, and range tag. */
function drawLanternGate(ctx, world, flight, gate, isNext, cam, project, drawGlow) {
  const center = project(gate.x, gate.y, gate.z, cam);
  if (!center) return;
  const r = gate.radius * center.scale;
  if (r < 4) return;
  const fog = clamp(center.dz / FAR_Z, 0, 1);
  const waterY = sampleWaterLevel(world, gate.z);
  const isBonus = gate.isBonus;
  const passed = gate.status !== 'upcoming';
  const pulse = isNext ? 0.85 + 0.15 * Math.sin(world.time * 5.2) : 1.0;

  // Twin support bamboo masts & tension cables
  const mastSpan = Math.max(gate.radius + 24, sampleRiverHalfWidth(world, gate.z) + 12);
  const pMLT = project(gate.x - mastSpan, gate.y + gate.radius * 0.65, gate.z, cam);
  const pMRT = project(gate.x + mastSpan, gate.y + gate.radius * 0.65, gate.z, cam);
  const pMLB = project(gate.x - mastSpan, waterY, gate.z, cam);
  const pMRB = project(gate.x + mastSpan, waterY, gate.z, cam);
  if (pMLT && pMLB && pMRT && pMRB) {
    const mc = `rgba(64,48,32,${0.75 * (1 - fog * 0.55)})`;
    seg(ctx, pMLB.x, pMLB.y, pMLT.x, pMLT.y, mc, Math.max(1.2, center.scale * 0.9));
    seg(ctx, pMRB.x, pMRB.y, pMRT.x, pMRT.y, mc, Math.max(1.2, center.scale * 0.9));
    const cc = `rgba(170,134,84,${0.55 * (1 - fog * 0.6)})`;
    seg(ctx, pMLT.x, pMLT.y, center.x - r * 0.82, center.y - r * 0.52, cc, Math.max(0.8, center.scale * 0.35));
    seg(ctx, pMRT.x, pMRT.y, center.x + r * 0.82, center.y - r * 0.52, cc, Math.max(0.8, center.scale * 0.35));
  }

  // Luminous guide veil inside the next active ring
  if (isNext && !passed) {
    const ig = ctx.createRadialGradient(center.x, center.y, r * 0.15, center.x, center.y, r * 1.05);
    ig.addColorStop(0, 'rgba(255,244,212,0.03)');
    ig.addColorStop(0.78, isBonus ? `rgba(244,152,64,${0.18 * pulse})` : `rgba(246,210,138,${0.17 * pulse})`);
    ig.addColorStop(1, 'rgba(246,210,138,0)');
    dot(ctx, center.x, center.y, r * 1.05, ig);
  }

  // Brass & bamboo double hoop
  const ra = passed ? 0.32 : (1 - fog * 0.55);
  ctx.strokeStyle = passed ? 'rgba(130,168,156,0.35)' : isBonus ? `rgba(232,136,62,${0.9 * ra})` : `rgba(218,168,92,${0.88 * ra})`;
  ctx.lineWidth = Math.max(1.8, r * (isNext ? 0.075 : 0.055));
  ctx.beginPath();
  ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = passed ? 'rgba(120,160,150,0.2)' : `rgba(255,240,200,${0.52 * ra})`;
  ctx.lineWidth = Math.max(0.8, r * 0.022);
  ctx.beginPath();
  ctx.arc(center.x, center.y, r * 0.88, 0, Math.PI * 2);
  ctx.stroke();

  // Fluttering silk ribbons below hoop
  if (r > 18 && !passed) {
    ctx.strokeStyle = isBonus ? 'rgba(218,98,56,0.72)' : 'rgba(232,198,138,0.65)';
    ctx.lineWidth = Math.max(1.2, r * 0.03);
    for (const ang of [Math.PI * 0.35, Math.PI * 0.5, Math.PI * 0.65]) {
      const bx = center.x + Math.cos(ang) * r;
      const by = center.y + Math.sin(ang) * r;
      const fl = Math.sin(world.time * 4.5 + gate.ribbonPhase + ang * 3) * r * 0.16;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + fl * 0.7, by + r * 0.25, bx + fl, by + r * 0.48);
      ctx.stroke();
    }
  }

  // Ring of glowing paper lanterns
  const glowKind = isBonus ? 'bonus' : 'warm';
  for (let i = 0; i < gate.lanternCount; i += 1) {
    const a = (i / gate.lanternCount) * Math.PI * 2 + world.time * (isNext ? 0.18 : 0.06);
    if (gate.submerged && Math.sin(a) > 0.55) continue;
    if (passed) continue;
    const lx = center.x + Math.cos(a) * r;
    const ly = center.y + Math.sin(a) * r;
    const br = Math.max(1.6, r * (isNext ? 0.088 : 0.072));
    drawGlow(ctx, glowKind, lx, ly, br * (isNext ? 4.4 : 3.2), (isNext ? 0.92 : 0.68) * pulse * (1 - fog * 0.45));
    ctx.fillStyle = isBonus ? '#ffd089' : PALETTE.lanternCore;
    ctx.beginPath();
    ctx.ellipse(lx, ly, br * 0.85, br * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();
    if (br > 2.8) {
      ctx.fillStyle = PALETTE.copperDark;
      ctx.fillRect(lx - br * 0.48, ly - br * 1.15, br * 0.96, br * 0.32);
    }
  }

  // Warm golden reflection on the river below
  const wp = project(gate.x, waterY, gate.z, cam);
  if (wp && !passed) {
    const rw = Math.max(6, r * 0.95);
    const rg = ctx.createRadialGradient(wp.x, wp.y, 2, wp.x, wp.y, rw);
    rg.addColorStop(0, isBonus ? `rgba(244,152,68,${0.34 * (1 - fog)})` : `rgba(248,214,138,${0.32 * (1 - fog)})`);
    rg.addColorStop(1, 'rgba(248,214,138,0)');
    ctx.save();
    ctx.translate(wp.x, wp.y);
    ctx.scale(1, 0.32);
    dot(ctx, 0, 0, rw, rg);
    ctx.restore();
  }

  // Focus chevrons & range tag on the NEXT active gate
  if (isNext && !passed && r > 14) {
    const distM = Math.max(0, Math.round(gate.z - flight.z));
    const pad = r + 10 + Math.sin(world.time * 5.2) * 3;
    ctx.strokeStyle = isBonus ? PALETTE.lanternBonus : PALETTE.brassBright;
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(center.x + s * pad, center.y - 10);
      ctx.lineTo(center.x + s * (pad + 8), center.y);
      ctx.lineTo(center.x + s * pad, center.y + 10);
      ctx.stroke();
    }
    const tag = isBonus ? `BONUS x1.6 · ${distM}M` : `GATE ${gate.index + 1} · ${distM}M`;
    ctx.font = `700 11px ${FONTS.mono}`;
    const tw = ctx.measureText(tag).width + 14;
    const ty = center.y - r - 24;
    ctx.fillStyle = 'rgba(14,24,27,0.86)';
    ctx.fillRect(center.x - tw * 0.5, ty - 10, tw, 18);
    ctx.strokeStyle = isBonus ? PALETTE.lanternBonus : PALETTE.brassMid;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(center.x - tw * 0.5, ty - 10, tw, 18);
    ctx.fillStyle = isBonus ? '#ffd089' : PALETTE.paperLight;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, center.x, ty - 1);
  }
}

/** Draw a lit valley landing strip with edge lanterns, threshold lights, centerline dashes, beacon, and windsock. */
function drawRunwayStrip(ctx, world, flight, strip, cam, project, drawGlow) {
  const zStart = strip.z - strip.length * 0.45;
  const zEnd = strip.z + strip.length * 0.55;
  const zNear = Math.max(zStart, cam.z + NEAR_Z + 1);
  const hw = strip.halfWidth;
  const y = strip.y;
  const isTarget = world.activeStrip === strip;

  const pFL = project(strip.x - hw, y, zEnd, cam);
  const pFR = project(strip.x + hw, y, zEnd, cam);
  const pNL = project(strip.x - hw, y, zNear, cam);
  const pNR = project(strip.x + hw, y, zNear, cam);
  if (!pFL || !pFR || !pNL || !pNR) return;

  const dNL = project(strip.x - hw - 4, 0, zNear, cam);
  const dNR = project(strip.x + hw + 4, 0, zNear, cam);
  if (dNL && dNR) quad(ctx, pNL, pNR, dNR, dNL, '#1b1d1c');

  quad(ctx, pFL, pFR, pNR, pNL, strip.closed ? '#235e61' : '#24292b');
  ctx.strokeStyle = strip.closed ? PALETTE.floodFoam : '#7a6850';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (!strip.closed) {
    for (let i = 0; i < 8; i += 1) {
      const zs = lerp(zStart + 24, zEnd - 24, i / 8);
      const a = project(strip.x, y + 0.2, zs, cam);
      const b = project(strip.x, y + 0.2, zs + 20, cam);
      if (a && b) seg(ctx, a.x, a.y, b.x, b.y, 'rgba(235,222,194,0.72)', Math.max(1.2, a.scale * 1.1));
    }
  }

  for (let i = 0; i <= 9; i += 1) {
    const z = lerp(zStart, zEnd, i / 9);
    const glowK = strip.closed ? 'red' : i === 0 ? 'jade' : strip.isDivert ? 'bonus' : 'warm';
    const bulbC = strip.closed ? '#e26a54' : i === 0 ? '#b8f5dc' : PALETTE.lanternCore;
    for (const s of [-1, 1]) {
      const p = project(strip.x + s * (hw + 1.5), y + 1.2, z, cam);
      if (!p) continue;
      const rad = Math.max(2, p.scale * (isTarget ? 2.4 : 1.7));
      drawGlow(ctx, glowK, p.x, p.y, rad * 3.8, isTarget ? 0.92 : 0.62);
      dot(ctx, p.x, p.y, Math.max(1.4, rad * 0.45), bulbC);
    }
  }

  // Beacon tower & crosswind windsock
  const tB = project(strip.x + hw + 14, y, zStart + 45, cam);
  const tT = project(strip.x + hw + 14, y + 17, zStart + 45, cam);
  if (tB && tT) {
    seg(ctx, tB.x, tB.y, tT.x, tT.y, '#3d3327', Math.max(1.5, tB.scale * 1.2));
    drawGlow(ctx, strip.closed ? 'red' : 'bonus', tT.x, tT.y, Math.max(8, tT.scale * 8), 0.55 + 0.45 * Math.sin(world.time * 4.2));
    const dir = Math.sign(flight.crosswind || 1);
    const sLen = Math.max(6, tT.scale * (6 + Math.min(8, Math.abs(flight.crosswind) * 0.7)));
    const fl = Math.sin(world.time * 8) * 2.5;
    ctx.fillStyle = PALETTE.lanternVermilion;
    ctx.beginPath();
    ctx.moveTo(tT.x, tT.y + 4);
    ctx.lineTo(tT.x + dir * sLen, tT.y + 5 + fl);
    ctx.lineTo(tT.x + dir * sLen, tT.y + 9 + fl);
    ctx.lineTo(tT.x, tT.y + 10);
    ctx.closePath();
    ctx.fill();
  }
}

/** Draw the runway strip floating tag on top of gate glows with a solid dark backing plate. */
function drawRunwayStripTag(ctx, world, flight, strip, cam, project) {
  const zStart = strip.z - strip.length * 0.5;
  const y = strip.elevation;
  const isTarget = world.activeTargetStrip === strip;
  const tagPt = project(strip.x, y + 30, zStart, cam);
  if (!tagPt) return;

  const dist = Math.max(0, Math.round(strip.z - flight.z));
  const lbl = strip.closed ? `${strip.name.toUpperCase()} · FLOODED` : `${strip.isDivert ? 'DIVERT STRIP' : 'MAIN STRIP'} · ${dist}M`;
  ctx.save();
  ctx.font = `700 11px ${FONTS.mono}`;
  const tw = ctx.measureText(lbl).width + 18;
  const bx = clamp(tagPt.x - tw * 0.5, VIEW.hudLeft + 10, VIEW.width - VIEW.hudRight - tw - 10);
  const by = clamp(tagPt.y - 11, VIEW.hudTop + 8, VIEW.height - VIEW.hudBottom - 26);

  // Dark drop shadow + solid opaque backing plate so gate glow never bleeds through
  ctx.fillStyle = 'rgba(4,10,12,0.75)';
  ctx.beginPath();
  ctx.roundRect(bx + 2, by + 2, tw, 21, 3);
  ctx.fill();

  ctx.fillStyle = strip.closed ? 'rgba(84,22,18,0.97)' : 'rgba(11,21,25,0.97)';
  ctx.beginPath();
  ctx.roundRect(bx, by, tw, 21, 3);
  ctx.fill();
  ctx.strokeStyle = strip.closed ? PALETTE.crimsonAlert : isTarget ? PALETTE.jadeSafe : PALETTE.brassBright;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = PALETTE.paperLight;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lbl, bx + tw * 0.5, by + 10.5);
  ctx.restore();
}

function drawParticles(ctx, world, cam, project) {
  for (const pt of world.particles) {
    const p = project(pt.x, pt.y, pt.z, cam);
    if (!p) continue;
    ctx.save();
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1) * 0.85;
    dot(ctx, p.x, p.y, Math.max(1.2, pt.size * p.scale * 0.35), pt.color);
    ctx.restore();
  }
}

/** Hero chase-view player aircraft: large, banked, lit cabin windows, nav lights, prop blur, flaps/gear, lamp cone. */
function drawPlayerAircraft(ctx, world, flight, drawGlow) {
  const { profile } = world;
  const cx = VIEW.width * 0.5 + clamp(flight.bank * 38, -42, 42);
  const cy = 448 - clamp(flight.pitch * 44, -26, 26) + Math.sin(world.time * 4.2) * 2.2;
  const span = 136 * profile.wingspan;
  const pitchLift = -flight.pitch * 22;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(flight.bank * 0.85);
  ctx.scale(1.08, 1.08);

  // 1. Volumetric forward landing lamp cone cutting through valley mist
  if (flight.lampsOn) {
    const cLen = 250 * profile.lampRadius;
    const cSpr = 76 * profile.lampRadius;
    const lg = ctx.createLinearGradient(0, -14, 0, -cLen);
    lg.addColorStop(0, 'rgba(255,240,198,0.28)');
    lg.addColorStop(0.45, 'rgba(246,212,138,0.11)');
    lg.addColorStop(1, 'rgba(246,212,138,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(-12, -16);
    ctx.lineTo(-cSpr, -cLen);
    ctx.lineTo(cSpr, -cLen);
    ctx.lineTo(12, -16);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Wingtip mist ribbons
  if (Math.abs(flight.bank) > 0.22 || flight.airspeed > 46) {
    ctx.strokeStyle = `rgba(220,238,232,${clamp((Math.abs(flight.bank) - 0.16) * 0.65, 0.08, 0.34)})`;
    ctx.lineWidth = 2.2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * span, -2);
      ctx.quadraticCurveTo(s * (span + 10), 28, s * (span + 4 - flight.bank * 18), 64);
      ctx.stroke();
    }
  }

  // 3. Floatplane pontoons or animated extending landing gear
  if (profile.style === 'floatplane') {
    for (const s of [-1, 1]) {
      const fx = s * 34;
      seg(ctx, s * 12, 12, fx, 34, '#3a2b1d', 3);
      seg(ctx, s * 28, 4, fx, 34, '#3a2b1d', 3);
      ctx.fillStyle = '#a46c3a';
      ctx.beginPath();
      ctx.ellipse(fx, 36, 9, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  } else if (flight.gearPos > 0.05) {
    const drop = flight.gearPos * 26;
    for (const s of [-1, 1]) {
      const gx = s * 26;
      seg(ctx, s * 14, 8, gx, 10 + drop, '#382a1e', 3.2);
      ctx.fillStyle = '#141718';
      ctx.beginPath();
      ctx.ellipse(gx, 12 + drop, 5.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      dot(ctx, gx, 12 + drop, 2.2, PALETTE.brassMid);
    }
  }

  // 4. Shaded wings with visible chase-view thickness bevel, stitched linen ribs, biplane lower wing, or gull bend
  const drawWing = (yOff, wSpan, chord, color, isGull) => {
    // Underside / trailing-edge wing thickness band for 3D chase-view volume
    const thick = Math.max(4.5, chord * 0.24);
    ctx.fillStyle = shadeHex(color, -46);
    ctx.beginPath();
    if (isGull) {
      ctx.moveTo(-wSpan * 0.94, yOff + chord * 0.52);
      ctx.lineTo(-wSpan * 0.36, yOff + chord * 0.85);
      ctx.lineTo(wSpan * 0.36, yOff + chord * 0.85);
      ctx.lineTo(wSpan * 0.94, yOff + chord * 0.52);
      ctx.lineTo(wSpan * 0.92, yOff + chord * 0.52 + thick);
      ctx.lineTo(wSpan * 0.36, yOff + chord * 0.85 + thick + 1.5);
      ctx.lineTo(-wSpan * 0.36, yOff + chord * 0.85 + thick + 1.5);
      ctx.lineTo(-wSpan * 0.92, yOff + chord * 0.52 + thick);
    } else {
      ctx.moveTo(-wSpan * 0.96, yOff + chord * 0.42);
      ctx.lineTo(0, yOff + chord * 0.68);
      ctx.lineTo(wSpan * 0.96, yOff + chord * 0.42);
      ctx.lineTo(wSpan * 0.93, yOff + chord * 0.42 + thick);
      ctx.lineTo(0, yOff + chord * 0.68 + thick + 1.8);
      ctx.lineTo(-wSpan * 0.93, yOff + chord * 0.42 + thick);
    }
    ctx.closePath();
    ctx.fill();

    const wg = ctx.createLinearGradient(0, yOff - chord * 0.65, 0, yOff + chord * 0.85);
    wg.addColorStop(0, shadeHex(color, 26));
    wg.addColorStop(0.45, color);
    wg.addColorStop(1, shadeHex(color, -32));
    ctx.fillStyle = wg;
    ctx.beginPath();
    if (isGull) {
      ctx.moveTo(-wSpan, yOff - 8);
      ctx.lineTo(-wSpan * 0.36, yOff + 5);
      ctx.lineTo(0, yOff - 5);
      ctx.lineTo(wSpan * 0.36, yOff + 5);
      ctx.lineTo(wSpan, yOff - 8);
      ctx.lineTo(wSpan * 0.94, yOff + chord * 0.52);
      ctx.lineTo(wSpan * 0.36, yOff + chord * 0.85);
      ctx.lineTo(-wSpan * 0.36, yOff + chord * 0.85);
      ctx.lineTo(-wSpan * 0.94, yOff + chord * 0.52);
    } else {
      ctx.moveTo(-wSpan, yOff - 2);
      ctx.quadraticCurveTo(-wSpan * 0.5, yOff - chord * 0.6, 0, yOff - chord * 0.54);
      ctx.quadraticCurveTo(wSpan * 0.5, yOff - chord * 0.6, wSpan, yOff - 2);
      ctx.lineTo(wSpan * 0.95, yOff + chord * 0.45);
      ctx.lineTo(0, yOff + chord * 0.7);
      ctx.lineTo(-wSpan * 0.95, yOff + chord * 0.45);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(22,16,12,0.58)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Subtle upper camber highlight along wing spar
    seg(ctx, -wSpan * 0.84, yOff - chord * 0.12, wSpan * 0.84, yOff - chord * 0.12, 'rgba(255,244,214,0.24)', 1.6);

    for (let r = -5; r <= 5; r += 1) {
      if (r === 0) continue;
      const rx = (r / 6) * wSpan;
      seg(ctx, rx, yOff - chord * 0.34, rx, yOff + chord * 0.46, 'rgba(255,240,204,0.22)', 1.1);
    }
    ctx.fillStyle = profile.trimColor;
    ctx.fillRect(-wSpan * 0.82, yOff - 2, wSpan * 0.12, chord * 0.52);
    ctx.fillRect(wSpan * 0.70, yOff - 2, wSpan * 0.12, chord * 0.52);
  };

  if (profile.style === 'biplane') {
    drawWing(12, span * 0.88, 20, shadeHex(profile.wingColor, -18), false);
    for (const s of [-0.66, -0.32, 0.32, 0.66]) seg(ctx, span * s, -12, span * s * 0.94, 15, '#3b2b1a', 2.6);
  }
  drawWing(profile.style === 'biplane' ? -13 : -3, span, 26, profile.wingColor, profile.style === 'gull');

  // Deploying flaps (3 stages) & airbrake spoilers
  if (flight.flaps > 0) {
    ctx.fillStyle = shadeHex(profile.wingColor, -36);
    ctx.fillRect(18, 8, 46, 4 + flight.flaps * 4.2);
    ctx.fillRect(-64, 8, 46, 4 + flight.flaps * 4.2);
  }
  if (flight.airBrake) {
    ctx.fillStyle = PALETTE.crimsonAlert;
    ctx.fillRect(28, -9, 26, 5);
    ctx.fillRect(-54, -9, 26, 5);
  }

  // Propellers (twin nacelles or single nose prop blur)
  if (profile.style === 'twin') {
    for (const s of [-1, 1]) {
      drawPropBlur(ctx, s * 44, -8, 18, flight.propAngle + s);
      ctx.fillStyle = PALETTE.copperMid;
      ctx.beginPath();
      ctx.ellipse(s * 44, -4, 8, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawPropBlur(ctx, 0, -14 + pitchLift * 0.25, 29, flight.propAngle);
  }

  // 5. Shaded Fuselage with 3D cylindrical volume, Copper Cowl & Illuminated Warm Cabin Windows
  // Underside belly shadow for chase-view depth
  ctx.fillStyle = shadeHex(profile.fuselageColor, -48);
  ctx.beginPath();
  ctx.ellipse(0, 12, 18, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  const fg = ctx.createLinearGradient(-20, 0, 20, 0);
  fg.addColorStop(0, shadeHex(profile.fuselageColor, -34));
  fg.addColorStop(0.28, shadeHex(profile.fuselageColor, 10));
  fg.addColorStop(0.5, shadeHex(profile.fuselageColor, 26));
  fg.addColorStop(0.75, shadeHex(profile.fuselageColor, -8));
  fg.addColorStop(1, shadeHex(profile.fuselageColor, -38));
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -27 + pitchLift * 0.35);
  ctx.quadraticCurveTo(20, -15, 18, 15);
  ctx.lineTo(10, 46 - pitchLift * 0.2);
  ctx.lineTo(-10, 46 - pitchLift * 0.2);
  ctx.lineTo(-18, 15);
  ctx.quadraticCurveTo(-20, -15, 0, -27 + pitchLift * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,14,10,0.62)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Dorsal spine highlight & brass trim band for clearer 3D fuselage form
  seg(ctx, 0, 2, 0, 40 - pitchLift * 0.2, 'rgba(255,244,218,0.28)', 2.4);
  ctx.fillStyle = profile.trimColor;
  ctx.fillRect(-13, 22, 26, 4.5);

  ctx.fillStyle = PALETTE.copperMid;
  ctx.beginPath();
  ctx.ellipse(0, -18 + pitchLift * 0.28, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brassBright;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = PALETTE.lanternCore;
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.quadraticCurveTo(0, -15, 10, -7);
  ctx.lineTo(9, 3);
  ctx.lineTo(-9, 3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2d2218';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  drawGlow(ctx, 'warm', 0, -3, 24, 0.44);
  seg(ctx, 0, -12, 0, 3, '#2d2218', 1.6);
  ctx.fillStyle = PALETTE.lanternWarm;
  ctx.fillRect(-12, 9, 4.5, 5.5);
  ctx.fillRect(7.5, 9, 4.5, 5.5);

  // 6. Prominent Tailplane with bevel thickness, Vertical Fin, Rudder & Navigation Lights
  const tailY = 39 - pitchLift * 0.3;
  // Tailplane trailing-edge thickness lip
  ctx.fillStyle = shadeHex(profile.wingColor, -42);
  ctx.beginPath();
  ctx.moveTo(-36, tailY + 11);
  ctx.lineTo(36, tailY + 11);
  ctx.lineTo(33, tailY + 16);
  ctx.lineTo(-33, tailY + 16);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = shadeHex(profile.wingColor, -8);
  ctx.beginPath();
  ctx.moveTo(-40, tailY);
  ctx.lineTo(40, tailY);
  ctx.lineTo(35, tailY + 12);
  ctx.lineTo(-35, tailY + 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,12,0.58)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  seg(ctx, -34, tailY + 7, 34, tailY + 7, 'rgba(20,16,12,0.32)', 1.1);

  // Vertical tail fin with shaded left/right faces & brass rudder emblem
  ctx.fillStyle = shadeHex(profile.fuselageColor, -22);
  ctx.beginPath();
  ctx.moveTo(-5.5, tailY + 10);
  ctx.lineTo(-1, tailY - 29);
  ctx.lineTo(0, tailY - 29);
  ctx.lineTo(0, tailY + 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shadeHex(profile.fuselageColor, 18);
  ctx.beginPath();
  ctx.moveTo(0, tailY + 11);
  ctx.lineTo(0, tailY - 29);
  ctx.lineTo(1.5, tailY - 29);
  ctx.lineTo(5.5, tailY + 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,14,10,0.62)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5.5, tailY + 10);
  ctx.lineTo(0, tailY - 29);
  ctx.lineTo(5.5, tailY + 10);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = PALETTE.brassBright;
  ctx.fillRect(-2.5, tailY - 16, 5, 7);

  drawGlow(ctx, 'red', -span + 2, -1, 18, 0.85);
  dot(ctx, -span + 2, -1, 2.8, '#ff9a85');
  drawGlow(ctx, 'jade', span - 2, -1, 18, 0.85);
  dot(ctx, span - 2, -1, 2.8, '#a8f7dc');
  if (Math.sin(world.time * 6) > 0.2) drawGlow(ctx, 'warm', 0, tailY - 28, 12, 0.72);

  if (flight.parts.leftWing < 75) seg(ctx, -span * 0.58, -6, -span * 0.48, 8, '#1b140f', 2.2);
  if (flight.parts.rightWing < 75) seg(ctx, span * 0.58, -6, span * 0.48, 8, '#1b140f', 2.2);
  ctx.restore();
}

function drawPropBlur(ctx, x, y, radius, angle) {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, radius);
  g.addColorStop(0, 'rgba(246,224,178,0.32)');
  g.addColorStop(0.6, 'rgba(220,210,188,0.16)');
  g.addColorStop(1, 'rgba(220,210,188,0)');
  dot(ctx, 0, 0, radius, g);
  ctx.strokeStyle = 'rgba(255,244,214,0.36)';
  ctx.lineWidth = 2.4;
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, angle + off, angle + off + 0.85);
    ctx.stroke();
  }
  dot(ctx, 0, 0, 3.2, PALETTE.brassBright);
  ctx.restore();
}

function drawAtmosphere(ctx, world, flight, reach) {
  const count = Math.round((20 + reach.rainIntensity * 46) * (world.decision === 'press' ? 1.65 : 1));
  const slant = clamp(flight.crosswind * 2.2, -26, 26);
  const col = world.decision === 'press' ? 'rgba(186,226,222,0.22)' : 'rgba(176,214,210,0.14)';
  for (let i = 0; i < count; i += 1) {
    const sx = ((i * 197.3 + world.time * (140 + (i % 5) * 45) + slant * 20) % VIEW.width + VIEW.width) % VIEW.width;
    const sy = ((i * 113.7 + world.time * (380 + (i % 7) * 60)) % VIEW.height + VIEW.height) % VIEW.height;
    seg(ctx, sx, sy, sx + slant * 0.6, sy + 14 + (i % 4) * 7, col, 1.1);
  }
  const vig = ctx.createRadialGradient(VIEW.width * 0.5, VIEW.height * 0.45, VIEW.width * 0.26, VIEW.width * 0.5, VIEW.height * 0.5, VIEW.width * 0.65);
  vig.addColorStop(0, 'rgba(6,18,22,0)');
  vig.addColorStop(1, 'rgba(5,14,18,0.46)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

/** Embossed copper-and-slate Event Banner positioned cleanly above the lantern gate corridor. */
function drawEventBanner(ctx, banner) {
  const alpha = clamp(Math.min(banner.timer * 2.4, (banner.maxTimer - banner.timer) * 6 + 0.4), 0, 1);
  if (alpha <= 0.02) return;
  const cx = VIEW.width * 0.5;
  const y = VIEW.hudTop + 42;
  const w = Math.max(336, banner.text.length * 16 + 96);
  const h = banner.sub ? 52 : 38;
  const border = banner.tone === 'crimson' ? PALETTE.crimsonAlert : banner.tone === 'jade' ? PALETTE.jadeSafe : banner.tone === 'amber' ? PALETTE.amberWarn : PALETTE.brassBright;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(4,12,15,0.58)';
  ctx.beginPath();
  ctx.roundRect(cx - w * 0.5 + 3, y - h * 0.5 + 4, w, h, 6);
  ctx.fill();

  const bg = ctx.createLinearGradient(cx - w * 0.5, y - h * 0.5, cx + w * 0.5, y + h * 0.5);
  bg.addColorStop(0, 'rgba(20,34,38,0.94)');
  bg.addColorStop(0.5, 'rgba(28,46,50,0.95)');
  bg.addColorStop(1, 'rgba(18,30,34,0.94)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(cx - w * 0.5, y - h * 0.5, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(246,224,178,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(cx - w * 0.5 + 4, y - h * 0.5 + 4, w - 8, h - 8, 4);
  ctx.stroke();

  for (const s of [-1, 1]) {
    dot(ctx, cx + s * (w * 0.5 - 20), y, 5.5, border);
    dot(ctx, cx + s * (w * 0.5 - 20), y, 2.4, PALETTE.lanternCore);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 22px ${FONTS.serif}`;
  ctx.fillText(banner.text, cx, banner.sub ? y - 7 : y);
  if (banner.sub) {
    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = `700 11px ${FONTS.mono}`;
    ctx.fillText(banner.sub, cx, y + 14);
  }
  ctx.restore();
}

/** Miniature top-down aircraft silhouette used on Hangar & Title cards. */
export function drawAircraftIcon(ctx, aircraft, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const span = 28 * aircraft.wingspan;
  ctx.fillStyle = aircraft.wingColor;
  ctx.strokeStyle = PALETTE.inkDark;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-span, -6, span * 2, 10, 4);
  ctx.fill();
  ctx.stroke();
  if (aircraft.style === 'biplane') {
    ctx.fillStyle = shadeHex(aircraft.wingColor, -18);
    ctx.beginPath();
    ctx.roundRect(-span * 0.85, 2, span * 1.7, 7, 3);
    ctx.fill();
    ctx.stroke();
  }
  if (aircraft.style === 'twin') {
    ctx.fillStyle = PALETTE.copperMid;
    ctx.fillRect(-13, -11, 5, 12);
    ctx.fillRect(8, -11, 5, 12);
  }
  ctx.fillStyle = aircraft.fuselageColor;
  ctx.beginPath();
  ctx.ellipse(0, 2, 4.8, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = aircraft.wingColor;
  ctx.beginPath();
  ctx.roundRect(-10, 15, 20, 4.5, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.fillRect(-2.4, -5, 4.8, 6);
  ctx.restore();
}

function shadeHex(hex, delta) {
  const num = Number.parseInt(hex.slice(1), 16);
  return `rgb(${clamp(((num >> 16) & 255) + delta, 0, 255)},${clamp(((num >> 8) & 255) + delta, 0, 255)},${clamp((num & 255) + delta, 0, 255)})`;
}
