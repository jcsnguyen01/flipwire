import { CRUMBLE, GAME_HEIGHT, GATES, GEN, LANES, LIFTS, MIDDLE, MIN_SAFE_SEC, NOFLIP, OBSTACLES, PLATFORM, PLAYER, SPEED, SPIKES, TUNNEL } from '../config';
import { difficultyAt, lerp, scoreAt, speedAt } from './difficulty';
import { flip, motionOffset, movePieces, STEP, stepRunner, toPiece, type Motion, type Piece, type Runner } from './physics';
import { Random } from './Random';

export { motionOffset, type Motion } from './physics';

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
// THREE-ROW SECTIONS. Sometimes a stretch floats in the MIDDLE of the screen.
// A "bottom" middle stretch is one you run on top of; a "top" one you hang
// under. Gravity still alternates every flip, so the rows go like
//   floor -> middle (underneath) -> floor -> middle -> ... -> ceiling -> middle (on top)
// Never middle -> middle: two middle platforms can't sit above each other.
// Because the designer must know where the NEXT stretch is (a wall mustn't
// reach into it), it always plans one stretch ahead (see planNext).
//
// LIFTS and GATES move. Their positions depend on how far the screen has
// scrolled (see physics.ts), so the designer knows exactly where they'll be
// at every moment. Instead of a formula for every case, it TEST-FLIES the
// flips: for each possible flip moment it runs the same physics the test
// robot uses and keeps only the moments that land safely. If no fair window
// is left, it picks a different setup (or leaves the thing out).
//   LIFT: swings toward a spike pit at the screen edge. Arrive while it's
//         close; leave before it carries you into the pit.
//   GATE: a deadly bar sweeping between floor and ceiling inside a flip
//         window. Flip before it, or wait until you've passed it.
// Because the test-flying needs the NEXT stretch to exist, a stretch's
// window is checked (and trimmed) when the stretch after it is made.
//
// All distances come from the speed at that point in the level, so it stays
// fair as the game speeds up.

// Which side of a platform you run on: 'bottom' = on top of it (gravity
// down), 'top' = underneath it (gravity up).
export type Lane = 'bottom' | 'top';
// Where on screen the platform is.
export type Row = 'floor' | 'middle' | 'ceiling';
export type EndHazard = 'none' | 'wall' | 'spikes';

// Where flipping works on a stretch (x positions of the runner's center).
export interface FlipWindow {
  from: number;
  to: number;
  endsAt: EndHazard; // what's waiting if you flip too late
  naiveFrom: number; // where the window would start without landing spikes (tests use this)
  lockedFrom?: number; // where a no-flip zone starts, if this stretch has one
}

// One rectangle: x/y is its top-left corner, in world pixels.
//  'platform' and 'wall' are solid. 'spikes' and 'gate' are deadly zones.
//  'noflip' is a no-flip zone: flipping doesn't work while you're in it.
//  Anything with `motion` moves; its x/y is then its middle position.
export interface PlatformData {
  x: number;
  y: number;
  width: number;
  height: number;
  lane: Lane;
  row: Row;
  kind: 'platform' | 'wall' | 'spikes' | 'gate' | 'noflip';
  flipWindow?: FlipWindow; // on the last platform of a stretch
  motion?: Motion;
  crumbleSec?: number; // a crumbling platform: falls this many seconds after you first land on it
  tight?: boolean; // part of a tunnel (the game draws the tunnel's walls)
}

// The next stretch's planned lift (turned into a Motion once we know its speed).
interface LiftPlan {
  amplitude: number;
  periodSec: number;
  phaseRoll: number;
}

const HALF = PLAYER.size / 2;
// Surface heights where a lift's rider touches its pit's spikes.
const FLOOR_PIT_LINE = GAME_HEIGHT - SPIKES.hitHeight;
const CEILING_PIT_LINE = SPIKES.hitHeight;

export class LevelGenerator {
  // The y of the first floor's surface, so the game knows where to put the runner.
  readonly startSurfaceY = 440;

  private rng: Random;
  private lastEnd = 0; // x where the newest stretch ends
  private lastLane: Lane = 'bottom';
  private nextRow: Row = 'ceiling'; // planned row of the next stretch
  private nextTight = false; // is the next stretch in a tunnel?
  private tunnelLeft = 0; // stretches left in the current tunnel
  private nextSurface = 0; // planned starting surface y (a lift's middle position)
  private nextLift: LiftPlan | null = null; // is the next stretch a lift?
  private sectionLeft = 0; // stretches left in the current three-row section
  private nextOverlap = 0; // how far the next stretch reaches back over the newest one

