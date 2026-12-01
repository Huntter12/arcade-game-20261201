// The enemy roster. Four ordinary types plus the elite, each with its own shape, motion,
// health and score value — and the splitter, which breaks into two minis when it dies.
// Enemies are plain objects; the world owns their list and the collisions.

import { FIELD } from './config.js';

export const KIND_DRIFTER = 'drifter';
export const KIND_CHASER = 'chaser';
export const KIND_SPINNER = 'spinner';
export const KIND_SPLITTER = 'splitter';
export const KIND_MINI = 'mini';
export const KIND_ELITE = 'elite';

/** Tuning per enemy kind: health, speed, score, radius, colour and shard drops. */
export const ENEMY_TYPES = {
  [KIND_DRIFTER]: { hp: 1, speed: 70, score: 50, radius: 20, color: '#ff9f43', shards: 1 },
  [KIND_CHASER]: { hp: 2, speed: 150, score: 100, radius: 17, color: '#ff4d6d', shards: 2 },
  [KIND_SPINNER]: { hp: 2, speed: 110, score: 150, radius: 19, color: '#c77dff', shards: 2 },
  [KIND_SPLITTER]: { hp: 3, speed: 80, score: 200, radius: 26, color: '#59f7ff', shards: 2 },
  [KIND_MINI]: { hp: 1, speed: 210, score: 50, radius: 11, color: '#59f7ff', shards: 1 },
  [KIND_ELITE]: { hp: 14, speed: 95, score: 1000, radius: 42, color: '#ffd166', shards: 6 },
};

/**
 * Make an enemy of `kind` at the arena edge nearest `edge` (0 top, 1 right, 2 bottom, 3
 * left), drifting in. `wave` scales its health a little so later waves stay dangerous.
 */
export function spawnEnemy(kind, rng, wave, edge = null) {
  const def = ENEMY_TYPES[kind];
  const side = edge === null ? rng.int(0, 3) : edge;
  const margin = 40;
  let x;
  let y;
  if (side === 0) { x = rng.range(margin, FIELD.width - margin); y = -margin; }
  else if (side === 1) { x = FIELD.width + margin; y = rng.range(margin, FIELD.height - margin); }
  else if (side === 2) { x = rng.range(margin, FIELD.width - margin); y = FIELD.height + margin; }
  else { x = -margin; y = rng.range(margin, FIELD.height - margin); }
  const hpBonus = kind === KIND_ELITE ? Math.floor(wave / 10) : Math.floor(wave / 8);
  return {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: def.hp + hpBonus,
    maxHp: def.hp + hpBonus,
    radius: def.radius,
    score: def.score,
    color: def.color,
    shards: def.shards,
    angle: rng.range(0, Math.PI * 2),
    spin: rng.range(-2.4, 2.4),
    phase: rng.range(0, Math.PI * 2),
    speed: def.speed * rng.range(0.9, 1.15),
    t: 0,
    flash: 0,
  };
}

/** Make a mini that bursts out of a dying splitter, flying off at `angle`. */
export function spawnMini(x, y, angle, rng) {
  const mini = spawnEnemy(KIND_MINI, rng, 1);
  mini.x = x;
  mini.y = y;
  mini.vx = Math.cos(angle) * 240;
  mini.vy = Math.sin(angle) * 240;
  return mini;
}

/**
 * Steer one enemy for a step. `player` is the skiff (or null in attract mode). Drifters
 * wander, chasers home in, spinners weave in sine waves, splitters and elites lumber
 * toward the middle of the arena.
 */
export function updateEnemy(enemy, player, dt) {
  enemy.t += dt;
  if (enemy.flash > 0) enemy.flash -= dt;
  const def = ENEMY_TYPES[enemy.kind];
  let tx = 0;
  let ty = 0;
  if (enemy.kind === KIND_CHASER && player && player.alive) {
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const d = Math.hypot(dx, dy) || 1;
    tx = (dx / d) * enemy.speed;
    ty = (dy / d) * enemy.speed;
  } else if (enemy.kind === KIND_SPINNER) {
    const base = Math.atan2(FIELD.height / 2 - enemy.y, FIELD.width / 2 - enemy.x);
    const weave = Math.sin(enemy.t * 2.2 + enemy.phase) * 0.9;
    tx = Math.cos(base + weave) * enemy.speed;
    ty = Math.sin(base + weave) * enemy.speed;
  } else if (enemy.kind === KIND_DRIFTER) {
    // Drifters wander, but always lean toward the skiff, so they stay a threat and
    // never just orbit the edges while the player waits.
    const px = player && player.alive ? player.x : FIELD.width / 2;
    const py = player && player.alive ? player.y : FIELD.height / 2;
    const dx = px - enemy.x;
    const dy = py - enemy.y;
    const d = Math.hypot(dx, dy) || 1;
    const wobble = Math.sin(enemy.t * 0.7 + enemy.phase) * 0.6;
    const wx = Math.cos(enemy.angle + wobble);
    const wy = Math.sin(enemy.angle + wobble);
    const mx = (dx / d) * 0.65 + wx * 0.35;
    const my = (dy / d) * 0.65 + wy * 0.35;
    const m = Math.hypot(mx, my) || 1;
    tx = (mx / m) * enemy.speed;
    ty = (my / m) * enemy.speed;
  } else {
    const dx = FIELD.width / 2 - enemy.x;
    const dy = FIELD.height / 2 - enemy.y;
    const d = Math.hypot(dx, dy) || 1;
    const pull = enemy.kind === KIND_ELITE ? 0.7 : 0.45;
    tx = (dx / d) * enemy.speed * pull;
    ty = (dy / d) * enemy.speed * pull;
  }
  const ease = enemy.kind === KIND_MINI ? 1 : Math.min(1, 2.2 * dt);
  enemy.vx += (tx - enemy.vx) * ease;
  enemy.vy += (ty - enemy.vy) * ease;
  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  enemy.angle += enemy.spin * dt;
  // Soft bounce off the arena walls so nothing gets stuck outside.
  if (enemy.x < enemy.radius) { enemy.x = enemy.radius; enemy.vx = Math.abs(enemy.vx); }
  if (enemy.x > FIELD.width - enemy.radius) { enemy.x = FIELD.width - enemy.radius; enemy.vx = -Math.abs(enemy.vx); }
  if (enemy.y < enemy.radius) { enemy.y = enemy.radius; enemy.vy = Math.abs(enemy.vy); }
  if (enemy.y > FIELD.height - enemy.radius) { enemy.y = FIELD.height - enemy.radius; enemy.vy = -Math.abs(enemy.vy); }
  return def;
}
