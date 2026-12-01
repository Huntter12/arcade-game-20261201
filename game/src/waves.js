// The wave director: what each wave throws at the player, in what order, and when the
// wave is done. Wave size grows with the wave number, new kinds join as the waves climb,
// and every 5th wave is an elite wave — one big golden elite plus a splitter escort.

import { KIND_CHASER, KIND_DRIFTER, KIND_ELITE, KIND_SPINNER, KIND_SPLITTER } from './enemies.js';

/** True on wave 5, 10, 15, ... — the elite waves. */
export function isEliteWave(wave) {
  return wave % 5 === 0;
}

/**
 * The spawn list for `wave`: an array of { kind, count, gap } entries, dealt in order.
 * Early waves are drifters only; chasers join at wave 2, spinners at wave 3, splitters
 * at wave 4; elites anchor every 5th wave.
 */
export function waveComposition(wave) {
  const list = [];
  const drifters = 4 + wave;
  const chasers = wave >= 2 ? 1 + Math.floor(wave * 0.8) : 0;
  const spinners = wave >= 3 ? Math.floor(wave * 0.6) : 0;
  const splitters = wave >= 4 ? Math.floor(wave * 0.5) : 0;
  list.push({ kind: KIND_DRIFTER, count: drifters, gap: 0.9 });
  if (chasers > 0) list.push({ kind: KIND_CHASER, count: chasers, gap: 1.1 });
  if (spinners > 0) list.push({ kind: KIND_SPINNER, count: spinners, gap: 1.2 });
  if (splitters > 0) list.push({ kind: KIND_SPLITTER, count: splitters, gap: 1.6 });
  if (isEliteWave(wave)) list.unshift({ kind: KIND_ELITE, count: 1, gap: 0.1 });
  return list;
}

/** A director that deals one wave's spawn list over time. */
export function createWaveDirector() {
  return {
    queue: [],
    timer: 0,
    /** Load the spawn list for `wave` and start dealing it. */
    startWave(wave) {
      this.queue = waveComposition(wave).flatMap((entry) =>
        Array.from({ length: entry.count }, () => ({ kind: entry.kind, gap: entry.gap })),
      );
      this.timer = 0.4;
    },
    /** True once every enemy of the wave has been dealt. */
    get done() {
      return this.queue.length === 0;
    },
    /** How many of the wave are still waiting to spawn. */
    get remaining() {
      return this.queue.length;
    },
    /**
     * Advance the director a step; returns the kinds to spawn this step (usually none
     * or one). Spawn pacing tightens a little as the wave number climbs.
     */
    step(dt, wave) {
      if (this.queue.length === 0) return [];
      this.timer -= dt;
      if (this.timer > 0) return [];
      const next = this.queue.shift();
      this.timer = Math.max(0.25, next.gap - wave * 0.03);
      return [next.kind];
    },
  };
}
