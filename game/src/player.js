// The light-skiff: thrust movement with drag, an aim that follows the mouse (or the last
// travel direction), and a short autofire cooldown. The player never leaves the arena.

import { FIELD, PLAYER } from './config.js';

/** A fresh player in the middle of the arena, facing up. */
export function createPlayer() {
  return {
    x: FIELD.width / 2,
    y: FIELD.height / 2 + 120,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fireCooldown: 0,
    invulnerable: 0,
    alive: true,
    respawnTimer: 0,
    trail: [],
  };
}

/**
 * Move the skiff by `move` ({x, y}), aim it at `aim` (logical arena coords, or null to keep
 * the travel direction), and count the fire cooldown down. Returns nothing.
 */
export function updatePlayer(player, move, aim, dt) {
  player.vx += move.x * PLAYER.accel * dt;
  player.vy += move.y * PLAYER.accel * dt;
  const drag = Math.max(0, 1 - PLAYER.drag * dt);
  player.vx *= drag;
  player.vy *= drag;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > PLAYER.maxSpeed) {
    player.vx = (player.vx / speed) * PLAYER.maxSpeed;
    player.vy = (player.vy / speed) * PLAYER.maxSpeed;
  }
  player.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, player.x + player.vx * dt));
  player.y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, player.y + player.vy * dt));
  if (aim) {
    player.angle = Math.atan2(aim.y - player.y, aim.x - player.x);
  } else if (speed > 40) {
    player.angle = Math.atan2(player.vy, player.vx);
  }
  if (player.fireCooldown > 0) player.fireCooldown -= dt;
  if (player.invulnerable > 0) player.invulnerable -= dt;
  player.trail.push({ x: player.x, y: player.y });
  if (player.trail.length > 14) player.trail.shift();
}

/** True when the skiff may fire this step; call `noteFired` after spawning a bullet. */
export function playerCanFire(player) {
  return player.alive && player.fireCooldown <= 0;
}

export function noteFired(player) {
  player.fireCooldown = PLAYER.fireInterval;
}

/** Where a bullet leaves the skiff's nose. */
export function playerMuzzle(player) {
  return {
    x: player.x + Math.cos(player.angle) * (PLAYER.radius + 8),
    y: player.y + Math.sin(player.angle) * (PLAYER.radius + 8),
  };
}