  private released: PlatformData[] = []; // finished, ready to hand to the game
  private held: PlatformData[] = []; // the newest stretch, held back (see above)
  private heldStart = 0;
  private heldWindow: FlipWindow;
  private heldSlab: PlatformData; // its last slab (the one with the flip window)
  private heldLo: number; // highest and lowest its surface gets
  private heldHi: number; //   (the same number unless it's a lift)
  private heldLift = false;
  private heldGateRoll: number | null = null; // a gate waiting to be placed in its window

  constructor(readonly seed: number) {
    this.rng = new Random(seed);

    // The first stretch: a long, safe floor starting just off the left edge.
    const start = -100;
    const end = start + GEN.startLength;
    this.nextOverlap = 0.3 * SPEED.start; // a comfy first window
    this.heldWindow = { from: end - this.nextOverlap, to: end - 14, endsAt: 'none', naiveFrom: end - this.nextOverlap };
    this.heldSlab = this.slab('bottom', 'floor', start, GEN.startLength, this.startSurfaceY, this.heldWindow);
    this.held = [this.heldSlab];
    this.heldStart = start;
    this.heldLo = this.heldHi = this.startSurfaceY;
    this.lastEnd = end;
    this.planNext('bottom', 'floor', 0, false);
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
    const row = this.nextRow; // planned last time
    const tight = this.nextTight; // in a tunnel?
    const startSurface = this.nextSurface; // for a lift: its middle position
    const liftPlan = this.nextLift;
    const amp = liftPlan ? liftPlan.amplitude : 0;
    const arrive = this.nextOverlap;
    const start = this.lastEnd - arrive;
    const pieces: PlatformData[] = [];

    // Speed, difficulty and score at this point in the level. (The camera
    // is PLAYER.x behind the runner, so subtract that to get the distance.)
    const distance = start - PLAYER.x;
    const speed = speedAt(distance);
    const hard = difficultyAt(distance);
    const score = scoreAt(distance);

    // Plan the stretch AFTER this one now, so we know how far apart they are.
    this.planNext(lane, row, distance, !!liftPlan, tight);
    const nextAmp = this.nextLift ? this.nextLift.amplitude : 0;

    // How far the runner travels when flipping INTO this stretch (the
    // biggest and smallest it can be, as lifts move), and the smallest it
    // can be flipping OUT of it. Surface to surface, minus the runner's size.
    const here: Range = [startSurface - amp, startSurface + amp];
    const held: Range = [this.heldLo, this.heldHi];
    const next: Range = [this.nextSurface - nextAmp, this.nextSurface + nextAmp];
    const travelIn = farthest(held, here) - PLAYER.size;
    const travelInMin = nearest(held, here) - PLAYER.size;
    const travelOut = nearest(here, next) - PLAYER.size;

    // Maybe a gate in THIS stretch's flip window: only between plain floor
    // and ceiling platforms (no lifts or middle row on either side).
    const gateRoll = rng.next();
    const gateWhere = rng.next();
    const plainNext = !this.nextLift && this.nextRow !== 'middle' && !this.nextTight;
    const wantGate =
      !liftPlan && row !== 'middle' && !tight && plainNext &&
      score >= GATES.fromScore && gateRoll < lerp(GATES.chanceEasy, GATES.chanceHard, hard);

    // Maybe a CRUMBLING platform (not with lifts or gates: one challenge at a time).
    const crumbleRoll = rng.next();
    const crumbleDelayRoll = rng.next();
    const wantCrumble =
      !liftPlan && !wantGate && !tight && !this.nextLift &&
      score >= CRUMBLE.fromScore && crumbleRoll < lerp(CRUMBLE.chanceEasy, CRUMBLE.chanceHard, hard);

    // 1. Pick the end hazard first, because it changes where the window must end.
    //    A wall must stop at least 10px short of the next row, or it would
    //    hit you after you land there (this matters in three-row sections).
    const wallRoll = rng.next();
    const spikeRoll = rng.next();
    const wallHeight = Math.min(rng.range(OBSTACLES.wallHeightMin, OBSTACLES.wallHeightMax), travelOut - 10);
    let endsAt: EndHazard = 'none';
    if (liftPlan || wantGate || wantCrumble) {
      // Lifts, gates and crumbling stretches keep their ends clear: one challenge at a time.
    } else if (
      score >= OBSTACLES.wallsFromScore &&
      wallRoll < lerp(OBSTACLES.wallChanceEasy, OBSTACLES.wallChanceHard, hard) &&
      wallHeight >= OBSTACLES.wallHeightMin // no room for a proper wall? then no wall
    ) {
      endsAt = 'wall';
    } else if (score >= SPIKES.fromScore && spikeRoll < lerp(SPIKES.edgeChanceEasy, SPIKES.edgeChanceHard, hard)) {
      endsAt = 'spikes';
    }
    const wallWidth = rng.range(OBSTACLES.wallWidthMinSec, OBSTACLES.wallWidthMaxSec);
    const edgeLength = rng.range(SPIKES.edgeLengthMinSec, SPIKES.edgeLengthMaxSec);
    const rise = endsAt === 'wall' ? wallHeight : endsAt === 'spikes' ? SPIKES.drawHeight : 0;
    const clearance = endsAt === 'none' ? 14 : hazardClearance(speed, rise);

    // 2. Lay out the four parts. Harder = shorter windows and calm stretches.
    //    Windows with a gate, or leading onto a lift, are longer: the moving
    //    thing blocks part of them.
    const air = flightDistance(speed, travelIn); // the biggest possible jump into this stretch
    const calmRoll = rng.next();
    const calm =
      (tight
        ? lerp(TUNNEL.runMinSec, TUNNEL.runMaxSec, calmRoll) // in a tunnel: quick flips
        : lerp(GEN.runMinSec, lerp(GEN.runMaxSec, GEN.runMaxSecHard, hard), calmRoll)) * speed;
    const windowRoll = rng.next();
    let windowSec = wantGate
      ? lerp(GATES.windowMinSec, GATES.windowMaxSec, windowRoll)
      : this.nextLift
        ? lerp(LIFTS.windowMinSec, LIFTS.windowMaxSec, windowRoll)
        : lerp(GEN.overlapMinSec, lerp(GEN.overlapMaxSec, GEN.overlapMaxSecHard, hard), windowRoll);

    // Maybe a NO-FLIP ZONE between the window and the end hazard: the
    // platform carries on looking safe, but you must flip before the zone.
    // (Not with lifts or gates: one challenge at a time.)
    const zoneRoll = rng.next();
    const zoneLengthRoll = rng.next();
    const wantZone =
      !liftPlan && !wantGate && !wantCrumble && !tight && !this.nextLift &&
      score >= NOFLIP.fromScore && zoneRoll < lerp(NOFLIP.chanceEasy, NOFLIP.chanceHard, hard);
    const zoneMax = lerp(NOFLIP.lengthMaxSecEasy, NOFLIP.lengthMaxSecHard, hard); // zones grow as it gets harder
    const zoneLength = wantZone ? lerp(NOFLIP.lengthMinSec, zoneMax, zoneLengthRoll) * speed : 0;
    // A zone gets a long window before it: time to see it coming and react.
    if (wantZone) windowSec = lerp(NOFLIP.windowMinSec, NOFLIP.windowMaxSec, windowRoll);
    const window = windowSec * speed;

    // The zone runs right up to the danger. It also has to be at least as
    // long as the usual safety gap before that danger (so a flip just
    // before the zone still clears a wall), but the two aren't added.
    const zoneSpan = wantZone ? Math.max(zoneLength, clearance) : 0;
    // With a zone, the window ends a moment before it (a flip can happen a
    // frame late), so add that moment rather than shortening the window.
    const lag = wantZone ? flipLag(speed) : 0;
    const tail = wantZone ? lag + zoneSpan : clearance; // from the window's end to the danger
    let overlapOut = window + tail; // the next stretch must reach back this far
    let end = start + arrive + air + calm + overlapOut;
    const lockFrom = end - zoneSpan; // where the zone starts
    const flipWindow: FlipWindow = {
      from: end - overlapOut,
      to: end - tail,
      endsAt,
      naiveFrom: end - overlapOut,
    };
    if (wantZone) flipWindow.lockedFrom = lockFrom;

    // CRUMBLING: the window must close before the platform falls, even for
    // a runner who landed as EARLY as possible (their timer started first).
    // And it can't open before the LATEST possible landing.
    let crumbleSec = 0;
    if (wantCrumble) {
      const flightMin = speed * 0.98 * Math.sqrt((2 * travelInMin) / PLAYER.gravity); // shortest jump in
      const earliestLanding = this.heldWindow.from + flightMin;
      const latestLanding = start + arrive + air; // (`air` already has a safety margin)
      const delay = lerp(
        lerp(CRUMBLE.delayMinSecEasy, CRUMBLE.delayMinSecHard, hard),
        lerp(CRUMBLE.delayMaxSecEasy, CRUMBLE.delayMaxSecHard, hard),
        crumbleDelayRoll,
      );
      const deadline = earliestLanding + delay * speed - flipLag(speed) - CRUMBLE.marginSec * speed;
      const fit = Math.min(window, deadline - latestLanding);
      if (fit >= GEN.overlapMinSec * speed) {
        // It fits: the window ends at the deadline, and the platform carries
        // on a little further, looking safe (it falls before you get there).
        crumbleSec = delay;
        flipWindow.to = deadline;
        flipWindow.from = flipWindow.naiveFrom = deadline - fit;
        end = deadline + CRUMBLE.lookSafeSec * speed;
        overlapOut = end - flipWindow.from;
      }
    }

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
    const [bandMin, bandMax] = rowBand(row, tight);
    const fitsInLane = lane === 'bottom' ? lowered <= bandMax : lowered >= bandMin;
    const wantStep = rng.next() < stepChance;
    const stepX = rng.range(calmFrom, calmTo);

    // With edge spikes, the last slab carries on under them (one piece, so
    // there's no seam for the runner to catch on).
    const spikeLength = endsAt === 'spikes' ? edgeLength * speed : 0;
    const slabEnd = end + spikeLength;

    let lastSlab: PlatformData;
    if (wantStep && fitsInLane && !liftPlan && !crumbleSec && !tight && calmTo - calmFrom > 40) {
      pieces.push(this.slab(lane, row, start, stepX - start, surface));
      surface = lowered;
      lastSlab = this.slab(lane, row, stepX, slabEnd - stepX, surface, flipWindow);
    } else {
      lastSlab = this.slab(lane, row, start, slabEnd - start, surface, flipWindow);
    }
    if (crumbleSec) lastSlab.crumbleSec = crumbleSec;
    if (tight) {
      lastSlab.tight = true;
      for (const p of pieces) p.tight = true;
    }
    pieces.push(lastSlab);

    // 4. The end hazard itself, and the no-flip zone leading up to it.
    if (wantZone) pieces.push({ x: lockFrom, y: 0, width: end - lockFrom, height: GAME_HEIGHT, lane, row, kind: 'noflip' });
    if (endsAt === 'wall') pieces.push(this.wall(lane, row, end, wallWidth * speed, surface, wallHeight));
    if (endsAt === 'spikes') pieces.push(this.spikes(lane, row, end, spikeLength, surface));

    // 5. A LIFT: pick where in its swing it starts (its phase) so that a fair
    //    flip window onto it exists, and trim both windows to the safe parts.
    let isLift = false;
    if (liftPlan) {
      const wavelength = liftPlan.periodSec * speed;
      const pit = this.spikes(lane, row, start, end - start, lane === 'bottom' ? GAME_HEIGHT : 0);
      for (let k = 0; k < 12 && !isLift; k++) {
        lastSlab.motion = { amplitude: amp, wavelength, phase: liftPlan.phaseRoll * 2 * Math.PI + (k * Math.PI) / 6 };
        isLift = this.fitLift(lastSlab, pit, flipWindow, speed);
      }
      if (isLift) {
        pieces.push(pit);
      } else {
        // No fair setup found: make it an ordinary platform instead (its
        // height is inside the lift's range, so all distances still hold).
        delete lastSlab.motion;
        surface = rng.range(...rowBand(row));
        lastSlab.y = lane === 'bottom' ? surface : surface - PLATFORM.thickness;
      }
    }

    // 6. A GATE waiting in the PREVIOUS stretch's window: place it now that
    //    the stretch you flip to (this one) exists, and trim the window.
    if (this.heldGateRoll !== null) {
      const gate = this.fitGate(this.heldGateRoll, pieces, surface, lane);
      if (gate) this.held.push(gate);
    }

    // 7. Maybe landing spikes at the start of THIS stretch. They must reach
    //    past where the earliest possible flip from the previous stretch
    //    would land, and the previous window then starts later to match.
    //    (Not on or after a lift, or after a gate: those trim the window themselves.)
    const landingRoll = rng.next();
    const reachRoll = rng.next();
    // (Not after a no-flip zone either: its long window is meant to stay long.)
    const plain = !isLift && !this.heldLift && this.heldGateRoll === null && this.heldWindow.lockedFrom === undefined;
    if (plain && score >= SPIKES.fromScore && landingRoll < lerp(SPIKES.landingChanceEasy, SPIKES.landingChanceHard, hard)) {
      const prev = this.heldWindow;
      // Shortest possible flip across the actual gap between the two surfaces.
      const flightMin = speed * 0.98 * Math.sqrt((2 * travelInMin) / PLAYER.gravity);
      // Land at least this far past the last spike, so your corner never clips one.
      const margin = HALF + 10 + 0.03 * speed;
      // How much of the window's early part the spikes take, limited so the
      // window never gets shorter than the minimum.
      const wanted = lerp(SPIKES.landingReachMinSec, SPIKES.landingReachMaxSec, reachRoll) * speed;
      const allowed = prev.to - prev.from - margin - SPIKES.minWindowSec * speed;
      const reach = Math.min(wanted, allowed);
      if (reach >= 10) {
        const length = flightMin + reach; // the earliest flip would land `reach` into the spikes
        pieces.push(this.spikes(lane, row, start, length, startSurface));
        prev.from = start + reach + margin; // so the window now starts here
      }
    }

    // 8. The previous stretch is now final: hand it out. Hold this one back.
    this.released.push(...this.held);
    this.held = pieces;
    this.heldStart = start;
    this.heldWindow = flipWindow;
    this.heldSlab = lastSlab;
    this.heldLo = isLift ? surface - amp : surface;
    this.heldHi = isLift ? surface + amp : surface;
    this.heldLift = isLift;
    this.heldGateRoll = wantGate ? gateWhere : null;

    this.lastEnd = end;
    this.lastLane = lane;
    this.nextOverlap = overlapOut;
  }

