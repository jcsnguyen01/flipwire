import { SOUND, SPEED } from '../config';
import { audioOut, noiseSamples } from './sfx';

// BACKGROUND MUSIC, MADE WITH CODE
//
// Like the sound effects (sfx.ts), the music is played by the browser's
// built-in synthesizer: no audio files. It's a simple loop with up to four
// "instruments":
//   - KICK: a deep thump on the beat
//   - BASS: a buzzy low note following the chords
//   - HATS: short ticks of hiss between the beats (join in at some speed)
//   - SPARKLE: a fast, high run through the chord's notes (near top speed)
//
// The TEMPO (beats per minute) follows the runner's speed, and the extra
// instruments join in as you speed up, so the music builds with the run.
// Each world (see THEMES in config.ts) has its own four chords.
//
// HOW IT KEEPS TIME
// One bar of music = 16 small "steps" (sixteenth notes). A timer wakes up
// every 25 ms and books the notes due in the next ~0.12 s with the audio
// engine, at exact times. The audio engine then plays them perfectly on
// time, even if the game stutters for a moment.

// A chord: the bass note, plus three notes for the sparkle melody.
// Notes are MIDI numbers: 60 = middle C, +1 = one piano key higher, +12 = an octave.
interface Chord {
  root: number;
  tones: [number, number, number];
}

// Four chords per world, one per bar, repeating.
export const PROGRESSIONS: Chord[][] = [
  // NIGHT: A minor, moody (Am, F, C, G)
  [
    { root: 45, tones: [57, 60, 64] },
    { root: 41, tones: [53, 57, 60] },
    { root: 48, tones: [55, 60, 64] },
    { root: 43, tones: [55, 59, 62] },
  ],
  // NEON: E minor, punchy (Em, C, G, D)
  [
    { root: 40, tones: [55, 59, 64] },
    { root: 48, tones: [55, 60, 64] },
    { root: 43, tones: [55, 59, 62] },
    { root: 50, tones: [54, 57, 62] },
  ],
  // SUNSET: D minor, warm (Dm, Bb, F, C)
  [
    { root: 50, tones: [53, 57, 62] },
    { root: 46, tones: [53, 58, 62] },
    { root: 41, tones: [53, 57, 60] },
    { root: 48, tones: [52, 55, 60] },
  ],
  // DEEP SEA: C minor, dark (Cm, Ab, Eb, Bb)
  [
    { root: 48, tones: [55, 60, 63] },
    { root: 44, tones: [56, 60, 63] },
    { root: 51, tones: [55, 58, 63] },
    { root: 46, tones: [53, 58, 62] },
  ],
];

export type Instrument = 'kick' | 'bass' | 'hat' | 'sparkle';
export interface NoteEvent {
  instrument: Instrument;
  note?: number; // MIDI note (bass and sparkle)
  volume: number;
}

// Beats per minute at this running speed.
export function tempoAt(speed: number): number {
  const t = Math.min(1, Math.max(0, (speed - SPEED.start) / (SPEED.max - SPEED.start)));
  return SOUND.tempoStart + (SOUND.tempoMax - SOUND.tempoStart) * t;
}

// THE SONG: what plays on `step` (0 to 15) of a bar, in a given world,
// at a given speed. (Kept separate from the sound-making, so tests can
// check it without speakers.)
export function stepEvents(step: number, bar: number, world: number, speed: number): NoteEvent[] {
  const progression = PROGRESSIONS[world % PROGRESSIONS.length];
  const chord = progression[bar % progression.length];
  const hats = speed >= SOUND.hatsFromSpeed;
  const sparkle = speed >= SOUND.sparkleFromSpeed;
  const out: NoteEvent[] = [];

  // Kick: twice a bar at first, then on every beat once the hats join.
  if (step % (hats ? 4 : 8) === 0) out.push({ instrument: 'kick', volume: 0.9 });

  // Bass: every other step, jumping up an octave now and then for bounce.
  if (step % 2 === 0) {
    const up = step === 6 || step === 14 ? 12 : 0;
    out.push({ instrument: 'bass', note: chord.root + up, volume: 0.32 });
  }

  // Hats: between the beats, plus quiet ones on every step at top speed.
  if (hats && step % 4 === 2) out.push({ instrument: 'hat', volume: 0.16 });
  else if (sparkle && step % 2 === 1) out.push({ instrument: 'hat', volume: 0.06 });

  // Sparkle: up and down the chord, one octave up, climbing in the second half.
  if (sparkle) {
    const order = [0, 1, 2, 1];
    const note = chord.tones[order[step % 4]] + 12 + (step >= 8 ? 12 : 0);
    out.push({ instrument: 'sparkle', note, volume: 0.09 });
  }
  return out;
}

