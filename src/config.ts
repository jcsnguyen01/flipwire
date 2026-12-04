// All the "knobs" for the game live here, so you can tweak the feel
// without hunting through the code.

// The game is drawn at this size, then scaled up/down to fit the screen.
// 16:9 landscape matches most phones held sideways.
export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

// SHARPNESS: the game logic always thinks in 960x540 "game pixels", but we
// DRAW it with more real pixels when the screen has them, so it isn't
// stretched and blurry. On a modern phone this is about 2-2.5 real pixels
// per game pixel. We use the long and short sides of the screen, so the
// answer is the same whichever way you hold it. Capped at 2.5 to keep
// older phones fast.
export const RENDER_SCALE = computeRenderScale();

function computeRenderScale(): number {
  const dpr = window.devicePixelRatio || 1; // real pixels per CSS pixel
  const long = Math.max(window.innerWidth, window.innerHeight) * dpr;
  const short = Math.min(window.innerWidth, window.innerHeight) * dpr;
  const fit = Math.min(long / GAME_WIDTH, short / GAME_HEIGHT);
  return Math.min(2.5, Math.max(1, fit));
}

// Colors. Phaser uses numbers like 0xRRGGBB for shapes and '#RRGGBB' strings for text.
export const COLORS = {
  background: 0x0e1024, // deep navy
  backgroundDot: 0x20254d, // faint dots that scroll behind everything
  platformFill: 0x1d2147, // slightly lighter navy
  platformEdge: 0x5ee7ff, // bright cyan outline
  player: 0xffd166, // warm yellow, stands out against the cool blues
  playerVisor: 0x0e1024, // dark stripe showing which way the runner faces
  danger: 0xff5c7a, // pink-red used when you crash
  text: '#e8ecff',
  textDim: '#7d84b2',
  textAccent: '#ffd166', // same yellow as the runner, for "tap" prompts and new bests
};

// The phone's own system font: crisp, familiar, and nothing to download.
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// After a crash, ignore taps for this long so frantic tapping
// doesn't skip the game over screen by accident.
export const RETRY_DELAY_MS = 600;

export const PLAYER = {
  size: 32, // width and height in pixels
  x: 240, // where the runner sits horizontally on screen
  gravity: 2600, // how hard gravity pulls (bigger = snappier flips)
  flipBufferMs: 120, // a tap this soon before landing still counts (feels fairer)
};

// How fast the world scrolls, in pixels per second.
// It starts gentle and climbs steadily until it hits the cap.
export const SPEED = {
  start: 320,
  increasePerSec: 5, // added to the speed every second (reaches max in about a minute)
  max: 600, // top speed; the platform generator was tested to stay fair up to here
};

export const SCORE = {
  pixelsPerPoint: 40, // every 40 pixels travelled = 1 point (about 8 points/sec at the start)
};

export const PLATFORM = {
  thickness: 28, // how tall each platform slab is
};

// Platforms come in two "lanes": low ones you run on top of, and high ones
// you run underneath (upside down). These numbers say how high or low each
// lane's running surface can be, measured from the top of the screen.
export const LANES = {
  bottomSurfaceMin: 380, // highest a floor platform's top can be
  bottomSurfaceMax: 470, // lowest a floor platform's top can be
  topSurfaceMin: 70, // highest a ceiling platform's underside can be
  topSurfaceMax: 160, // lowest a ceiling platform's underside can be
};

// Rules for the platform generator. Times are in seconds and get turned
// into distances using the current speed, so the game stays fair when faster.
export const GEN = {
  startLength: 1100, // the first floor is long so you can get your bearings
  overlapMinSec: 0.12, // shortest time both lanes have a platform (your flip window)
  overlapMaxSec: 0.45, // longest flip window
  runMinSec: 0.25, // shortest calm stretch after landing, before the next window opens
  runMaxSec: 1.1, // longest calm stretch
  flightSafety: 1.25, // extra room on top of the exact flip time, to be safe
};

export const SOUND = {
  volume: 0.5, // overall loudness, 0 (silent) to 1 (full)
  milestoneEvery: 100, // play a little "ding" every time your score passes a multiple of this
};