  // LIFT CHECK. With the lift's motion set, test-fly flips from the
  // previous stretch onto it. Keep the longest safe run of flip moments as
  // the previous window. Then the lift's own window must end before it
  // carries a rider into the pit. Returns false if either is too short.
  private fitLift(lift: PlatformData, pit: PlatformData, own: FlipWindow, speed: number): boolean {
    const min = MIN_SAFE_SEC * speed;
    const prev = this.heldWindow;
    const arrival = this.safeFlips(prev.from, prev.to, [...this.held.filter((p) => p.kind === 'platform' || p.kind === 'wall'), lift], [...this.held.filter((p) => p.kind === 'spikes' || p.kind === 'gate'), pit], 0);
    if (!arrival || arrival.to - arrival.from < min) return false;

    // From the first possible landing, how far can you ride before the pit?
    const m = lift.motion!;
    const surfaceAt = (x: number) => {
      const y = lift.y + motionOffset(m, cameraWhenAt(x));
      return lift.lane === 'bottom' ? y : y + lift.height;
    };
    const inPit = (x: number) => (lift.lane === 'bottom' ? surfaceAt(x) > FLOOR_PIT_LINE - 4 : surfaceAt(x) < CEILING_PIT_LINE + 4);
    let deadAt = Infinity;
    for (let x = arrival.firstLanding; x <= own.to + HALF; x += 4) {
      if (inPit(x)) {
        deadAt = x;
        break;
      }
    }
    // Flipping off must happen a bit before the pit (a frame or two of reaction).
    const ownTo = Math.min(own.to, deadAt - HALF - flipLag(speed));
    if (ownTo - own.from < min) return false;

    prev.from = prev.naiveFrom = arrival.from;
    prev.to = arrival.to;
    own.to = ownTo;
    return true;
  }

