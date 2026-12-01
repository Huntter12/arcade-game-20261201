// The renderer: one canvas, one fixed 1280x720 logical arena scaled to the window, neon
// glow throughout. It paints the starfield, every entity, the HUD (score top-centre, lives
// top-left, wave top-right, combo under the score, shield bar when active), the wave
// banners, and the title / paused / game-over screens.

import { FIELD, PALETTE, PLAYER } from './config.js';
import { ENEMY_TYPES, KIND_CHASER, KIND_DRIFTER, KIND_ELITE, KIND_MINI, KIND_SPINNER, KIND_SPLITTER } from './enemies.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

/** Build a renderer for `canvas`. The canvas keeps a 1280x720 backing store. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const state = { scale: 1, offsetX: 0, offsetY: 0, dpr: 1 };

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth || FIELD.width;
    const ch = canvas.clientHeight || FIELD.height;
    const w = Math.round(cw * dpr);
    const h = Math.round(ch * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    state.dpr = dpr;
    state.scale = Math.min(w / FIELD.width, h / FIELD.height);
    state.offsetX = (w - FIELD.width * state.scale) / 2;
    state.offsetY = (h - FIELD.height * state.scale) / 2;
  }

  return {
    /** Convert a client-pixel point to logical arena coordinates. */
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) * state.dpr - state.offsetX) / state.scale;
      const y = ((clientY - rect.top) * state.dpr - state.offsetY) / state.scale;
      return { x, y };
    },
    /** Paint `worldState` on `screen` (title / play / paused / over), showing `best`. */
    draw(worldState, screen, best) {
      fit();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const shakeX = worldState.shake > 0 ? (Math.random() - 0.5) * worldState.shake : 0;
      const shakeY = worldState.shake > 0 ? (Math.random() - 0.5) * worldState.shake : 0;
      ctx.setTransform(state.scale, 0, 0, state.scale, state.offsetX + shakeX * state.scale, state.offsetY + shakeY * state.scale);
      drawBackdrop(ctx, worldState);
      if (screen === SCREEN_TITLE) {
        drawEntities(ctx, worldState);
        drawTitle(ctx, best);
      } else {
        drawEntities(ctx, worldState);
        drawHud(ctx, worldState);
        drawBanner(ctx, worldState);
        if (screen === SCREEN_PAUSED) drawPaused(ctx);
        if (screen === SCREEN_OVER) drawGameOver(ctx, worldState, best);
      }
    },
  };
}

function drawBackdrop(ctx, state) {
  if (!backdropCache) backdropCache = paintBackdrop();
  ctx.drawImage(backdropCache, 0, 0);
  for (const star of state.stars) {
    const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(star.twinkle));
    ctx.globalAlpha = a;
    ctx.fillStyle = PALETTE.star;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The static backdrop (nebula and grid), painted once to an offscreen canvas. */
let backdropCache = null;
function paintBackdrop() {
  const off = document.createElement('canvas');
  off.width = FIELD.width;
  off.height = FIELD.height;
  const c = off.getContext('2d');
  const nebula = c.createRadialGradient(300, 160, 40, 300, 160, 620);
  nebula.addColorStop(0, PALETTE.nebulaA);
  nebula.addColorStop(1, 'rgba(5,6,15,0)');
  c.fillStyle = nebula;
  c.fillRect(0, 0, FIELD.width, FIELD.height);
  const nebula2 = c.createRadialGradient(1020, 580, 30, 1020, 580, 540);
  nebula2.addColorStop(0, PALETTE.nebulaB);
  nebula2.addColorStop(1, 'rgba(5,6,15,0)');
  c.fillStyle = nebula2;
  c.fillRect(0, 0, FIELD.width, FIELD.height);
  c.strokeStyle = PALETTE.grid;
  c.lineWidth = 1;
  c.globalAlpha = 0.5;
  for (let x = 80; x < FIELD.width; x += 80) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, FIELD.height);
    c.stroke();
  }
  for (let y = 80; y < FIELD.height; y += 80) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(FIELD.width, y);
    c.stroke();
  }
  c.globalAlpha = 1;
  c.strokeStyle = '#1b2150';
  c.lineWidth = 3;
  c.strokeRect(1.5, 1.5, FIELD.width - 3, FIELD.height - 3);
  return off;
}

function drawEntities(ctx, state) {
  drawShards(ctx, state);
  drawPickups(ctx, state);
  drawEnemies(ctx, state);
  drawBullets(ctx, state);
  if (state.player.alive) drawPlayer(ctx, state);
  drawParticles(ctx, state);
  drawPopups(ctx, state);
}

