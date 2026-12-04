import { GAME_HEIGHT, PLAYER } from '../config';
import { speedAt } from './difficulty';
import type { PlatformData } from './LevelGenerator';

// THE SHARED PHYSICS
//
// A tiny copy of the game's physics (Phaser "Arcade" rules), with no
// graphics. Two things use it:
//   - the test robot (simulate.ts), which plays whole levels, and
//   - the level designer (LevelGenerator.ts), which test-flies flips over
//     moving lifts and gates to find out exactly when flipping is safe.
// Because both use the same rules, what the designer promises, the robot
// can check.

export const STEP = 1 / 60; // seconds per physics step, same as the game
const HALF = PLAYER.size / 2;

// How a moving thing moves: a smooth up-and-down wave.
export interface Motion {
  amplitude: number; // how far up AND down from its middle position (pixels)
  wavelength: number; // how far the screen scrolls during one full up-and-down
  phase: number; // where in the wave it starts (0 to 2*PI)
}

// How far a moving thing is from its middle position (+ = lower on screen)
// when the screen has scrolled to `cameraX`. Height depends on scroll
// distance, not the clock, so the level designer always knows where
// things will be. The game, the robot and the designer all use this.
export function motionOffset(m: Motion, cameraX: number): number {
  return m.amplitude * Math.sin((2 * Math.PI * cameraX) / m.wavelength + m.phase);
}

// A piece as physics tracks it: where it is now, where it was one step
// ago, and its middle position (for moving ones).
// (`touchedAt`: for a crumbling platform, when the runner first landed on it, in seconds.)
export type Piece = PlatformData & { baseY: number; prevY: number; touchedAt?: number };

export function toPiece(p: PlatformData): Piece {
  return { ...p, baseY: p.y, prevY: p.y };
}

// Slide every moving piece to its height for this scroll position.
export function movePieces(pieces: Piece[], cameraX: number): void {
  for (const p of pieces) {
    p.prevY = p.y;
    if (p.motion) p.y = p.baseY + motionOffset(p.motion, cameraX);
  }
}

export interface Runner {
  x: number; // center
  y: number;
  vy: number; // vertical speed
  dir: 1 | -1; // gravity: 1 = down, -1 = up
  grounded: boolean;
  riding: Piece | null; // what it's standing on (moves with it)
}

export type Death = 'fell' | 'pushed' | 'spiked';

// One physics step (1/60 s). `solids` are platforms/walls; `hazards` kill
// on touch. Returns whether the runner ran into the side of something and,
// if it died, how.
// `grow` makes hazards count from a few pixels further away (the level
// designer uses this to leave a safety margin).
export function stepRunner(r: Runner, solids: Piece[], hazards: Piece[], cameraX: number, grow = 0): { bumped: boolean; death?: Death } {
  const speed = speedAt(cameraX);

  // Standing on a moving platform? Move with it, like standing in a lift.
  if (r.grounded && r.riding) r.y += r.riding.y - r.riding.prevY;

  // Sideways: the world speed, plus catch-up if knocked back
  // (same formula as Player.run in the real game).
  const homeX = cameraX + PLAYER.x;
  const prevX = r.x;
  r.x += (speed + clamp((homeX - r.x) * 4, -speed * 0.5, speed * 0.6)) * STEP;
  let bumped = false;
  for (const p of solids) {
    if (overlaps(p, r.x, r.y) && prevX + HALF <= p.x + 0.5) {
      r.x = p.x - HALF; // ran into its left side
      bumped = true;
    }
  }

  // Fall (or rise) under gravity, and land.
  r.vy += PLAYER.gravity * r.dir * STEP;
  const prevY = r.y;
  r.y += r.vy * STEP;
  r.grounded = false;
  r.riding = null;
  for (const p of solids) {
    if (!overlaps(p, r.x, r.y)) continue;
    // "Was the runner above it?" Checked against where the platform was
    // AND where it is now, so a moving one can't slip past the runner.
    if (r.vy > 0 && prevY + HALF <= Math.max(p.y, p.prevY) + 0.5) {
      r.y = p.y - HALF; // landed on top
      r.vy = 0;
      if (r.dir === 1) [r.grounded, r.riding] = [true, p];
    } else if (r.vy < 0 && prevY - HALF >= Math.min(p.y, p.prevY) + p.height - 0.5) {
      r.y = p.y + p.height + HALF; // landed underneath (upside down)
      r.vy = 0;
      if (r.dir === -1) [r.grounded, r.riding] = [true, p];
    }
  }

  // Same game over rules as the real game.
  if (hazards.some((p) => overlaps(p, r.x, r.y, grow))) return { bumped, death: 'spiked' };
  if (r.y > GAME_HEIGHT + PLAYER.size || r.y < -PLAYER.size) return { bumped, death: 'fell' };
  if (r.x < cameraX - HALF) return { bumped, death: 'pushed' };
  return { bumped };
}

export function flip(r: Runner): void {
  r.dir = r.dir === 1 ? -1 : 1;
  r.grounded = false;
}

export function overlaps(p: PlatformData, x: number, y: number, grow = 0): boolean {
  return (
    x + HALF + grow > p.x &&
    x - HALF - grow < p.x + p.width &&
    y + HALF + grow > p.y &&
    y - HALF - grow < p.y + p.height
  );
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