  // GATE CHECK. Put a sweeping gate in the held stretch's window, timed so
  // that when you reach it, it's either in the lane you're flipping TO (wait
  // until you've passed it) or in your own lane (flip before it). Then
  // test-fly the window and keep the longest safe part. Returns the gate,
  // or null if no fair window is left (then there's simply no gate).
  private fitGate(whereRoll: number, nextPieces: PlatformData[], nextSurface: number, nextLane: Lane): PlatformData | null {
    const w = this.heldWindow;
    const s = this.heldSlab;
    const speed = speedAt(w.from - PLAYER.x);
    const min = MIN_SAFE_SEC * speed;

    // The runner's center in each lane, and the sweep between them.
    const heldSurface = this.heldLo;
    const topSurface = s.lane === 'top' ? heldSurface : nextSurface;
    const bottomSurface = s.lane === 'bottom' ? heldSurface : nextSurface;
    const topCenter = topSurface + HALF;
    const bottomCenter = bottomSurface - HALF;
    const amplitude = (bottomCenter - topCenter) / 2;
    const middle = (bottomCenter + topCenter) / 2;
    const wavelength = ((2 * Math.PI * amplitude) / GATES.maxSpeed) * speed;

    const x = lerp(w.from + 0.3 * (w.to - w.from), w.from + 0.65 * (w.to - w.from), whereRoll);
    // Where is it when your front edge reaches it? Even roll = your target lane, odd = your own lane.
    const inTargetLane = whereRoll < 0.5;
    const targetCenter = (nextLane === 'top') === inTargetLane ? topCenter : bottomCenter;
    const arriveCam = cameraWhenAt(x - HALF);
    const wantSin = (targetCenter - middle) / amplitude; // +1 = bottom, -1 = top
    const basePhase = Math.asin(Math.max(-1, Math.min(1, wantSin))) - (2 * Math.PI * arriveCam) / wavelength;

    const gate: PlatformData = {
      x,
      y: middle - GATES.height / 2,
      width: GATES.width,
      height: GATES.height,
      lane: s.lane,
      row: s.row,
      kind: 'gate',
      motion: { amplitude, wavelength, phase: basePhase },
    };
    const solids = [...this.held, ...nextPieces].filter((p) => p.kind === 'platform' || p.kind === 'wall');
    const hazards = [...this.held, ...nextPieces].filter((p) => p.kind === 'spikes' || p.kind === 'gate');
    // (Each test run starts before the window, so it also checks you can run
    // past the gate when you flip late.)
    const safe = this.safeFlips(w.from, w.to, solids, [...hazards, gate], x + GATES.width + HALF + 10, w.from - 40);
    if (!safe || safe.to - safe.from < min) return null;
    w.from = w.naiveFrom = safe.from;
    w.to = safe.to;
    return gate;
  }

