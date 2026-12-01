// The world: everything that happens in a game, stepped in fixed 1/60 s slices. It owns
// the player, the enemies, the bullets, the shards, the particles and the score, and it
// reports what happened each step as event bits so the shell can play sounds and announce.

import {
  BULLET, COMBO_MAX, COMBO_WINDOW, FIELD, LIVES, PLAYER, PICKUP, POOL, SHARD, STEP, WAVE,
} from './config.js';
import { createPlayer, noteFired, playerCanFire, playerMuzzle, updatePlayer } from './player.js';
import { ENEMY_TYPES, KIND_ELITE, KIND_MINI, KIND_SPLITTER, spawnEnemy, spawnMini, updateEnemy } from './enemies.js';
import { createWaveDirector, isEliteWave } from './waves.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_KILL = 4;
export const EVENT_WAVE_CLEAR = 8;
export const EVENT_WAVE_START = 16;
export const EVENT_SHIELD = 32;
export const EVENT_PICKUP = 64;

/** A fresh world. `sfx` may be null (screenshot staging plays silent). */
export function createWorld(random, sfx = null) {
  const world = {
    random,
    sfx,
    state: null,
    director: createWaveDirector(),
  };
  world.state = freshState(world);
  return world;
}

function freshState(world) {
  return {
    time: 0,
    random: world.random,
    score: 0,
    combo: 0,
    comboTimer: 0,
    comboBest: 0,
    lives: LIVES,
    wave: 0,
    wavePhase: 'banner',
    waveTimer: WAVE.bannerSeconds,
    shield: false,
    shieldHits: 0,
    player: createPlayer(),
    bullets: [],
    enemies: [],
    shards: [],
    pickups: [],
    particles: [],
    popups: [],
    stars: makeStars(world.random),
    banner: null,
    shake: 0,
    hitStop: 0,
    gameOver: false,
    wavesCleared: 0,
    kills: 0,
  };
}

/** The fixed starfield behind the arena, drawn from the world's seed. */
function makeStars(random) {
  const stars = [];
  for (let i = 0; i < 130; i += 1) {
    stars.push({
      x: random.range(0, FIELD.width),
      y: random.range(0, FIELD.height),
      r: random.range(0.6, 2.2),
      twinkle: random.range(0, Math.PI * 2),
      speed: random.range(0.4, 1.4),
    });
  }
  return stars;
}

/** Reset for a new game: fresh state, wave 1's banner showing. */
export function resetWorld(world) {
  world.state = freshState(world);
  world.director = createWaveDirector();
  beginWave(world, 1);
}

/** Start `wave`: banner up, director loaded, elite waves announced. */
export function beginWave(world, wave) {
  const state = world.state;
  state.wave = wave;
  state.wavePhase = 'banner';
  state.waveTimer = WAVE.bannerSeconds;
  const elite = isEliteWave(wave);
  state.banner = {
    text: elite ? `WAVE ${wave} — ELITE` : `WAVE ${wave}`,
    sub: elite ? 'A golden elite skiff enters the field' : waveSub(wave),
    timer: WAVE.bannerSeconds,
    elite,
  };
  world.director.startWave(wave);
}

function waveSub(wave) {
  if (wave === 1) return 'Shoot the crystals. Chain kills for combo.';
  if (wave === 2) return 'Chasers hunt you — keep moving.';
  if (wave === 3) return 'Spinners weave. Watch the purple blades.';
  if (wave === 4) return 'Splitters break apart — finish the minis.';
  return 'The field grows denser. Hold the drift.';
}

/** Add a floating score popup at (x, y). */
function addPopup(state, x, y, text, color) {
  if (state.popups.length >= POOL.popups) state.popups.shift();
  state.popups.push({ x, y, text, color, life: 1.1, max: 1.1 });
}

