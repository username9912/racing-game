// Deterministic screenshot staging. ?shot=cover|start|hairpin|finish&seed=N puts the
// race into a frozen, reproducible scene: the cover overtake on lap 3 with slipstream
// charged, the start grid on green, a hairpin drift, and the finished results table.
// The same seed always gives the same frame, so the dossier shots are byte-stable.

import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING } from './world.js';
import { rankRacers } from './cars.js';
import { cornerSeverityAhead } from './track.js';

function place(state, racer, lap, s, lateral, speed) {
  racer.lap = lap;
  racer.s = s;
  racer.lateral = lateral;
  racer.speed = speed;
  racer.progress = (lap - 1) * state.track.length + s;
}

/** Find the s of the tightest hairpin on the circuit. */
function hairpinS(track) {
  let bestS = 0;
  let best = -1;
  for (let s = 0; s < track.length; s += 60) {
    const sev = cornerSeverityAhead(track, s, 300).severity;
    if (sev > best) { best = sev; bestS = s; }
  }
  return bestS;
}

export function stageShot(name, world) {
  const state = world.state;
  const track = state.track;
  const racers = state.racers;
  const player = state.player;

  if (name === 'start') {
    state.phase = PHASE_COUNTDOWN;
    state.lights = 4;
    state.time = 0;
    world.setBanner('GREEN! GO GO GO', '5 laps, 8 racers, slipstream to win', 99);
    return { screen: 'racing' };
  }

  if (name === 'hairpin') {
    state.phase = PHASE_RACING;
    state.time = 38.42;
    const hs = hairpinS(track);
    place(state, player, 2, hs + 120, -30, 330);
    player.drift = 0.42;
    player.tireWear = 34;
    player.fuel = 74;
    player.bestLap = 24.208;
    player.lastLap = 25.441;
    player.lapStart = state.time - 14;
    for (let i = 0; i < 14; i += 1) {
      state.skidMarks.push({ s: hs + 20 + i * 8, lateral: -34 + i * 0.6, life: 6 });
    }
    for (let i = 0; i < 8; i += 1) {
      state.particles.push({
        kind: 'dust', s: hs + 40 + i * 7, lateral: -44 + (i % 4) * 7,
        vx: 0, vy: 0, life: 0.55, maxLife: 0.7, size: 4 + (i % 3) * 2,
      });
    }
    const others = racers.slice(1);
    others.forEach((r, i) => {
      place(state, r, 2, hs - 260 - i * 190, -40 + (i % 3) * 35, 300 + i * 12);
      r.bestLap = 23.9 + i * 0.3;
      r.lastLap = 24.6 + i * 0.35;
    });
    state.score = 750;
    state.order = rankRacers(track, racers);
    world.setBanner('HAIRPIN DRIFT', 'Brake early, rotate, power out', 99);
    return { screen: 'racing' };
  }

  if (name === 'finish') {
    state.phase = PHASE_FINISHED;
    state.time = 126.72;
    const order = [racers[2], player, racers[1], racers[4], racers[3], racers[6], racers[5], racers[7]];
    order.forEach((r, i) => {
      place(state, r, 6, 120 - i * 10, -40 + (i % 4) * 26, 240 - i * 12);
      r.finished = true;
      r.finishTime = 121.4 + i * 1.35;
      r.bestLap = 23.842 + i * 0.28;
      r.lastLap = 24.9 + i * 0.3;
      r.tireWear = 52 + i * 3;
      r.fuel = 35 - i * 2;
    });
    player.bestLap = 24.182;
    state.score = 1750;
    state.order = rankRacers(track, racers);
    return { screen: 'finished' };
  }

  // Default: the cover. Lap 3 overtake, player second, slipstream charged to x3,
  // side by side with the leader on the start straight so the whole proof frame reads.
  state.phase = PHASE_RACING;
  state.time = 56.42;
  const straightS = track.length * 0.06;
  place(state, racers[1], 3, straightS + 46, -34, 498); // leader RUE
  place(state, player, 3, straightS, 30, 545); // player alongside, faster
  player.slipCharge = 2.4;
  player.slipMultiplier = 3;
  player.slipMaxShown = true;
  player.tireWear = 41;
  player.fuel = 61;
  player.bestLap = 24.182;
  player.lastLap = 24.907;
  player.lapStart = state.time - 8.3;
  racers[1].bestLap = 23.918;
  racers[1].lastLap = 24.564;
  const rest = racers.slice(2);
  rest.forEach((r, i) => {
    place(state, r, 3, straightS - 240 - i * 210, -45 + (i % 3) * 40, 470 - i * 14);
    r.bestLap = 24.3 + i * 0.3;
    r.lastLap = 24.8 + i * 0.35;
  });
  state.score = 1250;
  state.order = rankRacers(track, racers);
  world.setBanner('OVERTAKE! +750', 'P3 to P2 x3 slipstream, 250 x 3 = 750', 99);
  for (let i = 0; i < 8; i += 1) {
    state.particles.push({
      kind: 'spark', s: straightS + 20 + i * 4, lateral: 2 + (i % 3) * 6,
      vx: 0, vy: 0, life: 0.3, maxLife: 0.35, size: 2.5,
    });
  }
  return { screen: 'racing' };
}