function drawShards(ctx, state) {
  for (const shard of state.shards) {
    const blink = shard.life < 2 ? (Math.sin(shard.life * 14) > 0 ? 1 : 0.35) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.shadowColor = '#37f2c8';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#37f2c8';
    ctx.translate(shard.x, shard.y);
    ctx.rotate(state.time * 2 + shard.x);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawPickups(ctx, state) {
  for (const pickup of state.pickups) {
    const pulse = 1 + 0.15 * Math.sin(state.time * 6);
    ctx.save();
    ctx.shadowColor = '#4d8dff';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = '#4d8dff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pickup.x, pickup.y, 14 * pulse, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#bcd6ff';
    ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S', pickup.x, pickup.y + 0.5);
    ctx.restore();
  }
}

function drawEnemies(ctx, state) {
  for (const enemy of state.enemies) {
    const def = ENEMY_TYPES[enemy.kind];
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.shadowColor = enemy.color;
    ctx.shadowBlur = 16;
    if (enemy.flash > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
    } else {
      ctx.fillStyle = enemy.color;
      ctx.strokeStyle = enemy.color;
    }
    if (enemy.kind === KIND_DRIFTER) drawHexagon(ctx, enemy.radius);
    else if (enemy.kind === KIND_CHASER) drawDart(ctx, enemy.radius, Math.atan2(enemy.vy, enemy.vx));
    else if (enemy.kind === KIND_SPINNER) drawSpinner(ctx, enemy.radius, enemy.angle);
    else if (enemy.kind === KIND_SPLITTER || enemy.kind === KIND_MINI) drawDiamond(ctx, enemy.radius, enemy.angle);
    else if (enemy.kind === KIND_ELITE) drawElite(ctx, enemy.radius, enemy.angle, state.time);
    ctx.restore();
    if (enemy.maxHp > 2 && enemy.hp < enemy.maxHp) {
      const w = enemy.radius * 1.8;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(enemy.x - w / 2, enemy.y - enemy.radius - 14, w, 6);
      ctx.fillStyle = enemy.color;
      ctx.fillRect(enemy.x - w / 2, enemy.y - enemy.radius - 14, (w * enemy.hp) / enemy.maxHp, 6);
    }
  }
}

function drawHexagon(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * TAU + 0.3;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.4, 0, TAU);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
}

function drawDart(ctx, r, angle) {
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(r * 1.3, 0);
  ctx.lineTo(-r * 0.8, r * 0.8);
  ctx.lineTo(-r * 0.3, 0);
  ctx.lineTo(-r * 0.8, -r * 0.8);
  ctx.closePath();
  ctx.globalAlpha = 0.9;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

function drawSpinner(ctx, r, angle) {
  ctx.rotate(angle);
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 1.15, 0);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.32, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

function drawDiamond(ctx, r, angle) {
  ctx.rotate(angle * 0.4);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.7, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.7, 0);
  ctx.closePath();
  ctx.globalAlpha = 0.9;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.45);
  ctx.lineTo(r * 0.32, 0);
  ctx.lineTo(0, r * 0.45);
  ctx.lineTo(-r * 0.32, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();
}

function drawElite(ctx, r, angle, time) {
  ctx.rotate(angle * 0.3);
  ctx.lineWidth = 4;
  for (let i = 0; i < 8; i += 1) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(r * 0.85, 0);
    ctx.lineTo(r * 1.25, 0);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.85, 0, TAU);
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, TAU);
  ctx.fillStyle = '#7a4a00';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.32 + Math.sin(time * 5) * 2, 0, TAU);
  ctx.fillStyle = '#fff3c4';
  ctx.fill();
}

