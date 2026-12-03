// Race state: grid, start lights, lap timing, live positions, slipstream scoring,
// banners and the finish. Pure simulation, no drawing. Events are returned as flags so
// audio and particles can react without the world knowing about them.

import { RACE, SLIPSTREAM, WEAR } from './config.js';
import { createRacers, gapSeconds, progressOf, rankRacers, resolveContacts, slipstreamFrom, stepAi, stepPlayer } from './cars.js';
import { cornerSeverityAhead } from './track.js';

export const EVENT_OVERTAKE = 1;
export const EVENT_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_CONTACT = 8;
export const EVENT_GREEN = 16;
export const EVENT_SLIP_MAX = 32;

export const PHASE_GRID = 'grid';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

export function createWorld(track, random) {
  const racers = createRacers(track, random);
  const state = {
    track,
    racers,
    player: racers[0],
    order: rankRacers(track, racers),
    phase: PHASE_GRID,
    time: 0,
    countdown: 0,
    lights: 0, // 0 off, 1..3 reds, 4 green
    score: 0,
    banner: null, // { text, sub, until }
    particles: [],
    skidMarks: [],
    cloudOffset: 0,
    bestLapOverall: null,
    message: 'Press Enter or click START',
  };

  function reset() {
    const fresh = createRacers(track, random);
    state.racers = fresh;
    state.player = fresh[0];
    state.order = rankRacers(track, fresh);
    state.phase = PHASE_GRID;
    state.time = 0;
    state.countdown = 0;
    state.lights = 0;
    state.score = 0;
    state.banner = null;
    state.particles = [];
    state.skidMarks = [];
    state.bestLapOverall = null;
    state.message = 'Press Enter or click START';
  }

  function startCountdown() {
    if (state.phase !== PHASE_GRID) return;
    state.phase = PHASE_COUNTDOWN;
    state.countdown = 0;
    state.lights = 0;
    state.message = 'Watch the lights';
  }

  function setBanner(text, sub, seconds) {
    state.banner = { text, sub, until: state.time + seconds };
  }

  function crossLine(racer) {
    const lapTime = state.time - racer.lapStart;
    if (racer.lap >= 1 && racer.lapStart > 0) {
      racer.lastLap = lapTime;
      if (racer.bestLap === null || lapTime < racer.bestLap) racer.bestLap = lapTime;
      if (state.bestLapOverall === null || lapTime < state.bestLapOverall) state.bestLapOverall = lapTime;
    }
    racer.lapStart = state.time;
    racer.lap += 1;
    racer.tireWear = Math.min(100, racer.tireWear + WEAR.tirePerLap);
    racer.fuel = Math.max(0, racer.fuel - WEAR.fuelPerLap);
    if (racer.lap > RACE.laps && !racer.finished) {
      racer.finished = true;
      racer.finishTime = state.time;
      return true;
    }
    return false;
  }

  function step(dt, controls) {
    let events = 0;
    state.cloudOffset += dt * 6;
    if (state.banner && state.time > state.banner.until) state.banner = null;
    for (const r of state.racers) if (r.contactFlash > 0) r.contactFlash -= dt;

    if (state.phase === PHASE_GRID) return events;

    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown += dt;
      const stage = Math.floor(state.countdown / RACE.countdownStep);
      state.lights = Math.min(3, stage);
      if (stage >= 4) {
        state.phase = PHASE_RACING;
        state.lights = 4;
        state.time = 0;
        for (const r of state.racers) r.lapStart = 0;
        setBanner('GREEN! GO GO GO', '5 laps, 8 racers, slipstream to win', 2.2);
        events |= EVENT_GREEN;
      }
      return events;
    }

    if (state.phase === PHASE_RACING || state.phase === PHASE_FINISHED) {
      state.time += dt;
      const player = state.player;
      const prevPosition = player.position;
      const playerProgress = progressOf(track, player);

      // Slipstream: the strongest tow from any car ahead.
      let tow = 0;
      let towFrom = null;
      for (const r of state.racers) {
        if (r === player) continue;
        const t = slipstreamFrom(track, player, r);
        if (t > tow) { tow = t; towFrom = r; }
      }
      if (tow > 0) {
        player.slipCharge = Math.min(SLIPSTREAM.maxMultiplier, player.slipCharge + SLIPSTREAM.chargePerSecond * dt * (0.5 + tow));
        player.slipMultiplier = 1 + Math.floor(player.slipCharge);
        if (player.slipMultiplier >= SLIPSTREAM.maxMultiplier && !player.slipMaxShown) {
          player.slipMaxShown = true;
          setBanner('SLIPSTREAM x3', `Tucked behind ${towFrom ? towFrom.name : ''}, top speed up`, 1.6);
          events |= EVENT_SLIP_MAX;
        }
      } else {
        player.slipCharge = Math.max(0, player.slipCharge - dt * 0.8);
        player.slipMultiplier = 1 + Math.floor(player.slipCharge);
        if (player.slipCharge === 0) player.slipMaxShown = false;
      }

      const pEvents = stepPlayer(track, player, controls, dt, tow);
      if (pEvents.drifted || pEvents.offTrack) spawnDust(state, player, pEvents.offTrack);
      if (pEvents.drifted) addSkid(state, player);

      for (const r of state.racers) {
        if (r.isPlayer || r.finished) continue;
        let aiTow = 0;
        for (const other of state.racers) {
          if (other === r) continue;
          aiTow = Math.max(aiTow, slipstreamFrom(track, r, other));
        }
        stepAi(track, r, dt, playerProgress, aiTow);
      }
      for (const r of state.racers) r.progress = progressOf(track, r);
      const hits = resolveContacts(track, state.racers);
      if (hits.length > 0) {
        events |= EVENT_CONTACT;
        for (const r of hits) spawnSparks(state, r);
      }

      // Lap crossing: s wrapped past the line.
      for (const r of state.racers) {
        if (r.s >= track.length) {
          r.s -= track.length;
          const finishedNow = crossLine(r);
          if (r.isPlayer) {
            events |= finishedNow ? EVENT_FINISH : EVENT_LAP;
            if (finishedNow) {
              state.phase = PHASE_FINISHED;
              setBanner('FINISH!', `P${r.position} of ${RACE.racers}, best lap ${formatTime(r.bestLap)}`, 4);
            } else if (r.lap === RACE.laps) {
              setBanner('FINAL LAP', `Best lap ${formatTime(r.bestLap)}`, 2);
            } else {
              setBanner(`LAP ${r.lap}/${RACE.laps}`, `Last lap ${formatTime(r.lastLap)}`, 1.6);
            }
          }
        }
      }

      state.order = rankRacers(track, state.racers);
      if (state.phase === PHASE_RACING && player.position < prevPosition) {
        const gained = prevPosition - player.position;
        const points = SLIPSTREAM.overtakePoints * gained * player.slipMultiplier;
        state.score += points;
        setBanner(`OVERTAKE! +${points}`, `P${prevPosition} to P${player.position} x${player.slipMultiplier} slipstream`, 1.8);
        events |= EVENT_OVERTAKE;
      }
      if (state.phase === PHASE_FINISHED) {
        player.speed *= 1 - dt * 0.4;
        player.s += player.speed * dt;
      }
    }

    updateParticles(state, dt);
    return events;
  }

  function spawnDust(st, racer, offTrack) {
    if (st.particles.length > 220) return;
    st.particles.push({
      kind: offTrack ? 'grass' : 'dust',
      s: racer.s, lateral: racer.lateral + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
      life: 0.7, maxLife: 0.7, size: 5 + Math.random() * 7,
    });
  }

  function spawnSparks(st, racer) {
    for (let i = 0; i < 5; i += 1) {
      if (st.particles.length > 260) return;
      st.particles.push({
        kind: 'spark',
        s: racer.s, lateral: racer.lateral + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160,
        life: 0.35, maxLife: 0.35, size: 2 + Math.random() * 2,
      });
    }
  }

  function addSkid(st, racer) {
    st.skidMarks.push({ s: racer.s, lateral: racer.lateral, life: 6 });
    if (st.skidMarks.length > 300) st.skidMarks.shift();
  }

  function updateParticles(st, dt) {
    for (let i = st.particles.length - 1; i >= 0; i -= 1) {
      const p = st.particles[i];
      p.life -= dt;
      p.s += p.vx * dt * 0.2;
      p.lateral += p.vy * dt * 0.2;
      if (p.life <= 0) st.particles.splice(i, 1);
    }
    for (let i = st.skidMarks.length - 1; i >= 0; i -= 1) {
      st.skidMarks[i].life -= dt;
      if (st.skidMarks[i].life <= 0) st.skidMarks.splice(i, 1);
    }
  }

  return { state, reset, startCountdown, step, setBanner };
}

/** Race clock format m:ss.mmm, or --:--.--- before a lap exists. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Gap format +0.42 s. */
export function formatGap(seconds) {
  if (!Number.isFinite(seconds)) return '+--.-- s';
  return `+${seconds.toFixed(2)} s`;
}

/** Live gaps around the player for the HUD proof panel. */
export function playerGaps(track, state) {
  const order = state.order;
  const idx = order.findIndex((r) => r.isPlayer);
  const ahead = idx > 0 ? order[idx - 1] : null;
  const behind = idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null;
  return {
    ahead: ahead ? { name: ahead.name, seconds: gapSeconds(track, state.player, ahead) } : null,
    behind: behind ? { name: behind.name, seconds: gapSeconds(track, behind, state.player) } : null,
    nextCorner: cornerSeverityAhead(track, state.player.s, 700),
  };
}
