// Keyboard + mouse input manager: flight yoke axes, throttle wheel/keys, mouse-drag steer,
// canvas click hit-testing in logical 1280x720 space, and one-shot action queue.
import { VIEW } from './config.js';
import { clamp } from './rng.js';

export function createInput(canvas, getTransform, onFirstInteraction) {
  const keys = new Set();
  const actionQueue = [];
  let wheelThrottle = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMoved = false;
  let dragRoll = 0;
  let dragPitch = 0;
  let pointerPos = { x: VIEW.width * 0.5, y: VIEW.height * 0.5 };
  const clickQueue = [];

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const tr = getTransform();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    return {
      x: (px - tr.offsetX) / tr.scale,
      y: (py - tr.offsetY) / tr.scale,
    };
  }

  function pushAction(name) {
    actionQueue.push(name);
  }

  function onKeyDown(e) {
    onFirstInteraction?.();
    const code = e.code;
    const preventKeys = [
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
      'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract',
    ];
    if (preventKeys.includes(code)) e.preventDefault();

    const firstPress = !keys.has(code);
    keys.add(code);
    if (!firstPress) return;

    if (code === 'KeyF') pushAction('flaps');
    else if (code === 'KeyG') pushAction('gear');
    else if (code === 'KeyL') pushAction('lamps');
    else if (code === 'KeyP') pushAction('pause');
    else if (code === 'KeyM') pushAction('mute');
    else if (code === 'KeyH') pushAction('hangar');
    else if (code === 'KeyB') pushAction('feats');
    else if (code === 'KeyR') pushAction('restart');
    else if (code === 'Digit1' || code === 'Numpad1') pushAction('divert');
    else if (code === 'Digit2' || code === 'Numpad2') pushAction('press');
    else if (code === 'Enter') pushAction('confirm');
    else if (code === 'Escape') pushAction('escape');
    else if (code === 'ArrowUp' || code === 'KeyW') pushAction('menu_up');
    else if (code === 'ArrowDown' || code === 'KeyS') pushAction('menu_down');
    else if (code === 'ArrowLeft' || code === 'KeyA') pushAction('menu_left');
    else if (code === 'ArrowRight' || code === 'KeyD') pushAction('menu_right');
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onBlur() {
    keys.clear();
    dragging = false;
    dragRoll = 0;
    dragPitch = 0;
  }

  function onPointerDown(e) {
    onFirstInteraction?.();
    if (e.button !== 0) return;
    const pt = toLogical(e.clientX, e.clientY);
    pointerPos = pt;
    dragging = true;
    dragStartX = pt.x;
    dragStartY = pt.y;
    dragMoved = false;
    dragRoll = 0;
    dragPitch = 0;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Capture may fail on synthetic events
    }
  }

  function onPointerMove(e) {
    const pt = toLogical(e.clientX, e.clientY);
    pointerPos = pt;
    if (!dragging) return;
    const dx = pt.x - dragStartX;
    const dy = pt.y - dragStartY;
    if (Math.hypot(dx, dy) > 8) dragMoved = true;
    if (dragMoved) {
      dragRoll = clamp(dx / 115, -1, 1);
      // Dragging up pitches climb (+), dragging down descends (-)
      dragPitch = clamp(-dy / 95, -1, 1);
    }
  }

  function onPointerUp(e) {
    const pt = toLogical(e.clientX, e.clientY);
    pointerPos = pt;
    if (dragging && !dragMoved) {
      clickQueue.push(pt);
    }
    dragging = false;
    dragMoved = false;
    dragRoll = 0;
    dragPitch = 0;
  }

  function onWheel(e) {
    onFirstInteraction?.();
    e.preventDefault();
    wheelThrottle += clamp(-Math.sign(e.deltaY) * 0.18, -0.25, 0.25);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  /** Read continuous flight control axes for the current physics step. */
  function readFlightControls() {
    let roll = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (dragging && dragMoved) roll = clamp(roll + dragRoll, -1, 1);

    let pitch = 0;
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
    if (dragging && dragMoved) pitch = clamp(pitch + dragPitch, -1, 1);

    let throttleDelta = 0;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal') || keys.has('NumpadAdd')) {
      throttleDelta += 1;
    }
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus') || keys.has('NumpadSubtract')) {
      throttleDelta -= 1;
    }
    if (Math.abs(wheelThrottle) > 0.001) {
      throttleDelta += wheelThrottle * 8;
      wheelThrottle = 0;
    }

    const airBrake = keys.has('Space');
    return { roll, pitch, throttleDelta, airBrake };
  }

  function takeActions() {
    const out = actionQueue.splice(0, actionQueue.length);
    return out;
  }

  function takeClicks() {
    return clickQueue.splice(0, clickQueue.length);
  }

  function getPointer() {
    return pointerPos;
  }

  return { readFlightControls, takeActions, takeClicks, getPointer };
}
