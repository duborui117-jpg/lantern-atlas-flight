// Riveted brass & rice-paper HUD renderer: top compass/sortie bar, left mission/fuel/damage/cargo panels,
// right valley mini-chart/wind-rose/telemetry/divert card, and bottom 7 brass instruments + lamps + radio log.
import { VIEW, PALETTE, FONTS, PARTS, FLIGHT_CFG } from './config.js';
import { clamp } from './rng.js';
import { sampleRiverX, getFloodMarginSeconds } from './world.js';
import { getEffectiveStallSpeed } from './flight.js';

/** Truncate text cleanly with ellipsis so it never overflows its container width. */
export function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 2 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

/** Draw a tactile rice-paper HUD panel with warm gradient, stitched inner border, fiber grain, and 4 corner brass rivets. */
export function drawPaperPanel(ctx, x, y, w, h, opts = {}) {
  const { dark = false, title = '', accent = PALETTE.brassMid } = opts;
  ctx.save();

  // Drop shadow
  ctx.fillStyle = 'rgba(4, 12, 16, 0.52)';
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 3, w, h, 5);
  ctx.fill();

  // Paper or dark-slate fill
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (dark) {
    grad.addColorStop(0, '#1b2c31');
    grad.addColorStop(1, '#101d21');
  } else {
    grad.addColorStop(0, PALETTE.paperLight);
    grad.addColorStop(0.55, PALETTE.paperMid);
    grad.addColorStop(1, PALETTE.paperAged);
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();

  // Subtle horizontal rice-paper fiber strokes
  if (!dark) {
    ctx.strokeStyle = 'rgba(139, 115, 82, 0.09)';
    ctx.lineWidth = 1;
    for (let fy = y + 9; fy < y + h - 6; fy += 11) {
      ctx.beginPath();
      ctx.moveTo(x + 6, fy);
      ctx.lineTo(x + w - 6, fy + ((fy % 2) ? 1 : -1));
      ctx.stroke();
    }
  }

  // Outer brass frame
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.stroke();

  // Stitched inner seam
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = dark ? 'rgba(227, 184, 112, 0.28)' : 'rgba(120, 94, 62, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 3);
  ctx.stroke();
  ctx.restore();

  // 4 corner brass rivets
  const rivets = [
    [x + 7, y + 7],
    [x + w - 7, y + 7],
    [x + 7, y + h - 7],
    [x + w - 7, y + h - 7],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = PALETTE.brassDark;
    ctx.beginPath();
    ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.brassBright;
    ctx.beginPath();
    ctx.arc(rx - 0.6, ry - 0.6, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional inked header bar
  if (title) {
    ctx.fillStyle = dark ? PALETTE.brassBright : PALETTE.inkDark;
    ctx.font = `700 10.5px ${FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(fitText(ctx, title, w - 26), x + 13, y + 8);
    ctx.strokeStyle = dark ? 'rgba(227, 184, 112, 0.35)' : 'rgba(110, 84, 52, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 11, y + 22);
    ctx.lineTo(x + w - 11, y + 22);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw a clickable riveted brass button and register its hit rect into `hits`. */
export function drawBrassButton(ctx, rect, label, sub, opts = {}, hits = null) {
  const { primary = false, active = false, disabled = false, id = '' } = opts;
  ctx.save();
  const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  if (disabled) {
    grad.addColorStop(0, '#363b3c');
    grad.addColorStop(1, '#232829');
  } else if (primary) {
    grad.addColorStop(0, '#d89b4b');
    grad.addColorStop(0.5, '#b67532');
    grad.addColorStop(1, '#844e1c');
  } else if (active) {
    grad.addColorStop(0, '#2a585a');
    grad.addColorStop(1, '#193b3e');
  } else {
    grad.addColorStop(0, '#23363b');
    grad.addColorStop(1, '#152327');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 5);
  ctx.fill();

  ctx.strokeStyle = disabled ? '#575e60' : primary ? PALETTE.lanternCore : PALETTE.brassBright;
  ctx.lineWidth = primary ? 2 : 1.4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = disabled ? '#8d9395' : primary ? PALETTE.inkDark : PALETTE.paperLight;
  ctx.font = `700 ${rect.h >= 40 ? 14 : 12}px ${FONTS.serif}`;
  ctx.fillText(fitText(ctx, label, rect.w - 16), rect.x + rect.w * 0.5, sub ? rect.y + rect.h * 0.37 : rect.y + rect.h * 0.5);

  if (sub) {
    ctx.fillStyle = disabled ? '#787e80' : primary ? '#34220f' : PALETTE.brassBright;
    ctx.font = `700 10px ${FONTS.mono}`;
    ctx.fillText(fitText(ctx, sub, rect.w - 14), rect.x + rect.w * 0.5, rect.y + rect.h * 0.72);
  }
  ctx.restore();

  if (hits && !disabled && id) {
    hits.push({ ...rect, id });
  }
}

/** Draw the full 4-sided cockpit & atlas HUD. Returns clickable HUD hit regions (e.g. divert card & utility icons). */
export function drawHud(ctx, world, flight, mission, opts = {}) {
  const hits = [];

  drawTopBar(ctx, world, flight, mission);
  drawLeftColumn(ctx, world, flight, mission);
  drawRightColumn(ctx, world, flight, mission);
  if (world.decisionActive) {
    drawDivertCard(ctx, world, flight, hits);
  }
  drawBottomConsole(ctx, world, flight, mission, opts, hits);

  return hits;
}

/** Top Bar: Sortie info (left), scrolling Heading Tape (center), Flood Clock + Score + Streak (right). */
function drawTopBar(ctx, world, flight, mission) {
  const h = VIEW.hudTop;
  const w = VIEW.width;

  ctx.save();
  // Dark lacquered timber & brass top header plate
  const barGrad = ctx.createLinearGradient(0, 0, 0, h);
  barGrad.addColorStop(0, '#142327');
  barGrad.addColorStop(1, '#0c171b');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, w, h);

  // Lower brass trim molding
  ctx.fillStyle = PALETTE.brassMid;
  ctx.fillRect(0, h - 3, w, 3);
  ctx.fillStyle = PALETTE.brassBright;
  ctx.fillRect(0, h - 3, w, 1);

  // LEFT: Sortie Code, Route Name, Flood Reach
  drawPaperPanel(ctx, 8, 6, 366, 43, { accent: PALETTE.brassMid });
  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 13px ${FONTS.serif}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(fitText(ctx, `SORTIE ${world.sortie.code} · ${world.sortie.name}`, 344), 19, 12);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `700 10px ${FONTS.mono}`;
  ctx.fillText(fitText(ctx, `CH.${world.sortie.chapter + 1} ${world.sortie.chapterName.toUpperCase()} · ${world.reach.name.toUpperCase()}`, 344), 19, 30);

  // CENTER: Scrolling Compass Heading Tape
  const tapeX = 392;
  const tapeW = 496;
  const tapeY = 7;
  const tapeH = 41;
  ctx.fillStyle = '#0a1417';
  ctx.beginPath();
  ctx.roundRect(tapeX, tapeY, tapeW, tapeH, 4);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brassMid;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const headingDeg = ((flight.heading * 180) / Math.PI + 360) % 360;
  // Bearing toward active strip
  const dxStrip = world.activeStrip.x - flight.x;
  const dzStrip = Math.max(10, world.activeStrip.z - flight.z);
  const stripBearingDeg = ((Math.atan2(dxStrip, dzStrip) * 180) / Math.PI + 360) % 360;

  ctx.save();
  ctx.beginPath();
  ctx.rect(tapeX + 4, tapeY + 2, tapeW - 8, tapeH - 4);
  ctx.clip();

  const pxPerDeg = 4.4;
  const centerX = tapeX + tapeW * 0.5;
  const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

  for (let offset = -60; offset <= 60; offset += 5) {
    const rawDeg = Math.round(headingDeg / 5) * 5 + offset;
    const normDeg = ((rawDeg % 360) + 360) % 360;
    const diff = rawDeg - headingDeg;
    const x = centerX + diff * pxPerDeg;
    const isMajor = normDeg % 15 === 0;
    const isCard = cardinals[normDeg] !== undefined;

    ctx.strokeStyle = isCard ? PALETTE.lanternWarm : isMajor ? PALETTE.brassBright : 'rgba(227, 184, 112, 0.38)';
    ctx.lineWidth = isCard ? 2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, tapeY + tapeH - 2);
    ctx.lineTo(x, tapeY + tapeH - (isCard ? 14 : isMajor ? 10 : 6));
    ctx.stroke();

    if (isCard || normDeg % 30 === 0) {
      ctx.fillStyle = isCard ? PALETTE.lanternCore : PALETTE.paperMid;
      ctx.font = `700 ${isCard ? 11.5 : 9.5}px ${FONTS.mono}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(cardinals[normDeg] ?? String(normDeg).padStart(3, '0'), x, tapeY + 6);
    }
  }

  // Target Strip Bearing Bug (emerald diamond on compass tape)
  let bearDiff = ((stripBearingDeg - headingDeg + 540) % 360) - 180;
  const bugX = clamp(centerX + bearDiff * pxPerDeg, tapeX + 12, tapeX + tapeW - 12);
  ctx.fillStyle = PALETTE.jadeSafe;
  ctx.beginPath();
  ctx.moveTo(bugX, tapeY + 4);
  ctx.lineTo(bugX + 5, tapeY + 10);
  ctx.lineTo(bugX, tapeY + 16);
  ctx.lineTo(bugX - 5, tapeY + 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Center Brass Lubber Triangle & Exact Heading Box
  ctx.fillStyle = PALETTE.brassBright;
  ctx.beginPath();
  ctx.moveTo(centerX, tapeY + tapeH - 13);
  ctx.lineTo(centerX - 6, tapeY + tapeH - 2);
  ctx.lineTo(centerX + 6, tapeY + tapeH - 2);
  ctx.closePath();
  ctx.fill();

  const hdgText = `${String(Math.round(headingDeg)).padStart(3, '0')}°`;
  ctx.fillStyle = '#18272b';
  ctx.fillRect(centerX - 24, tapeY + 2, 48, 16);
  ctx.strokeStyle = PALETTE.brassBright;
  ctx.lineWidth = 1;
  ctx.strokeRect(centerX - 24, tapeY + 2, 48, 16);
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 10.5px ${FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(hdgText, centerX, tapeY + 10);

  // RIGHT: Flood Countdown, Score, Streak & Multiplier
  drawPaperPanel(ctx, 904, 6, 368, 43, { accent: PALETTE.brassMid });
  const floodSec = Math.max(0, Math.ceil(getFloodMarginSeconds(world)));
  const fm = Math.floor(floodSec / 60);
  const fs = floodSec % 60;
  const floodStr = `${String(fm).padStart(2, '0')}:${String(fs).padStart(2, '0')}`;
  const floodAlert = floodSec <= 20;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = floodAlert ? PALETTE.crimsonAlert : PALETTE.inkSoft;
  ctx.font = `700 9.5px ${FONTS.mono}`;
  ctx.fillText('FLOOD ETA', 917, 11);
  ctx.fillStyle = floodAlert ? PALETTE.crimsonAlert : PALETTE.inkDark;
  ctx.font = `700 16px ${FONTS.mono}`;
  ctx.fillText(floodStr, 917, 24);

  // Vertical divider
  ctx.strokeStyle = 'rgba(110, 84, 52, 0.35)';
  ctx.beginPath();
  ctx.moveTo(996, 12);
  ctx.lineTo(996, 43);
  ctx.moveTo(1118, 12);
  ctx.lineTo(1118, 43);
  ctx.stroke();

  // Score
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `700 9.5px ${FONTS.mono}`;
  ctx.fillText('SCORE', 1006, 11);
  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 16px ${FONTS.mono}`;
  ctx.fillText(mission.score.toLocaleString('en-US'), 1006, 24);

  // Streak & Multiplier badge
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `700 9.5px ${FONTS.mono}`;
  ctx.fillText('STREAK', 1128, 11);
  ctx.fillStyle = mission.streak >= 3 ? '#a8531b' : PALETTE.inkDark;
  ctx.font = `700 15px ${FONTS.mono}`;
  ctx.fillText(`x${mission.streak} CLEAN`, 1128, 25);

  if (mission.multiplier > 1.01) {
    ctx.fillStyle = PALETTE.amberWarn;
    ctx.beginPath();
    ctx.roundRect(1214, 14, 48, 24, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 11px ${FONTS.mono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`x${mission.multiplier.toFixed(1)}`, 1238, 26);
  }
  ctx.restore();
}

/** Left Column: Mission Checklist, Fuel & Bingo, Per-Part Damage, and Cargo/Mail State. */
function drawLeftColumn(ctx, world, flight, mission) {
  const x = 8;
  const w = 198;

  // 1. Mission Checklist Panel (y: 62..204, h: 142)
  drawPaperPanel(ctx, x, 62, w, 142, { title: 'POST CHECKLIST' });
  const activeGates = world.gates.filter((g) => g.active);
  const passedGates = mission.gatesClean + mission.gatesGood;
  const distToStrip = Math.max(0, Math.round(world.activeStrip.z - flight.z));

  const checks = [
    { done: passedGates >= Math.ceil(activeGates.length * 0.5), label: `Lantern Gates ${passedGates}/${activeGates.length}` },
    { done: world.decision === 'divert' || world.decision === 'press', label: world.decision === 'divert' ? 'Route: Divert Near' : world.decision === 'press' ? 'Route: Press x1.6' : 'Flood Call Pending' },
    { done: flight.gearDown, label: flight.gearDown ? 'Landing Gear: Down' : 'Drop Gear [G] Final' },
    { done: distToStrip < 750 && flight.flaps > 0, label: `Flaps Stage ${flight.flaps}/3 [F]` },
    { done: flight.landed, label: `${fitText(ctx, world.activeStrip.name, 126)}` },
  ];

  ctx.save();
  for (let i = 0; i < checks.length; i += 1) {
    const c = checks[i];
    const cy = 90 + i * 21;
    // Inked check box
    ctx.strokeStyle = PALETTE.inkMid;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 13, cy, 11, 11);
    if (c.done) {
      ctx.strokeStyle = PALETTE.jadeSoft;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 15, cy + 6);
      ctx.lineTo(x + 18, cy + 9);
      ctx.lineTo(x + 23, cy + 2);
      ctx.stroke();
    }
    ctx.fillStyle = c.done ? PALETTE.inkDark : PALETTE.inkMid;
    ctx.font = `700 10.5px ${FONTS.sans}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitText(ctx, c.label, w - 42), x + 30, cy + 6);
  }
  ctx.restore();

  // 2. Fuel & Bingo Panel (y: 210..308, h: 98)
  const fuelRatio = clamp(flight.fuel / Math.max(1, flight.maxFuel), 0, 1);
  const isBingo = fuelRatio <= FLIGHT_CFG.bingoRatio;
  drawPaperPanel(ctx, x, 210, w, 98, {
    title: 'FUEL RESERVE',
    accent: isBingo ? PALETTE.crimsonAlert : PALETTE.brassMid,
  });

  ctx.save();
  const bx = x + 14;
  const by = 242;
  const bw = w - 28;
  const bh = 16;
  ctx.fillStyle = '#251e16';
  ctx.fillRect(bx, by, bw, bh);

  // Bingo red reserve zone marker
  ctx.fillStyle = 'rgba(194, 73, 54, 0.32)';
  ctx.fillRect(bx, by, bw * FLIGHT_CFG.bingoRatio, bh);

  const barColor = isBingo ? PALETTE.crimsonAlert : fuelRatio < 0.42 ? PALETTE.amberWarn : PALETTE.jadeSafe;
  ctx.fillStyle = barColor;
  ctx.fillRect(bx + 1, by + 1, (bw - 2) * fuelRatio, bh - 2);
  ctx.strokeStyle = PALETTE.brassDark;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(bx, by, bw, bh);

  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 11px ${FONTS.mono}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`${Math.round(flight.fuel)}L / ${Math.round(flight.maxFuel)}L`, bx, by + 22);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText(`${flight.fuelBurnPerSec.toFixed(1)} L/s`, bx + bw, by + 22);

  if (isBingo) {
    ctx.fillStyle = PALETTE.crimsonAlert;
    ctx.beginPath();
    ctx.roundRect(bx, by + 40, bw, 18, 3);
    ctx.fill();
    ctx.fillStyle = PALETTE.paperLight;
    ctx.font = `700 10.5px ${FONTS.mono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BINGO FUEL · LEAN MIX', bx + bw * 0.5, by + 49);
  } else {
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = `700 10px ${FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.fillText(`ENDURANCE ~${Math.round(flight.fuel / Math.max(0.2, flight.fuelBurnPerSec))}s`, bx, by + 42);
  }
  ctx.restore();

  // 3. Per-Part Airframe Damage Panel (y: 314..512, h: 198)
  drawPaperPanel(ctx, x, 314, w, 198, { title: 'AIRFRAME INTEGRITY' });
  ctx.save();
  // Mini top-down blueprint schematic on left side of panel
  const sx = x + 36;
  const sy = 376;
  const partCol = (hp) => (hp >= 78 ? PALETTE.jadeSafe : hp >= 45 ? PALETTE.amberWarn : PALETTE.crimsonAlert);
  const p = flight.parts;

  // Wings
  ctx.fillStyle = partCol(p.leftWing);
  ctx.fillRect(sx - 24, sy - 6, 21, 9);
  ctx.fillStyle = partCol(p.rightWing);
  ctx.fillRect(sx + 3, sy - 6, 21, 9);
  // Engine nose
  ctx.fillStyle = partCol(p.engine);
  ctx.fillRect(sx - 5, sy - 24, 10, 14);
  // Fuselage core
  ctx.fillStyle = PALETTE.inkMid;
  ctx.fillRect(sx - 4, sy - 10, 8, 28);
  // Tail
  ctx.fillStyle = partCol(p.tail);
  ctx.fillRect(sx - 12, sy + 16, 24, 6);
  // Flaps & Gear pips
  ctx.fillStyle = partCol(p.flaps);
  ctx.fillRect(sx - 17, sy + 3, 12, 3);
  ctx.fillRect(sx + 5, sy + 3, 12, 3);
  ctx.fillStyle = partCol(p.gear);
  ctx.beginPath();
  ctx.arc(sx - 9, sy - 9, 3, 0, Math.PI * 2);
  ctx.arc(sx + 9, sy - 9, 3, 0, Math.PI * 2);
  ctx.fill();

  // All 6 parts status bars
  for (let i = 0; i < PARTS.length; i += 1) {
    const part = PARTS[i];
    const hp = Math.round(flight.parts[part.id]);
    const py = 344 + i * 26;
    const rx = x + 70;
    const rw = w - 82;

    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 9.5px ${FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(part.label, rx, py);
    ctx.textAlign = 'right';
    ctx.fillStyle = hp < 75 ? PALETTE.crimsonAlert : PALETTE.inkSoft;
    ctx.fillText(hp < 75 ? `${hp}% ${part.effect.slice(0, 6)}` : `${hp}%`, rx + rw, py);

    ctx.fillStyle = '#2d251c';
    ctx.fillRect(rx, py + 12, rw, 7);
    ctx.fillStyle = partCol(hp);
    ctx.fillRect(rx + 1, py + 13, ((rw - 2) * hp) / 100, 5);
  }
  ctx.restore();

  // 4. Cargo / Mail State Panel (y: 518..602, h: 84)
  drawPaperPanel(ctx, x, 518, w, 84, { title: 'POST SACKS & SEAL' });
  ctx.save();
  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 12px ${FONTS.serif}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`${mission.mailIntact} / ${mission.mailTotal} Sealed Sacks`, x + 14, 546);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `700 9px ${FONTS.mono}`;
  ctx.fillText(fitText(ctx, `CRAFT: ${world.profile.name}`, w - 58), x + 14, 565);
  ctx.fillText(fitText(ctx, `POST BOUNTY: ${world.sortie.reward} CR`, w - 58), x + 14, 581);

  // Wax crimson post seal emblem
  ctx.fillStyle = mission.mailIntact === mission.mailTotal ? PALETTE.crimsonAlert : PALETTE.amberWarn;
  ctx.beginPath();
  ctx.arc(x + w - 24, 564, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brassBright;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = PALETTE.paperLight;
  ctx.font = `700 10px ${FONTS.serif}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(mission.mailIntact === mission.mailTotal ? 'DRY' : 'WET', x + w - 24, 564);
  ctx.restore();
}

/** Right Column: Lantern Atlas Mini-Chart, Wind Rose + X-WIND, and Digital Flight Telemetry. */
function drawRightColumn(ctx, world, flight, mission) {
  const x = VIEW.width - VIEW.hudRight + 10; // 1064
  const w = 208;

  // 1. Valley Mini-Chart (y: 62..346, h: 284)
  drawPaperPanel(ctx, x, 62, w, 284, { title: 'VALLEY FLOOD CHART' });
  const mx = x + 12;
  const my = 88;
  const mw = w - 24;
  const mh = 228;

  ctx.save();
  // Aged chart inset paper
  ctx.fillStyle = '#ddd0b2';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = PALETTE.paperStitch;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(mx, my, mw, mh);

  ctx.beginPath();
  ctx.rect(mx + 1, my + 1, mw - 2, mh - 2);
  ctx.clip();

  const maxZ = world.sortie.distance + 420;
  const mapY = (z) => my + mh - 12 - (z / maxZ) * (mh - 24);
  const mapX = (wx) => mx + mw * 0.5 + (wx / 320) * (mw * 0.44);

  // Subtle topographic contour lines
  ctx.strokeStyle = 'rgba(130, 108, 76, 0.25)';
  ctx.lineWidth = 1;
  for (let side of [-1, 1]) {
    for (let ring of [64, 118]) {
      ctx.beginPath();
      for (let z = 0; z <= maxZ; z += 120) {
        const px = mapX(sampleRiverX(world, z) + side * ring);
        const py = mapY(z);
        if (z === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  // Winding river ribbon
  ctx.strokeStyle = '#386f73';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let z = 0; z <= maxZ; z += 90) {
    const px = mapX(sampleRiverX(world, z));
    const py = mapY(z);
    if (z === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // ADVANCING FLOOD FRONT WASH (descends from top of chart closing Main Strip then Divert Strip!)
  const floodY = clamp(mapY(world.floodZ), my, my + mh);
  if (floodY > my) {
    const floodGrad = ctx.createLinearGradient(0, my, 0, floodY);
    floodGrad.addColorStop(0, 'rgba(24, 72, 76, 0.78)');
    floodGrad.addColorStop(0.85, 'rgba(42, 114, 112, 0.62)');
    floodGrad.addColorStop(1, 'rgba(132, 206, 196, 0.85)');
    ctx.fillStyle = floodGrad;
    ctx.fillRect(mx, my, mw, floodY - my);

    // Bright wavy foam bore crest line
    ctx.strokeStyle = '#dff5ef';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let cx = mx; cx <= mx + mw; cx += 6) {
      const wy = floodY + Math.sin(cx * 0.14 + world.time * 4.5) * 2.2;
      if (cx === mx) ctx.moveTo(cx, wy);
      else ctx.lineTo(cx, wy);
    }
    ctx.stroke();

    // Flood Front label
    ctx.fillStyle = '#0e282b';
    ctx.fillRect(mx + 4, Math.max(my + 3, floodY - 16), 80, 13);
    ctx.fillStyle = PALETTE.floodFoam;
    ctx.font = `700 8.5px ${FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('FLOOD FRONT', mx + 8, Math.max(my + 9.5, floodY - 9.5));
  }

  // Lantern Gates plotted along the valley
  for (const g of world.gates) {
    if (!g.active) continue;
    const gx = mapX(g.x);
    const gy = mapY(g.z);
    if (g.status === 'upcoming') {
      ctx.fillStyle = g.isBonus ? PALETTE.lanternVermilion : PALETTE.amberWarn;
      ctx.beginPath();
      ctx.arc(gx, gy, g.index === mission.nextGateIdx ? 4.2 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.inkDark;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else {
      ctx.fillStyle = g.status === 'clean' || g.status === 'good' ? PALETTE.jadeSoft : '#8d4336';
      ctx.fillRect(gx - 2, gy - 2, 4, 4);
    }
  }

  // Divert Strip & Main Strip markers
  for (const strip of [world.divertStrip, world.mainStrip]) {
    const sx = mapX(strip.x);
    const sy = mapY(strip.z);
    const active = world.activeStrip === strip;
    ctx.fillStyle = strip.closed ? PALETTE.crimsonAlert : active ? PALETTE.jadeSafe : PALETTE.inkMid;
    ctx.fillRect(sx - 4, sy - 8, 8, 16);
    ctx.strokeStyle = PALETTE.paperLight;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx - 4, sy - 8, 8, 16);

    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 8.5px ${FONTS.mono}`;
    ctx.textAlign = sx > mx + mw * 0.55 ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    const lx = sx > mx + mw * 0.55 ? sx - 7 : sx + 7;
    ctx.fillText(strip.isDivert ? 'DIVERT' : 'MAIN', lx, sy);
  }

  // Player aircraft icon & heading vector
  const px = mapX(flight.x);
  const py = mapY(flight.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(flight.heading);
  ctx.strokeStyle = 'rgba(31, 24, 17, 0.55)';
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -24);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = PALETTE.crimsonAlert;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(6, 4);
  ctx.lineTo(0, 1.5);
  ctx.lineTo(-6, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.paperLight;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Chart legend strip
  const distKm = Math.max(0, (world.activeStrip.z - flight.z) / 1000).toFixed(2);
  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 10px ${FONTS.mono}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`STRIP DIST: ${distKm} KM`, mx, my + mh + 7);

  // 2. Wind Rose & X-WIND Panel (y: 352..474, h: 122)
  drawPaperPanel(ctx, x, 352, w, 122, { title: 'TERRACE WIND ROSE' });
  const wrX = x + 52;
  const wrY = 422;
  const wrR = 34;

  ctx.save();
  // Brass ring & compass dial
  ctx.fillStyle = '#152529';
  ctx.beginPath();
  ctx.arc(wrX, wrY, wrR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brassMid;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cardinal ticks
  ctx.fillStyle = PALETTE.paperMid;
  ctx.font = `700 8px ${FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', wrX, wrY - wrR + 7);
  ctx.fillText('S', wrX, wrY + wrR - 7);
  ctx.fillText('E', wrX + wrR - 7, wrY);
  ctx.fillText('W', wrX - wrR + 7, wrY);

  // Tiny center plane nose-up silhouette
  ctx.strokeStyle = 'rgba(243, 234, 213, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(wrX, wrY - 9);
  ctx.lineTo(wrX, wrY + 9);
  ctx.moveTo(wrX - 10, wrY);
  ctx.lineTo(wrX + 10, wrY);
  ctx.stroke();

  // Live Wind Vector Arrow pointing in direction wind pushes aircraft
  const xwKt = Math.round(Math.abs(flight.crosswind) * FLIGHT_CFG.speedToKnots);
  const wDir = flight.crosswind >= 0 ? 1 : -1;
  const arrowLen = clamp(10 + xwKt * 1.1, 10, wrR - 9);
  ctx.strokeStyle = xwKt >= 14 ? PALETTE.amberWarn : PALETTE.lanternWarm;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(wrX - wDir * arrowLen, wrY);
  ctx.lineTo(wrX + wDir * arrowLen, wrY);
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(wrX + wDir * (arrowLen + 4), wrY);
  ctx.lineTo(wrX + wDir * (arrowLen - 4), wrY - 4);
  ctx.lineTo(wrX + wDir * (arrowLen - 4), wrY + 4);
  ctx.closePath();
  ctx.fill();

  // Numeric X-WIND readout beside rose
  const tx = x + 98;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `700 9.5px ${FONTS.mono}`;
  ctx.fillText('X-WIND', tx, 384);
  ctx.fillStyle = xwKt >= 14 ? PALETTE.crimsonAlert : PALETTE.inkDark;
  ctx.font = `700 17px ${FONTS.mono}`;
  ctx.fillText(`${xwKt} KT ${wDir > 0 ? 'R' : 'L'}`, tx, 398);

  const gustKt = Math.round(flight.gustMag * FLIGHT_CFG.speedToKnots);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `700 9.5px ${FONTS.mono}`;
  ctx.fillText(`GUST +${gustKt} KT`, tx, 424);
  // Gust bar
  ctx.fillStyle = '#2a221a';
  ctx.fillRect(tx, 439, 96, 8);
  ctx.fillStyle = gustKt > 6 ? PALETTE.amberWarn : PALETTE.jadeSafe;
  ctx.fillRect(tx + 1, 440, clamp(gustKt / 14, 0, 1) * 94, 6);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `700 9px ${FONTS.mono}`;
  ctx.fillText(world.decision === 'press' ? 'SQUALL ACTIVE' : 'TERRACE DRIFT', tx, 452);
  ctx.restore();

  // 3. Flight Telemetry Readout Panel (y: 480..602, h: 122)
  drawPaperPanel(ctx, x, 480, w, 122, { title: 'FLIGHT TELEMETRY' });
  const altFt = Math.max(0, Math.round(flight.y * FLIGHT_CFG.altToFeet));
  const iasKt = Math.round(flight.airspeed * FLIGHT_CFG.speedToKnots);
  const vsFpm = Math.round(flight.vy * FLIGHT_CFG.vsToFpm);
  const stallKt = Math.round(getEffectiveStallSpeed(flight, world.profile) * FLIGHT_CFG.speedToKnots);

  const rows = [
    { k: 'ALTITUDE', v: `${altFt} FT`, warn: flight.y < 14 },
    { k: 'AIRSPEED', v: `${iasKt} KT`, warn: flight.stallWarning },
    { k: 'VERT SPD', v: `${vsFpm >= 0 ? '+' : ''}${vsFpm} FPM`, warn: vsFpm < -850 },
    { k: 'STALL Vso', v: `${stallKt} KT`, warn: flight.stalling },
  ];
  ctx.save();
  for (let i = 0; i < rows.length; i += 1) {
    const ry = 508 + i * 22;
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = `700 10px ${FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(rows[i].k, x + 14, ry);
    ctx.fillStyle = rows[i].warn ? PALETTE.crimsonAlert : PALETTE.inkDark;
    ctx.font = `700 12.5px ${FONTS.mono}`;
    ctx.textAlign = 'right';
    ctx.fillText(rows[i].v, x + w - 14, ry - 1);
  }
  ctx.restore();
}

/** Mid-route Divert-or-Press Decision Card rendered beside the chart (clear of aircraft & gates). */
function drawDivertCard(ctx, world, flight, hits) {
  const w = 314;
  const h = 236;
  const x = VIEW.width - VIEW.hudRight - w - 10; // 730
  const y = 356;

  drawPaperPanel(ctx, x, y, w, h, {
    title: 'FLOOD DISPATCH · DECISION REQUIRED',
    accent: PALETTE.amberWarn,
  });

  const pressSpeed = world.floodSpeedBase * 1.26;
  const mainEta = Math.max(0, Math.round((world.floodZ - (world.mainStrip.z + 25)) / pressSpeed));
  const divertEta = Math.max(0, Math.round((world.floodZ - (world.divertStrip.z + 25)) / world.floodSpeedBase));
  const divertDist = Math.max(0, Math.round(world.divertStrip.z - flight.z));
  const mainDist = Math.max(0, Math.round(world.mainStrip.z - flight.z));

  ctx.save();
  ctx.fillStyle = PALETTE.inkMid;
  ctx.font = `700 10.5px ${FONTS.sans}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('Flood bore closing valley strips. Choose route:', x + 14, y + 29);

  // Option 1: Divert to Near Strip
  const btn1 = { x: x + 14, y: y + 49, w: w - 28, h: 78 };
  ctx.fillStyle = '#1b3536';
  ctx.beginPath();
  ctx.roundRect(btn1.x, btn1.y, btn1.w, btn1.h, 5);
  ctx.fill();
  ctx.strokeStyle = PALETTE.jadeSafe;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = PALETTE.jadeSafe;
  ctx.fillRect(btn1.x + 8, btn1.y + 8, 24, 24);
  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 15px ${FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('1', btn1.x + 20, btn1.y + 20);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.paperLight;
  ctx.font = `700 13px ${FONTS.serif}`;
  ctx.fillText('DIVERT TO NEAR STRIP', btn1.x + 40, btn1.y + 9);
  ctx.fillStyle = '#a8e2ce';
  ctx.font = `700 10px ${FONTS.mono}`;
  ctx.fillText(`SAFE DELIVERY · x1.0 · ${divertDist}m AHEAD`, btn1.x + 40, btn1.y + 28);
  ctx.fillStyle = PALETTE.paperMid;
  ctx.font = `400 10.5px ${FONTS.sans}`;
  ctx.fillText(`Amber spur strip open (~${divertEta}s flood margin).`, btn1.x + 12, btn1.y + 49);
  hits.push({ ...btn1, id: 'decision_divert' });

  // Option 2: Press Through for Bonus Gates x1.6
  const btn2 = { x: x + 14, y: y + 137, w: w - 28, h: 84 };
  ctx.fillStyle = '#332116';
  ctx.beginPath();
  ctx.roundRect(btn2.x, btn2.y, btn2.w, btn2.h, 5);
  ctx.fill();
  ctx.strokeStyle = PALETTE.amberWarn;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = PALETTE.amberWarn;
  ctx.fillRect(btn2.x + 8, btn2.y + 8, 24, 24);
  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 15px ${FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('2', btn2.x + 20, btn2.y + 20);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 13px ${FONTS.serif}`;
  ctx.fillText('PRESS THROUGH FLOOD · x1.6', btn2.x + 40, btn2.y + 9);
  ctx.fillStyle = '#f8c373';
  ctx.font = `700 10px ${FONTS.mono}`;
  ctx.fillText(`BONUS GATES · ${mainDist}m · ~${mainEta}s ETA`, btn2.x + 40, btn2.y + 28);
  ctx.fillStyle = PALETTE.paperMid;
  ctx.font = `400 10.5px ${FONTS.sans}`;
  ctx.fillText('Crosswind gusts +38%, flood bore surges faster!', btn2.x + 12, btn2.y + 49);
  ctx.fillStyle = '#f2b86d';
  ctx.font = `700 9.5px ${FONTS.mono}`;
  ctx.fillText('PRESS [1] OR [2]  (OR CLICK CARD)', btn2.x + 12, btn2.y + 66);
  hits.push({ ...btn2, id: 'decision_press' });

  ctx.restore();
}

/** Bottom Console: 7 round brass instruments + 6 indicator jewel lamps + full-width Radio Dispatch line. */
function drawBottomConsole(ctx, world, flight, mission, opts, hits) {
  const y = VIEW.height - VIEW.hudBottom; // 608
  const h = VIEW.hudBottom;
  const w = VIEW.width;

  ctx.save();
  // Riveted copper-and-ebony instrument console plate
  const plateGrad = ctx.createLinearGradient(0, y, 0, VIEW.height);
  plateGrad.addColorStop(0, '#1a282c');
  plateGrad.addColorStop(0.2, '#121d20');
  plateGrad.addColorStop(1, '#0b1316');
  ctx.fillStyle = plateGrad;
  ctx.fillRect(0, y, w, h);

  // Top brass bezel rail
  ctx.fillStyle = PALETTE.brassMid;
  ctx.fillRect(0, y, w, 3);
  ctx.fillStyle = PALETTE.brassBright;
  ctx.fillRect(0, y, w, 1);

  // 7 Round Brass Instruments evenly spaced across left-center
  const gaugeY = y + 46;
  const gaugeR = 37;
  const startX = 64;
  const stepX = 124;

  const iasKt = flight.airspeed * FLIGHT_CFG.speedToKnots;
  const altFt = Math.max(0, flight.y * FLIGHT_CFG.altToFeet);
  const hdgDeg = ((flight.heading * 180) / Math.PI + 360) % 360;
  const vsFpm = flight.vy * FLIGHT_CFG.vsToFpm;
  const fuelPct = clamp((flight.fuel / Math.max(1, flight.maxFuel)) * 100, 0, 100);
  const floodSec = Math.max(0, getFloodMarginSeconds(world));
  const floodPressure = clamp(1 - floodSec / 75, 0, 1); // 0 safe -> 1 imminent closure

  // 1. AIRSPEED
  drawBrassDial(ctx, startX + stepX * 0, gaugeY, gaugeR, {
    label: 'AIRSPEED',
    unit: 'KT',
    valueText: `${Math.round(iasKt)}`,
    norm: clamp((iasKt - 20) / 140, 0, 1),
    arcs: [
      { from: 0, to: 0.24, color: PALETTE.crimsonAlert },
      { from: 0.24, to: 0.42, color: PALETTE.paperLight },
      { from: 0.42, to: 0.85, color: PALETTE.jadeSafe },
      { from: 0.85, to: 1.0, color: PALETTE.amberWarn },
    ],
    ticks: 8,
  });

  // 2. ALTITUDE
  drawBrassDial(ctx, startX + stepX * 1, gaugeY, gaugeR, {
    label: 'ALTITUDE',
    unit: 'FT',
    valueText: `${Math.round(altFt)}`,
    norm: clamp(altFt / 800, 0, 1),
    secondaryNorm: (altFt % 200) / 200,
    arcs: [
      { from: 0, to: 0.14, color: PALETTE.amberWarn },
      { from: 0.14, to: 1.0, color: PALETTE.jadeSoft },
    ],
    ticks: 8,
  });

  // 3. HEADING
  drawHeadingDial(ctx, startX + stepX * 2, gaugeY, gaugeR, hdgDeg);

  // 4. VERTICAL SPEED
  drawBrassDial(ctx, startX + stepX * 3, gaugeY, gaugeR, {
    label: 'VERT SPD',
    unit: 'FPM',
    valueText: `${vsFpm >= 0 ? '+' : ''}${Math.round(vsFpm / 50) * 50}`,
    norm: clamp((vsFpm + 1800) / 3600, 0, 1),
    arcs: [
      { from: 0, to: 0.22, color: PALETTE.crimsonAlert },
      { from: 0.22, to: 0.78, color: PALETTE.jadeSafe },
      { from: 0.78, to: 1.0, color: PALETTE.amberWarn },
    ],
    ticks: 8,
  });

  // 5. THROTTLE
  drawBrassDial(ctx, startX + stepX * 4, gaugeY, gaugeR, {
    label: 'THROTTLE',
    unit: '%',
    valueText: `${Math.round(flight.throttle * 100)}`,
    norm: flight.throttle,
    arcs: [
      { from: 0, to: 0.78, color: PALETTE.jadeSafe },
      { from: 0.78, to: 1.0, color: PALETTE.amberWarn },
    ],
    ticks: 6,
  });

  // 6. FUEL
  drawBrassDial(ctx, startX + stepX * 5, gaugeY, gaugeR, {
    label: 'FUEL',
    unit: '%',
    valueText: `${Math.round(fuelPct)}`,
    norm: fuelPct / 100,
    arcs: [
      { from: 0, to: 0.22, color: PALETTE.crimsonAlert },
      { from: 0.22, to: 0.45, color: PALETTE.amberWarn },
      { from: 0.45, to: 1.0, color: PALETTE.jadeSafe },
    ],
    ticks: 6,
  });

  // 7. FLOOD GAUGE
  drawBrassDial(ctx, startX + stepX * 6, gaugeY, gaugeR, {
    label: 'FLOOD',
    unit: 'SEC',
    valueText: `${Math.round(floodSec)}s`,
    norm: floodPressure,
    arcs: [
      { from: 0, to: 0.45, color: PALETTE.jadeSafe },
      { from: 0.45, to: 0.74, color: PALETTE.amberWarn },
      { from: 0.74, to: 1.0, color: PALETTE.crimsonAlert },
    ],
    ticks: 6,
  });

  // Indicator Lamps Bank (x: 866..1268, y: 616..686)
  const lamps = [
    { label: `FLAPS ${flight.flaps}`, on: flight.flaps > 0, color: PALETTE.lanternWarm, key: 'F', id: 'hud_flaps' },
    { label: flight.gearDown ? 'GEAR DN' : 'GEAR UP', on: flight.gearDown, color: PALETTE.jadeSafe, key: 'G', id: 'hud_gear' },
    { label: flight.lampsOn ? 'LAMPS ON' : 'LAMPS OFF', on: flight.lampsOn, color: PALETTE.lanternCore, key: 'L', id: 'hud_lamps' },
    { label: 'BRAKE', on: flight.airBrake, color: PALETTE.amberWarn, key: 'SPC', id: 'hud_brake' },
    { label: 'STALL', on: flight.stallWarning || flight.stalling, color: PALETTE.crimsonAlert, key: '!', id: '' },
    { label: 'BINGO', on: flight.fuel / Math.max(1, flight.maxFuel) <= FLIGHT_CFG.bingoRatio, color: PALETTE.crimsonAlert, key: '!', id: '' },
  ];

  const lx0 = 866;
  const ly0 = y + 11;
  const lw = 126;
  const lh = 31;
  for (let i = 0; i < lamps.length; i += 1) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const lx = lx0 + col * (lw + 8);
    const ly = ly0 + row * (lh + 7);
    const lp = lamps[i];

    ctx.fillStyle = '#0c1518';
    ctx.beginPath();
    ctx.roundRect(lx, ly, lw, lh, 4);
    ctx.fill();
    ctx.strokeStyle = lp.on ? lp.color : '#473c2e';
    ctx.lineWidth = lp.on ? 1.6 : 1.1;
    ctx.stroke();

    // Brass-rimmed jewel lamp
    ctx.fillStyle = lp.on ? lp.color : '#222c2e';
    ctx.beginPath();
    ctx.arc(lx + 15, ly + lh * 0.5, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (lp.on) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(lx + 13.5, ly + lh * 0.5 - 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = lp.on ? PALETTE.paperLight : '#7f8c8a';
    ctx.font = `700 10px ${FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(lp.label, lx + 27, ly + lh * 0.5);

    ctx.fillStyle = PALETTE.brassMid;
    ctx.font = `700 8.5px ${FONTS.mono}`;
    ctx.textAlign = 'right';
    ctx.fillText(`[${lp.key}]`, lx + lw - 6, ly + lh * 0.5);

    if (lp.id) hits.push({ x: lx, y: ly, w: lw, h: lh, id: lp.id });
  }

  // Full-width Radio Dispatch Log Line at bottom edge (y: 693..716)
  const radY = VIEW.height - 25;
  ctx.fillStyle = '#091114';
  ctx.fillRect(8, radY, w - 16, 21);
  ctx.strokeStyle = 'rgba(185, 130, 60, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(8, radY, w - 16, 21);

  ctx.fillStyle = PALETTE.amberWarn;
  ctx.font = `700 10px ${FONTS.mono}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('RADIO:', 16, radY + 10.5);

  ctx.fillStyle = PALETTE.lanternWarm;
  ctx.font = `700 10.5px ${FONTS.mono}`;
  ctx.fillText(fitText(ctx, mission.radioCurrent, 900), 66, radY + 10.5);

  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = `700 9.5px ${FONTS.mono}`;
  ctx.textAlign = 'right';
  const muteStr = opts.muted ? 'M:UNMUTE' : 'M:MUTE';
  ctx.fillText(`H:HANGAR · B:FEATS · P:PAUSE · R:RETRY · ${muteStr}`, w - 16, radY + 10.5);

  ctx.restore();
}

/** Draw one riveted round brass cockpit dial with colored arcs, ticks, glowing needle, and glass glint. */
function drawBrassDial(ctx, cx, cy, r, cfg) {
  const startAng = Math.PI * 0.78;
  const sweepAng = Math.PI * 1.44;

  ctx.save();
  // Outer brass bezel ring
  const bezelGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  bezelGrad.addColorStop(0, PALETTE.brassBright);
  bezelGrad.addColorStop(0.5, PALETTE.brassMid);
  bezelGrad.addColorStop(1, PALETTE.brassDark);
  ctx.fillStyle = bezelGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Dark enamel dial face
  ctx.fillStyle = '#0d171a';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Colored operational arcs
  for (const arc of cfg.arcs) {
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 5, startAng + arc.from * sweepAng, startAng + arc.to * sweepAng);
    ctx.stroke();
  }

  // Dial ticks
  for (let i = 0; i <= cfg.ticks; i += 1) {
    const a = startAng + (i / cfg.ticks) * sweepAng;
    const inner = i % 2 === 0 ? r - 11 : r - 8.5;
    ctx.strokeStyle = 'rgba(243, 234, 213, 0.75)';
    ctx.lineWidth = i % 2 === 0 ? 1.4 : 0.9;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.stroke();
  }

  // Label & numeric drum readout
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = `700 7.5px ${FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cfg.label, cx, cy - 12);

  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 10.5px ${FONTS.mono}`;
  ctx.fillText(cfg.valueText, cx, cy + 16);

  // Secondary short needle (e.g. altimeter hundreds)
  if (cfg.secondaryNorm !== undefined) {
    const sa = startAng + cfg.secondaryNorm * Math.PI * 2;
    ctx.strokeStyle = PALETTE.brassMid;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sa) * (r - 15), cy + Math.sin(sa) * (r - 15));
    ctx.stroke();
  }

  // Primary needle
  const na = startAng + clamp(cfg.norm, 0, 1) * sweepAng;
  ctx.strokeStyle = PALETTE.lanternCore;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 6, cy - Math.sin(na) * 6);
  ctx.lineTo(cx + Math.cos(na) * (r - 8), cy + Math.sin(na) * (r - 8));
  ctx.stroke();

  // Center brass pin & glass specular arc
  ctx.fillStyle = PALETTE.brassBright;
  ctx.beginPath();
  ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 250, 236, 0.16)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, -Math.PI * 0.85, -Math.PI * 0.25);
  ctx.stroke();
  ctx.restore();
}

/** Special round brass Heading Compass instrument with rotating cardinal rose & miniature aircraft. */
function drawHeadingDial(ctx, cx, cy, r, hdgDeg) {
  ctx.save();
  const bezelGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  bezelGrad.addColorStop(0, PALETTE.brassBright);
  bezelGrad.addColorStop(0.5, PALETTE.brassMid);
  bezelGrad.addColorStop(1, PALETTE.brassDark);
  ctx.fillStyle = bezelGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0d171a';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Rotating rose
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-hdgDeg * Math.PI) / 180);
  const pts = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
  ctx.font = `700 8.5px ${FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [ch, deg] of pts) {
    const a = ((deg - 90) * Math.PI) / 180;
    ctx.fillStyle = ch === 'N' ? PALETTE.amberWarn : PALETTE.paperLight;
    ctx.fillText(ch, Math.cos(a) * (r - 10), Math.sin(a) * (r - 10));
  }
  ctx.restore();

  // Fixed miniature brass aircraft in center
  ctx.strokeStyle = PALETTE.brassBright;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 10);
  ctx.lineTo(cx, cy + 9);
  ctx.moveTo(cx - 10, cy - 1);
  ctx.lineTo(cx + 10, cy - 1);
  ctx.moveTo(cx - 5, cy + 7);
  ctx.lineTo(cx + 5, cy + 7);
  ctx.stroke();

  // Bottom readout
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 9px ${FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${String(Math.round(hdgDeg)).padStart(3, '0')}°`, cx, cy + 17);
  ctx.restore();
}