/** Burst `count` particles out of (x, y) in `color`. */
function addBurst(state, x, y, color, count, speed = 260) {
  for (let i = 0; i < count; i += 1) {
    if (state.particles.length >= POOL.particles) state.particles.shift();
    const angle = state.random.range(0, Math.PI * 2);
    const v = state.random.range(speed * 0.3, speed);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life: state.random.range(0.35, 0.8),
      max: 0.8,
      size: state.random.range(1.5, 4),
      color,
    });
  }
}

/** Score a kill: combo climbs, the multiplier pays, shards spill out. Returns the points. */
function awardKill(world, enemy) {
  const state = world.state;
  state.kills += 1;
  state.combo = Math.min(state.combo + 1, COMBO_MAX);
  state.comboTimer = COMBO_WINDOW;
  if (state.combo > state.comboBest) state.comboBest = state.combo;
  const points = enemy.score * Math.max(1, state.combo);
  state.score += points;
  addPopup(state, enemy.x, enemy.y - enemy.radius, `+${points}`, enemy.color);
  if (state.combo >= 3) addPopup(state, enemy.x, enemy.y - enemy.radius - 22, `COMBO x${state.combo}`, '#7df9ff');
  for (let i = 0; i < enemy.shards; i += 1) {
    const angle = state.random.range(0, Math.PI * 2);
    state.shards.push({
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(angle) * 120,
      vy: Math.sin(angle) * 120,
      life: SHARD.life,
    });
  }
  return points;
}

/** Kill an enemy: explosion, shards, splitter minis, maybe a shield pickup. */
function killEnemy(world, enemy, index) {
  const state = world.state;
  const big = enemy.kind === KIND_ELITE || enemy.kind === KIND_SPLITTER;
  addBurst(state, enemy.x, enemy.y, enemy.color, big ? 34 : 18, big ? 340 : 260);
  addBurst(state, enemy.x, enemy.y, '#ffffff', 6, 180);
  state.shake = Math.max(state.shake, big ? 9 : 5);
  state.hitStop = Math.max(state.hitStop, big ? 0.09 : 0.045);
  awardKill(world, enemy);
  if (enemy.kind === KIND_SPLITTER) {
    for (let i = 0; i < 2; i += 1) {
      state.enemies.push(spawnMini(enemy.x, enemy.y, enemy.angle + (i === 0 ? 0.6 : -0.6) + Math.PI / 2, state.random));
    }
  }
  if (enemy.kind === KIND_ELITE) {
    state.pickups.push({ x: enemy.x, y: enemy.y, vx: 0, vy: 0, kind: 'shield', life: PICKUP.life });
  } else if (enemy.kind === KIND_SPLITTER && state.random.chance(0.35) && !state.shield) {
    state.pickups.push({ x: enemy.x, y: enemy.y, vx: 0, vy: 0, kind: 'shield', life: PICKUP.life });
  }
  state.enemies.splice(index, 1);
  if (world.sfx) world.sfx.explosion(big);
}

/** The player takes a hit: shield absorbs it, else a life is lost. Returns event bits. */
function damagePlayer(world) {
  const state = world.state;
  const player = state.player;
  if (!player.alive || player.invulnerable > 0) return 0;
  if (state.shield) {
    state.shield = false;
    state.shieldHits += 1;
    player.invulnerable = 1.2;
    addBurst(state, player.x, player.y, '#4d8dff', 22, 300);
    addPopup(state, player.x, player.y - 30, 'SHIELD DOWN', '#4d8dff');
    state.shake = Math.max(state.shake, 8);
    if (world.sfx) world.sfx.shieldHit();
    return EVENT_SHIELD;
  }
  state.lives -= 1;
  state.combo = 0;
  state.comboTimer = 0;
  addBurst(state, player.x, player.y, '#59f7ff', 30, 320);
  addBurst(state, player.x, player.y, '#ff4d6d', 16, 240);
  state.shake = 14;
  state.hitStop = 0.12;
  if (world.sfx) world.sfx.hit();
  if (state.lives <= 0) {
    player.alive = false;
    state.gameOver = true;
    if (world.sfx) world.sfx.gameOver();
    return EVENT_HIT | EVENT_OVER;
  }
  player.alive = false;
  player.respawnTimer = PLAYER.respawn;
  player.vx = 0;
  player.vy = 0;
  return EVENT_HIT;
}

