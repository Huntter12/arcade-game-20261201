// The screenshot scenes behind ?shot=cover|elite|over|title. Each one plays the real
// rules forward from a fresh world with a fixed seed, steered by a simple autopilot, so
// the frame is what a real game looks like and the same seed always gives the same frame.
// The staging then arranges the final frame — a fresh burst of enemies, a volley in
// flight, the skiff placed where it reads best — using the game's own state objects.

import { FIELD, PLAYER, STEP } from './config.js';
import { createWorld, forceDamage, resetWorld, stepSeconds, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createRandom } from './random.js';
import { ENEMY_TYPES, KIND_CHASER, KIND_DRIFTER, KIND_ELITE, KIND_MINI, KIND_SPINNER, KIND_SPLITTER } from './enemies.js';

/**
 * The autopilot's steering: flee any enemy that is close, otherwise drift toward the
 * nearest shard or enemy and fire at the nearest enemy. `reckless` flies into enemies
 * and never fires, so the skiff is caught out and the game ends.
 */
function autopilot(state, reckless = false) {
  const player = state.player;
  if (!player.alive) return { move: { x: 0, y: 0 }, aim: null, firing: false };
  let nearest = null;
  let nearestD = Infinity;
  for (const enemy of state.enemies) {
    const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (d < nearestD) {
      nearestD = d;
      nearest = enemy;
    }
  }
  if (reckless) {
    if (!nearest) return { move: { x: 0, y: -1 }, aim: null, firing: false };
    const dx = nearest.x - player.x;
    const dy = nearest.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    return { move: { x: dx / d, y: dy / d }, aim: { x: nearest.x, y: nearest.y }, firing: false };
  }
  let move = { x: 0, y: 0 };
  if (nearest && nearestD < 150) {
    const dx = player.x - nearest.x;
    const dy = player.y - nearest.y;
    const d = Math.hypot(dx, dy) || 1;
    move = { x: dx / d, y: dy / d };
  } else {
    let target = null;
    let targetD = Infinity;
    for (const shard of state.shards) {
      const d = Math.hypot(shard.x - player.x, shard.y - player.y);
      if (d < targetD) {
        targetD = d;
        target = shard;
      }
    }
    if (!target && nearest) {
      target = nearest;
      targetD = nearestD;
    }
    if (target) {
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      // Hold a firing distance from enemies instead of ramming them.
      if (target === nearest && targetD < 240) move = { x: -dx / d, y: -dy / d };
      else move = { x: dx / d, y: dy / d };
    }
  }
  const firing = nearest !== null && nearestD < 560;
  const aim = nearest ? { x: nearest.x, y: nearest.y } : null;
  return { move, aim, firing };
}

/** Play `seconds` of the world with the autopilot steering (or the reckless one). */
function playFor(world, seconds, reckless = false) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, STEP, autopilot(world.state, reckless));
    if (world.state.gameOver) break;
  }
}

/** Jump the world straight to `wave`, skipping the earlier waves' banners. */
function jumpToWave(world, wave) {
  resetWorld(world);
  world.state.wavePhase = 'active';
  world.state.waveTimer = 0;
  world.state.banner = null;
  world.state.wave = wave;
  world.director.startWave(wave);
}

/** Put an enemy of `kind` at (x, y) with the world's own enemy shape. */
function placeEnemy(world, kind, x, y) {
  const def = ENEMY_TYPES[kind];
  const rng = world.state.random;
  world.state.enemies.push({
    kind, x, y, vx: 0, vy: 0,
    hp: def.hp, maxHp: def.hp, radius: def.radius, score: def.score,
    color: def.color, shards: def.shards,
    angle: rng.range(0, Math.PI * 2), spin: rng.range(-2, 2),
    phase: rng.range(0, Math.PI * 2), speed: def.speed, t: rng.range(0, 3), flash: 0,
  });
}

/** Park the skiff at (x, y), facing `angle`, with a short trail behind it. */
function placePlayer(world, x, y, angle) {
  const p = world.state.player;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.angle = angle;
  p.trail = [];
  for (let i = 0; i < 10; i += 1) {
    p.trail.push({ x: x - Math.cos(angle) * (i + 1) * 4, y: y - Math.sin(angle) * (i + 1) * 4 });
  }
}

/** Fire a volley from the skiff's nose at the nearest enemies. */
function fireVolley(world, count) {
  const state = world.state;
  const p = state.player;
  const muzzleX = p.x + Math.cos(p.angle) * (PLAYER.radius + 8);
  const muzzleY = p.y + Math.sin(p.angle) * (PLAYER.radius + 8);
  for (let i = 0; i < count; i += 1) {
    const target = state.enemies[i % state.enemies.length];
    if (!target) break;
    const dx = target.x - muzzleX;
    const dy = target.y - muzzleY;
    const d = Math.hypot(dx, dy) || 1;
    const spread = (i - count / 2) * 0.05;
    const angle = Math.atan2(dy, dx) + spread;
    state.bullets.push({
      x: muzzleX + Math.cos(angle) * i * 26,
      y: muzzleY + Math.sin(angle) * i * 26,
      vx: Math.cos(angle) * 760,
      vy: Math.sin(angle) * 760,
      life: 0.9,
    });
  }
}

