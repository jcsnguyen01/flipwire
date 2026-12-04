import { describe, expect, it } from 'vitest';
import { CRUMBLE, GAME_HEIGHT, GATES, LIFTS, MIDDLE, NOFLIP, OBSTACLES, PLAYER, SCORE, SPEED, SPIKES, TUNNEL } from '../config';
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

describe('tunnels', () => {
  const levels = Array.from({ length: 50 }, (_, i) => new LevelGenerator(i + 1).generateUpTo(DISTANCE));
  const surfaceOf = (p: PlatformData) => (p.lane === 'bottom' ? p.y : p.y + p.height);
  // Each level's stretches, in order (the slab with the flip window ends a stretch).
  const stretches = levels.map((level) => level.filter((p) => p.flipWindow));
  const tight = stretches.flat().filter((p) => p.tight);

  it('adds plenty of tunnel stretches', () => {
    expect(tight.length).toBeGreaterThan(300);
  });

  it('keeps tunnels away until their starting score', () => {
    expect(Math.min(...tight.map((p) => p.x)) / SCORE.pixelsPerPoint).toBeGreaterThan(TUNNEL.fromScore);
  });

  it('closes floor and ceiling in: every flip inside a tunnel is short', () => {
    for (const list of stretches) {
      for (let i = 0; i < list.length - 1; i++) {
        if (!list[i].tight || !list[i + 1].tight) continue;
        const travel = Math.abs(surfaceOf(list[i]) - surfaceOf(list[i + 1]));
        expect(travel).toBeGreaterThanOrEqual(TUNNEL.bottomSurfaceMin - TUNNEL.topSurfaceMax);
        expect(travel).toBeLessThanOrEqual(TUNNEL.bottomSurfaceMax - TUNNEL.topSurfaceMin);
      }
    }
  });

  it('makes the flips come quicker than usual', () => {
    // Distance between one flip window and the next, in seconds of running.
    const gaps = (wantTight: boolean) =>
      stretches.flatMap((list) =>
        list.slice(1).flatMap((p, i) =>
          !!p.tight === wantTight && !!list[i].tight === wantTight ? [(p.flipWindow!.from - list[i].flipWindow!.from) / speedAt(p.x - PLAYER.x)] : [],
        ),
      );
    const average = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(average(gaps(true))).toBeLessThan(average(gaps(false)) * 0.75);
  });

  it('keeps tunnels plain: no middle row, lifts, gates, crumbling platforms or no-flip zones', () => {
    for (const level of levels) {
      for (const p of level.filter((q) => q.tight)) {
        expect(p.row).not.toBe('middle');
        expect(p.motion).toBeUndefined();
        expect(p.crumbleSec).toBeUndefined();
        if (p.flipWindow) {
          expect(p.flipWindow.lockedFrom).toBeUndefined();
          const w = p.flipWindow;
          expect(level.some((g) => g.kind === 'gate' && g.x >= w.from && g.x <= w.to)).toBe(false);
        }
      }
    }
  });

  it('never puts a middle-row platform right after a tunnel (it would sit inside the narrow gap)', () => {
    let tunnelEnds = 0;
    for (const list of stretches) {
      for (let i = 0; i < list.length - 1; i++) {
        if (!list[i].tight || list[i + 1].tight) continue;
        tunnelEnds++;
        expect(list[i + 1].row).not.toBe('middle');
      }
    }
    expect(tunnelEnds).toBeGreaterThan(30); // (checked plenty of tunnel exits)
  });
});

describe('crumbling platforms', () => {
  const levels = Array.from({ length: 50 }, (_, i) => new LevelGenerator(i + 1).generateUpTo(DISTANCE));
  const crumbling = levels.flat().filter((p) => p.crumbleSec);

  it('adds plenty of them', () => {
    expect(crumbling.length).toBeGreaterThan(200);
  });

  it('keeps them away until their starting score', () => {
    expect(Math.min(...crumbling.map((p) => p.x)) / SCORE.pixelsPerPoint).toBeGreaterThan(CRUMBLE.fromScore);
  });

  it('gives each one a fair flip window, and never mixes them with lifts, walls or spikes at the end', () => {
    for (const p of crumbling) {
      const w = p.flipWindow!;
      expect(w).toBeDefined();
      expect(p.motion).toBeUndefined();
      expect(w.endsAt).toBe('none');
      expect(w.to - w.from).toBeGreaterThanOrEqual(SPIKES.minWindowSec * speedAt(w.from - PLAYER.x) - 1);
      expect(p.crumbleSec).toBeGreaterThanOrEqual(CRUMBLE.delayMinSecHard);
      expect(p.crumbleSec).toBeLessThanOrEqual(CRUMBLE.delayMaxSecEasy);
    }
  });

  it('is fair in the worst case: land as early as possible, flip off as late as allowed', () => {
    const failures: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const result = simulateRun(seed, 'crumbleWorst', DISTANCE);
      if (!result.survived) failures.push(`seed ${seed}: ${result.reason} at distance ${Math.round(result.distance)}`);
    }
    expect(failures).toEqual([]);
  });

  it('they really fall: a robot that waits on one falls', () => {
    for (let seed = 1; seed <= 50; seed++) expect(simulateRun(seed, 'ignoreCrumble', DISTANCE).reason).toBe('fell');
  });
});