function drawBullets(ctx, state) {
  ctx.save();
  ctx.shadowColor = PALETTE.bullet;
  ctx.shadowBlur = 10;
  ctx.strokeStyle = PALETTE.bullet;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const bullet of state.bullets) {
    ctx.beginPath();
    ctx.moveTo(bullet.x - bullet.vx * 0.02, bullet.y - bullet.vy * 0.02);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(ctx, state) {
  const p = state.player;
  const blink = p.invulnerable > 0 && Math.sin(state.time * 24) > 0;
  ctx.save();
  ctx.globalAlpha = blink ? 0.35 : 1;
  for (let i = 0; i < p.trail.length; i += 1) {
    const t = p.trail[i];
    const a = (i / p.trail.length) * 0.35;
    ctx.globalAlpha = a * (blink ? 0.35 : 1);
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 3 + (i / p.trail.length) * 4, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = blink ? 0.35 : 1;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.shadowColor = PALETTE.player;
  ctx.shadowBlur = 20;
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, 11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, -11);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.playerCore;
  ctx.beginPath();
  ctx.arc(4, 0, 4.5, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (state.shield) {
    ctx.save();
    ctx.strokeStyle = '#4d8dff';
    ctx.shadowColor = '#4d8dff';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 12 + Math.sin(state.time * 5) * 2, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  ctx.save();
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawPopups(ctx, state) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
  for (const popup of state.popups) {
    ctx.globalAlpha = Math.min(1, (popup.life / popup.max) * 1.6);
    ctx.fillStyle = popup.color;
    ctx.fillText(popup.text, popup.x, popup.y);
  }
  ctx.restore();
}

/** The HUD: score top-centre, lives top-left, wave top-right, combo under the score. */
function drawHud(ctx, state) {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  // Lives: little skiff icons, top-left.
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('LIVES', 28, 34);
  for (let i = 0; i < state.lives; i += 1) {
    const x = 36 + i * 30;
    const y = 56;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    ctx.shadowColor = PALETTE.player;
    ctx.shadowBlur = 8;
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, 7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, -7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  if (state.shield) {
    ctx.fillStyle = '#4d8dff';
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('SHIELD ACTIVE', 28, 92);
    ctx.fillStyle = 'rgba(77,141,255,0.35)';
    ctx.fillRect(28, 100, 120, 8);
    ctx.fillStyle = '#4d8dff';
    ctx.fillRect(28, 100, 120, 8);
  }
  // Score: big, top-centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('SCORE', FIELD.width / 2, 34);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 46px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = '#59f7ff';
  ctx.shadowBlur = 14;
  ctx.fillText(formatNumber(state.score), FIELD.width / 2, 76);
  ctx.shadowBlur = 0;
  if (state.combo >= 2) {
    ctx.fillStyle = '#7df9ff';
    ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`COMBO x${state.combo}`, FIELD.width / 2, 108);
    const w = 130;
    const frac = state.comboTimer / 3;
    ctx.fillStyle = 'rgba(125,249,255,0.3)';
    ctx.fillRect(FIELD.width / 2 - w / 2, 116, w, 5);
    ctx.fillStyle = '#7df9ff';
    ctx.fillRect(FIELD.width / 2 - w / 2, 116, w * frac, 5);
  }
  // Wave: top-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('WAVE', FIELD.width - 28, 34);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 40px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 12;
  ctx.fillText(String(state.wave), FIELD.width - 28, 72);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`KILLS ${state.kills}`, FIELD.width - 28, 96);
  ctx.restore();
}

function drawBanner(ctx, state) {
  const banner = state.banner;
  if (!banner) return;
  const alpha = Math.min(1, banner.timer * 2, (2.2 - banner.timer) * 4 + 0.4);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.textAlign = 'center';
  ctx.fillStyle = banner.elite ? '#ffd166' : PALETTE.banner;
  ctx.font = 'bold 58px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = banner.elite ? '#ffd166' : '#59f7ff';
  ctx.shadowBlur = 24;
  ctx.fillText(banner.text, FIELD.width / 2, 300);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.text;
  ctx.font = '24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(banner.sub, FIELD.width / 2, 340);
  ctx.restore();
}

function drawTitle(ctx, best) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,6,15,0.45)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7df9ff';
  ctx.font = 'bold 92px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = '#59f7ff';
  ctx.shadowBlur = 34;
  ctx.fillText('LUMEN DRIFT', FIELD.width / 2, 218);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.text;
  ctx.font = '26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('A neon arena survival shooter', FIELD.width / 2, 262);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  const lines = [
    'WASD / ARROWS — fly the light-skiff',
    'SPACE or CLICK — fire toward your aim',
    'Shoot crystals, chain kills for combo, grab shields',
    'P — pause      M — mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 330 + i * 32));
  if (best > 0) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`BEST  ${formatNumber(best)}`, FIELD.width / 2, 486);
  }
  const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', FIELD.width / 2, 556);
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,6,15,0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 64px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = '#59f7ff';
  ctx.shadowBlur = 22;
  ctx.fillText('PAUSED', FIELD.width / 2, 350);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press P or Space to keep flying', FIELD.width / 2, 396);
  ctx.restore();
}

function drawGameOver(ctx, state, best) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,6,15,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff4d6d';
  ctx.font = 'bold 76px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = '#ff4d6d';
  ctx.shadowBlur = 26;
  ctx.fillText('GAME OVER', FIELD.width / 2, 218);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('FINAL SCORE', FIELD.width / 2, 288);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px "Segoe UI", system-ui, sans-serif';
  ctx.shadowColor = '#59f7ff';
  ctx.shadowBlur = 22;
  ctx.fillText(formatNumber(state.score), FIELD.width / 2, 372);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`WAVES CLEARED  ${state.wavesCleared}      BEST  ${formatNumber(Math.max(best, state.score))}`, FIELD.width / 2, 440);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`Kills ${state.kills}   •   Best combo x${state.comboBest}`, FIELD.width / 2, 482);
  const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PRESS SPACE OR CLICK TO FLY AGAIN', FIELD.width / 2, 556);
  ctx.restore();
}

export function formatNumber(n) {
  return Math.floor(n).toLocaleString('en-US');
}
