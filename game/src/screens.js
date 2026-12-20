// Full-canvas menu and debrief screens: Title (Atlas Dispatch), Hangar (6 aircraft + 36 refits),
// Feats Board (48 feats), Win Manifest, Loss Incident Report, and Pause overlay. Zero HTML controls.
import { VIEW, PALETTE, FONTS, GAME_TITLE, GAME_SUBTITLE, SCALE_TAGLINE, CONTROL_HINTS, REFIT_SLOTS } from './config.js';
import { CHAPTERS, SORTIES, AIRCRAFT, FEATS, FLOOD_REACHES, getRefitsBySlot, computeAircraftProfile } from './catalog.js';
import { drawPaperPanel, drawBrassButton, fitText } from './render-hud.js';
import { drawAircraftIcon } from './render-scene.js';
import { clamp } from './rng.js';

/** Draw the Title / Atlas Dispatch screen over the live night river valley backdrop. */
export function drawTitleScreen(ctx, career, ui) {
  const hits = [];
  const w = VIEW.width;
  const h = VIEW.height;

  ctx.save();
  // Soft moody wash so valley lanterns & cruising plane shimmer through behind panels
  ctx.fillStyle = 'rgba(6, 17, 21, 0.42)';
  ctx.fillRect(0, 0, w, h);

  // Top emblem header banner
  drawPaperPanel(ctx, 28, 22, w - 56, 110, { dark: true, accent: PALETTE.brassBright });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 40px ${FONTS.serif}`;
  ctx.fillText(GAME_TITLE, 52, 34);

  ctx.fillStyle = PALETTE.paperMid;
  ctx.font = `italic 15px ${FONTS.serif}`;
  ctx.fillText(GAME_SUBTITLE, 54, 80);

  // Scale pill badge (clearly stating all 5 generator scale counts!)
  ctx.fillStyle = 'rgba(218, 168, 92, 0.16)';
  ctx.beginPath();
  ctx.roundRect(54, 102, 620, 22, 4);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brassMid;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = PALETTE.lanternWarm;
  ctx.font = `700 11.5px ${FONTS.mono}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(SCALE_TAGLINE.toUpperCase(), 66, 113);

  // Right-side career summary & Hangar/Feats navigation buttons inside header
  const creditsStr = `${career.credits.toLocaleString('en-US')} CR`;
  const progStr = `${career.completedCount}/28 SORTIES · ${career.unlockedFeats.length}/48 FEATS`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = `700 13px ${FONTS.mono}`;
  ctx.fillText(creditsStr, w - 52, 36);
  ctx.fillStyle = PALETTE.paperMid;
  ctx.font = `700 10.5px ${FONTS.mono}`;
  ctx.fillText(progStr, w - 52, 54);

  drawBrassButton(ctx, { x: w - 344, y: 78, w: 140, h: 40 }, 'HANGAR [H]', `${career.ownedAircraft.length}/6 CRAFT`, { id: 'nav_hangar' }, hits);
  drawBrassButton(ctx, { x: w - 192, y: 78, w: 140, h: 40 }, 'FEATS [B]', `${career.unlockedFeats.length}/48 SEALS`, { id: 'nav_feats' }, hits);

  // LEFT PANEL: 4 Chapters & 28 Sorties Dispatch Ledger (x: 28..690, y: 146..692)
  drawPaperPanel(ctx, 28, 146, 660, 546, { title: 'ATLAS SORTIE LEDGER · 4 CHAPTERS / 28 NIGHT POST ROUTES' });

  // 4 Chapter Tabs
  const tabW = 152;
  for (let c = 0; c < CHAPTERS.length; c += 1) {
    const ch = CHAPTERS[c];
    const tx = 44 + c * (tabW + 7);
    const ty = 178;
    const selected = career.selectedChapter === c;
    drawBrassButton(
      ctx,
      { x: tx, y: ty, w: tabW, h: 40 },
      `CH.${ch.roman} ${ch.name}`,
      `${countChapterDone(career, c)}/7 CLEARED`,
      { active: selected, primary: selected, id: `chapter_${c}` },
      hits,
    );
  }

  // 7 Sorties in selected Chapter
  const startIdx = career.selectedChapter * 7;
  for (let i = 0; i < 7; i += 1) {
    const s = SORTIES[startIdx + i];
    const reach = FLOOD_REACHES[s.reachIndex];
    const sy = 228 + i * 64;
    const sx = 44;
    const sw = 628;
    const sh = 57;
    const isSel = career.selectedSortie === s.index;
    const isDone = Boolean(career.completedSorties[s.index]);
    const best = career.bestScores[s.index] ?? 0;

    ctx.fillStyle = isSel ? '#233b3f' : 'rgba(255, 250, 236, 0.56)';
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, sh, 4);
    ctx.fill();
    ctx.strokeStyle = isSel ? PALETTE.brassBright : 'rgba(139, 115, 82, 0.45)';
    ctx.lineWidth = isSel ? 2 : 1;
    ctx.stroke();

    // Sortie code seal
    ctx.fillStyle = isDone ? PALETTE.jadeSafe : isSel ? PALETTE.amberWarn : '#6e5a42';
    ctx.beginPath();
    ctx.roundRect(sx + 8, sy + 9, 44, 39, 4);
    ctx.fill();
    ctx.fillStyle = isDone || isSel ? PALETTE.inkDark : PALETTE.paperLight;
    ctx.font = `700 13px ${FONTS.mono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.code, sx + 30, sy + 22);
    ctx.font = `700 8.5px ${FONTS.mono}`;
    ctx.fillText(isDone ? 'DONE' : `★${s.difficulty}`, sx + 30, sy + 38);

    // Name & Reach details
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isSel ? PALETTE.lanternCore : PALETTE.inkDark;
    ctx.font = `700 14px ${FONTS.serif}`;
    ctx.fillText(fitText(ctx, s.name, 330), sx + 62, sy + 9);

    ctx.fillStyle = isSel ? PALETTE.paperMid : PALETTE.inkSoft;
    ctx.font = `700 10px ${FONTS.mono}`;
    ctx.fillText(
      `${reach.name.toUpperCase()} · ${s.gateCount} GATES · ${(s.distance / 1000).toFixed(1)}KM · WIND ${Math.round(s.windSpeed * 1.94)}KT`,
      sx + 62,
      sy + 31,
    );

    // Right reward & best score
    ctx.textAlign = 'right';
    ctx.fillStyle = isSel ? PALETTE.brassBright : PALETTE.inkDark;
    ctx.font = `700 12px ${FONTS.mono}`;
    ctx.fillText(`${s.reward} CR`, sx + sw - 12, sy + 12);
    ctx.fillStyle = isSel ? '#a8e2ce' : PALETTE.inkSoft;
    ctx.font = `700 10px ${FONTS.mono}`;
    ctx.fillText(best > 0 ? `BEST ${best.toLocaleString('en-US')}` : `${s.mailSacks} SACKS`, sx + sw - 12, sy + 31);

    hits.push({ x: sx, y: sy, w: sw, h: sh, id: `sortie_${s.index}` });
  }

  // RIGHT COLUMN: Selected Sortie Brief + Active Aircraft Loadout + Controls + Launch Button
  const rx = 706;
  const rw = w - rx - 28; // 546
  const activeSortie = SORTIES[career.selectedSortie];
  const activeReach = FLOOD_REACHES[activeSortie.reachIndex];
  const profile = computeAircraftProfile(career.selectedAircraft, career.equippedRefits);

  // Selected Sortie & Flood Reach Brief (y: 146..344, h: 198)
  drawPaperPanel(ctx, rx, 146, rw, 198, { title: `DISPATCH BRIEF · SORTIE ${activeSortie.code}` });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 18px ${FONTS.serif}`;
  ctx.fillText(fitText(ctx, activeSortie.name, rw - 28), rx + 16, 178);

  ctx.fillStyle = '#245859';
  ctx.font = `700 11px ${FONTS.mono}`;
  ctx.fillText(`FLOOD REACH: ${activeReach.name.toUpperCase()} (${activeReach.season.toUpperCase()})`, rx + 16, 204);

  ctx.fillStyle = PALETTE.inkMid;
  ctx.font = `400 12px ${FONTS.sans}`;
  ctx.fillText(fitText(ctx, activeReach.summary, rw - 32), rx + 16, 224);

  // Key route figures
  const stats = [
    ['DISTANCE', `${(activeSortie.distance / 1000).toFixed(2)} km`],
    ['LANTERN GATES', `${activeSortie.gateCount} + ${activeSortie.bonusGates} Bonus`],
    ['FLOOD SPEED', `${Math.round(activeSortie.floodSpeed)} m/s`],
    ['CROSSWIND', `${Math.round(activeSortie.windSpeed * 1.94)} kt ±${Math.round(activeSortie.gustSpread * 1.94)}`],
    ['MAIL CARGO', `${activeSortie.mailSacks} Sealed Sacks`],
    ['BASE BOUNTY', `${activeSortie.reward} CR (x1.6 Press)`],
  ];
  for (let i = 0; i < stats.length; i += 1) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const sx = rx + 16 + col * 258;
    const sy = 252 + row * 26;
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = `700 9.5px ${FONTS.mono}`;
    ctx.fillText(stats[i][0], sx, sy);
    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 12px ${FONTS.mono}`;
    ctx.fillText(stats[i][1], sx + 104, sy - 1);
  }

  // Active Aircraft Card (y: 354..470, h: 116)
  drawPaperPanel(ctx, rx, 354, rw, 116, { title: 'ASSIGNED AIRCRAFT & REFITS' });
  drawAircraftIcon(ctx, profile, rx + 54, 424, 1.35);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 15px ${FONTS.serif}`;
  ctx.fillText(`${profile.name} (${profile.role})`, rx + 106, 384);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `700 10.5px ${FONTS.mono}`;
  ctx.fillText(
    `CRUISE ${Math.round(profile.cruiseSpeed * 1.94)}KT · STALL ${Math.round(profile.stallSpeed * 1.94)}KT · TANK ${Math.round(profile.tank)}L · HULL ${Math.round(profile.hull)}`,
    rx + 106,
    407,
  );
  ctx.fillStyle = PALETTE.inkMid;
  ctx.font = `400 11.5px ${FONTS.sans}`;
  ctx.fillText(fitText(ctx, `${profile.upgradedSlots}/6 upgraded refits installed. Press [H] to change aircraft or rig parts.`, rw - 122), rx + 106, 430);

  // Controls Quick Card (y: 480..616, h: 136)
  drawPaperPanel(ctx, rx, 480, rw, 136, { title: 'FLIGHT CONTROLS' });
  for (let i = 0; i < CONTROL_HINTS.length; i += 1) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = rx + 14 + col * 260;
    const cy = 510 + row * 32;
    ctx.fillStyle = '#203337';
    ctx.beginPath();
    ctx.roundRect(cx, cy, 98, 22, 3);
    ctx.fill();
    ctx.fillStyle = PALETTE.lanternWarm;
    ctx.font = `700 8.8px ${FONTS.mono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitText(ctx, CONTROL_HINTS[i].key, 92), cx + 49, cy + 11);

    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 9.8px ${FONTS.sans}`;
    ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, CONTROL_HINTS[i].label, 154), cx + 104, cy + 11);
  }

  // Prominent Launch Sortie Button (y: 628..692, h: 64)
  drawBrassButton(
    ctx,
    { x: rx, y: 628, w: rw, h: 64 },
    `LAUNCH SORTIE ${activeSortie.code}  [ ENTER / CLICK ]`,
    'THREAD LANTERN LINE · DECIDE DIVERT OR PRESS x1.6 · BEAT THE RISING FLOOD',
    { primary: true, id: 'launch_sortie' },
    hits,
  );

  ctx.restore();
  return hits;
}