  // TEST-FLYING. Try flipping from the held stretch at many moments between
  // `from` and `to`, using the same physics as the test robot. Each try
  // must land cleanly (no bumps, no spikes, no gates) and stay safe until
  // `until`. Returns the longest unbroken run of safe flip moments, trimmed
  // at the end by a frame or two (the robot, like a person, flips a moment
  // after deciding to), plus where the earliest of them lands.
  private safeFlips(from: number, to: number, solids: PlatformData[], hazards: PlatformData[], until: number, runFrom = Infinity) {
    const speed = speedAt(from - PLAYER.x);
    const stepX = 8;
    let best: { from: number; to: number; firstLanding: number } | null = null;
    let run: { from: number; to: number; firstLanding: number } | null = null;
    for (let x = from; x <= to + 0.001; x += stepX) {
      const landing = this.testFlip(x, solids, hazards, until, Math.min(runFrom, x - 40));
      if (landing === null) {
        run = null;
        continue;
      }
      if (!run) run = { from: x, to: x, firstLanding: landing };
      run.to = x;
      if (!best || run.to - run.from > best.to - best.from) best = { ...run };
    }
    if (!best) return null;
    best.to -= flipLag(speed);
    return best;
  }

  // One test flight: run on the held stretch, flip at `flipX`, and see what
  // happens. Returns where it landed, or null if it was not safe.
  private testFlip(flipX: number, solidData: PlatformData[], hazardData: PlatformData[], until: number, runFrom: number): number | null {
    const solids = solidData.map(toPiece);
    const hazards = hazardData.map(toPiece);
    const slab = solids.find((p) => p.x === this.heldSlab.x && p.y === this.heldSlab.y && p.kind === 'platform')!;
    // Start a whole number of steps before the flip (back to about
    // `runFrom`), so the runner arrives exactly at `flipX`, not a step after.
    let startX = flipX;
    while (startX > runFrom) startX -= speedAt(cameraWhenAt(startX)) * STEP;
    let camX = cameraWhenAt(startX);
    movePieces(solids, camX);
    movePieces(hazards, camX);
    const dir: 1 | -1 = slab.lane === 'bottom' ? 1 : -1;
    const r: Runner = {
      x: startX,
      y: dir === 1 ? slab.y - HALF : slab.y + slab.height + HALF,
      vy: 0,
      dir,
      grounded: true,
      riding: slab,
    };
    let flipped = false;
    let landedAt: number | null = null;
    for (let i = 0; i < 400; i++) {
      camX += speedAt(camX) * STEP;
      movePieces(solids, camX);
      movePieces(hazards, camX);
      if (!flipped && r.grounded && r.x >= flipX - 0.5) {
        flip(r);
        flipped = true;
      }
      const { bumped, death } = stepRunner(r, solids, hazards, camX, 3); // gates and pits count 3px early, to be safe
      if (bumped || death) return null;
      if (flipped && r.grounded && landedAt === null) landedAt = r.x;
      if (landedAt !== null && r.x >= Math.max(landedAt + 30, until)) return landedAt;
    }
    return null; // never landed
  }