const LOOKAHEAD_SEC = 0.12; // how far ahead notes are booked
const TICK_MS = 25; // how often the timer wakes up

class MusicPlayer {
  private timer: ReturnType<typeof setInterval> | null = null;
  private bus: GainNode | null = null; // the music's own volume knob, into the master volume
  private nextTime = 0; // when (audio clock, seconds) the next step plays; 0 = not synced yet
  private step = 0;
  private bar = 0;
  private speed = SPEED.start;
  private world = 0;
  private nextWorld = 0; // a new world's chords start at the next bar

  // A new run: start from the top, in the first world.
  start(): void {
    this.step = 0;
    this.bar = 0;
    this.world = this.nextWorld = 0;
    this.speed = SPEED.start;
    this.resume();
  }

  // Crash or game over: quickly fade out and stop.
  stop(): void {
    this.pause();
  }

  pause(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.fadeOut();
  }

  resume(): void {
    if (this.timer) return;
    this.nextTime = 0;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  setWorld(index: number): void {
    this.nextWorld = index;
  }

  private tick(): void {
    const out = audioOut();
    if (!out) {
      // Muted (or no audio): book nothing, and fade out anything still ringing.
      this.fadeOut();
      this.nextTime = 0;
      return;
    }
    const { ctx, master } = out;
    if (!this.bus) {
      this.bus = ctx.createGain();
      this.bus.gain.value = SOUND.musicVolume;
      this.bus.connect(master);
    }
    // Just started, or fell behind (e.g. the tab was in the background)? Re-sync.
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.05;

    while (this.nextTime < ctx.currentTime + LOOKAHEAD_SEC) {
      if (this.step === 0) this.world = this.nextWorld;
      for (const e of stepEvents(this.step, this.bar, this.world, this.speed)) this.play(ctx, this.bus, e, this.nextTime);
      this.nextTime += 60 / tempoAt(this.speed) / 4; // one sixteenth note
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar++;
    }
  }

  private fadeOut(): void {
    const bus = this.bus;
    if (!bus) return;
    this.bus = null;
    bus.gain.setTargetAtTime(0, bus.context.currentTime, 0.03); // fade over ~0.1 s, so no click
    setTimeout(() => bus.disconnect(), 400);
  }

  // Make one note's sound, starting exactly at time `t`.
  private play(ctx: AudioContext, bus: GainNode, e: NoteEvent, t: number): void {
    const env = ctx.createGain(); // the note's own volume shape: quick rise, then fade
    env.connect(bus);
    const fade = (length: number) => {
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(e.volume, t + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, t + length);
      return t + length + 0.02; // when it's silent and can be cleaned up
    };

    if (e.instrument === 'hat') {
      const src = ctx.createBufferSource();
      src.buffer = noiseSamples(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass'; // only the hiss's top end: a crisp "tss"
      filter.frequency.value = 7000;
      src.connect(filter).connect(env);
      src.start(t, Math.random() * 0.5); // start somewhere random in the hiss
      src.stop(fade(0.04));
      return;
    }

    const osc = ctx.createOscillator();
    if (e.instrument === 'kick') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, t); // starts higher for a bit of "punch" phones can play...
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.12); // ...then falls into the "boom"
      osc.connect(env);
      osc.start(t);
      osc.stop(fade(0.14));
      return;
    }

    osc.frequency.value = 440 * 2 ** ((e.note! - 69) / 12); // MIDI note to pitch in Hz
    if (e.instrument === 'bass') {
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; // soften the buzz (but keep enough of it for phone speakers)
      filter.frequency.value = 1600;
      osc.connect(filter).connect(env);
      osc.start(t);
      osc.stop(fade(0.16));
    } else {
      osc.type = 'triangle'; // sparkle
      osc.connect(env);
      osc.start(t);
      osc.stop(fade(0.09));
    }
  }
}

export const music = new MusicPlayer();