describe('no-flip zones', () => {
  const levels = Array.from({ length: 50 }, (_, i) => new LevelGenerator(i + 1).generateUpTo(DISTANCE));
  const all = levels.flat();
  const zones = all.filter((p) => p.kind === 'noflip');

  it('adds plenty of them', () => {
    expect(zones.length).toBeGreaterThan(200);
  });

  it('keeps them away until their starting score', () => {
    expect(Math.min(...zones.map((z) => z.x)) / SCORE.pixelsPerPoint).toBeGreaterThan(NOFLIP.fromScore);
  });

  // Each level's stretches that end in a no-flip zone, with that level's pieces.
  const lockedSlabs = levels.flatMap((level) =>
    level.filter((p) => p.flipWindow?.lockedFrom !== undefined).map((slab) => ({ slab, level })),
  );

  it('puts each zone right after its flip window, ending where the danger starts', () => {
    expect(lockedSlabs.length).toBe(zones.length);
    for (const { slab, level } of lockedSlabs) {
      const w = slab.flipWindow!;
      const zone = level.find((z) => z.kind === 'noflip' && z.x === w.lockedFrom)!;
      expect(zone).toBeDefined();
      expect(w.to).toBeLessThan(zone.x); // the window closes before the zone...
      expect(zone.x - w.to).toBeLessThan(30); // ...just before it (a frame or two)
      // The window before a zone is long: time to see the zone and react.
      expect((w.to - w.from) / speedAt(w.from - PLAYER.x)).toBeGreaterThanOrEqual(NOFLIP.windowMinSec * 0.97);
      // And the zone itself is short.
      expect(zone.width / speedAt(zone.x - PLAYER.x)).toBeLessThan(0.5);
      // It lasts at least the minimum, and ends exactly where the danger
      // starts: the end of the platform, or the start of its wall or spikes.
      expect(zone.width / speedAt(zone.x)).toBeGreaterThanOrEqual(NOFLIP.lengthMinSec * 0.95);
      const zoneEnd = zone.x + zone.width;
      const dangerStarts = level.some(
        (p) => (p.kind === 'wall' || p.kind === 'spikes') && p.lane === slab.lane && Math.abs(p.x - zoneEnd) < 0.01,
      );
      expect(dangerStarts || Math.abs(slab.x + slab.width - zoneEnd) < 0.01).toBe(true);
    }
  });

  it('never mixes zones with lifts or gates in the same stretch', () => {
    for (const { slab, level } of lockedSlabs) {
      const w = slab.flipWindow!;
      expect(slab.motion).toBeUndefined(); // not a lift
      expect(level.some((p) => p.kind === 'gate' && p.x >= w.from && p.x <= w.lockedFrom!)).toBe(false); // no gate in its window
    }
  });

  it('zones really lock: a robot that waits until it is inside one dies', () => {
    let died = 0;
    for (let seed = 1; seed <= 50; seed++) if (!simulateRun(seed, 'ignoreNoFlip', DISTANCE).survived) died++;
    expect(died).toBe(50);
  });
});

describe('three-row sections (the middle row)', () => {
  // Every flip, as [row you leave, row you land on, how far you travel up/down].
  const surfaceOf = (p: PlatformData) => (p.lane === 'bottom' ? p.y : p.y + p.height);
  const hops: { from: string; to: string; travel: number; tight: boolean }[] = [];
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
      hops.push({ from: a.row, to: b.row, travel: Math.abs(surfaceOf(a) - surfaceOf(b)), tight: !!(a.tight || b.tight) });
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
    const normalHops = hops.filter((h) => h.from !== 'middle' && h.to !== 'middle' && !h.tight); // (tunnels are tighter on purpose)
    const average = (list: typeof hops) => list.reduce((sum, h) => sum + h.travel, 0) / list.length;
    expect(middleHops.length).toBeGreaterThan(300);
    expect(Math.max(...middleHops.map((h) => h.travel))).toBeLessThanOrEqual(Math.min(...normalHops.map((h) => h.travel)));
    expect(average(middleHops)).toBeLessThan(average(normalHops) * 0.6);
  });
});

