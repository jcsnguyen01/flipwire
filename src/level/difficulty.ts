import { DIFFICULTY, SCORE, SPEED } from '../config';

// These functions take a DISTANCE (how far the camera has scrolled, in
// game pixels) and answer "how fast?", "what score?" and "how hard?".
// Because they only depend on distance, the game and the tests always agree.

// Speed at a given distance.
// Physics fact: if speed grows steadily by `a` every second, then after
// travelling distance x the speed is sqrt(start² + 2·a·x). We use that
// twice: once for stage 1, once for the gentler stage 2.
export function speedAt(distance: number): number {
  const x = Math.max(0, distance);
  const start2 = SPEED.start ** 2;
  const cruise2 = SPEED.cruise ** 2;
  const stage1Length = (cruise2 - start2) / (2 * SPEED.accel); // distance where stage 1 ends

  if (x <= stage1Length) return Math.sqrt(start2 + 2 * SPEED.accel * x);
  return Math.min(SPEED.max, Math.sqrt(cruise2 + 2 * SPEED.lateAccel * (x - stage1Length)));
}

export function scoreAt(distance: number): number {
  return Math.floor(Math.max(0, distance) / SCORE.pixelsPerPoint);
}

// 0 at the start, rising to 1 at DIFFICULTY.fullAtScore.
export function difficultyAt(distance: number): number {
  return clamp01(scoreAt(distance) / DIFFICULTY.fullAtScore);
}

// "Linear interpolation": slide from a to b as t goes from 0 to 1.
// lerp(10, 20, 0.5) = 15. Handy for "easy value" → "hard value".
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
