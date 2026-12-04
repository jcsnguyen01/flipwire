import { GEN, LANES, OBSTACLES, PLATFORM, PLAYER, SPEED } from '../config';
import { difficultyAt, lerp, scoreAt, speedAt } from './difficulty';
import { Random } from './Random';

// THE LEVEL DESIGNER
//
// This file decides WHERE platforms go. It doesn't draw anything and doesn't
// use Phaser at all; it just produces a list of rectangles. Keeping it
// separate means:
//   - the game draws whatever it produces (see objects/Platforms.ts), and
//   - the tests can generate hundreds of levels without a browser.
//
// HOW IT STAYS BEATABLE
// The level is a chain of "stretches" that alternate between the floor lane
// and the ceiling lane. Each new stretch starts BEFORE the previous one ends
// (they overlap), so there's always somewhere to flip to. The overlap is
// your flip window. Every stretch is laid out in four parts:
//
//   [ arrive | in the air | calm | flip window ]  (+ optional wall after it)
//
//   arrive     = the previous flip window (you flip in from the other lane)
//   in the air = room for the longest possible flip, so you always land on it
//   calm       = breathing room; a step down may go here
//   window     = the next stretch is over/under you: flip now
//
// A WALL only ever goes right after the window: flip before it, or get
// blocked. Because a flip rises along a curve, you must flip a little BEFORE
// the wall to clear its corner; the window ends at that point.
//
// All distances come from the speed at that point in the level, so it stays
// fair as the game speeds up.

export type Lane = 'bottom' | 'top';

// One rectangle: x/y is its top-left corner, in world pixels.
export interface PlatformData {
  x: number;
  y: number;
  width: number;
  height: number;
  lane: Lane;
  kind: 'platform' | 'wall';
  // On the last platform of a stretch: the range of x positions (runner's
  // center) where flipping works. Used by the test robot, and handy for debugging.
  flipWindow?: { from: number; to: number; beforeWall: boolean };
}

export class LevelGenerator {
  // The y of the first floor's surface, so the game knows where to put the runner.
  readonly startSurfaceY = 440;

  private rng: Random;
  private lastEnd = 0; // x where the newest stretch ends
  private lastLane: Lane = 'bottom';
  private nextOverlap = 0; // how far the next stretch reaches back over the newest one
  private waiting: PlatformData[] = []; // made but not yet handed out

  constructor(readonly seed: number) {
    this.rng = new Random(seed);

    // The first stretch: a long, safe floor starting just off the left edge.
    const start = -100;
    const end = start + GEN.startLength;
    this.nextOverlap = 0.3 * SPEED.start; // a comfy first window
    this.waiting.push(
      this.slab('bottom', start, GEN.startLength, this.startSurfaceY, {
        from: end - this.nextOverlap,
        to: end - 14,
        beforeWall: false,
      }),
    );
    this.lastEnd = end;
  }

  // Make stretches until the level reaches `x`, and return the new pieces.
  generateUpTo(x: number): PlatformData[] {
    while (this.lastEnd - this.nextOverlap < x) this.spawnStretch();
    const made = this.waiting;
    this.waiting = [];
    return made;
  }

