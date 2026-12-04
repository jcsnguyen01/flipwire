import { GAME_WIDTH, PLAYER } from '../config';
import { LevelGenerator, type PlatformData } from './LevelGenerator';
import { speedAt } from './difficulty';
import { flip, movePieces, STEP, stepRunner, toPiece, type Piece, type Runner } from './physics';

// THE TEST ROBOT
//
// A tiny copy of the game's physics, with no graphics, so a test can play
// a whole level in a fraction of a second. It follows the same rules as the
// real game (Phaser's "Arcade" physics):
//   - 60 small steps per second
//   - each step, gravity changes the vertical speed, then the runner moves
//   - if the runner ends up inside a platform, push it back out:
//     from above/below = landing; from the side = blocked by a wall
//   - moving platforms glide each step, and carry a runner standing on them
//
// The robot only decides WHEN to flip. The level designer marks a "flip
// window" on each stretch; testing the earliest, middle and last moment of
// every window shows the whole window really works. Two "bad" robots check
// that hazards really matter:
//   'ignoreWalls'  plays normally but never flips before a wall
//   'ignoreSpikes' flips as early as it could WITHOUT landing spikes, and
//                  never flips before edge spikes
//   'ignoreNoFlip' plays normally, but where there's a no-flip zone it
//                  waits until it's inside the zone before trying to flip

export type FlipTiming = 'early' | 'middle' | 'late' | 'ignoreWalls' | 'ignoreSpikes' | 'ignoreNoFlip';

export interface SimResult {
  survived: boolean;
  distance: number; // how far the camera got
  flips: number;
  bumps: number; // times the runner ran into the side of something
  reason?: 'fell' | 'pushed' | 'spiked'; // how it died, if it did
}

export function simulateRun(seed: number, timing: FlipTiming, maxDistance: number): SimResult {
  const level = new LevelGenerator(seed);
  let solids: Piece[] = []; // platforms and walls
  let hazards: Piece[] = []; // spikes and gates: deadly to touch
  let zones: PlatformData[] = []; // no-flip zones

  let camX = 0; // how far the screen has scrolled
  const r: Runner = { x: PLAYER.x, y: level.startSurfaceY - PLAYER.size / 2, vy: 0, dir: 1, grounded: false, riding: null };
  let flips = 0;
  let bumps = 0;
  let wasBlocked = false;

  while (camX < maxDistance) {
    camX += speedAt(camX) * STEP;

    // Keep the level built ahead of the screen; forget pieces far behind.
    for (const piece of level.generateUpTo(camX + GAME_WIDTH + 200)) {
      if (piece.kind === 'noflip') zones.push(piece);
      else (piece.kind === 'spikes' || piece.kind === 'gate' ? hazards : solids).push(toPiece(piece));
    }
    zones = zones.filter((z) => z.x + z.width > camX - 100);
    solids = solids.filter((p) => p.x + p.width > camX - 100);
    hazards = hazards.filter((p) => p.x + p.width > camX - 100);
    movePieces(solids, camX);
    movePieces(hazards, camX);

    // The robot's decision: flip now?
    // (Same rule as the game: no flipping while the runner's center is in a no-flip zone.)
    const locked = zones.some((z) => r.x >= z.x && r.x <= z.x + z.width);
    if (r.grounded && !locked && shouldFlip(solids, r.x, r.y, r.dir, timing)) {
      flip(r);
      flips++;
    }

    const { bumped, death } = stepRunner(r, solids, hazards, camX);
    if (bumped && !wasBlocked) bumps++; // count each new bump once
    wasBlocked = bumped;
    if (death) return { survived: false, distance: camX, flips, bumps, reason: death };
  }
  return { survived: true, distance: camX, flips, bumps };
}

function shouldFlip(platforms: Piece[], x: number, y: number, dir: 1 | -1, timing: FlipTiming): boolean {
  // The platform we're standing on: the closest surface on the gravity side.
  let current: PlatformData | undefined;
  let closest = Infinity;
  for (const p of platforms) {
    if (x < p.x || x > p.x + p.width) continue;
    const gap = dir === 1 ? p.y - y : y - (p.y + p.height); // distance to its surface
    if (gap >= 0 && gap < closest) {
      closest = gap;
      current = p;
    }
  }
  const w = current?.flipWindow;
  if (!w) return false; // no window here (yet): keep running
  if (timing === 'ignoreWalls' && w.endsAt === 'wall') return false;
  if (timing === 'ignoreSpikes' && w.endsAt === 'spikes') return false;

  const target =
    timing === 'ignoreNoFlip' && w.lockedFrom !== undefined ? w.lockedFrom + 10
    : timing === 'early' ? w.from
    : timing === 'late' ? w.to
    : timing === 'ignoreSpikes' ? w.naiveFrom
    : (w.from + w.to) / 2; // 'middle' and 'ignoreWalls'
  return x >= target;
}
