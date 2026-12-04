// All the "knobs" for the game live here, so you can tweak the feel
// without hunting through the code.
//
// This file must not use anything browser-only (like `window`), because
// the level tests run it outside a browser.

// The game is drawn at this size, then scaled up/down to fit the screen.
// 16:9 landscape matches most phones held sideways.
export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

// Colors. Phaser uses numbers like 0xRRGGBB for shapes and '#RRGGBB' strings for text.
// (The level's scenery colors change with each world: see THEMES below.
// These are the ones that never change, plus the menus' colors.)
export const COLORS = {
  background: 0x0e1024, // deep navy
  platformFill: 0x1d2147, // slightly lighter navy
  platformEdge: 0x5ee7ff, // bright cyan outline
  gate: 0xff5c7a, // gates are deadly, so they share the spikes' pink...
  gateCore: 0xffd1dc, // ...with a bright core so they read as "energy"
  player: 0xffd166, // warm yellow, stands out against the cool blues
  playerVisor: 0x0e1024, // dark stripe showing which way the runner faces
  danger: 0xff5c7a, // pink-red used when you crash
  text: '#e8ecff',
  textDim: '#7d84b2',
  textAccent: '#ffd166', // same yellow as the runner, for "tap" prompts and new bests
};

// WORLD THEMES. Every `THEME_EVERY` points the world changes color, so
// getting further FEELS like progress. After the last one, it starts over.
// Only the "safe" scenery changes: spikes and gates stay pink and the
// runner stays yellow in every world, so danger always looks like danger.
export interface Theme {
  name: string; // shown briefly when you enter it
  background: number;
  backgroundDot: number; // the scrolling dots
  platformFill: number;
  platformEdge: number; // also the color of landing dust and lift rails
  middleEdge: number; // middle-row platforms
  wallFill: number;
  wallEdge: number;
  wallFace: number;
}

export const THEME_EVERY = 500; // points per world

export const THEMES: Theme[] = [
  {
    name: 'NIGHT', // deep navy and cyan: the original look
    background: 0x0e1024,
    backgroundDot: 0x20254d,
    platformFill: 0x1d2147,
    platformEdge: 0x5ee7ff,
    middleEdge: 0x7dffc4,
    wallFill: 0x241e4f,
    wallEdge: 0xa78bfa,
    wallFace: 0xe4dbff,
  },
  {
    name: 'NEON', // near-black purple with electric green
    background: 0x0b0618,
    backgroundDot: 0x2a1450,
    platformFill: 0x170c2e,
    platformEdge: 0x3dff9a,
    middleEdge: 0x5ee7ff,
    wallFill: 0x24103f,
    wallEdge: 0xd17bff,
    wallFace: 0xf3dcff,
  },
  {
    name: 'SUNSET', // warm plum with soft peach, mint middles and cool blue walls
    background: 0x2a1030,
    backgroundDot: 0x4f2348,
    platformFill: 0x3a1a3e,
    platformEdge: 0xffd9c2,
    middleEdge: 0x9dffc8,
    wallFill: 0x1e2350,
    wallEdge: 0x8fc4ff,
    wallFace: 0xdcecff,
  },
  {
    name: 'DEEP SEA', // dark teal water
    background: 0x03161d,
    backgroundDot: 0x0d3644,
    platformFill: 0x0a2a35,
    platformEdge: 0x4de8d0,
    middleEdge: 0xb4ff8f,
    wallFill: 0x14243f,
    wallEdge: 0x7aa2ff,
    wallFace: 0xdbe6ff,
  },
];

// The phone's own system font: crisp, familiar, and nothing to download.
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// The game's public web address. Shared links always point here, even
// when you're testing on your laptop (a "localhost" link only works for you).
export const PUBLIC_URL = 'https://jcsnguyen01.github.io/flipwire/';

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
// Speed depends on how FAR you've gone (not how long you've played), so a
// level built from a seed always comes out exactly the same.
// Stage 1: climbs fairly quickly from `start` to `cruise` (about a minute).
// Stage 2: keeps creeping up, more gently, until `max`.
export const SPEED = {
  start: 320,
  accel: 5, // stage 1: gain this much speed per second
  cruise: 600, // where stage 1 ends (around score 640)
  lateAccel: 1.5, // stage 2: gentler speed-up per second
  max: 720, // top speed (around score 1,950); levels are tested up to here
};

