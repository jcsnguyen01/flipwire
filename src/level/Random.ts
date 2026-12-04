// SEEDED RANDOM NUMBERS
//
// Computers can't really "roll dice". They run a formula that produces
// numbers which LOOK random. The formula needs a starting number, the
// "seed". Same seed → exactly the same sequence of numbers, every time,
// on every device. That's what lets two players get the identical level.
//
// This formula is called "Mulberry32": tiny, fast, and plenty random for a game.
export class Random {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0; // ">>> 0" keeps it a whole, positive 32-bit number
  }

  // A number from 0 (included) up to 1 (not included), like Math.random().
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // A number anywhere between min and max.
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  // A fresh, unpredictable seed for a normal (non-daily) run.
  static newSeed(): number {
    return Math.floor(Math.random() * 4294967296);
  }
}
