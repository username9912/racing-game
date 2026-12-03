// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, the camera eases after the player and the renderer paints world plus HUD.
// Screens: grid (title), countdown, racing, paused, finished.
// ?seed=N fixes the field. ?shot=cover|start|hairpin|finish stages a frozen scene for
// the dossier screenshots and sets window.__shotReady when painted.

import { BEST_KEY, CAR, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack, worldPos } from './track.js';
import { createWorld, EVENT_CONTACT, EVENT_FINISH, EVENT_GREEN, EVENT_LAP, EVENT_OVERTAKE, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_GRID, PHASE_RACING } from './world.js';
import { ACTION_CONFIRM, ACTION_FULLSCREEN, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { BUTTONS, drawHud } from './hud.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = buildTrack(createRandom(seed));
const world = createWorld(track, createRandom(seed ^ 0x9e3779b9));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    const v = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '');
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function paint(bestLapStored) {
  renderer.drawWorld(world.state);
  const ctx = renderer.ctx;
  ctx.setTransform(renderer.view.scale, 0, 0, renderer.view.scale, renderer.view.x, renderer.view.y);
  drawHud(ctx, world.state, bestLapStored);
  if (paused) {
    ctx.fillStyle = 'rgba(23,53,31,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#fff7e0';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 350);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P to resume', 640, 388);
  }
}

let paused = false;

function runShot(name) {
  stageShot(name, world);
  renderer.snapCamera(world.state);
  if (name === 'start') {
    // Centre on the middle of the grid so all eight cars fit above the banner.
    const mid = worldPos(track, -150, 0);
    renderer.camera.x = mid.x - FIELD.width / 2 - 30;
    renderer.camera.y = mid.y - FIELD.height / 2 + 130;
  }
  if (name === 'hairpin') {
    // Ease the look-ahead back so the drifting car sits clear of the top panels.
    renderer.camera.y -= 110;
  }
  let painted = 0;
  function frame() {
    paint(readBest());
    painted += 1;
    if (painted < 2) requestAnimationFrame(frame);
    else window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = (clientX - rect.left) * (canvas.width / rect.width);
  const py = (clientY - rect.top) * (canvas.height / rect.height);
  return {
    x: (px - renderer.view.x) / renderer.view.scale,
    y: (py - renderer.view.y) / renderer.view.scale,
  };
}

function runGame() {
  const input = createInput(canvas, toLogical);
  let bestLapStored = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastLights = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset();
    paused = false;
    accumulator = 0;
    renderer.snapCamera(world.state);
    world.startCountdown();
    announce('Race starting. Watch the lights.');
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      announce(audio.toggleMute() ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_FULLSCREEN) {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    }
    const phase = world.state.phase;
    if (actions & ACTION_RESTART && phase !== PHASE_GRID) {
      startRace();
      return;
    }
    if (actions & ACTION_PAUSE && (phase === PHASE_RACING || phase === PHASE_COUNTDOWN)) {
      paused = !paused;
      announce(paused ? 'Paused.' : 'Racing.');
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (phase === PHASE_GRID) {
        const b = BUTTONS.start;
        if (!click || (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) || click.y > 0) {
          startRace();
        }
      } else if (phase === PHASE_FINISHED) {
        startRace();
      } else if (paused) {
        paused = false;
      }
    }
  }

  function stepOnce() {
    const events = world.step(STEP, input.controls());
    const state = world.state;
    if (state.lights !== lastLights && state.phase === PHASE_COUNTDOWN) {
      audio.lightBeep(false);
      lastLights = state.lights;
    }
    if (events & EVENT_GREEN) {
      audio.lightBeep(true);
      announce('Green. Racing.');
    }
    if (events & EVENT_OVERTAKE) {
      audio.overtake();
      announce(`Overtake. Position ${state.player.position} of 8.`);
    }
    if (events & EVENT_LAP) {
      audio.lap();
      announce(`Lap ${state.player.lap} of 5.`);
      if (state.player.bestLap !== null && (bestLapStored === null || state.player.bestLap < bestLapStored)) {
        bestLapStored = state.player.bestLap;
        saveBest(bestLapStored);
      }
    }
    if (events & EVENT_CONTACT) audio.contact();
    if (events & EVENT_FINISH) {
      audio.finish();
      announce(`Finished. Position ${state.player.position} of 8.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (!paused) {
      accumulator += dt;
      while (accumulator >= STEP) {
        stepOnce();
        accumulator -= STEP;
      }
      renderer.updateCamera(world.state, dt);
    }
    const racing = world.state.phase === PHASE_RACING;
    audio.engine(world.state.player.speed / CAR.slipTopSpeed, racing && !paused);
    paint(bestLapStored);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.state.phase === PHASE_RACING) paused = true;
  });

  announce('Slipstream GP. Press Enter or click Start Race.');
  renderer.snapCamera(world.state);
  requestAnimationFrame(frame);
}

/** Concise JSON of the race for automated play checks (develop-web-game contract). */
function renderGameToText() {
  const s = world.state;
  const p = s.player;
  return JSON.stringify({
    mode: paused ? 'paused' : s.phase,
    time: Math.round(s.time * 1000) / 1000,
    score: s.score,
    player: {
      position: p.position, lap: p.lap, s: Math.round(p.s), lateral: Math.round(p.lateral),
      speedKmh: Math.round(p.speed * CAR.kmhPerPx), slipMultiplier: p.slipMultiplier,
      tireWear: Math.round(p.tireWear), fuel: Math.round(p.fuel), offTrack: p.offTrack,
    },
    order: s.order.map((r) => `${r.position}:${r.name}:lap${r.lap}`),
    banner: s.banner ? s.banner.text : null,
    note: 's is px along the circuit centerline from start/finish; lateral is px left of travel',
  });
}

window.render_game_to_text = renderGameToText;
window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i += 1) world.step(STEP, { throttle: true, brake: false, steer: 0, handbrake: false });
  renderer.updateCamera(world.state, ms / 1000);
  paint(readBest());
};

if (shot) runShot(shot);
else runGame();