/** Draw Hangar Screen: 6 Aircraft selector + 6 Refit Slots x 6 Refits matrix with real stat deltas. */
export function drawHangarScreen(ctx, career, ui) {
  const hits = [];
  const w = VIEW.width;
  const h = VIEW.height;

  ctx.save();
  ctx.fillStyle = 'rgba(6, 17, 21, 0.78)';
  ctx.fillRect(0, 0, w, h);

  // Header
  drawPaperPanel(ctx, 24, 18, w - 48, 66, { dark: true, accent: PALETTE.brassBright });
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 26px ${FONTS.serif}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LANTERN HANGAR · 6 AIRCRAFT & 36 REFITS', 46, 51);

  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = `700 15px ${FONTS.mono}`;
  ctx.textAlign = 'right';
  ctx.fillText(`TREASURY: ${career.credits.toLocaleString('en-US')} CR`, w - 340, 51);

  drawBrassButton(ctx, { x: w - 320, y: 31, w: 136, h: 38 }, 'FLY SORTIE', '[ENTER]', { primary: true, id: 'launch_sortie' }, hits);
  drawBrassButton(ctx, { x: w - 172, y: 31, w: 130, h: 38 }, 'BACK [ESC]', 'ATLAS', { id: 'nav_title' }, hits);

  // LEFT COLUMN: 6 Aircraft Fleet Cards (x: 24..534, y: 98..696)
  drawPaperPanel(ctx, 24, 98, 512, 598, { title: 'POSTAL FLEET · 6 DISTINCT FLIGHT MODELS' });
  for (let i = 0; i < AIRCRAFT.length; i += 1) {
    const a = AIRCRAFT[i];
    const owned = career.ownedAircraft.includes(a.id);
    const active = career.selectedAircraft === a.id;
    const cy = 128 + i * 92;
    const cx = 38;
    const cw = 484;
    const ch = 84;

    ctx.fillStyle = active ? '#213a3e' : 'rgba(255, 250, 236, 0.58)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 4);
    ctx.fill();
    ctx.strokeStyle = active ? PALETTE.brassBright : 'rgba(139, 115, 82, 0.45)';
    ctx.lineWidth = active ? 2 : 1;
    ctx.stroke();

    drawAircraftIcon(ctx, a, cx + 44, cy + 42, 1.08);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = active ? PALETTE.lanternCore : PALETTE.inkDark;
    ctx.font = `700 14px ${FONTS.serif}`;
    ctx.fillText(a.name, cx + 88, cy + 8);
    ctx.fillStyle = active ? PALETTE.brassBright : PALETTE.inkSoft;
    ctx.font = `700 9.5px ${FONTS.mono}`;
    ctx.fillText(a.role.toUpperCase(), cx + 88, cy + 26);

    // Compact stat strip
    ctx.fillStyle = active ? PALETTE.paperMid : PALETTE.inkMid;
    ctx.font = `700 9.5px ${FONTS.mono}`;
    ctx.fillText(
      `SPD ${Math.round(a.cruiseSpeed * 1.94)} · CLB ${a.climbRate.toFixed(0)} · TRN ${a.turnRate.toFixed(1)} · STL ${Math.round(a.stallSpeed * 1.94)} · TNK ${a.tank} · HUL ${a.hull}`,
      cx + 88,
      cy + 44,
    );
    ctx.font = `400 10px ${FONTS.sans}`;
    ctx.fillText(fitText(ctx, a.blurb, 286), cx + 88, cy + 61);

    // Action badge (EQUIPPED / SELECT / BUY)
    const btnRect = { x: cx + cw - 98, y: cy + 20, w: 88, h: 42 };
    if (active) {
      drawBrassButton(ctx, btnRect, 'ACTIVE', 'READY', { active: true, id: `craft_${a.id}` }, hits);
    } else if (owned) {
      drawBrassButton(ctx, btnRect, 'SELECT', 'OWNED', { id: `craft_${a.id}` }, hits);
    } else {
      const canBuy = career.credits >= a.cost;
      drawBrassButton(ctx, btnRect, 'BUY', `${a.cost} CR`, { primary: canBuy, disabled: !canBuy, id: `craft_${a.id}` }, hits);
    }
  }

  // RIGHT COLUMN: Active Profile Summary + 6 Refit Slots x 6 Refits (x: 550..1256, y: 98..696)
  const rx = 550;
  const rw = w - rx - 24; // 706
  const profile = computeAircraftProfile(career.selectedAircraft, career.equippedRefits);

  drawPaperPanel(ctx, rx, 98, rw, 152, { title: `COMBINED PERFORMANCE · ${profile.name.toUpperCase()}` });
  const bars = [
    ['CRUISE / MAX', `${Math.round(profile.cruiseSpeed * 1.94)} / ${Math.round(profile.maxSpeed * 1.94)} KT`, clamp(profile.maxSpeed / 88, 0, 1)],
    ['CLIMB RATE', `${profile.climbRate.toFixed(1)} m/s`, clamp(profile.climbRate / 24, 0, 1)],
    ['TURN RATE', `${profile.turnRate.toFixed(2)} rad/s`, clamp(profile.turnRate / 2.2, 0, 1)],
    ['STALL SAFETY', `${Math.round(profile.stallSpeed * 1.94)} KT (lower better)`, clamp(1 - (profile.stallSpeed - 12) / 20, 0, 1)],
    ['FUEL TANK / BURN', `${Math.round(profile.tank)}L · ${profile.burnRate.toFixed(2)}x`, clamp(profile.tank / 210, 0, 1)],
    ['HULL & LAMP', `${Math.round(profile.hull)} HP · ${Math.round(profile.lampRadius * 100)}% BEAM`, clamp(profile.hull / 190, 0, 1)],
  ];
  for (let i = 0; i < bars.length; i += 1) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = rx + 18 + col * 342;
    const by = 132 + row * 36;
    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 10px ${FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(bars[i][0], bx, by);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.inkMid;
    ctx.fillText(bars[i][1], bx + 322, by);
    ctx.fillStyle = '#2d241b';
    ctx.fillRect(bx, by + 15, 322, 9);
    ctx.fillStyle = PALETTE.jadeSafe;
    ctx.fillRect(bx + 1, by + 16, 320 * bars[i][2], 7);
  }

  // Refits Selector Panel (6 Slot Tabs x 6 Refits)
  drawPaperPanel(ctx, rx, 260, rw, 436, { title: 'WORKSHOP REFITS · 6 SLOTS × 6 RIGGING PARTS (36 TOTAL)' });
  const activeSlot = ui.hangarSlot ?? 'engine';

  const slotW = 106;
  for (let i = 0; i < REFIT_SLOTS.length; i += 1) {
    const sl = REFIT_SLOTS[i];
    const sx = rx + 16 + i * (slotW + 7);
    const isSel = activeSlot === sl.id;
    drawBrassButton(ctx, { x: sx, y: 290, w: slotW, h: 34 }, sl.label.toUpperCase(), '', { primary: isSel, active: isSel, id: `slot_${sl.id}` }, hits);
  }

  const slotRefits = getRefitsBySlot(activeSlot);
  for (let i = 0; i < slotRefits.length; i += 1) {
    const ref = slotRefits[i];
    const owned = career.ownedRefits.includes(ref.id);
    const equipped = career.equippedRefits[activeSlot] === ref.id;
    const ry = 336 + i * 58;
    const rxCard = rx + 16;
    const rwCard = rw - 32;

    ctx.fillStyle = equipped ? '#213a3e' : 'rgba(255, 250, 236, 0.58)';
    ctx.beginPath();
    ctx.roundRect(rxCard, ry, rwCard, 50, 4);
    ctx.fill();
    ctx.strokeStyle = equipped ? PALETTE.brassBright : 'rgba(139, 115, 82, 0.45)';
    ctx.lineWidth = equipped ? 1.8 : 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = equipped ? PALETTE.lanternCore : PALETTE.inkDark;
    ctx.font = `700 13.5px ${FONTS.serif}`;
    ctx.fillText(`Tier ${ref.tier + 1} · ${ref.name}`, rxCard + 14, ry + 7);

    ctx.fillStyle = equipped ? '#a8e2ce' : PALETTE.inkSoft;
    ctx.font = `700 10.5px ${FONTS.mono}`;
    ctx.fillText(ref.spec, rxCard + 14, ry + 27);

    const bRect = { x: rxCard + rwCard - 116, y: ry + 8, w: 104, h: 34 };
    if (equipped) {
      drawBrassButton(ctx, bRect, 'EQUIPPED', '', { active: true, id: `refit_${ref.id}` }, hits);
    } else if (owned) {
      drawBrassButton(ctx, bRect, 'EQUIP', '', { id: `refit_${ref.id}` }, hits);
    } else {
      const canBuy = career.credits >= ref.cost;
      drawBrassButton(ctx, bRect, `BUY ${ref.cost}`, '', { primary: canBuy, disabled: !canBuy, id: `refit_${ref.id}` }, hits);
    }
  }

  ctx.restore();
  return hits;
}

