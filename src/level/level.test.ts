import { describe, expect, it } from 'vitest';
import { MIDDLE, MOVING, OBSTACLES, SCORE, SPEED, SPIKES } from '../config';
import { difficultyAt, speedAt } from './difficulty';
import { LevelGenerator, type PlatformData } from './LevelGenerator';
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
  // And a flip inside the window should be CLEAN: never scraping a wall.
  it.each<FlipTiming>(['early', 'middle', 'late'])('every level is beatable when flipping %s', (timing) => {
    const failures: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const result = simulateRun(seed, timing, DISTANCE);
      if (!result.survived) failures.push(`seed ${seed}: ${result.reason} at distance ${Math.round(result.distance)}`);
      else if (result.bumps > 0) failures.push(`seed ${seed}: bumped into a wall ${result.bumps} times`);
    }
    expect(failures).toEqual([]);
  });
});

describe('walls and steps', () => {
  const pieces: PlatformData[] = [];
  for (let seed = 1; seed <= 50; seed++) pieces.push(...new LevelGenerator(seed).generateUpTo(DISTANCE));
  const walls = pieces.filter((p) => p.kind === 'wall');

  it('adds walls', () => {
    expect(walls.length).toBeGreaterThan(100);
  });

  it('adds step downs (a stretch made of two slabs at different heights)', () => {
    const steps = pieces.filter(
      (p, i) =>
        i > 0 &&
        p.kind === 'platform' &&
        pieces[i - 1].kind === 'platform' &&
        pieces[i - 1].lane === p.lane &&
        pieces[i - 1].y !== p.y, // a different height = a step
    );
    expect(steps.length).toBeGreaterThan(100);
  });

  it('keeps walls away until the player has learned the basics', () => {
    const earliestWall = Math.min(...walls.map((w) => w.x));
    expect(earliestWall / SCORE.pixelsPerPoint).toBeGreaterThan(OBSTACLES.wallsFromScore);
  });

  it('walls really block you: a robot that ignores them gets pushed off', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const result = simulateRun(seed, 'ignoreWalls', DISTANCE);
      expect(result.reason).toBe('pushed');
      // ...and it happens at a wall, which only exist after the starting score
      expect(result.distance / SCORE.pixelsPerPoint).toBeGreaterThan(OBSTACLES.wallsFromScore - 10);
    }
  });
});

describe('spikes', () => {
  const pieces: PlatformData[] = [];
  for (let seed = 1; seed <= 50; seed++) pieces.push(...new LevelGenerator(seed).generateUpTo(DISTANCE));
  const spikes = pieces.filter((p) => p.kind === 'spikes');
  const windows = pieces.flatMap((p) => (p.flipWindow ? [p.flipWindow] : []));

  it('adds both edge spikes and landing spikes', () => {
    expect(windows.filter((w) => w.endsAt === 'spikes').length).toBeGreaterThan(50); // edge spikes
    expect(windows.filter((w) => w.from > w.naiveFrom).length).toBeGreaterThan(50); // windows pushed back by landing spikes
    expect(spikes.length).toBeGreaterThan(100);
  });

  it('keeps spikes away until after walls have been introduced', () => {
    const earliest = Math.min(...spikes.map((s) => s.x));
    expect(earliest / SCORE.pixelsPerPoint).toBeGreaterThan(SPIKES.fromScore);
  });

  it('never squeezes a flip window below the minimum', () => {
    const tooSmall = windows.filter((w) => w.to - w.from < SPIKES.minWindowSec * SPEED.start - 0.001);
    expect(tooSmall).toEqual([]);
  });

  it('spikes really kill: a robot that ignores them gets spiked', () => {
    for (let seed = 1; seed <= 50; seed++) {
      expect(simulateRun(seed, 'ignoreSpikes', DISTANCE).reason).toBe('spiked');
    }
  });
});