  // Decide which row the NEXT stretch uses, where its surface starts and
  // whether it's a lift. `lane`/`row`/`lift` describe the stretch before it.
  private planNext(lane: Lane, row: Row, distance: number, lift: boolean, tight = false): void {
    const rng = this.rng;
    const nextLane: Lane = lane === 'bottom' ? 'top' : 'bottom';
    const sectionRoll = rng.next();
    const lengthRoll = rng.next();
    const middleRoll = rng.next();
    const liftRoll = rng.next();
    const ampRoll = rng.next();
    const phaseRoll = rng.next();
    const tunnelRoll = rng.next();
    const tunnelLengthRoll = rng.next();

    // Maybe start a TUNNEL (not during a three-row section, or next to a lift).
    const tunnelChance = lerp(TUNNEL.chanceEasy, TUNNEL.chanceHard, difficultyAt(distance));
    if (
      this.tunnelLeft === 0 && this.sectionLeft === 0 && row !== 'middle' && !lift &&
      scoreAt(distance) >= TUNNEL.fromScore && tunnelRoll < tunnelChance
    ) {
      this.tunnelLeft = Math.round(lerp(TUNNEL.stretchesMin, TUNNEL.stretchesMax, tunnelLengthRoll));
    }
    if (this.tunnelLeft > 0) {
      // In a tunnel: floor or ceiling only, from the tight bands.
      this.tunnelLeft--;
      const next: Row = nextLane === 'bottom' ? 'floor' : 'ceiling';
      this.nextRow = next;
      this.nextTight = true;
      this.nextSurface = rng.range(...rowBand(next, true));
      this.nextLift = null;
      return;
    }
    this.nextTight = false;

    // Maybe start a three-row section (more often as it gets harder).
    const chance = lerp(MIDDLE.sectionChanceEasy, MIDDLE.sectionChanceHard, difficultyAt(distance));
    if (this.sectionLeft === 0 && scoreAt(distance) >= MIDDLE.fromScore && sectionRoll < chance) {
      this.sectionLeft = Math.round(lerp(MIDDLE.stretchesMin, MIDDLE.stretchesMax, lengthRoll));
    }

    // Normally: the floor or the ceiling. In a section: usually the middle,
    // but never twice in a row (two middle platforms can't stack), and never
    // straight after a tunnel (it would sit inside the tunnel's narrow gap).
    let next: Row = nextLane === 'bottom' ? 'floor' : 'ceiling';
    if (this.sectionLeft > 0) {
      this.sectionLeft--;
      if (row !== 'middle' && !lift && !tight && middleRoll < MIDDLE.takeChance) next = 'middle';
    }
    this.nextRow = next;

    // Maybe make it a lift: only on the floor or ceiling, and not right
    // after another lift or next to the middle row.
    const liftChance = lerp(LIFTS.chanceEasy, LIFTS.chanceHard, difficultyAt(distance));
    const canLift = next !== 'middle' && row !== 'middle' && !lift;
    if (canLift && scoreAt(distance) >= LIFTS.fromScore && liftRoll < liftChance) {
      const amplitude = lerp(LIFTS.amplitudeMin, LIFTS.amplitudeMax, ampRoll);
      // Its middle position: the far end of its swing sinks just past the pit's spike line.
      this.nextSurface =
        next === 'floor' ? FLOOR_PIT_LINE + LIFTS.sinkPast - amplitude : CEILING_PIT_LINE - LIFTS.sinkPast + amplitude;
      // A full swing covers 4 x amplitude; this keeps its top speed at maxSpeed.
      this.nextLift = { amplitude, periodSec: (2 * Math.PI * amplitude) / LIFTS.maxSpeed, phaseRoll };
    } else {
      const [min, max] = rowBand(next);
      this.nextSurface = rng.range(min, max);
      this.nextLift = null;
    }
  }

