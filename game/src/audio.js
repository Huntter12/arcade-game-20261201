// Synthesised WebAudio sound effects only: no audio files, no network. The context is
// created lazily on the first user gesture (browsers refuse audio before one), and every
// effect is a short oscillator/noise envelope. Mute toggles the master gain.

/** Build the sound bank. Call `unlock()` from a user gesture before playing anything. */
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.32;
      master.connect(context.destination);
      const length = Math.floor(context.sampleRate * 0.5);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      return false;
    }
    return true;
  }

  function tone({ type = 'sine', from = 440, to = null, seconds = 0.15, volume = 0.5, when = 0 }) {
    if (!ensure() || muted || !context) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise({ seconds = 0.2, volume = 0.5, lowpass = 1200, when = 0 }) {
    if (!ensure() || muted || !context) return;
    const t0 = context.currentTime + when;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + seconds + 0.02);
  }

  return {
    /** Create/resume the context from a user gesture. Safe to call any time. */
    unlock() {
      if (ensure() && context && context.state === 'suspended') context.resume().catch(() => {});
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.32;
      return muted;
    },
    /** A short laser zap. */
    shoot() {
      tone({ type: 'square', from: 880, to: 220, seconds: 0.09, volume: 0.16 });
    },
    /** A crystal shattering: bright ping plus a soft pop. */
    shatter() {
      tone({ type: 'triangle', from: 1320, to: 660, seconds: 0.12, volume: 0.28 });
      noise({ seconds: 0.1, volume: 0.18, lowpass: 3200 });
    },
    /** An enemy blowing up; `big` stretches it for elites and splitters. */
    explosion(big = false) {
      noise({ seconds: big ? 0.5 : 0.28, volume: big ? 0.55 : 0.38, lowpass: big ? 700 : 1100 });
      tone({ type: 'sawtooth', from: big ? 160 : 220, to: 40, seconds: big ? 0.45 : 0.25, volume: 0.3 });
    },
    /** A shard collected: a rising two-note chime, higher with the combo. */
    pickup(combo = 1) {
      const base = 660 * Math.pow(1.059, Math.min(combo, 12));
      tone({ type: 'sine', from: base, seconds: 0.08, volume: 0.22 });
      tone({ type: 'sine', from: base * 1.5, seconds: 0.12, volume: 0.2, when: 0.06 });
    },
    /** The shield absorbing a hit. */
    shieldHit() {
      tone({ type: 'sine', from: 300, to: 90, seconds: 0.22, volume: 0.4 });
      noise({ seconds: 0.12, volume: 0.2, lowpass: 2400 });
    },
    /** The skiff taking a hit. */
    hit() {
      noise({ seconds: 0.35, volume: 0.5, lowpass: 900 });
      tone({ type: 'sawtooth', from: 180, to: 45, seconds: 0.3, volume: 0.35 });
    },
    /** Wave cleared: a little rising fanfare. */
    waveClear() {
      [523, 659, 784, 1047].forEach((freq, i) => {
        tone({ type: 'triangle', from: freq, seconds: 0.16, volume: 0.26, when: i * 0.09 });
      });
    },
    /** A new wave's banner: a low warning swell. */
    waveStart() {
      tone({ type: 'sawtooth', from: 110, to: 220, seconds: 0.35, volume: 0.18 });
    },
    /** Game over: three descending notes. */
    gameOver() {
      [392, 311, 233].forEach((freq, i) => {
        tone({ type: 'triangle', from: freq, seconds: 0.3, volume: 0.28, when: i * 0.18 });
      });
    },
    /** A UI click on the title screen. */
    click() {
      tone({ type: 'sine', from: 700, to: 900, seconds: 0.06, volume: 0.2 });
    },
  };
}
