// Entry point & fixed-timestep game loop for LANTERN ATLAS.
// Handles DPR viewport scaling, career persistence, screen state transitions, click routing,
// WebAudio unlock, and deterministic ?shot=... capture (sets window.__shotReady = true).
import { VIEW, SCREEN, STEP, MAX_FRAME_DT, STORAGE_KEY, GAME_TITLE } from './config.js';
import { SORTIES, AIRCRAFT, REFITS, createDefaultCareer, computeAircraftProfile } from './catalog.js';
import { createWorld, stepWorld, sampleRiverX } from './world.js';
import { createFlightState, stepFlight, cycleFlaps, toggleGear, toggleLamps } from './flight.js';
import { createMissionState, stepMission, resolveDecision, pushRadio } from './missions.js';
import { createSceneRenderer } from './render-scene.js';
import { drawHud } from './render-hud.js';
import { drawTitleScreen, drawHangarScreen, drawFeatsScreen, drawWinScreen, drawLossScreen, drawPauseOverlay } from './screens.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const baseSeed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const sceneRenderer = createSceneRenderer();
let viewportTransform = { scale: 1, offsetX: 0, offsetY: 0, dpr: 1 };

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = Math.max(320, window.innerWidth);
  const cssH = Math.max(200, window.innerHeight);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const scale = Math.min(cssW / VIEW.width, cssH / VIEW.height);
  const offsetX = (cssW - VIEW.width * scale) * 0.5;
  const offsetY = (cssH - VIEW.height * scale) * 0.5;
  viewportTransform = { scale, offsetX, offsetY, dpr };
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function loadCareer() {
  const fresh = createDefaultCareer();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fresh;
    const saved = JSON.parse(raw);
    return {
      ...fresh,
      ...saved,
      equippedRefits: { ...fresh.equippedRefits, ...(saved.equippedRefits ?? {}) },
      completedSorties: { ...(saved.completedSorties ?? {}) },
      bestScores: { ...(saved.bestScores ?? {}) },
    };
  } catch {
    return fresh;
  }
}

function saveCareer(career) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(career));
  } catch {
    // Storage unavailable (private browsing); keep in-memory progression
  }
}

/** Draw any complete screen frame inside logical 1280x720 coordinates and return clickable hit rects. */
function renderFrame(state, muted) {
  const { dpr, scale, offsetX, offsetY } = viewportTransform;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#051014';
  ctx.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(0, 0, VIEW.width, VIEW.height);
  ctx.clip();

  // Always render the live night terraced river valley scene behind HUD or overlays
  const isMenuBg = state.screen !== SCREEN.PLAY && state.screen !== SCREEN.PAUSED;
  sceneRenderer.drawScene(ctx, state.world, state.flight, state.mission, {
    hideBanner: isMenuBg,
    hideAircraft: state.screen === SCREEN.WIN || state.screen === SCREEN.HANGAR || state.screen === SCREEN.FEATS,
  });

  let hits = [];
  if (state.screen === SCREEN.PLAY) {
    hits = drawHud(ctx, state.world, state.flight, state.mission, { muted });
  } else if (state.screen === SCREEN.PAUSED) {
    drawHud(ctx, state.world, state.flight, state.mission, { muted });
    hits = drawPauseOverlay(ctx, state.world);
  } else if (state.screen === SCREEN.TITLE) {
    hits = drawTitleScreen(ctx, state.career, state.ui);
  } else if (state.screen === SCREEN.HANGAR) {
    hits = drawHangarScreen(ctx, state.career, state.ui);
  } else if (state.screen === SCREEN.FEATS) {
    hits = drawFeatsScreen(ctx, state.career, state.ui);
  } else if (state.screen === SCREEN.WIN) {
    hits = drawWinScreen(ctx, state.world, state.flight, state.mission, state.career);
  } else if (state.screen === SCREEN.LOSS) {
    hits = drawLossScreen(ctx, state.world, state.flight, state.mission, state.career);
  }

  ctx.restore();
  return hits;
}