// Difficulty is a number from 0 (your first steps) to 1 (expert), based on
// your score. Phase 2 features read it to decide how hard to make things.
export const DIFFICULTY = {
  fullAtScore: 2000, // difficulty reaches 1 at this score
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
  overlapMaxSec: 0.45, // longest flip window (at difficulty 0)
  overlapMaxSecHard: 0.28, // longest flip window at difficulty 1 (windows get tighter)
  runMinSec: 0.25, // shortest calm stretch after landing, before the next window opens
  runMaxSec: 1.1, // longest calm stretch (at difficulty 0)
  runMaxSecHard: 0.75, // longest calm stretch at difficulty 1 (flips come quicker)
  flightSafety: 1.25, // extra room on top of the exact flip time, to be safe
};

// Obstacles that change the shape of a lane.
//  - WALL: a raised block at the END of a stretch. Flip before it, or it
//    blocks you while the screen keeps scrolling (pushed off = game over).
//  - STEP DOWN: a small drop partway along a stretch. Harmless, but it
//    breaks up the rhythm, and you can't flip while you're dropping.
// "Chance" values are how likely each stretch is to get one (0 = never,
// 1 = always), sliding from the easy value to the hard value as
// difficulty rises.
export const OBSTACLES = {
  wallsFromScore: 150, // no walls before this score, so you can learn the basics first
  wallChanceEasy: 0.3,
  wallChanceHard: 0.6,
  wallHeightMin: 40, // how far the wall sticks up above the surface you run on
  wallHeightMax: 90,
  wallWidthMinSec: 0.2, // how long the raised block is (in seconds of running)
  wallWidthMaxSec: 0.45,

  stepDownChanceEasy: 0.2,
  stepDownChanceHard: 0.5,
  stepDownMin: 24, // size of the drop, in pixels
  stepDownMax: 56,
};

// SPIKES: touch them and it's game over.
//  - EDGE spikes sit at the end of a stretch (instead of a wall): flip too
//    late and you run into them.
//  - LANDING spikes sit at the start of the stretch you flip TO: flip too
//    early and you land on them.
// The level designer moves the flip window so that landing past them is
// always possible, but it never shrinks below `minWindowSec`.
export const SPIKES = {
  fromScore: 300, // no spikes before this score
  edgeChanceEasy: 0.2, // chance a stretch WITHOUT a wall gets edge spikes instead
  edgeChanceHard: 0.4,
  landingChanceEasy: 0.15,
  landingChanceHard: 0.4,
  edgeLengthMinSec: 0.15, // how long a strip of edge spikes is (in seconds of running)
  edgeLengthMaxSec: 0.35,
  landingReachMinSec: 0.06, // how much of the early part of the window landing spikes take away
  landingReachMaxSec: 0.18,
  minWindowSec: 0.1, // the flip window is never squeezed shorter than this
  drawHeight: 16, // how tall the spikes LOOK
  hitHeight: 11, // how tall they really are: a bit smaller, so near misses feel fair
  toothWidth: 12, // width of each spike triangle
};

// MIDDLE ROW: every now and then a "three-row" section appears, with
// platforms floating in the middle of the screen. You can run on TOP of a
// middle platform or hang UNDERNEATH it, so the jumps are about half as
// tall and the flips come quicker.
export const MIDDLE = {
  fromScore: 200, // no middle row before this score
  sectionChanceEasy: 0.2, // chance, at each stretch, that a three-row section begins
  sectionChanceHard: 0.3,
  stretchesMin: 4, // how many stretches a section lasts
  stretchesMax: 9,
  takeChance: 0.7, // inside a section, how often the next stretch uses the middle row (when it can)
  surfaceMin: 250, // highest a middle platform's running surface can be
  surfaceMax: 290, // lowest
};