/** Draw Feats Board: all 48 Feats with category filters and wax-seal unlock indicators. */
export function drawFeatsScreen(ctx, career, ui) {
  const hits = [];
  const w = VIEW.width;
  const h = VIEW.height;

  ctx.save();
  ctx.fillStyle = 'rgba(6, 17, 21, 0.80)';
  ctx.fillRect(0, 0, w, h);

  drawPaperPanel(ctx, 24, 18, w - 48, 66, { dark: true, accent: PALETTE.brassBright });
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 26px ${FONTS.serif}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`LANTERN FEATS LEDGER · ${career.unlockedFeats.length} / ${FEATS.length} SEALS EARNED`, 46, 51);
  drawBrassButton(ctx, { x: w - 180, y: 31, w: 136, h: 38 }, 'BACK [ESC]', 'ATLAS', { id: 'nav_title' }, hits);

  // Dense 4-column x 12-row ledger showing ALL 48 feats at once with zero clipping!
  drawPaperPanel(ctx, 24, 96, w - 48, 602, { title: 'ALL 48 FLIGHT FEATS — GATES · LANDING · FLOOD · ATLAS' });
  const cats = ['Gates', 'Landing', 'Flood', 'Atlas'];
  const colW = (w - 86) / 4;

  for (let c = 0; c < 4; c += 1) {
    const cx = 38 + c * (colW + 4);
    const catFeats = FEATS.filter((f) => f.cat === cats[c]);

    // Category subheader
    ctx.fillStyle = '#20363b';
    ctx.fillRect(cx, 124, colW - 4, 22);
    ctx.fillStyle = PALETTE.lanternWarm;
    ctx.font = `700 11px ${FONTS.mono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const doneInCat = catFeats.filter((f) => career.unlockedFeats.includes(f.id)).length;
    ctx.fillText(`${cats[c].toUpperCase()} (${doneInCat}/12)`, cx + (colW - 4) * 0.5, 135);

    for (let r = 0; r < catFeats.length; r += 1) {
      const f = catFeats[r];
      const unlocked = career.unlockedFeats.includes(f.id);
      const fy = 151 + r * 44.5;
      const fh = 40;

      ctx.fillStyle = unlocked ? '#203b3b' : 'rgba(255, 250, 236, 0.52)';
      ctx.beginPath();
      ctx.roundRect(cx, fy, colW - 4, fh, 3);
      ctx.fill();
      ctx.strokeStyle = unlocked ? PALETTE.brassBright : 'rgba(139, 115, 82, 0.35)';
      ctx.lineWidth = unlocked ? 1.5 : 0.9;
      ctx.stroke();

      // Wax seal / lock dot
      ctx.fillStyle = unlocked ? PALETTE.crimsonAlert : '#9c8c72';
      ctx.beginPath();
      ctx.arc(cx + 15, fy + 20, 8, 0, Math.PI * 2);
      ctx.fill();
      if (unlocked) {
        ctx.strokeStyle = PALETTE.brassBright;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = PALETTE.lanternCore;
        ctx.font = `700 9px ${FONTS.mono}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', cx + 15, fy + 20.5);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = unlocked ? PALETTE.lanternCore : PALETTE.inkDark;
      ctx.font = `700 11px ${FONTS.serif}`;
      ctx.fillText(fitText(ctx, f.title, colW - 38), cx + 28, fy + 5);

      ctx.fillStyle = unlocked ? PALETTE.paperMid : PALETTE.inkSoft;
      ctx.font = `400 9.5px ${FONTS.sans}`;
      ctx.fillText(fitText(ctx, f.desc, colW - 38), cx + 28, fy + 22);
    }
  }

  ctx.restore();
  return hits;
}

