// Drawing the world: bright grass filling the frame, the asphalt circuit with red and
// white kerbs, start/finish chequers, pit lane, grandstands, trees, tire stacks, the
// infield lake, moving cloud shadows, skid marks, particles and the eight cars. One key
// light (late sun from the north-west) puts every shadow toward the south-east. The
// camera follows the player with look-ahead and an ease-out settle.

import { CAR, FIELD, PALETTE } from './config.js';
import { KERB_WIDTH, pointAt, worldPos } from './track.js';

const SHADOW_DX = 10;
const SHADOW_DY = 12;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0, ready: false };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function updateCamera(state, dt) {
    const p = worldPos(state.track, state.player.s, state.player.lateral);
    const look = 0.45;
    const tx = p.x + p.point.tx * state.player.speed * look - FIELD.width / 2;
    const ty = p.y + p.point.ty * state.player.speed * look - FIELD.height / 2;
    if (!camera.ready) {
      camera.x = tx; camera.y = ty; camera.ready = true;
      return;
    }
    const k = 1 - Math.exp(-dt * 4.5);
    camera.x += (tx - camera.x) * k;
    camera.y += (ty - camera.y) * k;
  }

  function snapCamera(state) {
    camera.ready = false;
    updateCamera(state, 1);
  }

  function drawGrass(track) {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(camera.x - 80, camera.y - 80, FIELD.width + 160, FIELD.height + 160);
    // Mown stripes in world space so they stay glued to the ground as the camera moves.
    ctx.fillStyle = PALETTE.grassStripe;
    const stripe = 180;
    const x0 = Math.floor((camera.x - 80) / stripe) * stripe;
    for (let x = x0; x < camera.x + FIELD.width + 80; x += stripe * 2) {
      ctx.fillRect(x, camera.y - 80, stripe, FIELD.height + 160);
    }
    const lake = track.decor.lake;
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath();
    ctx.ellipse(lake.x, lake.y, lake.rx + 22, lake.ry + 22, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.lake;
    ctx.beginPath();
    ctx.ellipse(lake.x, lake.y, lake.rx, lake.ry, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(lake.x - 70, lake.y - 40, lake.rx * 0.45, lake.ry * 0.3, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function strokePath(points, width, style, dash) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 1) {
      if (i === 0) ctx.moveTo(points[i].x, points[i].y);
      else ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawTrack(track) {
    const pts = track.points;
    // Kerbs first: a wide red band, then white dashes on top of it.
    strokePath(pts, (track.halfWidth + KERB_WIDTH) * 2, PALETTE.kerbRed);
    strokePath(pts, (track.halfWidth + KERB_WIDTH) * 2, PALETTE.kerbWhite, [46, 46]);
    strokePath(pts, track.halfWidth * 2, PALETTE.asphalt);
    // Edge lines and a dashed center line.
    strokePath(pts, track.halfWidth * 2 - 6, PALETTE.asphalt, null);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 4;
    ctx.setLineDash([30, 34]);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    drawPitLane(track);
    drawStartLine(track);
    drawSkids(track);
  }

  function drawPitLane(track) {
    const p = pointAt(track, 0);
    const pitLateral = -(track.halfWidth + 52);
    ctx.save();
    ctx.translate(p.x + p.nx * pitLateral, p.y + p.ny * pitLateral);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.fillStyle = PALETTE.pit;
    ctx.fillRect(-520, -26, 1040, 52);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(-520, -26, 1040, 52);
    for (let i = 0; i < track.decor.pitBoxes; i += 1) {
      const x = -480 + i * 120;
      ctx.fillStyle = i % 2 ? '#454c57' : '#4e5561';
      ctx.fillRect(x, -22, 104, 44);
      ctx.fillStyle = PALETTE.accent;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + 52, 6);
    }
    ctx.restore();
  }

  function drawStartLine(track) {
    const p = pointAt(track, 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    const cols = 8;
    const rows = 2;
    const cw = (track.halfWidth * 2) / cols;
    const ch = 15;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 ? '#171a1f' : '#f7f7f2';
        ctx.fillRect(-track.halfWidth + c * cw, -ch + r * ch, cw, ch);
      }
    }
    ctx.restore();
  }

  let skidSource = null;
  function drawSkids(track) {
    if (!skidSource) return;
    ctx.fillStyle = 'rgba(20,22,26,0.4)';
    for (const m of skidSource) {
      const p = worldPos(track, m.s, m.lateral);
      ctx.globalAlpha = Math.min(0.5, m.life / 6);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 10, 4, p.angle, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGrandstand(g) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(-170 + SHADOW_DX, -70 + SHADOW_DY, 340, 150);
    for (let row = 0; row < g.rows; row += 1) {
      ctx.fillStyle = row % 2 ? '#d8dee8' : '#c3ccd9';
      ctx.fillRect(-170, -70 + row * 26, 340, 24);
      for (let seat = 0; seat < g.seats; seat += 1) {
        const hue = (seat * 47 + row * 31) % 360;
        ctx.fillStyle = `hsl(${hue} 55% 55%)`;
        ctx.beginPath();
        ctx.arc(-158 + seat * 14.5, -58 + row * 26, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#e23b3b';
    ctx.fillRect(-178, -92, 356, 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SLIPSTREAM GP', 0, -79);
    ctx.restore();
  }

  function drawDecor(track) {
    const d = track.decor;
    drawGrandstand(d.grandstand);
    drawGrandstand(d.grandstand2);
    for (const t of d.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.ellipse(t.x + SHADOW_DX, t.y + SHADOW_DY, t.r, t.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      const tones = ['#2e7d3a', '#359347', '#41a855'];
      for (let layer = 0; layer < 3; layer += 1) {
        ctx.fillStyle = tones[layer];
        ctx.beginPath();
        ctx.arc(t.x - layer * 3, t.y - layer * 4, t.r * (1 - layer * 0.22), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#6b4a2a';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of d.tires) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      for (let i = 0; i < 3; i += 1) {
        ctx.fillStyle = i % 2 ? '#f7f7f2' : '#e23b3b';
        ctx.beginPath();
        ctx.arc(i * 16 - 16, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2b2f36';
        ctx.beginPath();
        ctx.arc(i * 16 - 16, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const b of d.bushes) {
      ctx.fillStyle = '#2e7d3a';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#41a855';
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.25, b.y - b.r * 0.25, b.r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const f of d.flowers) {
      ctx.fillStyle = f.tone < 0.4 ? '#ffffff' : f.tone < 0.7 ? '#ffd23f' : '#ff9ecb';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const c of d.cones) {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 9);
      ctx.lineTo(c.x - 7, c.y + 7);
      ctx.lineTo(c.x + 7, c.y + 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(c.x - 4, c.y - 1, 8, 3);
    }
  }

  function drawCloudShadows(state) {
    ctx.fillStyle = 'rgba(20,50,30,0.10)';
    for (let i = 0; i < 4; i += 1) {
      const x = ((i * 700 + state.cloudOffset * (1 + i * 0.3)) % 3200) - 500;
      const y = 200 + i * 480;
      ctx.beginPath();
      ctx.ellipse(x, y, 260, 90, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar(track, racer) {
    const p = worldPos(track, racer.s, racer.lateral);
    const angle = p.angle + racer.drift;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    // Shadow from the one key light, same direction for every car.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    roundRect(-CAR.length / 2 + SHADOW_DX, -CAR.width / 2 + SHADOW_DY, CAR.length, CAR.width, 9);
    ctx.fill();
    // Slipstream trail behind the player while charging.
    if (racer.isPlayer && racer.slipMultiplier > 1) {
      ctx.strokeStyle = 'rgba(255,210,63,0.55)';
      ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-CAR.length / 2 - 6, i * 9);
        ctx.lineTo(-CAR.length / 2 - 40 - racer.slipMultiplier * 14, i * 12);
        ctx.stroke();
      }
    }
    // Wheels.
    ctx.fillStyle = '#171a1f';
    for (const [wx, wy] of [[-22, -18], [20, -18], [-22, 12], [20, 12]]) {
      roundRect(wx, wy, 14, 7, 2);
      ctx.fill();
    }
    // Body with a lighter nose so direction reads at a glance.
    ctx.fillStyle = racer.color;
    roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 9);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    roundRect(CAR.length / 2 - 16, -CAR.width / 2 + 3, 13, CAR.width - 6, 5);
    ctx.fill();
    // Cockpit and rear wing.
    ctx.fillStyle = '#20242b';
    roundRect(-8, -9, 22, 18, 6);
    ctx.fill();
    ctx.fillStyle = racer.color;
    roundRect(-CAR.length / 2 - 3, -CAR.width / 2 - 3, 8, CAR.width + 6, 3);
    ctx.fill();
    if (racer.contactFlash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 9);
      ctx.fill();
    }
    // Number roundel.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-16, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20242b';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(racer.index + 1), -16, 1);
    ctx.restore();
    if (racer.isPlayer) {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 40);
      ctx.lineTo(p.x - 8, p.y - 54);
      ctx.lineTo(p.x + 8, p.y - 54);
      ctx.closePath();
      ctx.fill();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const w = worldPos(state.track, p.s, p.lateral);
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'spark') ctx.fillStyle = `rgba(255,190,60,${a})`;
      else if (p.kind === 'grass') ctx.fillStyle = `rgba(90,140,60,${a * 0.8})`;
      else ctx.fillStyle = `rgba(210,200,180,${a * 0.7})`;
      ctx.beginPath();
      ctx.arc(w.x, w.y, p.size * (1.4 - a * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSpeedLines(state) {
    const player = state.player;
    if (player.speed < 420) return;
    const p = worldPos(state.track, player.s, player.lateral);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    const n = player.slipMultiplier > 1 ? 7 : 4;
    for (let i = 0; i < n; i += 1) {
      const y = (i - (n - 1) / 2) * 26;
      const len = 30 + player.speed * 0.06;
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2 - 14, y);
      ctx.lineTo(-CAR.length / 2 - 14 - len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Paint the world (no HUD). Call updateCamera before this in the loop. */
  function drawWorld(state) {
    skidSource = state.skidMarks;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.save();
    // Zoom so the cars read big in frame, the way the benchmark boss fills its shot.
    const zoom = 1.28;
    ctx.translate(FIELD.width / 2, FIELD.height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-FIELD.width / 2, -FIELD.height / 2);
    ctx.translate(-camera.x, -camera.y);
    drawGrass(state.track);
    drawTrack(state.track);
    drawDecor(state.track);
    drawSpeedLines(state);
    for (const r of state.racers) drawCar(state.track, r);
    drawParticles(state);
    drawCloudShadows(state);
    ctx.restore();
  }

  resize();
  window.addEventListener('resize', resize);
  return { drawWorld, updateCamera, snapCamera, ctx, view, camera };
}
