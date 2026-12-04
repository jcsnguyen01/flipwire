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
      if (rect.x + rect.width / 2 < leftEdgeX - 50) {
        (rect.getData('decor') as Phaser.GameObjects.Graphics | undefined)?.destroy(); // a wall's stripes
        rect.destroy();
      }
    }
  }

  private addPlatform(p: PlatformData): void {
    const isWall = p.kind === 'wall';
    // Rectangles are positioned by their center, so shift by half the size.
    const rect = this.scene.add
      .rectangle(p.x + p.width / 2, p.y + p.height / 2, p.width, p.height, isWall ? COLORS.wallFill : COLORS.platformFill)
      .setStrokeStyle(2, isWall ? COLORS.wallEdge : COLORS.platformEdge);
    // Keep the designer's notes on the rectangle (useful for debugging/testing).
    rect.setData({ kind: p.kind, flipWindow: p.flipWindow });
    if (isWall) rect.setData('decor', this.drawWallDecor(p));
    this.group.add(rect); // adding to a static group makes it solid
  }

  // Warning stripes and a bright front face, drawn on top of a wall.
  private drawWallDecor(p: PlatformData): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics({ x: p.x, y: p.y });
    const { width: w, height: h } = p;

    // Diagonal "/" stripes. Each one is the line x + y = k; we work out
    // where it enters and leaves the box so it never spills outside.
    g.lineStyle(3, COLORS.wallEdge, 0.35);
    for (let k = 10; k < w + h; k += 14) {
      const x1 = Math.max(0, k - h); // where the line starts (bottom or left edge)
      const x2 = Math.min(w, k); // where it ends (right or top edge)
      g.lineBetween(x1, k - x1, x2, k - x2);
    }

    // The side you'd crash into: a brighter, thicker edge.
    g.lineStyle(3, COLORS.wallFace, 1);
    g.lineBetween(0, 0, 0, h);
    return g;
  }
}
