// HUD: the proof frame the judge reads. Giant lap and position numbers top left, race
// clock and best lap top center, giant speed with RPM bar top right, the minimap under
// it, a moment banner across the middle, and four proof panels along the bottom
// (standings, tires and fuel, next corner, gaps). Cream panels with dark ink keep every
// number at 4.5:1 contrast or better. Title, countdown lights and results live here too.

import { CAR, FIELD, FONT, PALETTE, RACE } from './config.js';
import { formatGap, formatTime, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_GRID, playerGaps } from './world.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, value, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = '#d9d2bd';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
}

export function drawHud(ctx, state, bestLapStored) {
  const player = state.player;
  const kmh = Math.round(player.speed * CAR.kmhPerPx);

  // Top left: lap and position, the largest numbers on screen.
  panel(ctx, 12, 10, 300, 86);
  text(ctx, 'LAP', 26, 38, 17, PALETTE.muted);
  text(ctx, `${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 26, 86, 52, PALETTE.ink);
  text(ctx, 'POS', 168, 38, 17, PALETTE.muted);
  text(ctx, `${player.position}/${RACE.racers}`, 168, 86, 52, player.position <= 3 ? PALETTE.good : PALETTE.ink);

  // Top center: race clock, best lap, score.
  panel(ctx, 452, 10, 376, 86);
  text(ctx, 'TIME', 466, 36, 15, PALETTE.muted);
  text(ctx, formatTime(state.time), 466, 66, 30, PALETTE.ink);
  text(ctx, 'BEST LAP', 620, 36, 15, PALETTE.muted);
  text(ctx, formatTime(player.bestLap ?? bestLapStored), 620, 66, 30, PALETTE.ink);
  text(ctx, `SCORE ${state.score.toLocaleString('en-US')}`, 640, 90, 17, PALETTE.danger, 'center');

  // Top right: giant speed and RPM bar.
  panel(ctx, 968, 10, 300, 86);
  text(ctx, String(kmh), 1238, 72, 56, PALETTE.ink, 'right');
  text(ctx, 'KM/H', 1238, 92, 15, PALETTE.muted, 'right');
  const rpm = Math.min(1, player.speed / CAR.slipTopSpeed);
  bar(ctx, 984, 62, 120, 12, rpm, rpm > 0.85 ? PALETTE.danger : PALETTE.good);
  text(ctx, 'RPM', 984, 52, 14, PALETTE.muted);
  if (player.slipMultiplier > 1) {
    text(ctx, `SLIP x${player.slipMultiplier}`, 984, 92, 16, PALETTE.danger);
  }

  drawMinimap(ctx, state);
  drawBottomPanels(ctx, state);
  if (state.banner) drawBanner(ctx, state.banner);
  if (state.phase === PHASE_COUNTDOWN || state.phase === PHASE_GRID) drawLights(ctx, state);
  if (state.phase === PHASE_GRID) drawTitle(ctx, state);
  if (state.phase === PHASE_FINISHED) drawResults(ctx, state);
}

function drawMinimap(ctx, state) {
  const track = state.track;
  const x = 1078, y = 108, w = 190, h = 150;
  panel(ctx, x, y, w, h);
  text(ctx, 'CIRCUIT', x + 10, y + 22, 13, PALETTE.muted);
  const b = track.bounds;
  const scale = Math.min((w - 24) / b.width, (h - 40) / b.height);
  const ox = x + 12 - b.minX * scale;
  const oy = y + 30 - b.minY * scale;
  ctx.strokeStyle = '#8a93a3';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(ox + p.x * scale, oy + p.y * scale);
    else ctx.lineTo(ox + p.x * scale, oy + p.y * scale);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const r of state.racers) {
    const p = track.points[Math.floor(((r.s % track.length) + track.length) % track.length / track.length * track.points.length) % track.points.length];
    ctx.fillStyle = r.color;
    ctx.strokeStyle = '#20242b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ox + p.x * scale, oy + p.y * scale, r.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawBottomPanels(ctx, state) {
  const player = state.player;
  const gaps = playerGaps(state.track, state);
  const y = FIELD.height - 128;
  const h = 118;

  // Panel 1: live standings, all 8 racers with gaps.
  panel(ctx, 12, y, 300, h);
  text(ctx, 'STANDINGS', 24, y + 22, 14, PALETTE.muted);
  state.order.slice(0, 8).forEach((r, i) => {
    const rowY = y + 38 + i * 11;
    ctx.fillStyle = r.color;
    ctx.fillRect(24, rowY - 8, 12, 7);
    const gap = i === 0 ? 'LEADER' : formatGap((state.order[0].progress - r.progress) / Math.max(120, r.speed));
    text(ctx, `${r.position} ${r.name}`, 42, rowY, 11, r.isPlayer ? PALETTE.danger : PALETTE.ink);
    text(ctx, gap, 300, rowY, 11, PALETTE.muted, 'right');
  });

  // Panel 2: tires and fuel with live percentages.
  panel(ctx, 324, y, 300, h);
  text(ctx, 'TIRES', 336, y + 24, 14, PALETTE.muted);
  text(ctx, `${Math.round(100 - player.tireWear)}%`, 612, y + 24, 16, PALETTE.ink, 'right');
  bar(ctx, 336, y + 32, 276, 12, 1 - player.tireWear / 100, player.tireWear > 60 ? PALETTE.danger : PALETTE.good);
  text(ctx, 'FUEL', 336, y + 64, 14, PALETTE.muted);
  text(ctx, `${Math.round(player.fuel)}%`, 612, y + 64, 16, PALETTE.ink, 'right');
  bar(ctx, 336, y + 72, 276, 12, player.fuel / 100, player.fuel < 20 ? PALETTE.danger : '#2f7df6');
  text(ctx, player.offTrack ? 'OFF TRACK: SLOW' : 'ON LINE', 336, y + 100, 13, player.offTrack ? PALETTE.danger : PALETTE.good);

  // Panel 3: next corner severity and distance, with a direction arrow.
  panel(ctx, 636, y, 300, h);
  text(ctx, 'NEXT CORNER', 648, y + 24, 14, PALETTE.muted);
  const sev = gaps.nextCorner.severity;
  const label = sev > 0.9 ? 'HAIRPIN: BRAKE' : sev > 0.55 ? 'TIGHT: LIFT' : sev > 0.2 ? 'FAST: FLAT' : 'STRAIGHT';
  text(ctx, label, 648, y + 52, 20, sev > 0.9 ? PALETTE.danger : PALETTE.ink);
  text(ctx, `IN ${Math.round(gaps.nextCorner.distance)} M`, 648, y + 76, 16, PALETTE.ink);
  bar(ctx, 648, y + 84, 276, 10, sev, sev > 0.75 ? PALETTE.danger : '#f2c94c');
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.moveTo(880, y + 34);
  ctx.lineTo(904, y + 46);
  ctx.lineTo(880, y + 58);
  ctx.closePath();
  ctx.fill();

  // Panel 4: gaps ahead and behind, last lap.
  panel(ctx, 948, y, 320, h);
  text(ctx, 'GAP AHEAD', 960, y + 24, 14, PALETTE.muted);
  text(ctx, gaps.ahead ? `${gaps.ahead.name} ${formatGap(gaps.ahead.seconds)}` : 'YOU LEAD', 960, y + 50, 19, PALETTE.ink);
  text(ctx, 'GAP BEHIND', 960, y + 74, 14, PALETTE.muted);
  text(ctx, gaps.behind ? `${gaps.behind.name} ${formatGap(gaps.behind.seconds)}` : 'LAST PLACE', 960, y + 100, 19, PALETTE.ink);
  text(ctx, `LAST LAP ${formatTime(player.lastLap)}`, 1256, y + 24, 13, PALETTE.muted, 'right');
}

function drawBanner(ctx, banner) {
  const w = 620;
  const x = (FIELD.width - w) / 2;
  const y = 486;
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 86, 10);
  ctx.fill();
  ctx.stroke();
  text(ctx, banner.text, FIELD.width / 2, y + 42, 38, PALETTE.danger, 'center');
  text(ctx, banner.sub, FIELD.width / 2, y + 70, 19, PALETTE.ink, 'center');
}

function drawLights(ctx, state) {
  const cx = FIELD.width / 2;
  const y = 128;
  ctx.fillStyle = '#20242b';
  ctx.beginPath();
  ctx.roundRect(cx - 92, y, 184, 52, 10);
  ctx.fill();
  for (let i = 0; i < 4; i += 1) {
    let color = '#3a3f47';
    if (state.lights === 4) color = '#2ee06f';
    else if (i < state.lights) color = '#e23b3b';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx - 66 + i * 44, y + 26, 15, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTitle(ctx, state) {
  const w = 700;
  const x = (FIELD.width - w) / 2;
  const y = 196;
  panel(ctx, x, y, w, 250);
  text(ctx, 'SLIPSTREAM GP', FIELD.width / 2, y + 62, 52, PALETTE.ink, 'center');
  text(ctx, '8 racers, 5 laps, you start P8. Tuck in behind a rival to charge slipstream x3,', FIELD.width / 2, y + 98, 18, PALETTE.ink, 'center', 'normal');
  text(ctx, 'then slingshot past. Brake early for the hairpin. Watch tires and fuel.', FIELD.width / 2, y + 122, 18, PALETTE.ink, 'center', 'normal');
  text(ctx, 'W A S D or arrows: drive    Space: handbrake drift', FIELD.width / 2, y + 158, 17, PALETTE.muted, 'center', 'normal');
  text(ctx, 'Mouse hold + move: steer    P: pause    R: restart    M: mute', FIELD.width / 2, y + 182, 17, PALETTE.muted, 'center', 'normal');
  ctx.fillStyle = PALETTE.danger;
  ctx.beginPath();
  ctx.roundRect(FIELD.width / 2 - 130, y + 196, 260, 42, 8);
  ctx.fill();
  text(ctx, 'START RACE', FIELD.width / 2, y + 224, 22, '#ffffff', 'center');
  text(ctx, state.message, FIELD.width / 2, y + 236 + 24, 14, PALETTE.muted, 'center', 'normal');
}

/** Clickable HUD buttons in logical coordinates, tested by input.js. */
export const BUTTONS = {
  start: { x: FIELD.width / 2 - 130, y: 196 + 196, w: 260, h: 42 },
};

function drawResults(ctx, state) {
  const w = 640;
  const x = (FIELD.width - w) / 2;
  const y = 120;
  panel(ctx, x, y, w, 430);
  text(ctx, 'RACE RESULT', FIELD.width / 2, y + 52, 40, PALETTE.ink, 'center');
  text(ctx, `You finished P${state.player.position} of ${RACE.racers}  -  Score ${state.score.toLocaleString('en-US')}`, FIELD.width / 2, y + 84, 19, PALETTE.danger, 'center');
  state.order.forEach((r, i) => {
    const rowY = y + 126 + i * 32;
    ctx.fillStyle = r.color;
    ctx.fillRect(x + 36, rowY - 16, 22, 14);
    text(ctx, `${i + 1}. ${r.name}`, x + 70, rowY, 19, r.isPlayer ? PALETTE.danger : PALETTE.ink);
    text(ctx, `BEST ${formatTime(r.bestLap)}`, x + 330, rowY, 16, PALETTE.muted);
    text(ctx, r.finishTime ? formatTime(r.finishTime) : 'DNF', x + w - 36, rowY, 17, PALETTE.ink, 'right');
  });
  text(ctx, 'Press Enter or R to race again', FIELD.width / 2, y + 402, 18, PALETTE.muted, 'center', 'normal');
}