/** Force a hit from outside (screenshot staging): bypasses invulnerability. */
export function forceDamage(world) {
  const state = world.state;
  state.player.invulnerable = 0;
  state.shield = false;
  return damagePlayer(world);
}

/**
 * Step the world one fixed slice. `input` is { move: {x,y}, aim: {x,y}|null, firing: bool }
 * (in attract mode the player drifts and never fires). Returns event bits.
 */
export function stepWorld(world, dt, input, attract = false) {
  const state = world.state;
  if (state.gameOver) return 0;
  let events = 0;
  state.time += dt;
  if (state.hitStop > 0) {
    state.hitStop -= dt;
    return 0;
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }
  if (state.banner) {
    state.banner.timer -= dt;
    if (state.banner.timer <= 0) state.banner = null;
  }

  // Wave flow: banner, then spawning, then clear when the field is empty.
  if (state.wavePhase === 'banner') {
    state.waveTimer -= dt;
    if (state.waveTimer <= 0) {
      state.wavePhase = 'active';
      if (world.sfx) world.sfx.waveStart();
      events |= EVENT_WAVE_START;
    }
  } else if (state.wavePhase === 'active') {
    for (const kind of world.director.step(dt, state.wave)) {
      state.enemies.push(spawnEnemy(kind, state.random, state.wave));
    }
    if (world.director.done && state.enemies.length === 0) {
      state.wavePhase = 'clear';
      state.waveTimer = WAVE.clearSeconds;
      const bonus = WAVE.clearBonus + state.wave * 50;
      state.score += bonus;
      state.wavesCleared += 1;
      state.banner = { text: 'WAVE CLEAR', sub: `Bonus +${bonus}`, timer: WAVE.clearSeconds, elite: false };
      if (world.sfx) world.sfx.waveClear();
      events |= EVENT_WAVE_CLEAR;
    }
  } else if (state.wavePhase === 'clear') {
    state.waveTimer -= dt;
    if (state.waveTimer <= 0) beginWave(world, state.wave + 1);
  }

  // Player: respawn, move, fire.
  const player = state.player;
  if (!player.alive) {
    player.respawnTimer -= dt;
    if (player.respawnTimer <= 0 && state.lives > 0) {
      player.alive = true;
      player.x = FIELD.width / 2;
      player.y = FIELD.height / 2 + 120;
      player.vx = 0;
      player.vy = 0;
      player.invulnerable = PLAYER.invulnerable;
      player.trail = [];
      addBurst(state, player.x, player.y, '#59f7ff', 18, 200);
    }
  } else if (!attract) {
    updatePlayer(player, input.move, input.aim, dt);
    if (input.firing && playerCanFire(player)) {
      noteFired(player);
      const muzzle = playerMuzzle(player);
      if (state.bullets.length < POOL.bullets) {
        state.bullets.push({
          x: muzzle.x,
          y: muzzle.y,
          vx: Math.cos(player.angle) * PLAYER.bulletSpeed,
          vy: Math.sin(player.angle) * PLAYER.bulletSpeed,
          life: BULLET.life,
        });
      }
      if (world.sfx) world.sfx.shoot();
    }
  } else {
    updatePlayer(player, { x: 0, y: 0 }, null, dt);
  }

  // Enemies steer.
  for (const enemy of state.enemies) updateEnemy(enemy, player.alive ? player : null, dt);

  // Bullets fly and hit enemies.
  for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
    const bullet = state.bullets[i];
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    let dead = bullet.life <= 0
      || bullet.x < -20 || bullet.x > FIELD.width + 20
      || bullet.y < -20 || bullet.y > FIELD.height + 20;
    if (!dead) {
      for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
        const enemy = state.enemies[j];
        const dx = bullet.x - enemy.x;
        const dy = bullet.y - enemy.y;
        const r = enemy.radius + BULLET.radius;
        if (dx * dx + dy * dy < r * r) {
          dead = true;
          enemy.hp -= 1;
          enemy.flash = 0.12;
          addBurst(state, bullet.x, bullet.y, enemy.color, 4, 140);
          if (enemy.hp <= 0) {
            killEnemy(world, enemy, j);
            events |= EVENT_KILL;
          }
          break;
        }
      }
    }
    if (dead) state.bullets.splice(i, 1);
  }

  // Enemies that touch the skiff hurt it (and die, ramming costs them too).
  if (player.alive && player.invulnerable <= 0) {
    for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
      const enemy = state.enemies[j];
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const r = enemy.radius + PLAYER.radius - 4;
      if (dx * dx + dy * dy < r * r) {
        if (enemy.kind === KIND_ELITE) {
          events |= damagePlayer(world);
        } else {
          addBurst(state, enemy.x, enemy.y, enemy.color, 16, 260);
          state.enemies.splice(j, 1);
          events |= damagePlayer(world);
        }
        if (state.gameOver) break;
      }
    }
  }

  // Shards drift, get magnetised, and pay out on collection.
  for (let i = state.shards.length - 1; i >= 0; i -= 1) {
    const shard = state.shards[i];
    shard.life -= dt;
    shard.vx *= Math.max(0, 1 - 1.4 * dt);
    shard.vy *= Math.max(0, 1 - 1.4 * dt);
    if (player.alive) {
      const dx = player.x - shard.x;
      const dy = player.y - shard.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < SHARD.magnetRadius) {
        shard.vx += (dx / d) * 900 * dt;
        shard.vy += (dy / d) * 900 * dt;
      }
      if (d < SHARD.collectRadius) {
        const points = SHARD.points * Math.max(1, state.combo);
        state.score += points;
        state.combo = Math.min(state.combo + 1, COMBO_MAX);
        state.comboTimer = COMBO_WINDOW;
        addPopup(state, shard.x, shard.y - 12, `+${points}`, '#37f2c8');
        addBurst(state, shard.x, shard.y, '#37f2c8', 5, 150);
        if (world.sfx) world.sfx.pickup(state.combo);
        events |= EVENT_PICKUP;
        state.shards.splice(i, 1);
        continue;
      }
    }
    shard.x += shard.vx * dt;
    shard.y += shard.vy * dt;
    if (shard.life <= 0) state.shards.splice(i, 1);
  }

  // Shield pickups drift and grant a shield on touch.
  for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
    const pickup = state.pickups[i];
    pickup.life -= dt;
    if (player.alive) {
      const dx = player.x - pickup.x;
      const dy = player.y - pickup.y;
      if (Math.hypot(dx, dy) < PICKUP.radius + PLAYER.radius) {
        state.shield = true;
        addPopup(state, pickup.x, pickup.y - 20, 'SHIELD UP', '#4d8dff');
        addBurst(state, pickup.x, pickup.y, '#4d8dff', 14, 200);
        if (world.sfx) world.sfx.pickup(1);
        events |= EVENT_SHIELD;
        state.pickups.splice(i, 1);
        continue;
      }
    }
    if (pickup.life <= 0) state.pickups.splice(i, 1);
  }

  // Particles and popups age out.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.max(0, 1 - 2.2 * dt);
    p.vy *= Math.max(0, 1 - 2.2 * dt);
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const popup = state.popups[i];
    popup.y -= 34 * dt;
    popup.life -= dt;
    if (popup.life <= 0) state.popups.splice(i, 1);
  }
  for (const star of state.stars) {
    star.twinkle += dt * star.speed;
  }

  if (state.gameOver) events |= EVENT_OVER;
  return events;
}

/** Run `seconds` of the world at fixed steps with the same input every step. */
export function stepSeconds(world, seconds, input, attract = false) {
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    events |= stepWorld(world, STEP, input, attract);
    if (world.state.gameOver) break;
  }
  return events;
}
