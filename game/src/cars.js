// Cars: the player model and the seven AI drivers. A car lives on the track spline:
// progress s along the centerline, lateral offset, speed, and a drift angle for looks.
// AI drivers follow a racing line (offset toward the inside of the next corner), brake
// for corner severity ahead, and get a mild rubber-band so the field stays close.

import { AI, CAR, RACER_COLORS, RACER_NAMES, SLIPSTREAM, WEAR } from './config.js';
import { cornerSeverityAhead, gridSlot, pointAt } from './track.js';
import { range } from './random.js';

export function createRacers(track, random) {
  const racers = [];
  for (let i = 0; i < RACER_NAMES.length; i += 1) {
    // The player starts last (slot 7) so the slipstream and overtake game starts at once.
    const slotIndex = i === 0 ? RACER_NAMES.length - 1 : i - 1;
    const slot = gridSlot(track, slotIndex);
    racers.push({
      index: i,
      name: RACER_NAMES[i],
      color: RACER_COLORS[i],
      isPlayer: i === 0,
      s: slot.s,
      lateral: slot.lateral,
      speed: 0,
      latVel: 0,
      drift: 0,
      lap: 1,
      lapStart: 0,
      lastLap: null,
      bestLap: null,
      totalTime: 0,
      finished: false,
      finishTime: null,
      skill: i === 0 ? 1 : range(random, AI.skillMin, AI.skillMax),
      laneBias: range(random, -AI.laneWander, AI.laneWander),
      tireWear: 0,
      fuel: 100,
      slipCharge: 0,
      slipMultiplier: 1,
      offTrack: false,
      contactFlash: 0,
      position: slotIndex + 1,
      progress: slot.s,
    });
  }
  return racers;
}

/** Total race progress: completed laps plus current s. The one number positions sort by. */
export function progressOf(track, racer) {
  return (racer.lap - 1) * track.length + racer.s;
}

/** Sort racers into race order and stamp each with its live position. Returns the order. */
export function rankRacers(track, racers) {
  for (const r of racers) r.progress = progressOf(track, r);
  const order = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((r, i) => { r.position = i + 1; });
  return order;
}

/** Gap in seconds from a racer to another, from progress difference and current speed. */
export function gapSeconds(track, from, to) {
  const dist = Math.abs(progressOf(track, to) - progressOf(track, from));
  const speed = Math.max(120, from.speed);
  return dist / speed;
}

