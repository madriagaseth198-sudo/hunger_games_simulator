import { SoundKind } from './types';

let audioCtx: AudioContext | null = null;
let muted = false;
let nextPlayTimeMs = 0;

const GAP_MS: Record<SoundKind, number> = {
  cannon: 1100,
  weapons: 420,
  stab: 420,
  feast: 900,
  victor: 1200,
};

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      audioCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function synthCannon(ctx: AudioContext, now: number): void {
  // Low punch boom
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(118, now);
  osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);
  oscGain.gain.setValueAtTime(0.45, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
  osc.connect(oscGain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.75);

  // Filtered blast tail
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.85);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(680, now);
  filter.frequency.exponentialRampToValueAtTime(120, now + 0.8);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.32, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
  noise.connect(filter).connect(noiseGain).connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 0.86);
}

function synthWeapons(ctx: AudioContext, now: number): void {
  const freqs = [1120, 1680];
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const start = now + idx * 0.04;
    osc.frequency.setValueAtTime(f, start);
    osc.frequency.exponentialRampToValueAtTime(f * 0.78, start + 0.14);
    gain.gain.setValueAtTime(0.11, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.19);
  });

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.12);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(2200, now);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.12, now);
  ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  noise.connect(hp).connect(ng).connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 0.12);
}

function synthStab(ctx: AudioContext, now: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
  gain.gain.setValueAtTime(0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.15);

  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.14);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1800, now);
  bp.Q.setValueAtTime(2, now);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.15, now);
  ng.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
  noise.connect(bp).connect(ng).connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 0.14);
}

function synthFeast(ctx: AudioContext, now: number): void {
  [261.63, 392.0].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const start = now + i * 0.08;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.13, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.65);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.68);
  });
}

function synthVictor(ctx: AudioContext, now: number): void {
  [392.0, 493.88, 587.33, 783.99].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const start = now + i * 0.11;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.14, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.58);
  });
}

export function setMuted(value: boolean): void {
  muted = Boolean(value);
}

export function playSound(kind: SoundKind): void {
  if (muted) return;
  const gap = GAP_MS[kind];
  if (!gap) return;

  const nowMs = Date.now();
  const scheduledMs = Math.max(nowMs, nextPlayTimeMs);
  if (scheduledMs - nowMs > 6000) return;
  nextPlayTimeMs = scheduledMs + gap;

  const delay = scheduledMs - nowMs;
  const trigger = () => {
    if (muted) return;
    const ctx = getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    try {
      if (kind === 'cannon') synthCannon(ctx, t);
      else if (kind === 'weapons') synthWeapons(ctx, t);
      else if (kind === 'stab') synthStab(ctx, t);
      else if (kind === 'feast') synthFeast(ctx, t);
      else if (kind === 'victor') synthVictor(ctx, t);
    } catch {
      // Ignore audio errors on restricted environments
    }
  };

  if (delay <= 0) trigger();
  else setTimeout(trigger, delay);
}

export function flushSoundQueue(queue: readonly SoundKind[]): void {
  for (const kind of queue) {
    playSound(kind);
  }
}
