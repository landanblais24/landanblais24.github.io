/**
 * Tiny synthesised sound engine (Web Audio, no audio files to load).
 * Volume and mute come from the save's settings via configureAudio().
 */

export type SfxName = 'click' | 'hover' | 'gem' | 'success' | 'error' | 'open' | 'close' | 'reward';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let musicFilter: BiquadFilterNode | null = null;
let config = { muted: false, masterVolume: 0.6, sfxVolume: 0.8, uiSounds: true, musicVolume: 0.35 };

function getContext(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 1400;
    musicFilter.connect(musicGain).connect(ctx.destination);
    applyVolume();
  }
  return ctx;
}

function applyVolume() {
  if (master && ctx) {
    const volume = config.muted ? 0 : config.masterVolume * config.sfxVolume * 0.35;
    master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
  }
  if (musicGain && ctx) {
    const volume = config.muted ? 0 : config.masterVolume * config.musicVolume * 0.3;
    musicGain.gain.setTargetAtTime(volume, ctx.currentTime, 0.4);
  }
}

export function configureAudio(next: typeof config) {
  config = { ...next };
  applyVolume();
}

/** Browsers only allow audio after a user gesture; call from a pointer handler. */
export function unlockAudio() {
  const context = getContext();
  if (context && context.state === 'suspended') void context.resume();
  startMusic();
}

interface Note {
  freq: number;
  endFreq?: number;
  start: number;
  duration: number;
  type: OscillatorType;
  gain: number;
}

const SOUNDS: Record<SfxName, Note[]> = {
  click: [{ freq: 520, endFreq: 780, start: 0, duration: 0.07, type: 'triangle', gain: 0.5 }],
  hover: [{ freq: 1100, start: 0, duration: 0.03, type: 'sine', gain: 0.12 }],
  open: [
    { freq: 300, endFreq: 620, start: 0, duration: 0.12, type: 'triangle', gain: 0.35 },
    { freq: 620, endFreq: 900, start: 0.06, duration: 0.1, type: 'sine', gain: 0.2 },
  ],
  close: [{ freq: 620, endFreq: 320, start: 0, duration: 0.1, type: 'triangle', gain: 0.3 }],
  gem: [
    { freq: 1319, start: 0, duration: 0.12, type: 'triangle', gain: 0.35 },
    { freq: 1760, start: 0.07, duration: 0.14, type: 'triangle', gain: 0.3 },
    { freq: 2637, start: 0.14, duration: 0.22, type: 'sine', gain: 0.22 },
  ],
  success: [
    { freq: 523, start: 0, duration: 0.14, type: 'triangle', gain: 0.35 },
    { freq: 659, start: 0.08, duration: 0.14, type: 'triangle', gain: 0.35 },
    { freq: 784, start: 0.16, duration: 0.26, type: 'triangle', gain: 0.35 },
  ],
  reward: [
    { freq: 392, start: 0, duration: 0.16, type: 'square', gain: 0.12 },
    { freq: 523, start: 0.1, duration: 0.16, type: 'square', gain: 0.12 },
    { freq: 659, start: 0.2, duration: 0.16, type: 'square', gain: 0.12 },
    { freq: 1047, start: 0.3, duration: 0.45, type: 'triangle', gain: 0.35 },
  ],
  error: [{ freq: 220, endFreq: 120, start: 0, duration: 0.18, type: 'sawtooth', gain: 0.18 }],
};

export function playSfx(name: SfxName) {
  if (config.muted || config.masterVolume <= 0 || config.sfxVolume <= 0) return;
  if (!config.uiSounds && (name === 'click' || name === 'hover' || name === 'open' || name === 'close')) return;
  const context = getContext();
  if (!context || !master || context.state !== 'running') return;
  const now = context.currentTime;
  for (const note of SOUNDS[name]) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    const t0 = now + note.start;
    osc.type = note.type;
    osc.frequency.setValueAtTime(note.freq, t0);
    if (note.endFreq) osc.frequency.exponentialRampToValueAtTime(note.endFreq, t0 + note.duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(note.gain, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + note.duration);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + note.duration + 0.02);
  }
}

