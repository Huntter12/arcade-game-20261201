// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const LIVES = 3;

/** Seconds a kill keeps the combo alive; each further kill refreshes it. */
export const COMBO_WINDOW = 3;
/** The combo multiplier caps here (x8). */
export const COMBO_MAX = 8;

export const PLAYER = {
  radius: 14,
  accel: 2600,
  maxSpeed: 460,
  drag: 2.6,
  fireInterval: 0.13,
  bulletSpeed: 760,
  invulnerable: 2.0,
  respawn: 1.2,
};

export const BULLET = { radius: 4, life: 0.9 };

export const SHARD = {
  radius: 9,
  points: 25,
  magnetRadius: 130,
  collectRadius: 26,
  life: 9,
};

export const PICKUP = { radius: 13, life: 12 };

/** Seconds of calm between one wave's banner and the next wave's first spawn. */
export const WAVE = { bannerSeconds: 2.2, clearBonus: 250, clearSeconds: 2.6, maxWave: 99 };

/** How many particles, bullets and popups can exist at once; pools are allocated once. */
export const POOL = { particles: 420, bullets: 160, popups: 48 };

export const PALETTE = {
  backdrop: '#05060f',
  nebulaA: '#0d1030',
  nebulaB: '#1a0b2e',
  grid: '#12163a',
  star: '#cdd6ff',
  player: '#59f7ff',
  playerCore: '#eafcff',
  bullet: '#aef6ff',
  shard: '#37f2c8',
  shield: '#4d8dff',
  text: '#eef3ff',
  muted: '#8b93b8',
  gold: '#ffd166',
  danger: '#ff4d6d',
  banner: '#7df9ff',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-drift.best';