/** Scatter crystal shards around (x, y). */
function scatterShards(world, x, y, count) {
  const state = world.state;
  const rng = state.random;
  for (let i = 0; i < count; i += 1) {
    state.shards.push({
      x: x + rng.range(-90, 90),
      y: y + rng.range(-70, 70),
      vx: rng.range(-60, 60),
      vy: rng.range(-60, 60),
      life: 9,
    });
  }
}

/** A burst of particles at (x, y) in `color`. */
function burst(world, x, y, color, count) {
  const state = world.state;
  const rng = state.random;
  for (let i = 0; i < count; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const v = rng.range(80, 300);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life: rng.range(0.35, 0.8),
      max: 0.8,
      size: rng.range(1.5, 4),
      color,
    });
  }
}

/** Split a splitter at (x, y) into two minis, with a burst — the splitter's death. */
function splitBurst(world, x, y, angle) {
  for (let i = 0; i < 2; i += 1) {
    const a = angle + i * Math.PI + 0.4;
    world.state.enemies.push({
      kind: KIND_MINI, x, y,
      vx: Math.cos(a) * 240, vy: Math.sin(a) * 240,
      hp: 1, maxHp: 1, radius: 11, score: 50, color: '#59f7ff', shards: 1,
      angle: a, spin: 2, phase: 0, speed: 210, t: 0, flash: 0,
    });
  }
  burst(world, x, y, '#59f7ff', 22);
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. cover: wave 3 mid-action, dense. elite: wave 5, the elite plus a
 * splitter burst at combo x8. over: a real game over after a scored run. title: the
 * title over attract mode.
 */
export function stageShot(name, world) {
  if (name === 'cover') {
    jumpToWave(world, 3);
    playFor(world, 8);
    // The wave is still live at 8 s; keep it that way and make the frame dense.
    world.state.wavePhase = 'active';
    world.state.banner = null;
    placePlayer(world, 400, 470, -Math.PI / 3);
    placeEnemy(world, KIND_DRIFTER, 760, 250);
    placeEnemy(world, KIND_DRIFTER, 980, 430);
    placeEnemy(world, KIND_CHASER, 880, 180);
    placeEnemy(world, KIND_CHASER, 1050, 600);
    placeEnemy(world, KIND_SPINNER, 700, 560);
    placeEnemy(world, KIND_SPLITTER, 950, 320);
    scatterShards(world, 560, 380, 5);
    burst(world, 760, 250, '#ff9f43', 14);
    burst(world, 950, 320, '#59f7ff', 14);
    fireVolley(world, 5);
    if (world.state.combo < 4) {
      world.state.combo = 4;
      world.state.comboTimer = 3;
    }
    stepSeconds(world, 0.2, autopilot(world.state));
    return { screen: SCREEN_PLAY, best: 48200 };
  }
  if (name === 'elite') {
    jumpToWave(world, 5);
    playFor(world, 8);
    world.state.wavePhase = 'active';
    world.state.banner = null;
    // The golden elite anchors the frame; if the autopilot somehow killed it, bring one back.
    if (!world.state.enemies.some((e) => e.kind === KIND_ELITE)) placeEnemy(world, KIND_ELITE, 920, 230);
    // A splitter burst right beside it: two splitters break apart into minis.
    splitBurst(world, 700, 300, 0.5);
    splitBurst(world, 830, 430, 2.2);
    placePlayer(world, 430, 570, -Math.PI / 2.4);
    placeEnemy(world, KIND_CHASER, 640, 200);
    placeEnemy(world, KIND_DRIFTER, 1060, 520);
    placeEnemy(world, KIND_SPINNER, 300, 260);
    scatterShards(world, 560, 420, 4);
    fireVolley(world, 5);
    world.state.combo = 8;
    world.state.comboTimer = 3;
    stepSeconds(world, 0.2, autopilot(world.state));
    return { screen: SCREEN_PLAY, best: 48200 };
  }
  if (name === 'over') {
    // First a real run: the autopilot scores and clears a wave or two, so the final
    // score, the waves cleared and the kills are all real. Then it flies recklessly
    // into the field until the game ends.
    resetWorld(world);
    world.state.wavePhase = 'active';
    world.state.waveTimer = 0;
    world.state.banner = null;
    playFor(world, 30);
    if (!world.state.gameOver) playFor(world, 240, true);
    // A hurried pilot is always caught eventually; if the reckless run somehow
    // survived the cap, finish the job through the real damage path.
    let guard = 0;
    while (!world.state.gameOver && guard < 6) {
      forceDamage(world);
      guard += 1;
    }
    return { screen: SCREEN_OVER, best: Math.max(48200, world.state.score) };
  }
  // title: attract mode — the skiff drifts, shards and drifters wander behind the title.
  resetWorld(world);
  world.state.wavePhase = 'active';
  world.state.waveTimer = 0;
  world.state.banner = null;
  stepSeconds(world, 5, { move: { x: 0, y: 0 }, aim: null, firing: false }, true);
  // Park the skiff out of the title text, low and left, so it reads as decoration.
  placePlayer(world, 170, 620, -Math.PI / 2);
  return { screen: SCREEN_TITLE, best: 48200 };
}

/** Build a fresh world for a shot scene from its seed. */
export function createShotWorld(seed) {
  return createWorld(createRandom(seed), null);
}
