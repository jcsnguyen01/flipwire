import Phaser from 'phaser';
import { COLORS, GEN, LANES, PLATFORM, PLAYER } from '../config';

type Lane = 'bottom' | 'top';

// Builds platforms just ahead of the screen and removes ones that have
// scrolled away behind it, forever. That's what makes the runner "endless".
//
// HOW IT STAYS BEATABLE
// Platforms alternate between the floor lane and the ceiling lane, and
// each new one always starts BEFORE the previous one ends (they overlap).
// So at every moment there is somewhere to flip to. The overlap is your
// timing window. After you land, there is always a calm stretch before the
// next window opens, and every distance is worked out from the current
// speed and gravity, so it stays fair as the game speeds up.
//
//   floor:   ==========          ==========
//   ceiling:        ===============       =====...
//                   |<->| overlap = when you can flip
export class PlatformSpawner {
  private lastEnd = 0; // x where the newest platform ends
  private lastLane: Lane = 'bottom';
  private nextOverlap = 0; // how far the next platform reaches back over the newest one

  // The y of the first floor's surface, so the scene knows where to drop the runner.
  readonly startSurfaceY = 440;

  constructor(
    private scene: Phaser.Scene,
    private group: Phaser.Physics.Arcade.StaticGroup,
  ) {
    // The first platform: a long, safe floor starting just off the left edge.
    const start = -100;
    this.addPlatform('bottom', start, GEN.startLength, this.startSurfaceY);
    this.lastEnd = start + GEN.startLength;
    this.nextOverlap = 0.3 * 320; // a comfy first window
  }

  // Keep adding platforms until we've covered up to `rightEdgeX` (plus a bit).
  fillUpTo(rightEdgeX: number, speed: number): void {
    while (this.lastEnd - this.nextOverlap < rightEdgeX + 200) {
      this.spawnNext(speed);
    }
  }

  // Delete platforms that are fully off the left side of the screen,
  // so the game doesn't slowly fill up memory.
  removeBehind(leftEdgeX: number): void {
    for (const child of [...this.group.getChildren()]) {
      const rect = child as Phaser.GameObjects.Rectangle;
      if (rect.x + rect.width / 2 < leftEdgeX - 50) rect.destroy();
    }
  }

  private spawnNext(speed: number): void {
    const lane: Lane = this.lastLane === 'bottom' ? 'top' : 'bottom';
    const overlapIn = this.nextOverlap;
    const start = this.lastEnd - overlapIn;

    // Choose the NEXT window now, so this platform can be long enough for it.
    const overlapOut = rand(GEN.overlapMinSec, GEN.overlapMaxSec) * speed;
    const run = rand(GEN.runMinSec, GEN.runMaxSec) * speed;

    // Length = window you arrived through + time in the air + calm stretch + next window.
    const length = overlapIn + flightDistance(speed) + run + overlapOut;

    const surfaceY =
      lane === 'bottom'
        ? rand(LANES.bottomSurfaceMin, LANES.bottomSurfaceMax)
        : rand(LANES.topSurfaceMin, LANES.topSurfaceMax);

    this.addPlatform(lane, start, length, surfaceY);
    this.lastEnd = start + length;
    this.lastLane = lane;
    this.nextOverlap = overlapOut;
  }

  // `surfaceY` is the side you run on: the top edge of a floor platform,
  // or the bottom edge of a ceiling platform.
  private addPlatform(lane: Lane, x: number, length: number, surfaceY: number): void {
    const t = PLATFORM.thickness;
    const centerY = lane === 'bottom' ? surfaceY + t / 2 : surfaceY - t / 2;
    const rect = this.scene.add
      .rectangle(x + length / 2, centerY, length, t, COLORS.platformFill)
      .setStrokeStyle(2, COLORS.platformEdge);
    this.group.add(rect); // adding to a static group makes it solid
  }
}

// How far the runner travels sideways while flipping across the biggest
// possible gap. Physics: time to fall a distance d is sqrt(2d / gravity).
function flightDistance(speed: number): number {
  const biggestGap = LANES.bottomSurfaceMax - LANES.topSurfaceMin - PLAYER.size;
  const seconds = Math.sqrt((2 * biggestGap) / PLAYER.gravity);
  return speed * seconds * GEN.flightSafety;
}

function rand(min: number, max: number): number {
  return Phaser.Math.FloatBetween(min, max);
}
