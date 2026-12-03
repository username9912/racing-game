// Every tuning number and colour for SLIPSTREAM GP in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. World units are pixels of the top-down circuit map.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const RACE = {
  laps: 5,
  racers: 8,
  countdownStep: 0.75, // seconds per start light
  finishSlowdown: 0.35, // player keeps rolling after the flag
};

export const CAR = {
  length: 64,
  width: 32,
  topSpeed: 560, // px/s on the racing line, about 205 km/h on the readout
  slipTopSpeed: 640,
  accel: 300,
  brake: 520,
  drag: 0.35,
  offTrackDrag: 1.6,
  steerRate: 260, // lateral px/s at full lock
  grip: 6.5, // lateral velocity damping per second
  driftGrip: 2.2,
  kmhPerPx: 0.366,
};

export const SLIPSTREAM = {
  range: 170, // px behind the car ahead, measured along the track
  lateral: 46, // max lateral offset that still catches the tow
  boostAccel: 260,
  chargePerSecond: 0.55, // multiplier charge while in the tow
  maxMultiplier: 3,
  overtakePoints: 250,
};

export const WEAR = {
  tirePerDriftSecond: 1.4,
  tirePerOffTrackSecond: 0.8,
  tirePerLap: 2.2,
  fuelPerLap: 13,
  wornGripLoss: 0.35, // grip fraction lost at 100% wear
  lowFuelSpeedLoss: 0.12,
};

export const AI = {
  skillMin: 0.93,
  skillMax: 1.0,
  lookahead: 220, // px ahead sampled for corner speed
  rubberBand: 0.06, // speed nudge per 1000 px of gap to the player
  laneWander: 30,
};

export const PALETTE = {
  grass: '#43a34e',
  grassDark: '#379144',
  grassStripe: '#4cae57',
  asphalt: '#3a3f47',
  asphaltEdge: '#f4f6f8',
  kerbRed: '#e23b3b',
  kerbWhite: '#f7f7f2',
  pit: '#565d68',
  lake: '#57b6d9',
  sand: '#e8d9a0',
  panel: '#fff7e0',
  panelEdge: '#2b2f36',
  ink: '#20242b',
  muted: '#5a6270',
  accent: '#ffd23f',
  danger: '#e23b3b',
  good: '#1f9d55',
  player: '#2f7df6',
  backdrop: '#17351f',
};

export const RACER_COLORS = [
  '#2f7df6', // player blue
  '#e23b3b', // red
  '#ffd23f', // yellow
  '#8b5cf6', // purple
  '#f97316', // orange
  '#14b8a6', // teal
  '#ec4899', // pink
  '#f4f6f8', // white
];

export const RACER_NAMES = ['YOU', 'RUE', 'KODA', 'MIRA', 'OTTO', 'SABLE', 'JUN', 'PIP'];

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const BEST_KEY = 'slipstream-gp.best-lap';