  // A normal platform slab. `surfaceY` is the side you run on: the top edge
  // of a floor platform, or the bottom edge of a ceiling platform.
  private slab(lane: Lane, row: Row, x: number, width: number, surfaceY: number, flipWindow?: FlipWindow): PlatformData {
    const height = PLATFORM.thickness;
    const y = lane === 'bottom' ? surfaceY : surfaceY - height;
    return { x, y, width, height, lane, row, kind: 'platform', flipWindow };
  }

  // A wall: a taller block sticking out `rise` pixels past the running
  // surface, joined to the slab so you can't slip under or over it.
  private wall(lane: Lane, row: Row, x: number, width: number, surfaceY: number, rise: number): PlatformData {
    const height = PLATFORM.thickness + rise;
    const y = lane === 'bottom' ? surfaceY - rise : surfaceY - PLATFORM.thickness;
    return { x, y, width, height, lane, row, kind: 'wall' };
  }

  // The deadly zone of a spike strip, on the running side of a surface.
  // (A lift's pit is a spike strip whose "surface" is the screen's edge.)
  private spikes(lane: Lane, row: Row, x: number, width: number, surfaceY: number): PlatformData {
    const height = SPIKES.hitHeight;
    const y = lane === 'bottom' ? surfaceY - height : surfaceY;
    return { x, y, width, height, lane, row, kind: 'spikes' };
  }
}

