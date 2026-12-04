import { GEN, LANES, PLATFORM, PLAYER, SPEED } from '../config';
import { difficultyAt, lerp, speedAt } from './difficulty';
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
// Platforms alternate between the floor lane and the ceiling lane, and
// each new one always starts BEFORE the previous one ends (they overlap).
// So at every moment there is somewhere to flip to. The overlap is your
// timing window. After you land, there is always a calm stretch before the
// next window opens. Every distance is worked out from the speed at that
// point in the level, so it stays fair as the game speeds up.
//
//   floor:   ==========          ==========
//   ceiling:        ===============       =====...
//                   |<->| overlap = when you can flip

export type Lane = 'bottom' | 'top';

// One platform: x/y is its top-left corner, in world pixels.
export interface PlatformData {
  x: number;
  y: number;
  width: number;
  height: number;
  lane: Lane;
}

export class LevelGenerator {
  // The y of the first floor's surface, so the game knows where to put the runner.
  readonly startSurfaceY = 440;

  private rng: Random;
  private lastEnd = 0; // x where the newest platform ends
  private lastLane: Lane = 'bottom';
  private nextOverlap = 0; // how far the next platform reaches back over the newest one
  private waiting: PlatformData[] = []; // made but not yet handed out

  constructor(readonly seed: number) {
    this.rng = new Random(seed);

    // The first platform: a long, safe floor starting just off the left edge.
    const start = -100;
    this.waiting.push(this.makePlatform('bottom', start, GEN.startLength, this.startSurfaceY));
    this.lastEnd = start + GEN.startLength;
    this.nextOverlap = 0.3 * SPEED.start; // a comfy first window
  }

  // Make platforms until the level reaches `x`, and return the new ones.
  generateUpTo(x: number): PlatformData[] {
    while (this.lastEnd - this.nextOverlap < x) this.spawnNext();
    const made = this.waiting;
    this.waiting = [];
    return made;
  }

  private spawnNext(): void {
    const lane: Lane = this.lastLane === 'bottom' ? 'top' : 'bottom';
    const overlapIn = this.nextOverlap;
    const start = this.lastEnd - overlapIn;

    // Speed and difficulty at this point in the level. (The camera is
    // PLAYER.x behind the runner, so subtract that to get the distance.)
    const distance = start - PLAYER.x;
    const speed = speedAt(distance);
    const hard = difficultyAt(distance);

    // Choose the NEXT window now, so this platform can be long enough for it.
    // Harder = shorter maximum windows and calm stretches.
    const overlapOut = this.rng.range(GEN.overlapMinSec, lerp(GEN.overlapMaxSec, GEN.overlapMaxSecHard, hard)) * speed;
    const run = this.rng.range(GEN.runMinSec, lerp(GEN.runMaxSec, GEN.runMaxSecHard, hard)) * speed;

    // Length = window you arrived through + time in the air + calm stretch + next window.
    const length = overlapIn + flightDistance(speed) + run + overlapOut;

    const surfaceY =
      lane === 'bottom'
        ? this.rng.range(LANES.bottomSurfaceMin, LANES.bottomSurfaceMax)
        : this.rng.range(LANES.topSurfaceMin, LANES.topSurfaceMax);

    this.waiting.push(this.makePlatform(lane, start, length, surfaceY));
    this.lastEnd = start + length;
    this.lastLane = lane;
    this.nextOverlap = overlapOut;
  }

  // `surfaceY` is the side you run on: the top edge of a floor platform,
  // or the bottom edge of a ceiling platform.
  private makePlatform(lane: Lane, x: number, width: number, surfaceY: number): PlatformData {
    const height = PLATFORM.thickness;
    const y = lane === 'bottom' ? surfaceY : surfaceY - height;
    return { x, y, width, height, lane };
  }
}

// How far the runner travels sideways while flipping across the biggest
// possible gap. Physics: time to fall a distance d is sqrt(2d / gravity).
function flightDistance(speed: number): number {
  const biggestGap = LANES.bottomSurfaceMax - LANES.topSurfaceMin - PLAYER.size;
  const seconds = Math.sqrt((2 * biggestGap) / PLAYER.gravity);
  return speed * seconds * GEN.flightSafety;
}
