import { describe, expect, it } from 'vitest';
import { SPEED } from '../config';
import { difficultyAt, speedAt } from './difficulty';
import { LevelGenerator } from './LevelGenerator';
import { simulateRun, type FlipTiming } from './simulate';

// AUTOMATED TESTS
// Run them with:  npm test
// Each `it(...)` is one check. If any fails, Vitest prints which one and why.

const SEEDS = 300; // how many different random levels to try
const DISTANCE = 90_000; // play each one this far (past full difficulty and top speed)

describe('level generator', () => {
  it('builds exactly the same level from the same seed', () => {
    const a = new LevelGenerator(42).generateUpTo(50_000);
    const b = new LevelGenerator(42).generateUpTo(50_000);
    expect(a).toEqual(b);
  });

  it('builds different levels from different seeds', () => {
    const a = new LevelGenerator(1).generateUpTo(20_000);
    const b = new LevelGenerator(2).generateUpTo(20_000);
    expect(a).not.toEqual(b);
  });

  // The big one: every level must be beatable whether you flip at the very
  // start of a window, in the middle, or at the last possible moment.
  it.each<FlipTiming>(['early', 'middle', 'late'])('every level is beatable when flipping %s', (timing) => {
    const failures: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const result = simulateRun(seed, timing, DISTANCE);
      if (!result.survived) failures.push(`seed ${seed}: ${result.reason} at distance ${Math.round(result.distance)}`);
    }
    expect(failures).toEqual([]);
  });
});

describe('speed and difficulty', () => {
  it('starts at the start speed and never passes the top speed', () => {
    expect(speedAt(0)).toBe(SPEED.start);
    expect(speedAt(10_000_000)).toBe(SPEED.max);
  });

  it('only ever gets faster', () => {
    for (let x = 0; x < 120_000; x += 500) expect(speedAt(x + 500)).toBeGreaterThanOrEqual(speedAt(x));
  });

  it('reaches cruise speed around score 640, like the original time-based ramp', () => {
    const score640 = 640 * 40;
    expect(speedAt(score640)).toBeGreaterThan(595);
    expect(speedAt(score640)).toBeLessThan(605);
  });

  it('difficulty goes from 0 to 1', () => {
    expect(difficultyAt(0)).toBe(0);
    expect(difficultyAt(1_000_000)).toBe(1);
  });
});