/** Draw Win / Post Office Arrival Manifest Screen with landing grade, itemized breakdown, and unlocked feats. */
export function drawWinScreen(ctx, world, flight, mission, career) {
  const hits = [];
  const w = VIEW.width;
  const h = VIEW.height;
  const b = mission.breakdown;

  ctx.save();
  ctx.fillStyle = 'rgba(6, 17, 21, 0.56)';
  ctx.fillRect(0, 0, w, h);

  // Main Arrival Manifest Card
  const px = 110;
  const py = 54;
  const pw = w - 220; // 1060
  const ph = h - 108; // 612
  drawPaperPanel(ctx, px, py, pw, ph, { accent: PALETTE.brassBright });

  // Stamped Crimson Wax Seal Header
  ctx.fillStyle = '#182c30';
  ctx.fillRect(px + 12, py + 12, pw - 24, 92);
  ctx.strokeStyle = PALETTE.brassMid;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 12, py + 12, pw - 24, 92);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = `700 11.5px ${FONTS.mono}`;
  ctx.fillText(`SORTIE ${world.sortie.code} COMPLETE · ${world.sortie.name.toUpperCase()}`, px + 28, py + 24);
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 32px ${FONTS.serif}`;
  ctx.fillText(`NIGHT POST DELIVERED — ${b.grade}`, px + 28, py + 44);
  ctx.fillStyle = '#a8e2ce';
  ctx.font = `700 11px ${FONTS.mono}`;
  const routeNote = b.pressed ? 'PRESSED THROUGH FLOOD · x1.6 BONUS' : b.diverted ? 'DIVERTED TO NEAR STRIP · SAFE DELIVERY' : 'STANDARD VALLEY DELIVERY';
  ctx.fillText(`${b.stripName.toUpperCase()} · ${routeNote} · FLOOD MARGIN +${b.floodMarginSec}s`, px + 28, py + 82);

  // Big crimson Arrival Seal on right of header
  ctx.save();
  ctx.translate(px + pw - 86, py + 58);
  ctx.rotate(-0.14);
  ctx.fillStyle = PALETTE.crimsonAlert;
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brassBright;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 11px ${FONTS.mono}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SEALED', 0, -9);
  ctx.font = `700 13px ${FONTS.serif}`;
  ctx.fillText('POST', 0, 8);
  ctx.restore();

  // LEFT HALF: Itemized Score Breakdown (x: px+26, y: py+122, w: 496)
  drawPaperPanel(ctx, px + 26, py + 122, 496, 390, { title: 'ITEMIZED DISPATCH SCORE BREAKDOWN' });
  const scoreRows = [
    [`Lantern Gates (${mission.gatesClean} Clean · ${mission.gatesGood} Good)`, `+${b.gateScore.toLocaleString('en-US')}`],
    [`Best Clean Streak (x${mission.bestStreak})`, `+${b.streakBonus.toLocaleString('en-US')}`],
    [`Landing Evaluation (${b.grade})`, `+${b.gradeBonus.toLocaleString('en-US')}`],
    [`Mail Integrity (${mission.mailIntact}/${mission.mailTotal} Sacks)`, `+${b.mailBonus.toLocaleString('en-US')}`],
    [`Flood Beat Margin (+${b.floodMarginSec}s spare)`, `+${b.floodBonus.toLocaleString('en-US')}`],
    [`Fuel Reserve (${b.fuelPct}% remaining)`, `+${b.fuelBonus.toLocaleString('en-US')}`],
    [`Airframe Preservation (${b.hullPct}% hull)`, `+${b.hullBonus.toLocaleString('en-US')}`],
  ];

  for (let i = 0; i < scoreRows.length; i += 1) {
    const ry = py + 158 + i * 34;
    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 12px ${FONTS.sans}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(scoreRows[i][0], px + 44, ry);
    ctx.textAlign = 'right';
    ctx.font = `700 13px ${FONTS.mono}`;
    ctx.fillText(scoreRows[i][1], px + 504, ry);
    ctx.strokeStyle = 'rgba(139, 115, 82, 0.25)';
    ctx.beginPath();
    ctx.moveTo(px + 44, ry + 22);
    ctx.lineTo(px + 504, ry + 22);
    ctx.stroke();
  }

  // Grand Total & Credits
  ctx.fillStyle = '#1d3337';
  ctx.beginPath();
  ctx.roundRect(px + 40, py + 404, 468, 90, 5);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brassBright;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = `700 11px ${FONTS.mono}`;
  ctx.fillText(b.pressed ? 'TOTAL SCORE (INCL. PRESS-THROUGH BONUS)' : 'TOTAL SORTIE SCORE', px + 56, py + 418);
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 32px ${FONTS.mono}`;
  ctx.fillText(b.totalScore.toLocaleString('en-US'), px + 56, py + 440);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#a8e2ce';
  ctx.font = `700 12px ${FONTS.mono}`;
  ctx.fillText('CREDITS EARNED', px + 492, py + 422);
  ctx.font = `700 22px ${FONTS.mono}`;
  ctx.fillText(`+${b.creditsEarned} CR`, px + 492, py + 444);

  // RIGHT HALF TOP: Touchdown Telemetry (x: px+540, y: py+122, w: 494, h: 170)
  drawPaperPanel(ctx, px + 540, py + 122, 494, 170, { title: 'TOUCHDOWN TELEMETRY & LOG' });
  const tStats = [
    ['TOUCHDOWN IAS', `${b.touchSpeedKt} KT`],
    ['DESCENT RATE', `${b.sinkFpm} FPM`],
    ['CENTERLINE OFFSET', `${b.offsetMeters} M`],
    ['LANDING GEAR', b.gearDown ? 'LOCKED DOWN' : 'RETRACTED'],
    ['AIRCRAFT', world.profile.name],
    ['FLOOD REACH', world.reach.name],
  ];
  for (let i = 0; i < tStats.length; i += 1) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const tx = px + 558 + col * 238;
    const ty = py + 158 + row * 40;
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = `700 9.5px ${FONTS.mono}`;
    ctx.textAlign = 'left';
    ctx.fillText(tStats[i][0], tx, ty);
    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 13.5px ${FONTS.mono}`;
    ctx.fillText(fitText(ctx, tStats[i][1], 222), tx, ty + 14);
  }

  // RIGHT HALF BOTTOM: Feats Unlocked This Flight (x: px+540, y: py+304, w: 494, h: 208)
  drawPaperPanel(ctx, px + 540, py + 304, 494, 208, {
    title: `FEATS UNLOCKED THIS SORTIE (${mission.unlockedFeats.length})`,
  });
  if (mission.unlockedFeats.length === 0) {
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = `italic 13px ${FONTS.serif}`;
    ctx.textAlign = 'left';
    ctx.fillText('No new seals this flight. Press through floods or chase clean streaks!', px + 560, py + 356);
    ctx.font = `700 11px ${FONTS.mono}`;
    ctx.fillText(`CAREER FEATS: ${career.unlockedFeats.length} / 48`, px + 560, py + 388);
  } else {
    const shown = mission.unlockedFeats.slice(0, 4);
    for (let i = 0; i < shown.length; i += 1) {
      const f = shown[i];
      const fy = py + 336 + i * 42;
      ctx.fillStyle = '#203b3b';
      ctx.beginPath();
      ctx.roundRect(px + 556, fy, 462, 36, 4);
      ctx.fill();
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = PALETTE.crimsonAlert;
      ctx.beginPath();
      ctx.arc(px + 576, fy + 18, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.lanternCore;
      ctx.font = `700 10px ${FONTS.mono}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', px + 576, fy + 18.5);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = PALETTE.lanternCore;
      ctx.font = `700 12.5px ${FONTS.serif}`;
      ctx.fillText(`${f.title}  [${f.cat}]`, px + 594, fy + 5);
      ctx.fillStyle = PALETTE.paperMid;
      ctx.font = `400 10.5px ${FONTS.sans}`;
      ctx.fillText(fitText(ctx, f.desc, 412), px + 594, fy + 20);
    }
  }

  // Action Buttons Row at Bottom of Manifest
  const by = py + ph - 78;
  const hasNext = world.sortie.index < SORTIES.length - 1;
  drawBrassButton(
    ctx,
    { x: px + 26, y: by, w: 330, h: 56 },
    hasNext ? 'NEXT SORTIE [ ENTER ]' : 'RETURN TO ATLAS [ ENTER ]',
    hasNext ? SORTIES[world.sortie.index + 1].name : 'ALL 28 ROUTES',
    { primary: true, id: hasNext ? 'next_sortie' : 'nav_title' },
    hits,
  );
  drawBrassButton(ctx, { x: px + 372, y: by, w: 205, h: 56 }, 'REFLY [R]', 'IMPROVE GRADE', { id: 'retry_sortie' }, hits);
  drawBrassButton(ctx, { x: px + 593, y: by, w: 210, h: 56 }, 'HANGAR [H]', `${career.credits} CR`, { id: 'nav_hangar' }, hits);
  drawBrassButton(ctx, { x: px + 819, y: by, w: 215, h: 56 }, 'ATLAS [ESC]', 'SELECT ROUTE', { id: 'nav_title' }, hits);

  ctx.restore();
  return hits;
}