  private spawnStretch(): void {
    const rng = this.rng;
    const lane: Lane = this.lastLane === 'bottom' ? 'top' : 'bottom';
    const arrive = this.nextOverlap;
    const start = this.lastEnd - arrive;

    // Speed, difficulty and score at this point in the level. (The camera
    // is PLAYER.x behind the runner, so subtract that to get the distance.)
    const distance = start - PLAYER.x;
    const speed = speedAt(distance);
    const hard = difficultyAt(distance);
    const score = scoreAt(distance);

    // Decide on a wall first, because it changes where the window must end.
    const hasWall =
      score >= OBSTACLES.wallsFromScore && rng.next() < lerp(OBSTACLES.wallChanceEasy, OBSTACLES.wallChanceHard, hard);
    const wallHeight = hasWall ? rng.range(OBSTACLES.wallHeightMin, OBSTACLES.wallHeightMax) : 0;
    const clearance = hasWall ? wallClearance(speed, wallHeight) : 14;

    // Lay out the four parts. Harder = shorter windows and calm stretches.
    const air = flightDistance(speed);
    const calm = rng.range(GEN.runMinSec, lerp(GEN.runMaxSec, GEN.runMaxSecHard, hard)) * speed;
    const window = rng.range(GEN.overlapMinSec, lerp(GEN.overlapMaxSec, GEN.overlapMaxSecHard, hard)) * speed;
    const overlapOut = window + clearance; // the next stretch must reach back this far
    const end = start + arrive + air + calm + overlapOut;
    const flipWindow = { from: end - overlapOut, to: end - clearance, beforeWall: hasWall };

    let surface =
      lane === 'bottom'
        ? rng.range(LANES.bottomSurfaceMin, LANES.bottomSurfaceMax)
        : rng.range(LANES.topSurfaceMin, LANES.topSurfaceMax);

    // Maybe a step down in the calm part. It must finish before the window
    // opens, so you've landed again and can flip in time.
    const calmFrom = start + arrive + air + 20;
    const calmTo = flipWindow.from - 0.3 * speed; // ~0.3s to drop and land
    const stepChance = lerp(OBSTACLES.stepDownChanceEasy, OBSTACLES.stepDownChanceHard, hard);
    const drop = rng.range(OBSTACLES.stepDownMin, OBSTACLES.stepDownMax);
    // "Down" means away from where you're standing: further down on the
    // floor, further up on the ceiling. Only if it stays within the lane.
    const lowered = lane === 'bottom' ? surface + drop : surface - drop;
    const fitsInLane = lane === 'bottom' ? lowered <= LANES.bottomSurfaceMax : lowered >= LANES.topSurfaceMin;
    const wantStep = rng.next() < stepChance;
    const stepX = rng.range(calmFrom, calmTo);

    if (wantStep && fitsInLane && calmTo - calmFrom > 40) {
      this.waiting.push(this.slab(lane, start, stepX - start, surface));
      surface = lowered;
      this.waiting.push(this.slab(lane, stepX, end - stepX, surface, flipWindow));
    } else {
      this.waiting.push(this.slab(lane, start, end - start, surface, flipWindow));
    }

    if (hasWall) {
      const width = rng.range(OBSTACLES.wallWidthMinSec, OBSTACLES.wallWidthMaxSec) * speed;
      this.waiting.push(this.wall(lane, end, width, surface, wallHeight));
    }

    this.lastEnd = end;
    this.lastLane = lane;
    this.nextOverlap = overlapOut;
  }

  // A normal platform slab. `surfaceY` is the side you run on: the top edge
  // of a floor platform, or the bottom edge of a ceiling platform.
  private slab(lane: Lane, x: number, width: number, surfaceY: number, flipWindow?: PlatformData['flipWindow']): PlatformData {
    const height = PLATFORM.thickness;
    const y = lane === 'bottom' ? surfaceY : surfaceY - height;
    return { x, y, width, height, lane, kind: 'platform', flipWindow };
  }

  // A wall: a taller block sticking out `rise` pixels past the running
  // surface, joined to the slab so you can't slip under or over it.
  private wall(lane: Lane, x: number, width: number, surfaceY: number, rise: number): PlatformData {
    const height = PLATFORM.thickness + rise;
    const y = lane === 'bottom' ? surfaceY - rise : surfaceY - PLATFORM.thickness;
    return { x, y, width, height, lane, kind: 'wall' };
  }
}

// How far the runner travels sideways while flipping across the biggest
// possible gap. Physics: time to fall a distance d is sqrt(2d / gravity).
function flightDistance(speed: number): number {
  const biggestGap = LANES.bottomSurfaceMax - LANES.topSurfaceMin - PLAYER.size;
  const seconds = Math.sqrt((2 * biggestGap) / PLAYER.gravity);
  return speed * seconds * GEN.flightSafety;
}

// How far before a wall you must flip to clear its corner. After a flip
// you rise slowly at first (it's a curve), so you need time to get `rise`
// pixels clear before your front edge reaches the wall. Includes a 10%
// speed margin plus a few pixels, to be safe.
function wallClearance(speed: number, rise: number): number {
  const secondsToClear = Math.sqrt((2 * (rise + 4)) / PLAYER.gravity);
  return PLAYER.size / 2 + 4 + speed * 1.1 * secondsToClear;
}