// Where the screen has scrolled to when the runner's center is at `x`.
// The runner sits PLAYER.x in from the left edge, plus one step's travel
// (it moves just after the screen does each step).
function cameraWhenAt(x: number): number {
  return x - PLAYER.x - speedAt(x - PLAYER.x) * STEP;
}

// A frame and a half of travel, plus a little: how much later than planned
// a flip can actually happen.
function flipLag(speed: number): number {
  return (speed / 60) * 1.5 + 4;
}

// A range of surface heights: [highest on screen, lowest on screen].
type Range = [number, number];

// The biggest and smallest distance between two surfaces that each move
// within a range. (The two never overlap: they're on opposite sides.)
function farthest(a: Range, b: Range): number {
  return Math.max(Math.abs(a[1] - b[0]), Math.abs(b[1] - a[0]));
}
function nearest(a: Range, b: Range): number {
  return Math.max(a[0] - b[1], b[0] - a[1]);
}

// The range of surface heights for each row: [highest, lowest].
// The range of surface heights for a row (`tight` = inside a tunnel).
function rowBand(row: Row, tight = false): [number, number] {
  if (tight && row === 'floor') return [TUNNEL.bottomSurfaceMin, TUNNEL.bottomSurfaceMax];
  if (tight && row === 'ceiling') return [TUNNEL.topSurfaceMin, TUNNEL.topSurfaceMax];
  if (row === 'floor') return [LANES.bottomSurfaceMin, LANES.bottomSurfaceMax];
  if (row === 'ceiling') return [LANES.topSurfaceMin, LANES.topSurfaceMax];
  return [MIDDLE.surfaceMin, MIDDLE.surfaceMax];
}

// How far the runner travels sideways while flipping a vertical distance
// `travel`. Physics: time to fall a distance d is sqrt(2d / gravity).
function flightDistance(speed: number, travel: number): number {
  const seconds = Math.sqrt((2 * travel) / PLAYER.gravity);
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