/** Draw Loss / Incident Report Screen with clear cause, flight stats, and quick retry. */
export function drawLossScreen(ctx, world, flight, mission, career) {
  const hits = [];
  const w = VIEW.width;
  const h = VIEW.height;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 18, 0.68)';
  ctx.fillRect(0, 0, w, h);

  const px = 220;
  const py = 104;
  const pw = w - 440; // 840
  const ph = 510;
  drawPaperPanel(ctx, px, py, pw, ph, { accent: PALETTE.crimsonAlert });

  // Crimson Incident Header
  ctx.fillStyle = '#3a1a16';
  ctx.fillRect(px + 12, py + 12, pw - 24, 88);
  ctx.strokeStyle = PALETTE.crimsonAlert;
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 12, py + 12, pw - 24, 88);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#f5a894';
  ctx.font = `700 11px ${FONTS.mono}`;
  ctx.fillText(`SORTIE ${world.sortie.code} INCIDENT REPORT · ${world.sortie.name.toUpperCase()}`, px + 28, py + 24);
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.font = `700 32px ${FONTS.serif}`;
  ctx.fillText(mission.lossReason || 'SORTIE LOST', px + 28, py + 46);

  // Flight stats grid
  const distPct = Math.round(clamp((flight.z / world.activeStrip.z) * 100, 0, 100));
  const stats = [
    ['ROUTE PROGRESS', `${distPct}% (${Math.round(flight.z)}m / ${world.activeStrip.z}m)`],
    ['GATES THREADED', `${mission.gatesClean} Clean · ${mission.gatesGood} Good · ${mission.gatesMissed} Missed`],
    ['BEST STREAK', `x${mission.bestStreak} Clean`],
    ['SCORE ACCRUED', `${mission.score.toLocaleString('en-US')} PTS`],
    ['FUEL AT INCIDENT', `${Math.round((flight.fuel / Math.max(1, flight.maxFuel)) * 100)}%`],
    ['CROSSWIND PEAK', `${Math.round(flight.maxCrosswindKt)} KT`],
  ];

  for (let i = 0; i < stats.length; i += 1) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const sx = px + 34 + col * 394;
    const sy = py + 128 + row * 62;
    ctx.fillStyle = 'rgba(255, 250, 236, 0.56)';
    ctx.beginPath();
    ctx.roundRect(sx, sy, 376, 50, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(139, 115, 82, 0.35)';
    ctx.stroke();

    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = `700 9.5px ${FONTS.mono}`;
    ctx.fillText(stats[i][0], sx + 14, sy + 9);
    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 14px ${FONTS.mono}`;
    ctx.fillText(stats[i][1], sx + 14, sy + 25);
  }

  // Advisory note based on failure cause
  const tip = mission.lossReason.includes('FLOOD')
    ? 'Tip: Keep cruise throttle high or press [1] to Divert to the near strip when the flood closes in.'
    : mission.lossReason.includes('GEAR')
      ? 'Tip: Press [G] on Short Final to drop landing gear and [F] for Flaps Stage 2–3.'
      : 'Tip: Watch terrace step height in turns and compensate for crosswind arrow on the Wind Rose.';
  ctx.fillStyle = PALETTE.inkMid;
  ctx.font = `italic 13px ${FONTS.serif}`;
  ctx.fillText(fitText(ctx, tip, pw - 68), px + 34, py + 340);

  // Buttons
  const by = py + ph - 82;
  drawBrassButton(ctx, { x: px + 34, y: by, w: 284, h: 56 }, 'RETRY SORTIE [ R / ENTER ]', 'FRESH NIGHT RUN', { primary: true, id: 'retry_sortie' }, hits);
  drawBrassButton(ctx, { x: px + 334, y: by, w: 228, h: 56 }, 'HANGAR [H]', 'REFIT AIRCRAFT', { id: 'nav_hangar' }, hits);
  drawBrassButton(ctx, { x: px + 578, y: by, w: 228, h: 56 }, 'ATLAS [ESC]', 'CHOOSE SORTIE', { id: 'nav_title' }, hits);

  ctx.restore();
  return hits;
}

/** Draw Pause Overlay with quick controls reference and resume/restart/hangar actions. */
export function drawPauseOverlay(ctx, world) {
  const hits = [];
  const w = VIEW.width;
  const h = VIEW.height;

  ctx.save();
  ctx.fillStyle = 'rgba(6, 17, 21, 0.64)';
  ctx.fillRect(0, 0, w, h);

  const px = 340;
  const py = 148;
  const pw = 600;
  const ph = 424;
  drawPaperPanel(ctx, px, py, pw, ph, { title: `SORTIE ${world.sortie.code} PAUSED`, accent: PALETTE.brassBright });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = `700 28px ${FONTS.serif}`;
  ctx.fillText('FLIGHT PAUSED', px + pw * 0.5, py + 36);

  for (let i = 0; i < CONTROL_HINTS.length; i += 1) {
    const cy = py + 86 + i * 29;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#203337';
    ctx.fillRect(px + 34, cy, 152, 22);
    ctx.fillStyle = PALETTE.lanternWarm;
    ctx.font = `700 10px ${FONTS.mono}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(CONTROL_HINTS[i].key, px + 110, cy + 11);

    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = `700 12px ${FONTS.sans}`;
    ctx.fillText(CONTROL_HINTS[i].label, px + 198, cy + 11);
  }

  drawBrassButton(ctx, { x: px + 34, y: py + 278, w: pw - 68, h: 52 }, 'RESUME FLIGHT [ P / ENTER ]', '', { primary: true, id: 'resume_flight' }, hits);
  drawBrassButton(ctx, { x: px + 34, y: py + 344, w: 170, h: 48 }, 'RETRY [R]', '', { id: 'retry_sortie' }, hits);
  drawBrassButton(ctx, { x: px + 216, y: py + 344, w: 170, h: 48 }, 'HANGAR [H]', '', { id: 'nav_hangar' }, hits);
  drawBrassButton(ctx, { x: px + 398, y: py + 344, w: 168, h: 48 }, 'ATLAS [ESC]', '', { id: 'nav_title' }, hits);

  ctx.restore();
  return hits;
}

function countChapterDone(career, chIdx) {
  let n = 0;
  for (let i = chIdx * 7; i < chIdx * 7 + 7; i += 1) {
    if (career.completedSorties[i]) n += 1;
  }
  return n;
}
