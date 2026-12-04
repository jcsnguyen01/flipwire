import { GEN, LANES, OBSTACLES, PLATFORM, PLAYER, SPEED, SPIKES } from '../config';
import { difficultyAt, lerp, scoreAt, speedAt } from './difficulty';
import { Random } from './Random';

// THE LEVEL DESIGNER
//
// This file decides WHERE things go. It doesn't draw anything and doesn't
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
//   [ arrive | in the air | calm | flip window ]  (+ wall or spikes after it)
//
//   arrive     = the previous flip window (you flip in from the other lane)
//   in the air = room for the longest possible flip, so you always land on it
//   calm       = breathing room; a step down may go here
//   window     = the next stretch is over/under you: flip now
//
// END HAZARDS go right after the window: a WALL (blocks you) or EDGE SPIKES
// (kill you). A flip rises along a curve, so you must flip a little BEFORE
// them to clear their corner; the window ends at that point.
//
// LANDING SPIKES go at the start of a stretch. Flip too early and you'd land
// on them, so the PREVIOUS stretch's window has to start later. That's why
// the newest stretch is always held back: the one after it might still
// need to adjust its window. (It's far off-screen, so you never see this.)
//
// All distances come from the speed at that point in the level, so it stays
// fair as the game speeds up.

export type Lane = 'bottom' | 'top';
export type EndHazard = 'none' | 'wall' | 'spikes';

// Where flipping works on a stretch (x positions of the runner's center).
export interface FlipWindow {
  from: number;
  to: number;
  endsAt: EndHazard; // what's waiting if you flip too late
  naiveFrom: number; // where the window would start without landing spikes (tests use this)
}

// One rectangle: x/y is its top-left corner, in world pixels.
//  'platform' and 'wall' are solid. 'spikes' is the deadly zone just above
//  (or below) a surface; the slab under it is a separate 'platform'.
export interface PlatformData {
  x: number;
  y: number;
  width: number;
  height: number;
  lane: Lane;
  kind: 'platform' | 'wall' | 'spikes';
  flipWindow?: FlipWindow; // on the last platform of a stretch
}

const HALF = PLAYER.size / 2;

export class LevelGenerator {
  // The y of the first floor's surface, so the game knows where to put the runner.
  readonly startSurfaceY = 440;

  private rng: Random;
  private lastEnd = 0; // x where the newest stretch ends
  private lastLane: Lane = 'bottom';
  private nextOverlap = 0; // how far the next stretch reaches back over the newest one

  private released: PlatformData[] = []; // finished, ready to hand to the game
  private held: PlatformData[] = []; // the newest stretch, held back (see above)
  private heldStart = 0;
  private heldWindow: FlipWindow;
  private heldSurface: number; // surface y at the held stretch's flip window

  constructor(readonly seed: number) {
    this.rng = new Random(seed);

    // The first stretch: a long, safe floor starting just off the left edge.
    const start = -100;
    const end = start + GEN.startLength;
    this.nextOverlap = 0.3 * SPEED.start; // a comfy first window
    this.heldWindow = { from: end - this.nextOverlap, to: end - 14, endsAt: 'none', naiveFrom: end - this.nextOverlap };
    this.held = [this.slab('bottom', start, GEN.startLength, this.startSurfaceY, this.heldWindow)];
    this.heldStart = start;
    this.heldSurface = this.startSurfaceY;
    this.lastEnd = end;
  }

  // Hand out every piece of every stretch that starts before `x`.
  generateUpTo(x: number): PlatformData[] {
    while (this.heldStart < x) this.spawnStretch();
    const out = this.released;
    this.released = [];
    return out;
  }

