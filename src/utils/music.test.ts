import { describe, expect, it } from 'vitest';
import { SOUND, SPEED, THEMES } from '../config';
import { PROGRESSIONS, stepEvents, tempoAt, type Instrument } from './music';

// These check the music's "sheet music" (which notes play when), not the
// sound itself: tests run without speakers.

// Everything that plays in one bar (16 steps).
const bar = (world: number, speed: number, barIndex = 0) =>
  Array.from({ length: 16 }, (_, step) => stepEvents(step, barIndex, world, speed)).flat();
const count = (events: ReturnType<typeof bar>, instrument: Instrument) =>
  events.filter((e) => e.instrument === instrument).length;

describe('music', () => {
  it('speeds up with the runner, from tempoStart to tempoMax', () => {
    expect(tempoAt(SPEED.start)).toBe(SOUND.tempoStart);
    expect(tempoAt(SPEED.max)).toBe(SOUND.tempoMax);
    expect(tempoAt(SPEED.max + 500)).toBe(SOUND.tempoMax); // never faster than that
    expect(tempoAt(500)).toBeGreaterThan(tempoAt(400));
  });

  it('starts simple: just kick and bass', () => {
    const events = bar(0, SPEED.start);
    expect(count(events, 'kick')).toBe(2);
    expect(count(events, 'bass')).toBe(8);
    expect(count(events, 'hat')).toBe(0);
    expect(count(events, 'sparkle')).toBe(0);
  });

  it('builds up as you speed up: hats, then the sparkle melody', () => {
    const mid = bar(0, SOUND.hatsFromSpeed);
    expect(count(mid, 'kick')).toBe(4); // a kick on every beat
    expect(count(mid, 'hat')).toBe(4);
    expect(count(mid, 'sparkle')).toBe(0);

    const top = bar(0, SPEED.max);
    expect(count(top, 'hat')).toBeGreaterThan(4);
    expect(count(top, 'sparkle')).toBe(16);
  });

  it('gives every world its own four chords', () => {
    expect(PROGRESSIONS.length).toBe(THEMES.length);
    for (const p of PROGRESSIONS) expect(p.length).toBe(4);
    const firstBass = PROGRESSIONS.map((_, world) => bar(world, SPEED.max).map((e) => e.note).join());
    expect(new Set(firstBass).size).toBe(PROGRESSIONS.length); // no two worlds sound the same
  });

  it('follows the chords bar by bar, and loops after four bars', () => {
    const bass = (b: number) => stepEvents(0, b, 0, SPEED.start).find((e) => e.instrument === 'bass')!.note;
    expect(bass(1)).not.toBe(bass(0));
    expect(bass(4)).toBe(bass(0));
  });

  it('keeps every note in a comfortable range (audible on phone speakers, not shrill)', () => {
    for (let world = 0; world < PROGRESSIONS.length; world++) {
      for (let b = 0; b < 4; b++) {
        for (const e of bar(world, SPEED.max, b)) {
          if (e.note === undefined) continue;
          const hz = 440 * 2 ** ((e.note - 69) / 12);
          expect(hz).toBeGreaterThan(80);
          expect(hz).toBeLessThan(2500);
          expect(e.volume).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});