describe('three-row sections (the middle row)', () => {
  // Every flip, as [row you leave, row you land on, how far you travel up/down].
  const surfaceOf = (p: PlatformData) => (p.lane === 'bottom' ? p.y : p.y + p.height);
  const hops: { from: string; to: string; travel: number }[] = [];
  const middles: PlatformData[] = [];
  for (let seed = 1; seed <= 50; seed++) {
    const slabs = new LevelGenerator(seed).generateUpTo(DISTANCE).filter((p) => p.kind === 'platform');
    middles.push(...slabs.filter((p) => p.row === 'middle'));
    for (let i = 0; i < slabs.length - 1; i++) {
      // The slab with the flip window is the last one of a stretch; the
      // next slab is the first one of the stretch you flip to.
      if (!slabs[i].flipWindow) continue;
      const a = slabs[i];
      const b = slabs[i + 1];
      hops.push({ from: a.row, to: b.row, travel: Math.abs(surfaceOf(a) - surfaceOf(b)) });
    }
  }

  it('adds middle-row platforms', () => {
    expect(middles.length).toBeGreaterThan(300);
  });

  it('keeps the middle row away until its starting score', () => {
    const earliest = Math.min(...middles.map((p) => p.x));
    expect(earliest / SCORE.pixelsPerPoint).toBeGreaterThan(MIDDLE.fromScore);
  });

  it('never flips from one middle platform to another (they cannot stack)', () => {
    expect(hops.filter((h) => h.from === 'middle' && h.to === 'middle')).toEqual([]);
  });

  it('middle-row jumps are smaller than normal floor-to-ceiling jumps', () => {
    const middleHops = hops.filter((h) => h.from === 'middle' || h.to === 'middle');
    const normalHops = hops.filter((h) => h.from !== 'middle' && h.to !== 'middle');
    const average = (list: typeof hops) => list.reduce((sum, h) => sum + h.travel, 0) / list.length;
    expect(middleHops.length).toBeGreaterThan(300);
    expect(Math.max(...middleHops.map((h) => h.travel))).toBeLessThanOrEqual(Math.min(...normalHops.map((h) => h.travel)));
    expect(average(middleHops)).toBeLessThan(average(normalHops) * 0.6);
  });
});

describe('moving platforms', () => {
  // Group each level's pieces into stretches: a stretch ends with the slab
  // that has the flip window, followed by its wall/spikes.
  const levels = Array.from({ length: 50 }, (_, i) => new LevelGenerator(i + 1).generateUpTo(DISTANCE));
  const all = levels.flat();
  const movers = all.filter((p) => p.motion);
  const surfaceOf = (p: PlatformData) => (p.lane === 'bottom' ? p.y : p.y + p.height);

  it('adds moving platforms', () => {
    expect(movers.length).toBeGreaterThan(150);
  });

  it('keeps them away until their starting score', () => {
    const earliest = Math.min(...movers.map((p) => p.x));
    expect(earliest / SCORE.pixelsPerPoint).toBeGreaterThan(MOVING.fromScore);
  });

  it('only moves floor and ceiling platforms, and keeps them on screen', () => {
    for (const p of movers) {
      expect(p.row).not.toBe('middle');
      expect(p.kind).toBe('platform');
      const s = surfaceOf(p);
      const [min, max] = p.row === 'floor' ? [MOVING.floorMin, MOVING.floorMax] : [MOVING.ceilingMin, MOVING.ceilingMax];
      expect(s - p.motion!.amplitude).toBeGreaterThanOrEqual(min - 0.001);
      expect(s + p.motion!.amplitude).toBeLessThanOrEqual(max + 0.001);
    }
  });

  it('never moves faster than the speed limit', () => {
    for (const p of movers) {
      const m = p.motion!;
      // Fastest vertical speed = amplitude x (how fast the wave goes round) x scroll speed.
      const fastest = ((m.amplitude * 2 * Math.PI) / m.wavelength) * speedAt(p.x);
      expect(fastest).toBeLessThan(MOVING.maxSpeed * 1.05); // the scroll speeds up a little within a stretch
    }
  });

  it('never carries walls or spikes, and never sits next to the middle row', () => {
    for (const level of levels) {
      level.forEach((p, i) => {
        if (!p.motion) return;
        const after = level[i + 1];
        if (after && after.x >= p.x + p.width - 1) expect(after.kind).toBe('platform'); // nothing stuck on its end
        expect(level.some((q) => q.kind === 'spikes' && q.x >= p.x && q.x < p.x + p.width && q.lane === p.lane)).toBe(false);
      });
      const slabs = level.filter((p) => p.flipWindow);
      for (let i = 0; i < slabs.length - 1; i++) {
        if (slabs[i].motion) expect(slabs[i + 1].row).not.toBe('middle');
        if (slabs[i + 1].motion) expect(slabs[i].row).not.toBe('middle');
      }
    }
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