/**
 * Reveal fanfare that grows with rarity: more notes, higher pitch and a
 * shimmer tail for the top tiers. tier 0 = common ... 6 = secret.
 */
export function playRarity(tier: number) {
  if (config.muted || config.masterVolume <= 0 || config.sfxVolume <= 0) return;
  const context = getContext();
  if (!context || !master || context.state !== 'running') return;
  const scale = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
  const notes = Math.min(scale.length, 2 + tier);
  const now = context.currentTime;
  const step = tier >= 4 ? 0.07 : 0.05;
  for (let i = 0; i < notes; i++) {
    tone(context, scale[i] * (tier >= 5 ? 1.5 : 1), now + i * step, 0.16, tier >= 3 ? 'square' : 'triangle', tier >= 3 ? 0.12 : 0.25);
  }
  if (tier >= 4) {
    // Shimmer: a fast high arpeggio after the fanfare.
    for (let i = 0; i < 8; i++) tone(context, 2000 + i * 220, now + notes * step + i * 0.04, 0.12, 'sine', 0.12);
  }
  if (tier >= 6) tone(context, 110, now, 1.2, 'sawtooth', 0.12, 55);
}

export function playLevelUp() {
  if (config.muted || config.masterVolume <= 0 || config.sfxVolume <= 0) return;
  const context = getContext();
  if (!context || !master || context.state !== 'running') return;
  const now = context.currentTime;
  [784, 988, 1175, 1568].forEach((f, i) => tone(context, f, now + i * 0.06, 0.18, 'triangle', 0.25));
}

function tone(context: AudioContext, freq: number, t0: number, duration: number, type: OscillatorType, peak: number, endFreq?: number) {
  if (!master) return;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function ready(): AudioContext | null {
  if (config.muted || config.masterVolume <= 0 || config.sfxVolume <= 0) return null;
  const context = getContext();
  if (!context || !master || context.state !== 'running') return null;
  return context;
}

/** Upgrade bought: a rising chime that climbs higher as the node levels up. */
export function playUpgrade(level: number, maxed: boolean) {
  const context = ready();
  if (!context) return;
  const now = context.currentTime;
  const base = 440 * Math.pow(2, Math.min(level, 12) / 24);
  [1, 1.25, 1.5].forEach((r, i) => tone(context, base * r, now + i * 0.05, 0.16, 'triangle', 0.25));
  tone(context, base * 2, now + 0.15, 0.3, 'sine', 0.22);
  if (maxed) [2.5, 3, 4].forEach((r, i) => tone(context, base * r, now + 0.3 + i * 0.06, 0.25, 'sine', 0.16));
}

/** Rebirth: a deep sweep up into a bright chord. */
export function playRebirth() {
  const context = ready();
  if (!context) return;
  const now = context.currentTime;
  tone(context, 80, now, 0.9, 'sawtooth', 0.14, 640);
  [523, 659, 784, 1047, 1319].forEach((f, i) => tone(context, f, now + 0.7 + i * 0.07, 0.6, 'triangle', 0.22));
  for (let i = 0; i < 10; i++) tone(context, 1800 + i * 180, now + 1.1 + i * 0.035, 0.14, 'sine', 0.1);
}

/** Prestige: a deeper sweep and a longer, brighter chord than a Rebirth. */
export function playPrestige() {
  const context = ready();
  if (!context) return;
  const now = context.currentTime;
  tone(context, 55, now, 1.3, 'sawtooth', 0.16, 880);
  [392, 523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(context, f, now + 0.9 + i * 0.08, 0.9, 'triangle', 0.2));
  for (let i = 0; i < 16; i++) tone(context, 2000 + i * 160, now + 1.4 + i * 0.03, 0.16, 'sine', 0.09);
}

/** Ultra Prestige: two rising sweeps and a held chord. */
export function playUltra() {
  const context = ready();
  if (!context) return;
  const now = context.currentTime;
  tone(context, 40, now, 1.6, 'sawtooth', 0.16, 600);
  tone(context, 60, now + 0.3, 1.6, 'square', 0.08, 1200);
  [262, 330, 392, 523, 659, 784, 1047].forEach((f) => tone(context, f, now + 1.6, 1.6, 'triangle', 0.1));
  for (let i = 0; i < 24; i++) tone(context, 1500 + i * 150, now + 1.8 + i * 0.03, 0.18, 'sine', 0.08);
}

/** Achievement completed: a short bright fanfare, higher tiers add a sparkle run. */
export function playAchievement(tier: number) {
  const context = ready();
  if (!context) return;
  const now = context.currentTime;
  [659, 784, 988].forEach((f, i) => tone(context, f, now + i * 0.09, 0.22, 'square', 0.08));
  [1319, 1568].forEach((f) => tone(context, f, now + 0.3, 0.7, 'triangle', 0.18));
  if (tier >= 4) for (let i = 0; i < 8; i++) tone(context, 2093 + i * 220, now + 0.45 + i * 0.04, 0.15, 'sine', 0.08);
}

// ---------- Background music ----------
// A calm generated soundtrack: slow pad chords with soft plucks on top.
// Nothing to download, and it only plays after the first click (browser rule).

/** A minor-key progression (Am, F, C, G, Am, Em, F, G), frequencies of each chord's notes. */
const CHORDS: number[][] = [
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [261.63, 329.63, 392.0],
  [196.0, 246.94, 293.66],
  [220.0, 261.63, 329.63],
  [164.81, 196.0, 246.94],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66],
];
const CHORD_SECONDS = 6;
let musicTimer: ReturnType<typeof setInterval> | null = null;
let nextChordAt = 0;
let chordIndex = 0;