/** Is `racer` in the slipstream of `ahead`? Returns the tow strength 0..1. */
export function slipstreamFrom(track, racer, ahead) {
  const ds = progressOf(track, ahead) - progressOf(track, racer);
  if (ds <= 10 || ds > SLIPSTREAM.range) return 0;
  const dl = Math.abs(ahead.lateral - racer.lateral);
  if (dl > SLIPSTREAM.lateral) return 0;
  return (1 - ds / SLIPSTREAM.range) * (1 - dl / SLIPSTREAM.lateral);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** Advance the player car one fixed step from held controls. Returns event flags. */
export function stepPlayer(track, player, controls, dt, tow) {
  const events = { drifted: false, offTrack: false, scraped: false };
  const gripLoss = 1 - (player.tireWear / 100) * WEAR.wornGripLoss;
  const fuelLoss = player.fuel < 15 ? WEAR.lowFuelSpeedLoss : 0;
  const top = (tow > 0 ? CAR.slipTopSpeed : CAR.topSpeed) * (1 - fuelLoss);
  if (controls.throttle) player.speed += (CAR.accel + tow * SLIPSTREAM.boostAccel) * dt;
  if (controls.brake) player.speed -= CAR.brake * dt;
  player.speed -= player.speed * CAR.drag * dt * (player.offTrack ? CAR.offTrackDrag : 1);
  player.speed = clamp(player.speed, 0, top);

  const steer = controls.steer; // -1 left, 1 right, fractional from mouse
  const drifting = controls.handbrake && player.speed > 180;
  const grip = (drifting ? CAR.driftGrip : CAR.grip) * gripLoss;
  player.latVel += steer * CAR.steerRate * dt * (0.35 + Math.min(1, player.speed / CAR.topSpeed));
  player.latVel -= player.latVel * grip * dt;
  player.lateral += player.latVel * dt;
  player.drift += ((drifting ? steer * 0.5 : steer * 0.12) - player.drift) * Math.min(1, dt * 8);
  events.drifted = drifting && Math.abs(steer) > 0.2;

  player.offTrack = Math.abs(player.lateral) > track.halfWidth;
  events.offTrack = player.offTrack;
  if (player.offTrack) {
    player.tireWear = Math.min(100, player.tireWear + WEAR.tirePerOffTrackSecond * dt);
  }
  if (events.drifted) {
    player.tireWear = Math.min(100, player.tireWear + WEAR.tirePerDriftSecond * dt);
    player.speed -= player.speed * 0.25 * dt;
  }
  player.s += player.speed * dt;
  return events;
}

/** Advance one AI car: racing line, corner braking, mild rubber-banding toward the player. */
export function stepAi(track, racer, dt, playerProgress, tow) {
  const ahead = cornerSeverityAhead(track, racer.s, AI.lookahead);
  const cornerSpeed = CAR.topSpeed * racer.skill * (1 - ahead.severity * 0.55);
  const gapToPlayer = playerProgress - racer.progress;
  const rubber = clamp(gapToPlayer / 1000, -1.5, 1.5) * AI.rubberBand;
  const target = Math.min(CAR.slipTopSpeed, cornerSpeed * (1 + rubber) + tow * 60);
  if (racer.speed < target) racer.speed += CAR.accel * racer.skill * dt;
  else racer.speed -= CAR.brake * 0.8 * dt;
  racer.speed -= racer.speed * CAR.drag * dt;
  racer.speed = clamp(racer.speed, 0, CAR.slipTopSpeed);

  const here = pointAt(track, racer.s + 90);
  const inside = clamp(-here.curvature * 900, -1, 1) * (track.halfWidth - 30);
  const laneTarget = clamp(inside + racer.laneBias, -(track.halfWidth - 22), track.halfWidth - 22);
  const latRate = 120 * dt;
  racer.lateral += clamp(laneTarget - racer.lateral, -latRate, latRate);
  racer.drift += ((racer.lateral - laneTarget) * -0.002 - racer.drift) * Math.min(1, dt * 4);
  racer.offTrack = Math.abs(racer.lateral) > track.halfWidth;
  racer.s += racer.speed * dt;
}

/** Simple car-to-car contact: overlapping cars push apart laterally and scrub speed. */
export function resolveContacts(track, racers) {
  const hits = [];
  for (let i = 0; i < racers.length; i += 1) {
    for (let j = i + 1; j < racers.length; j += 1) {
      const a = racers[i];
      const b = racers[j];
      const ds = Math.abs(a.progress - b.progress);
      const dl = Math.abs(a.lateral - b.lateral);
      if (ds < CAR.length * 0.85 && dl < CAR.width * 0.95) {
        const push = (CAR.width - dl) * 0.5 + 2;
        const dir = a.lateral <= b.lateral ? -1 : 1;
        a.lateral += dir * push * 0.5;
        b.lateral -= dir * push * 0.5;
        // Separate longitudinally too, and scrub speed only on a fresh hit: scrubbing
        // every step while cars overlap would grind the whole pack to a crawl.
        const behind = a.progress <= b.progress ? a : b;
        behind.s -= 1.5;
        if (a.contactFlash <= 0 && b.contactFlash <= 0) {
          const scrub = Math.min(a.speed, b.speed) * 0.05 + 6;
          a.speed = Math.max(0, a.speed - scrub * 0.4);
          b.speed = Math.max(0, b.speed - scrub * 0.4);
          hits.push(a, b);
        }
        a.contactFlash = Math.max(a.contactFlash, 0.18);
        b.contactFlash = Math.max(b.contactFlash, 0.18);
      }
    }
  }
  return hits;
}
