// Soft procedural WebAudio engine: warm radial engine hum, river/wind/paper ambience,
// pentatonic ceramic/brass gate chimes, muted wood/paper clip, and resonant low bells. Zero harsh beeps.
import { clamp } from './rng.js';

const PENTATONIC_HZ = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

export function createAudio(initialMuted = false) {
  let ctx = null;
  let master = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let windGain = null;
  let windFilter = null;
  let muted = Boolean(initialMuted);
  let ready = false;

  function ensureStarted() {
    if (ready || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.42;
      master.connect(ctx.destination);

      // 1. Warm low radial propeller hum (filtered triangle + sub-octave sine)
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 165;
      engineFilter.Q.value = 1.4;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0.001;

      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'triangle';
      engineOsc1.frequency.value = 62;

      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'sine';
      engineOsc2.frequency.value = 31;

      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc1.start();
      engineOsc2.start();

      // 2. Soft river / valley wind / paper-lantern ambience (filtered brown noise loop)
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i += 1) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.025 * white) / 1.025;
        data[i] = lastOut * 2.4;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 260;
      windFilter.Q.value = 0.7;

      windGain = ctx.createGain();
      windGain.gain.value = 0.001;

      noiseSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      noiseSrc.start();

      ready = true;
    } catch {
      ready = false;
    }
  }

  function unlock() {
    ensureStarted();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.04);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  /** Modulate continuous engine hum and valley wind ambience from live flight state. */
  function updateFlight(flight, playing) {
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime;
    if (!playing || !flight) {
      engineGain.gain.setTargetAtTime(0.0005, now, 0.14);
      windGain.gain.setTargetAtTime(0.035, now, 0.2);
      return;
    }
    const hasFuel = flight.fuel > 0.01;
    const thr = hasFuel ? flight.throttle : 0.04;
    const baseHz = 46 + thr * 44 + clamp(flight.airspeed * 0.28, 0, 22);
    engineOsc1.frequency.setTargetAtTime(baseHz, now, 0.08);
    engineOsc2.frequency.setTargetAtTime(baseHz * 0.5, now, 0.08);
    engineFilter.frequency.setTargetAtTime(125 + thr * 140, now, 0.08);
    engineGain.gain.setTargetAtTime(hasFuel ? 0.14 + thr * 0.12 : 0.02, now, 0.1);

    const windAmt = clamp(0.06 + (Math.abs(flight.crosswind) * 0.014) + (flight.airspeed * 0.002), 0.05, 0.28);
    windFilter.frequency.setTargetAtTime(200 + Math.abs(flight.crosswind) * 24 + (flight.airBrake ? 160 : 0), now, 0.12);
    windGain.gain.setTargetAtTime(windAmt, now, 0.12);
  }

  /** Soft bell/chime note helper (never harsh or piercing). */
  function playTone(freq, dur, gainPeak = 0.16, type = 'sine', delay = 0) {
    if (!ready || !ctx || muted) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  /** Gentle ascending pentatonic chime when threading a lantern gate cleanly. */
  function playGateChime(streak, isBonus) {
    const idx = clamp((streak - 1) % PENTATONIC_HZ.length, 0, PENTATONIC_HZ.length - 1);
    const root = PENTATONIC_HZ[idx];
    playTone(root, 0.65, 0.16, 'sine', 0);
    playTone(root * 1.5, 0.55, 0.08, 'triangle', 0.05);
    if (isBonus) {
      playTone(root * 2.0, 0.72, 0.07, 'sine', 0.11);
    }
  }

  /** Soft muffled bamboo/paper knock on ring clip or minor scrape. */
  function playClip() {
    playTone(132, 0.24, 0.22, 'triangle', 0);
    playTone(88, 0.30, 0.18, 'sine', 0.02);
  }

  /** Quiet low wind sigh on missed gate. */
  function playMiss() {
    playTone(210, 0.35, 0.08, 'sine', 0);
    playTone(174, 0.42, 0.07, 'sine', 0.09);
  }

  /** Warm double brass ship-bell when Divert-or-Press decision card opens. */
  function playDecisionBell() {
    playTone(440, 0.75, 0.13, 'sine', 0);
    playTone(659.25, 0.65, 0.07, 'triangle', 0.01);
    playTone(440, 0.85, 0.12, 'sine', 0.24);
  }

  /** Soft low resonant warning pulse (stall, bingo fuel, flood rising — never shrill). */
  function playWarning(kind) {
    if (kind === 'stall') {
      playTone(145, 0.22, 0.14, 'triangle', 0);
      playTone(130, 0.24, 0.12, 'triangle', 0.18);
    } else if (kind === 'bingo') {
      playTone(329.63, 0.52, 0.11, 'sine', 0);
      playTone(261.63, 0.62, 0.11, 'sine', 0.22);
    } else {
      playTone(196, 0.85, 0.14, 'sine', 0);
      playTone(293.66, 0.75, 0.06, 'triangle', 0.05);
    }
  }

  /** Soft brass mechanical click for flaps, gear, lamp switch, or UI buttons. */
  function playClick() {
    playTone(340, 0.07, 0.07, 'triangle', 0);
  }

  /** Warm pentatonic arrival chord on successful night post delivery. */
  function playWinChord() {
    playTone(293.66, 1.1, 0.14, 'sine', 0);
    playTone(369.99, 1.1, 0.10, 'sine', 0.11);
    playTone(440.0, 1.2, 0.12, 'sine', 0.22);
    playTone(587.33, 1.4, 0.12, 'triangle', 0.34);
  }

  /** Low solemn descent chord on loss. */
  function playLossTone() {
    playTone(220, 0.9, 0.14, 'triangle', 0);
    playTone(174.6, 1.0, 0.12, 'sine', 0.2);
    playTone(130.8, 1.2, 0.14, 'sine', 0.42);
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    isMuted,
    updateFlight,
    playGateChime,
    playClip,
    playMiss,
    playDecisionBell,
    playWarning,
    playClick,
    playWinChord,
    playLossTone,
  };
}