function musicNote(context: AudioContext, freq: number, t0: number, duration: number, type: OscillatorType, peak: number, attack: number) {
  if (!musicFilter) return;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  gain.gain.setValueAtTime(peak, t0 + Math.max(attack, duration - 1.5));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(musicFilter);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

function scheduleMusic() {
  const context = ctx;
  if (!context || context.state !== 'running') return;
  // Silent or hidden: schedule nothing (saves CPU), but keep the clock moving.
  const silent = config.muted || config.masterVolume <= 0 || config.musicVolume <= 0 || document.hidden;
  if (nextChordAt < context.currentTime) nextChordAt = context.currentTime + 0.1;
  while (nextChordAt < context.currentTime + 1.5) {
    const chord = CHORDS[chordIndex % CHORDS.length];
    if (!silent) {
      const t = nextChordAt;
      chord.forEach((f, i) => {
        musicNote(context, f, t, CHORD_SECONDS + 1.5, 'triangle', 0.09, 1.6);
        musicNote(context, f * 1.003, t, CHORD_SECONDS + 1.5, 'sine', 0.05, 2.2 + i * 0.2);
      });
      musicNote(context, chord[0] / 2, t, CHORD_SECONDS + 1, 'sine', 0.12, 1.2);
      // Soft plucks from the chord, two octaves up, on a loose rhythm.
      for (let beat = 0; beat < CHORD_SECONDS / 0.75; beat++) {
        if (Math.random() < 0.45) {
          const note = chord[Math.floor(Math.random() * chord.length)] * (Math.random() < 0.5 ? 2 : 4);
          musicNote(context, note, t + beat * 0.75, 1.6, 'sine', 0.035, 0.01);
        }
      }
    }
    nextChordAt += CHORD_SECONDS;
    chordIndex += 1;
  }
}

/** Starts the music scheduler (idempotent). Volume 0 or mute keeps it silent. */
export function startMusic() {
  if (musicTimer || typeof window === 'undefined') return;
  if (!getContext()) return;
  scheduleMusic();
  musicTimer = setInterval(scheduleMusic, 1000);
}