  private spawnStretch(): void {
    const rng = this.rng;
    const lane: Lane = this.lastLane === 'bottom' ? 'top' : 'bottom';
    const arrive = this.nextOverlap;
    const start = this.lastEnd - arrive;
    const pieces: PlatformData[] = [];

    // Speed, difficulty and score at this point in the level. (The camera
    // is PLAYER.x behind the runner, so subtract that to get the distance.)
    const distance = start - PLAYER.x;
    const speed = speedAt(distance);
    const hard = difficultyAt(distance);
    const score = scoreAt(distance);

    // 1. Pick the end hazard first, because it changes where the window must end.
    const wallRoll = rng.next();
    const spikeRoll = rng.next();
    let endsAt: EndHazard = 'none';
    if (score >= OBSTACLES.wallsFromScore && wallRoll < lerp(OBSTACLES.wallChanceEasy, OBSTACLES.wallChanceHard, hard)) {
      endsAt = 'wall';
    } else if (score >= SPIKES.fromScore && spikeRoll < lerp(SPIKES.edgeChanceEasy, SPIKES.edgeChanceHard, hard)) {
      endsAt = 'spikes';
    }
    const wallHeight = rng.range(OBSTACLES.wallHeightMin, OBSTACLES.wallHeightMax);
    const wallWidth = rng.range(OBSTACLES.wallWidthMinSec, OBSTACLES.wallWidthMaxSec);
    const edgeLength = rng.range(SPIKES.edgeLengthMinSec, SPIKES.edgeLengthMaxSec);
    const rise = endsAt === 'wall' ? wallHeight : endsAt === 'spikes' ? SPIKES.drawHeight : 0;
    const clearance = endsAt === 'none' ? 14 : hazardClearance(speed, rise);

    // 2. Lay out the four parts. Harder = shorter windows and calm stretches.
    const air = flightDistance(speed);
    const calm = rng.range(GEN.runMinSec, lerp(GEN.runMaxSec, GEN.runMaxSecHard, hard)) * speed;
    const window = rng.range(GEN.overlapMinSec, lerp(GEN.overlapMaxSec, GEN.overlapMaxSecHard, hard)) * speed;
    const overlapOut = window + clearance; // the next stretch must reach back this far
    const end = start + arrive + air + calm + overlapOut;
    const flipWindow: FlipWindow = { from: end - overlapOut, to: end - clearance, endsAt, naiveFrom: end - overlapOut };

    const startSurface =
      lane === 'bottom'
        ? rng.range(LANES.bottomSurfaceMin, LANES.bottomSurfaceMax)
        : rng.range(LANES.topSurfaceMin, LANES.topSurfaceMax);
    let surface = startSurface;

    // 3. Maybe a step down in the calm part. It must finish before the window
    //    opens, so you've landed again and can flip in time.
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

    // With edge spikes, the last slab carries on under them (one piece, so
    // there's no seam for the runner to catch on).
    const spikeLength = endsAt === 'spikes' ? edgeLength * speed : 0;
    const slabEnd = end + spikeLength;

    if (wantStep && fitsInLane && calmTo - calmFrom > 40) {
      pieces.push(this.slab(lane, start, stepX - start, surface));
      surface = lowered;
      pieces.push(this.slab(lane, stepX, slabEnd - stepX, surface, flipWindow));
    } else {
      pieces.push(this.slab(lane, start, slabEnd - start, surface, flipWindow));
    }

    // 4. The end hazard itself.
    if (endsAt === 'wall') pieces.push(this.wall(lane, end, wallWidth * speed, surface, wallHeight));
    if (endsAt === 'spikes') pieces.push(this.spikes(lane, end, spikeLength, surface));

    // 5. Maybe landing spikes at the start of THIS stretch. They must reach
    //    past where the earliest possible flip from the previous stretch
    //    would land, and the previous window then starts later to match.
    const landingRoll = rng.next();
    const reachRoll = rng.next();
    if (score >= SPIKES.fromScore && landingRoll < lerp(SPIKES.landingChanceEasy, SPIKES.landingChanceHard, hard)) {
      const prev = this.heldWindow;
      // Shortest possible flip across the actual gap between the two surfaces.
      const gap = Math.abs(startSurface - this.heldSurface) - PLAYER.size;
      const flightMin = speed * 0.98 * Math.sqrt((2 * gap) / PLAYER.gravity);
      // Land at least this far past the last spike, so your corner never clips one.
      const margin = HALF + 10 + 0.03 * speed;
      // How much of the window's early part the spikes take, limited so the
      // window never gets shorter than the minimum.
      const wanted = lerp(SPIKES.landingReachMinSec, SPIKES.landingReachMaxSec, reachRoll) * speed;
      const allowed = prev.to - prev.from - margin - SPIKES.minWindowSec * speed;
      const reach = Math.min(wanted, allowed);
      if (reach >= 10) {
        const length = flightMin + reach; // the earliest flip would land `reach` into the spikes
        pieces.push(this.spikes(lane, start, length, startSurface));
        prev.from = start + reach + margin; // so the window now starts here
      }
    }

    // 6. The previous stretch is now final: hand it out. Hold this one back.
    this.released.push(...this.held);
    this.held = pieces;
    this.heldStart = start;
    this.heldWindow = flipWindow;
    this.heldSurface = surface;

    this.lastEnd = end;
    this.lastLane = lane;
    this.nextOverlap = overlapOut;
  }

  // A normal platform slab. `surfaceY` is the side you run on: the top edge
  // of a floor platform, or the bottom edge of a ceiling platform.
  private slab(lane: Lane, x: number, width: number, surfaceY: number, flipWindow?: FlipWindow): PlatformData {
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

  // The deadly zone of a spike strip, on the running side of a surface.
  private spikes(lane: Lane, x: number, width: number, surfaceY: number): PlatformData {
    const height = SPIKES.hitHeight;
    const y = lane === 'bottom' ? surfaceY - height : surfaceY;
    return { x, y, width, height, lane, kind: 'spikes' };
  }
}

// How far the runner travels sideways while flipping across the biggest
// possible gap. Physics: time to fall a distance d is sqrt(2d / gravity).
function flightDistance(speed: number): number {
  const biggestGap = LANES.bottomSurfaceMax - LANES.topSurfaceMin - PLAYER.size;
  const seconds = Math.sqrt((2 * biggestGap) / PLAYER.gravity);
  return speed * seconds * GEN.flightSafety;
}

// How far before a wall or spikes you must flip to clear their corner.
// After a flip you rise slowly at first (it's a curve), so you need time to
// get `rise` pixels clear before your front edge reaches them. Includes a
// 10% speed margin plus a few pixels, to be safe.
function hazardClearance(speed: number, rise: number): number {
  const secondsToClear = Math.sqrt((2 * (rise + 4)) / PLAYER.gravity);
  return HALF + 4 + speed * 1.1 * secondsToClear;
}