describe('lifts and gates', () => {
  const levels = Array.from({ length: 50 }, (_, i) => new LevelGenerator(i + 1).generateUpTo(DISTANCE));
  const all = levels.flat();
  const lifts = all.filter((p) => p.motion && p.kind === 'platform');
  const gates = all.filter((p) => p.kind === 'gate');
  const surfaceOf = (p: PlatformData) => (p.lane === 'bottom' ? p.y : p.y + p.height);
  const fastest = (p: PlatformData) => ((p.motion!.amplitude * 2 * Math.PI) / p.motion!.wavelength) * speedAt(p.x);

  it('adds plenty of both', () => {
    expect(lifts.length).toBeGreaterThan(150);
    expect(gates.length).toBeGreaterThan(80);
  });

  it('keeps them away until their starting scores', () => {
    expect(Math.min(...lifts.map((p) => p.x)) / SCORE.pixelsPerPoint).toBeGreaterThan(LIFTS.fromScore);
    expect(Math.min(...gates.map((p) => p.x)) / SCORE.pixelsPerPoint).toBeGreaterThan(GATES.fromScore);
  });

  it('swings lifts down into a spike pit (that is the danger)', () => {
    for (const level of levels) {
      for (const p of level.filter((q) => q.motion && q.kind === 'platform')) {
        expect(p.row).not.toBe('middle');
        const deepest = p.lane === 'bottom' ? surfaceOf(p) + p.motion!.amplitude : surfaceOf(p) - p.motion!.amplitude;
        if (p.lane === 'bottom') expect(deepest).toBeGreaterThan(GAME_HEIGHT - SPIKES.hitHeight);
        else expect(deepest).toBeLessThan(SPIKES.hitHeight);
        const pit = level.find((q) => q.kind === 'spikes' && q.lane === p.lane && q.x <= p.x && q.x + q.width >= p.x + p.width - 1);
        expect(pit).toBeDefined();
      }
    }
  });

  it('swings lifts a long way (big enough to matter)', () => {
    for (const p of lifts) expect(p.motion!.amplitude).toBeGreaterThanOrEqual(LIFTS.amplitudeMin);
  });

  it('never moves anything faster than its speed limit', () => {
    for (const p of lifts) expect(fastest(p)).toBeLessThan(LIFTS.maxSpeed * 1.05);
    for (const p of gates) expect(fastest(p)).toBeLessThan(GATES.maxSpeed * 1.05);
  });

  it('sweeps gates right across, from one lane to the other', () => {
    for (const level of levels) {
      for (const g of level.filter((p) => p.kind === 'gate')) {
        // The two runner lanes at the gate: the slab it sits on, and the one across.
        const under = (lane: string) => level.find((p) => p.kind === 'platform' && p.lane === lane && p.x <= g.x && p.x + p.width >= g.x)!;
        const own = under(g.lane);
        const across = under(g.lane === 'bottom' ? 'top' : 'bottom');
        if (!across) continue; // the level's last stretch isn't handed out yet
        const centers = [own, across].map((p) => (p.lane === 'bottom' ? p.y - 16 : p.y + p.height + 16));
        const top = g.y + g.height / 2 - g.motion!.amplitude;
        const bottom = g.y + g.height / 2 + g.motion!.amplitude;
        expect(top).toBeLessThanOrEqual(Math.min(...centers) + 1);
        expect(bottom).toBeGreaterThanOrEqual(Math.max(...centers) - 1);
      }
    }
  });

  it('leaves a fair flip window next to every lift and gate', () => {
    for (const level of levels) {
      const slabs = level.filter((p) => p.flipWindow);
      slabs.forEach((p, i) => {
        const w = p.flipWindow!;
        const gated = level.some((g) => g.kind === 'gate' && g.x >= w.from - 100 && g.x <= w.to + 100);
        if (p.motion || slabs[i + 1]?.motion || gated) expect(w.to - w.from).toBeGreaterThan(0.12 * speedAt(p.x));
      });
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
