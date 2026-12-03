// The circuit: a closed Catmull-Rom spline through hand-placed control points, sampled
// into an arc-length table. Every car, the minimap and the renderer read geometry from
// here, so positions, gaps and pictures can never disagree. The shape is a memorable
// club circuit: a long start straight, a fast sweeper, a tight hairpin, an S-bend and a
// final kink onto the straight. Start/finish sits on the straight at s = 0.

import { intRange, range } from './random.js';

const CONTROL_POINTS = [
  [0, 0], [900, -40], [1750, 60], [2350, 420], [2500, 980], [2150, 1420],
  [1500, 1300], [1150, 1650], [1250, 2150], [800, 2500], [150, 2350], [-250, 1850],
  [-450, 1250], [-350, 650], [-250, 250],
];

const SAMPLES_PER_SEGMENT = 40;
export const TRACK_HALF_WIDTH = 86;
export const KERB_WIDTH = 18;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centerline: points with cumulative distance, tangent and curvature. */
export function buildTrack(random) {
  const raw = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[(i + n - 1) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const points = [];
  let length = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const next = raw[(i + 1) % raw.length];
    const dx = next[0] - raw[i][0];
    const dy = next[1] - raw[i][1];
    const seg = Math.hypot(dx, dy) || 1;
    points.push({ x: raw[i][0], y: raw[i][1], s: length, tx: dx / seg, ty: dy / seg, seg });
    length += seg;
  }
  for (let i = 0; i < points.length; i += 1) {
    const prev = points[(i + points.length - 1) % points.length];
    const next = points[(i + 1) % points.length];
    const cross = prev.tx * next.ty - prev.ty * next.tx;
    points[i].curvature = cross; // signed: positive bends left in screen space
    points[i].nx = -points[i].ty;
    points[i].ny = points[i].tx;
  }
  return {
    points,
    length,
    halfWidth: TRACK_HALF_WIDTH,
    decor: buildDecor(random, points, length),
    bounds: boundsOf(points),
  };
}

function boundsOf(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/** The centerline point at arc distance s (wraps), with tangent and normal. */
export function pointAt(track, s) {
  const total = track.length;
  let wrapped = ((s % total) + total) % total;
  const points = track.points;
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = points[lo];
  const b = points[(lo + 1) % points.length];
  const t = a.seg > 0 ? (wrapped - a.s) / a.seg : 0;
  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tl = Math.hypot(tx, ty) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: tx / tl,
    ty: ty / tl,
    nx: -ty / tl,
    ny: tx / tl,
    curvature: a.curvature + (b.curvature - a.curvature) * t,
    index: lo,
  };
}

/** World position of a car at progress s and lateral offset (positive = left of travel). */
export function worldPos(track, s, lateral) {
  const p = pointAt(track, s);
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: Math.atan2(p.ty, p.tx), point: p };
}

/** The tightest corner ahead within lookahead px: returns 0..1 (1 = hairpin). */
export function cornerSeverityAhead(track, s, lookahead) {
  let worst = 0;
  let worstAt = 0;
  const step = 40;
  for (let d = 40; d <= lookahead; d += step) {
    const c = Math.abs(pointAt(track, s + d).curvature);
    if (c > worst) { worst = c; worstAt = d; }
  }
  return { severity: Math.min(1, worst * 6.5), distance: worstAt };
}

/** Fixed scenery placed once from the seed: trees, grandstands, tire stacks, the lake. */
function buildDecor(random, points, length) {
  const trees = [];
  const tires = [];
  const cones = [];
  for (let i = 0; i < 150; i += 1) {
    const p = points[intRange(random, 0, points.length - 1)];
    const side = random() < 0.5 ? -1 : 1;
    const dist = range(random, 150, 420);
    trees.push({ x: p.x + p.nx * side * dist + range(random, -40, 40), y: p.y + p.ny * side * dist + range(random, -40, 40), r: range(random, 26, 52), tone: random() });
  }
  for (let i = 0; i < 26; i += 1) {
    const p = points[intRange(random, 0, points.length - 1)];
    const side = random() < 0.5 ? -1 : 1;
    tires.push({ x: p.x + p.nx * side * (TRACK_HALF_WIDTH + 30), y: p.y + p.ny * side * (TRACK_HALF_WIDTH + 30), angle: random() * Math.PI });
  }
  for (let i = 0; i < 18; i += 1) {
    const p = points[intRange(random, 0, points.length - 1)];
    const side = random() < 0.5 ? -1 : 1;
    cones.push({ x: p.x + p.nx * side * (TRACK_HALF_WIDTH + 12), y: p.y + p.ny * side * (TRACK_HALF_WIDTH + 12) });
  }
  const bushes = [];
  const flowers = [];
  for (let i = 0; i < 70; i += 1) {
    const p = points[intRange(random, 0, points.length - 1)];
    const side = random() < 0.5 ? -1 : 1;
    const dist = range(random, 120, 300);
    bushes.push({ x: p.x + p.nx * side * dist + range(random, -30, 30), y: p.y + p.ny * side * dist + range(random, -30, 30), r: range(random, 10, 20) });
  }
  for (let i = 0; i < 120; i += 1) {
    const p = points[intRange(random, 0, points.length - 1)];
    const side = random() < 0.5 ? -1 : 1;
    const dist = range(random, 110, 380);
    flowers.push({ x: p.x + p.nx * side * dist + range(random, -50, 50), y: p.y + p.ny * side * dist + range(random, -50, 50), tone: random() });
  }
  const start = points[0];
  return {
    trees,
    tires,
    cones,
    bushes,
    flowers,
    lake: { x: 1050, y: 1050, rx: 330, ry: 210 },
    grandstand: { x: start.x + 260, y: start.y - 260, angle: 0.02, rows: 5, seats: 22 },
    grandstand2: { x: 2050, y: 1750, angle: 2.6, rows: 4, seats: 18 },
    pitBoxes: 8,
    length,
  };
}

/** Where the start grid slots sit: two columns behind the line, s negative. */
export function gridSlot(track, index) {
  const row = Math.floor(index / 2);
  const col = index % 2;
  return { s: -50 - row * 96 - col * 12, lateral: col === 0 ? -38 : 38 };
}
