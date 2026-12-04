import Phaser from 'phaser';
import { COLORS } from '../config';
import { LevelGenerator, type PlatformData } from '../level/LevelGenerator';

// Turns the level designer's list of rectangles into solid, visible
// platforms, and removes ones that have scrolled away behind the screen.
// (WHERE platforms go is decided in level/LevelGenerator.ts.)
export class PlatformSpawner {
  private level: LevelGenerator;

  constructor(
    private scene: Phaser.Scene,
    private group: Phaser.Physics.Arcade.StaticGroup,
    seed: number,
  ) {
    this.level = new LevelGenerator(seed);
  }

  get startSurfaceY(): number {
    return this.level.startSurfaceY;
  }

  // Build everything up to `rightEdgeX` (plus a bit, so nothing pops in on screen).
  fillUpTo(rightEdgeX: number): void {
    for (const p of this.level.generateUpTo(rightEdgeX + 200)) this.addPlatform(p);
  }

  // Delete platforms that are fully off the left side of the screen,
  // so the game doesn't slowly fill up memory.
  removeBehind(leftEdgeX: number): void {
    for (const child of [...this.group.getChildren()]) {
      const rect = child as Phaser.GameObjects.Rectangle;
      if (rect.x + rect.width / 2 < leftEdgeX - 50) rect.destroy();
    }
  }

  private addPlatform(p: PlatformData): void {
    // Rectangles are positioned by their center, so shift by half the size.
    const rect = this.scene.add
      .rectangle(p.x + p.width / 2, p.y + p.height / 2, p.width, p.height, COLORS.platformFill)
      .setStrokeStyle(2, COLORS.platformEdge);
    // Keep the designer's notes on the rectangle (useful for debugging/testing).
    rect.setData({ kind: p.kind, flipWindow: p.flipWindow });
    this.group.add(rect); // adding to a static group makes it solid
  }
}