/** Deterministic screenshot mode: stage scene, paint two frames for crisp layout, signal window.__shotReady. */
function runShotMode(name) {
  const state = stageShot(name, baseSeed);
  let painted = 0;
  function paint() {
    resizeCanvas();
    renderFrame(state, false);
    painted += 1;
    if (painted < 2) {
      requestAnimationFrame(paint);
    } else {
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

/** Interactive full-game mode. */
function runInteractiveGame() {
  const career = loadCareer();
  const audio = createAudio(career.muted);
  let returnScreen = SCREEN.TITLE;
  let lastHits = [];

  const ui = { hangarSlot: 'engine' };

  function buildRun(sortieIdx, seedOffset = 0) {
    const sortie = SORTIES[Math.max(0, Math.min(SORTIES.length - 1, sortieIdx))];
    const profile = computeAircraftProfile(career.selectedAircraft, career.equippedRefits);
    const world = createWorld(sortie, profile, baseSeed + seedOffset);
    const flight = createFlightState(world);
    const mission = createMissionState(world);
    return { world, flight, mission };
  }

  let runCounter = 0;
  const initial = buildRun(career.selectedSortie, 0);
  const state = {
    screen: SCREEN.TITLE,
    career,
    ui,
    world: initial.world,
    flight: initial.flight,
    mission: initial.mission,
  };

  // Start title backdrop gently cruising mid-valley
  state.flight.z = 380;
  state.flight.x = sampleRiverX(state.world, state.flight.z);

  const input = createInput(canvas, () => viewportTransform, () => audio.unlock());

  function launchSortie(sortieIdx = career.selectedSortie) {
    career.selectedSortie = sortieIdx;
    career.selectedChapter = Math.floor(sortieIdx / 7);
    saveCareer(career);
    runCounter += 1;
    const run = buildRun(sortieIdx, runCounter * 17);
    state.world = run.world;
    state.flight = run.flight;
    state.mission = run.mission;
    state.screen = SCREEN.PLAY;
    audio.playClick();
    announce(`Launching Sortie ${run.world.sortie.code}: ${run.world.sortie.name}.`);
  }

  function openHangar() {
    returnScreen = state.screen === SCREEN.PLAY || state.screen === SCREEN.PAUSED ? SCREEN.PAUSED : SCREEN.TITLE;
    state.screen = SCREEN.HANGAR;
    audio.playClick();
    announce('Hangar open.');
  }

  function openFeats() {
    returnScreen = state.screen === SCREEN.PLAY || state.screen === SCREEN.PAUSED ? SCREEN.PAUSED : SCREEN.TITLE;
    state.screen = SCREEN.FEATS;
    audio.playClick();
    announce('Feats board open.');
  }

  function handleButtonHit(id) {
    if (id === 'launch_sortie' || id === 'retry_sortie') {
      launchSortie(career.selectedSortie);
    } else if (id === 'next_sortie') {
      launchSortie(Math.min(SORTIES.length - 1, career.selectedSortie + 1));
    } else if (id === 'nav_hangar') {
      openHangar();
    } else if (id === 'nav_feats') {
      openFeats();
    } else if (id === 'nav_title') {
      state.screen = SCREEN.TITLE;
      audio.playClick();
    } else if (id === 'resume_flight') {
      state.screen = SCREEN.PLAY;
      audio.playClick();
    } else if (id === 'decision_divert') {
      if (resolveDecision('divert', state.world, state.mission)) audio.playClick();
    } else if (id === 'decision_press') {
      if (resolveDecision('press', state.world, state.mission)) audio.playClick();
    } else if (id === 'hud_flaps') {
      const res = cycleFlaps(state.flight);
      if (res.jammed) pushRadio(state.mission, 'WARNING: FLAP ACTUATOR JAMMED BY DAMAGE');
      audio.playClick();
    } else if (id === 'hud_gear') {
      const res = toggleGear(state.flight);
      if (res.jammed) pushRadio(state.mission, 'WARNING: LANDING GEAR ACTUATOR JAMMED');
      audio.playClick();
    } else if (id === 'hud_lamps') {
      toggleLamps(state.flight);
      audio.playClick();
    } else if (id.startsWith('chapter_')) {
      const ch = Number.parseInt(id.slice(8), 10);
      career.selectedChapter = ch;
      career.selectedSortie = ch * 7;
      saveCareer(career);
      audio.playClick();
    } else if (id.startsWith('sortie_')) {
      const idx = Number.parseInt(id.slice(7), 10);
      if (career.selectedSortie === idx && state.screen === SCREEN.TITLE) {
        launchSortie(idx);
      } else {
        career.selectedSortie = idx;
        saveCareer(career);
        audio.playClick();
      }
    } else if (id.startsWith('craft_')) {
      const aid = id.slice(6);
      const craft = AIRCRAFT.find((a) => a.id === aid);
      if (!craft) return;
      if (career.ownedAircraft.includes(aid)) {
        career.selectedAircraft = aid;
      } else if (career.credits >= craft.cost) {
        career.credits -= craft.cost;
        career.ownedAircraft.push(aid);
        career.selectedAircraft = aid;
      }
      saveCareer(career);
      audio.playClick();
    } else if (id.startsWith('slot_')) {
      ui.hangarSlot = id.slice(5);
      audio.playClick();
    } else if (id.startsWith('refit_')) {
      const rid = id.slice(6);
      const refit = REFITS.find((r) => r.id === rid);
      if (!refit) return;
      if (career.ownedRefits.includes(rid)) {
        career.equippedRefits[refit.slot] = rid;
      } else if (career.credits >= refit.cost) {
        career.credits -= refit.cost;
        career.ownedRefits.push(rid);
        career.equippedRefits[refit.slot] = rid;
      }
      saveCareer(career);
      audio.playClick();
    }
  }

  function processInputs() {
    // 1. Canvas pointer clicks against rendered hit rects (topmost hit wins)
    const clicks = input.takeClicks();
    for (const pt of clicks) {
      let matched = false;
      for (let i = lastHits.length - 1; i >= 0; i -= 1) {
        const h = lastHits[i];
        if (pt.x >= h.x && pt.x <= h.x + h.w && pt.y >= h.y && pt.y <= h.y + h.h) {
          handleButtonHit(h.id);
          matched = true;
          break;
        }
      }
      // First screen playable immediately: clicking anywhere open on Title starts selected sortie
      if (!matched && state.screen === SCREEN.TITLE) {
        launchSortie(career.selectedSortie);
      }
    }

    // 2. Keyboard one-shot actions
    const actions = input.takeActions();
    for (const act of actions) {
      if (act === 'mute') {
        career.muted = audio.toggleMute();
        saveCareer(career);
        continue;
      }
      if (act === 'hangar' && state.screen !== SCREEN.HANGAR) {
        openHangar();
        continue;
      }
      if (act === 'feats' && state.screen !== SCREEN.FEATS) {
        openFeats();
        continue;
      }

      if (state.screen === SCREEN.TITLE) {
        if (act === 'confirm') launchSortie(career.selectedSortie);
        else if (act === 'menu_up') {
          career.selectedSortie = (career.selectedSortie + SORTIES.length - 1) % SORTIES.length;
          career.selectedChapter = Math.floor(career.selectedSortie / 7);
          audio.playClick();
        } else if (act === 'menu_down') {
          career.selectedSortie = (career.selectedSortie + 1) % SORTIES.length;
          career.selectedChapter = Math.floor(career.selectedSortie / 7);
          audio.playClick();
        } else if (act === 'menu_left') {
          career.selectedChapter = (career.selectedChapter + 3) % 4;
          career.selectedSortie = career.selectedChapter * 7;
          audio.playClick();
        } else if (act === 'menu_right') {
          career.selectedChapter = (career.selectedChapter + 1) % 4;
          career.selectedSortie = career.selectedChapter * 7;
          audio.playClick();
        }
      } else if (state.screen === SCREEN.PLAY) {
        if (act === 'flaps') {
          const res = cycleFlaps(state.flight);
          if (res.jammed) pushRadio(state.mission, 'WARNING: FLAPS JAMMED BY DAMAGE');
          audio.playClick();
        } else if (act === 'gear') {
          const res = toggleGear(state.flight);
          if (res.jammed) pushRadio(state.mission, 'WARNING: LANDING GEAR JAMMED');
          audio.playClick();
        } else if (act === 'lamps') {
          toggleLamps(state.flight);
          audio.playClick();
        } else if (act === 'divert') {
          if (resolveDecision('divert', state.world, state.mission)) audio.playClick();
        } else if (act === 'press') {
          if (resolveDecision('press', state.world, state.mission)) audio.playClick();
        } else if (act === 'pause' || act === 'escape') {
          state.screen = SCREEN.PAUSED;
          audio.playClick();
          announce('Paused.');
        } else if (act === 'restart') {
          launchSortie(career.selectedSortie);
        }
      } else if (state.screen === SCREEN.PAUSED) {
        if (act === 'pause' || act === 'confirm' || act === 'escape') {
          state.screen = SCREEN.PLAY;
          audio.playClick();
        } else if (act === 'restart') {
          launchSortie(career.selectedSortie);
        }
      } else if (state.screen === SCREEN.HANGAR || state.screen === SCREEN.FEATS) {
        if (act === 'escape') {
          state.screen = returnScreen;
          audio.playClick();
        } else if (act === 'confirm' && state.screen === SCREEN.HANGAR) {
          launchSortie(career.selectedSortie);
        }
      } else if (state.screen === SCREEN.WIN) {
        if (act === 'confirm') {
          if (career.selectedSortie < SORTIES.length - 1) launchSortie(career.selectedSortie + 1);
          else state.screen = SCREEN.TITLE;
        } else if (act === 'restart') {
          launchSortie(career.selectedSortie);
        } else if (act === 'escape') {
          state.screen = SCREEN.TITLE;
        }
      } else if (state.screen === SCREEN.LOSS) {
        if (act === 'confirm' || act === 'restart') {
          launchSortie(career.selectedSortie);
        } else if (act === 'escape') {
          state.screen = SCREEN.TITLE;
        }
      }
    }
  }

  function stepSimulation(dt) {
    if (state.screen === SCREEN.TITLE) {
      // Gentle scenic valley autopilot cruise behind the Title Dispatch screen
      state.world.time += dt;
      state.flight.z += 22 * dt;
      if (state.flight.z > state.world.sortie.distance - 700) state.flight.z = 220;
      const targetX = sampleRiverX(state.world, state.flight.z + 120);
      const dx = targetX - state.flight.x;
      state.flight.x += dx * dt * 0.9;
      state.flight.bank = Math.max(-0.28, Math.min(0.28, dx * 0.01));
      state.flight.y = 52 + Math.sin(state.world.time * 0.6) * 5;
      state.flight.propAngle = (state.flight.propAngle + 28 * dt) % (Math.PI * 2);
      return;
    }

    if (state.screen !== SCREEN.PLAY) return;

    stepWorld(state.world, dt);
    const controls = input.readFlightControls();
    const flightEvents = stepFlight(state.flight, state.world, controls, dt);
    stepMission(state.mission, state.world, state.flight, flightEvents, career, dt, audio);

    if (state.mission.ended) {
      saveCareer(career);
      state.screen = state.mission.won ? SCREEN.WIN : SCREEN.LOSS;
      announce(
        state.mission.won
          ? `Delivered! ${state.mission.breakdown.grade}. Score ${state.mission.score}.`
          : `Sortie lost: ${state.mission.lossReason}.`,
      );
    }
  }

  let accumulator = 0;
  let lastNow = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - lastNow) / 1000, MAX_FRAME_DT);
    lastNow = now;
    accumulator += dt;

    processInputs();

    while (accumulator >= STEP) {
      stepSimulation(STEP);
      accumulator -= STEP;
    }

    audio.updateFlight(state.flight, state.screen === SCREEN.PLAY);
    lastHits = renderFrame(state, audio.isMuted());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.screen === SCREEN.PLAY) {
      state.screen = SCREEN.PAUSED;
      announce('Paused.');
    }
  });

  announce(`${GAME_TITLE}. Press Enter or click to launch sortie.`);
  requestAnimationFrame(frame);
}

if (shotParam) runShotMode(shotParam);
else runInteractiveGame();
