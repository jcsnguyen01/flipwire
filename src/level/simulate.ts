import { GAME_HEIGHT, GAME_WIDTH, PLAYER } from '../config';
import { LevelGenerator, type PlatformData } from './LevelGenerator';
import { speedAt } from './difficulty';

// THE TEST ROBOT
//
// A tiny copy of the game's physics, with no graphics, so a test can play
// a whole level in a fraction of a second. It follows the same rules as the
// real game (Phaser's "Arcade" physics):
//   - 60 small steps per second
//   - each step, gravity changes the vertical speed, then the runner moves
//   - if the runner ends up inside a platform, push it back out:
//     from above/below = landing; from the side = blocked by a wall
//
// The robot only decides WHEN to flip. The level designer marks a "flip
// window" on each stretch; testing the earliest, middle and last moment of
// every window shows the whole window really works. Two "bad" robots check
// that hazards really matter:
//   'ignoreWalls'  plays normally but never flips before a wall
//   'ignoreSpikes' flips as early as it could WITHOUT landing spikes, and
//                  never flips before edge spikes

export type FlipTiming = 'early' | 'middle' | 'late' | 'ignoreWalls' | 'ignoreSpikes';

export interface SimResult {
  survived: boolean;
  distance: number; // how far the camera got
  flips: number;
  bumps: number; // times the runner ran into the side of something
  reason?: 'fell' | 'pushed' | 'spiked'; // how it died, if it did
}

const STEP = 1 / 60; // seconds per physics step, same as the game
const HALF = PLAYER.size / 2;

export function simulateRun(seed: number, timing: FlipTiming, maxDistance: number): SimResult {
  const level = new LevelGenerator(seed);
  let platforms: PlatformData[] = []; // solid things: platforms and walls
  let spikes: PlatformData[] = []; // deadly zones

  let camX = 0; // how far the screen has scrolled
  let x = PLAYER.x; // runner's center
  let y = level.startSurfaceY - HALF;
  let vy = 0; // vertical speed
  let dir: 1 | -1 = 1; // gravity: 1 = down, -1 = up
  let grounded = false;
  let flips = 0;
  let bumps = 0;
  let wasBlocked = false;

  while (camX < maxDistance) {
    const speed = speedAt(camX);
    camX += speed * STEP;

    // Keep the level built ahead of the screen; forget platforms far behind.
    for (const piece of level.generateUpTo(camX + GAME_WIDTH + 200)) {
      (piece.kind === 'spikes' ? spikes : platforms).push(piece);
    }
    platforms = platforms.filter((p) => p.x + p.width > camX - 100);
    spikes = spikes.filter((p) => p.x + p.width > camX - 100);

    // The robot's decision: flip now?
    if (grounded && shouldFlip(platforms, x, y, dir, timing)) {
      dir = dir === 1 ? -1 : 1;
      grounded = false;
      flips++;
    }

    // Move sideways at the world speed, plus catch-up if knocked back
    // (same formula as Player.run in the real game).
    const homeX = camX + PLAYER.x;
    const vx = speed + clamp((homeX - x) * 4, -speed * 0.5, speed * 0.6);
    const prevX = x;
    x += vx * STEP;
    let blocked = false;
    for (const p of platforms) {
      if (overlaps(p, x, y) && prevX + HALF <= p.x + 0.5) {
        x = p.x - HALF; // ran into its left side
        blocked = true;
      }
    }
    if (blocked && !wasBlocked) bumps++; // count each new bump once
    wasBlocked = blocked;

    // Fall (or rise) under gravity.
    vy += PLAYER.gravity * dir * STEP;
    const prevY = y;
    y += vy * STEP;
    grounded = false;
    for (const p of platforms) {
      if (!overlaps(p, x, y)) continue;
      if (vy > 0 && prevY + HALF <= p.y + 0.5) {
        y = p.y - HALF; // landed on top
        vy = 0;
        if (dir === 1) grounded = true;
      } else if (vy < 0 && prevY - HALF >= p.y + p.height - 0.5) {
        y = p.y + p.height + HALF; // landed underneath (upside down)
        vy = 0;
        if (dir === -1) grounded = true;
      }
    }

    // Same game over rules as the real game.
    if (spikes.some((p) => overlaps(p, x, y))) return { survived: false, distance: camX, flips, bumps, reason: 'spiked' };
    if (y > GAME_HEIGHT + PLAYER.size || y < -PLAYER.size) return { survived: false, distance: camX, flips, bumps, reason: 'fell' };
    if (x < camX - HALF) return { survived: false, distance: camX, flips, bumps, reason: 'pushed' };
  }
  return { survived: true, distance: camX, flips, bumps };
}

function shouldFlip(platforms: PlatformData[], x: number, y: number, dir: 1 | -1, timing: FlipTiming): boolean {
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
    timing === 'early' ? w.from
    : timing === 'late' ? w.to
    : timing === 'ignoreSpikes' ? w.naiveFrom
    : (w.from + w.to) / 2; // 'middle' and 'ignoreWalls'
  return x >= target;
}

function overlaps(p: PlatformData, x: number, y: number): boolean {
  return x + HALF > p.x && x - HALF < p.x + p.width && y + HALF > p.y && y - HALF < p.y + p.height;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