// LIFTS: floor or ceiling platforms that swing a long way up and down.
// At the far end of each lift's rail there's a SPIKE PIT at the edge of
// the screen. Flip onto a lift while it's close (land on it while it's down
// in the pit and you're spiked), and flip off before it carries you into
// the pit. Their height depends on how far the screen has scrolled (not
// the clock), so the level designer can test-fly every flip in advance.
export const LIFTS = {
  fromScore: 450, // none before this score
  chanceEasy: 0.3, // chance a floor/ceiling stretch is a lift
  chanceHard: 0.5,
  amplitudeMin: 70, // how far it swings up AND down from its middle (pixels)
  amplitudeMax: 100,
  maxSpeed: 170, // fastest it moves (pixels per second)
  sinkPast: 16, // how far past the pit's spike line its surface sinks
  windowMinSec: 0.55, // the flip window leading ONTO a lift is long: the lift
  windowMaxSec: 0.85, //   itself decides which part of it is safe
};

// GATES: a deadly energy bar that sweeps up and down between the floor and
// the ceiling, inside a flip window. Depending on where it is when you get
// there, you must flip BEFORE reaching it, or WAIT until you've passed it.
export const GATES = {
  fromScore: 600,
  chanceEasy: 0.35,
  chanceHard: 0.6,
  width: 30, // pixels
  height: 110,
  maxSpeed: 240, // fastest it sweeps (pixels per second)
  windowMinSec: 0.65, // flip windows with a gate are longer...
  windowMaxSec: 0.95, // ...because the gate blocks part of them
};

// CRUMBLING PLATFORMS: they look solid, but a moment after you land on one
// it shakes and falls away. The platform carries on ahead looking safe,
// but the crumble timer is your real deadline: flip off before it.
// The level designer works out the timer from the EARLIEST you could
// land, so there's always a fair window.
export const CRUMBLE = {
  fromScore: 250,
  chanceEasy: 0.3, // chance a stretch crumbles
  chanceHard: 0.45,
  delayMinSecEasy: 1.0, // seconds from landing until it falls, at first...
  delayMaxSecEasy: 1.3,
  delayMinSecHard: 0.75, // ...and as the game gets harder
  delayMaxSecHard: 1.0,
  marginSec: 0.05, // the window closes this long before it falls, to be safe
  lookSafeSec: 0.35, // how far the platform carries on past the window (it falls before you get there)
};

// TUNNELS: for a few stretches in a row, the floor and ceiling close in.
// The gap is tight, so each flip is short, and the platforms come quickly:
// flip, flip, flip. (Not during a three-row section, and no lifts, gates,
// crumbling platforms or no-flip zones inside: one challenge at a time.)
export const TUNNEL = {
  fromScore: 500,
  chanceEasy: 0.08, // chance, at each stretch, that a tunnel begins
  chanceHard: 0.14,
  stretchesMin: 5, // how many stretches it lasts
  stretchesMax: 9,
  bottomSurfaceMin: 305, // the floor's surface, raised up...
  bottomSurfaceMax: 325,
  topSurfaceMin: 205, // ...and the ceiling's, lowered down
  topSurfaceMax: 225,
  runMinSec: 0.12, // shorter calm stretches than usual: the flips come quickly
  runMaxSec: 0.3,
};

// NO-FLIP ZONES: a frosted band where flipping is locked. It covers the
// last part of a stretch, before the end hazard (a gap, wall or spikes),
// so you must flip BEFORE you enter: once inside, you're committed.
export const NOFLIP = {
  fromScore: 350,
  chanceEasy: 0.25, // chance a stretch has one
  chanceHard: 0.4,
  lengthMinSec: 0.2, // how long it lasts (seconds of running)...
  lengthMaxSecEasy: 0.3, // ...at most this long at first...
  lengthMaxSecHard: 0.45, // ...growing to this as the game gets harder
  windowMinSec: 0.35, // the flip window before a zone is long, so there's time
  windowMaxSec: 0.6, //   to see the zone coming and react
};

// Every flip window over a lift or gate keeps at least this much safe time.
export const MIN_SAFE_SEC = 0.13;

export const SOUND = {
  volume: 0.5, // overall loudness, 0 (silent) to 1 (full)
  musicVolume: 0.45, // the music, compared with the sound effects (kept lower so flips stay clear)
  tempoStart: 96, // beats per minute at the starting speed...
  tempoMax: 140, // ...rising to this at top speed
  hatsFromSpeed: 400, // the hi-hats join in at this speed
  sparkleFromSpeed: 560, // and the fast melody at this one
  milestoneEvery: 100, // play a little "ding" every time your score passes a multiple of this
};
