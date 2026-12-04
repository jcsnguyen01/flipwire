import { SOUND } from '../config';
import { loadMuted, saveMuted } from './storage';

// SOUND EFFECTS, MADE WITH CODE
//
// Instead of audio files, we use the browser's built-in synthesizer, the
// Web Audio API. Every sound is built from two ingredients:
//
//  - an OSCILLATOR: a pure tone. Its "type" sets the character:
//      'sine' = smooth and soft, 'triangle' = soft but brighter,
//      'square' = hollow and retro, 'sawtooth' = buzzy and harsh.
//    Its frequency (in Hz) is the pitch, and we can slide it up or down.
//  - NOISE: random hiss, like static. Good for crashes and impacts.
//
// Each sound also gets an "envelope": its volume jumps up quickly and
// then fades out, which is what makes it sound like a blip instead of a beep.
//
// Phones only allow sound to start after the player touches the screen,
// so the audio engine is switched on lazily the first time a sound plays
// (which always happens because of a tap).

let ctx: AudioContext | null = null;
let master: GainNode | null = null; // overall volume knob every sound goes through
let noiseBuffer: AudioBuffer | null = null;
let muted = loadMuted();

// Get the audio engine, creating or waking it if needed. Returns null when
// muted or when the browser can't do audio, so sounds just quietly skip.
function audio(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = SOUND.volume;
    master.connect(ctx.destination); // "destination" = the speakers
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// For the music player (music.ts): the audio engine and the master volume
// knob, or null when muted. Shared, so the mute button silences both.
export function audioOut(): { ctx: AudioContext; master: GainNode } | null {
  const c = audio();
  return c && master ? { ctx: c, master } : null;
}

// One second of random hiss, made once and reused (crashes, hi-hats).
export function noiseSamples(c: AudioContext): AudioBuffer {
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

interface ToneOptions {
  type: OscillatorType;
  from: number; // starting pitch in Hz
  to: number; // ending pitch in Hz (same as `from` for a steady note)
  duration: number; // seconds
  volume: number; // 0 to 1, before the master volume
  delay?: number; // seconds to wait before playing (for little melodies)
}

function tone({ type, from, to, duration, volume, delay = 0 }: ToneOptions): void {
  const c = audio();
  if (!c || !master) return;
  const t = c.currentTime + delay;

  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + duration); // the pitch slide

  const env = c.createGain(); // the envelope: quick rise, then fade
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(volume, t + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, t + duration);

  osc.connect(env).connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.02); // clean up once it's silent
}

// A burst of hiss passed through a filter whose cutoff slides down:
// it starts bright ("kssh") and ends dull ("...hm"), like an impact.
function noise(duration: number, volume: number, brightFrom: number, brightTo: number): void {
  const c = audio();
  if (!c || !master) return;
  const t = c.currentTime;

  const src = c.createBufferSource();
  src.buffer = noiseSamples(c);

  const filter = c.createBiquadFilter();
  filter.type = 'lowpass'; // lets only the low sounds through, cutting the hiss above
  filter.frequency.setValueAtTime(brightFrom, t);
  filter.frequency.exponentialRampToValueAtTime(brightTo, t + duration);

  const env = c.createGain();
  env.gain.setValueAtTime(volume, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + duration);

  src.connect(filter).connect(env).connect(master);
  src.start(t);
  src.stop(t + duration + 0.02);
}

// The game's sound effects. Tweak the numbers to change how they sound.
export const sfx = {
  // A quick "whoop": slides up when flipping to the ceiling, down to the floor.
  flip(goingUp: boolean): void {
    tone({ type: 'triangle', from: goingUp ? 330 : 660, to: goingUp ? 780 : 300, duration: 0.1, volume: 0.22 });
  },

  // A soft, low "thup" on landing. Quiet, because it happens constantly.
  land(): void {
    tone({ type: 'sine', from: 190, to: 70, duration: 0.07, volume: 0.28 });
  },

  // A crunchy hit plus a falling buzz.
  crash(): void {
    noise(0.45, 0.45, 3000, 120);
    tone({ type: 'sawtooth', from: 240, to: 45, duration: 0.4, volume: 0.14 });
  },

  // Two rising notes: "let's go!" (used for start and retry).
  start(): void {
    tone({ type: 'square', from: 523, to: 523, duration: 0.09, volume: 0.08 }); // C
    tone({ type: 'square', from: 784, to: 784, duration: 0.14, volume: 0.08, delay: 0.08 }); // G
  },

  // A tiny "tk": you landed on a crumbling platform and it cracked.
  crack(): void {
    noise(0.05, 0.22, 5000, 1500);
  },

  // A crumbly rumble as a crumbling platform falls away.
  crumble(): void {
    noise(0.35, 0.28, 1400, 150);
  },

  // A dull, low "bonk": you tapped inside a no-flip zone.
  locked(): void {
    tone({ type: 'square', from: 150, to: 110, duration: 0.09, volume: 0.07 });
  },

  // A light double "ding" every 100 points.
  milestone(): void {
    tone({ type: 'triangle', from: 1047, to: 1047, duration: 0.08, volume: 0.13 });
    tone({ type: 'triangle', from: 1568, to: 1568, duration: 0.14, volume: 0.13, delay: 0.07 });
  },

  // A happy four-note climb when you beat your best score.
  newBest(): void {
    [523, 659, 784, 1047].forEach((freq, i) =>
      tone({ type: 'square', from: freq, to: freq, duration: 0.12, volume: 0.08, delay: i * 0.08 }),
    );
  },

  isMuted(): boolean {
    return muted;
  },

  // Flip mute on/off and remember the choice. Returns the new state.
  toggleMute(): boolean {
    muted = !muted;
    saveMuted(muted);
    if (!muted) this.start(); // a little confirmation sound when turning sound on
    return muted;
  },
};
