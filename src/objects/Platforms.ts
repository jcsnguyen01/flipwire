import Phaser from 'phaser';
import { COLORS, SPIKES } from '../config';
import { LevelGenerator, type PlatformData } from '../level/LevelGenerator';

// Turns the level designer's list of rectangles into solid, visible
// platforms, and removes ones that have scrolled away behind the screen.
// (WHERE platforms go is decided in level/LevelGenerator.ts.)
export class PlatformSpawner {
  private level: LevelGenerator;
  // Moving platforms currently in the world (GameScene moves them each frame).
  moving: Phaser.GameObjects.Rectangle[] = [];

  constructor(
    private scene: Phaser.Scene,
    private group: Phaser.Physics.Arcade.StaticGroup, // solid: platforms and walls
    private hazards: Phaser.Physics.Arcade.StaticGroup, // deadly: spikes
    seed: number,
  ) {
    this.level = new LevelGenerator(seed);
  }

  get startSurfaceY(): number {
    return this.level.startSurfaceY;
  }

  // Build everything up to `rightEdgeX` (plus a bit, so nothing pops in on screen).
  fillUpTo(rightEdgeX: number): void {
    for (const p of this.level.generateUpTo(rightEdgeX + 200)) {
      if (p.kind === 'spikes') this.addSpikes(p);
      else this.addPlatform(p);
    }
  }

  // Delete platforms that are fully off the left side of the screen,
  // so the game doesn't slowly fill up memory.
  removeBehind(leftEdgeX: number): void {
    for (const child of [...this.group.getChildren(), ...this.hazards.getChildren()]) {
      const obj = child as Phaser.GameObjects.Rectangle | Phaser.GameObjects.Zone;
      if (obj.x + obj.width / 2 < leftEdgeX - 50) {
        (obj.getData('decor') as Phaser.GameObjects.Graphics | undefined)?.destroy(); // stripes or spike drawing
        obj.destroy();
      }
    }
    this.moving = this.moving.filter((r) => r.active); // forget destroyed ones
  }

  private addPlatform(p: PlatformData): void {
    const isWall = p.kind === 'wall';
    // Walls are violet; middle-row platforms get a mint edge so a three-row
    // section is easy to spot; everything else is the normal cyan.
    const edge = isWall ? COLORS.wallEdge : p.row === 'middle' ? COLORS.middleEdge : COLORS.platformEdge;
    // Rectangles are positioned by their center, so shift by half the size.
    const rect = this.scene.add
      .rectangle(p.x + p.width / 2, p.y + p.height / 2, p.width, p.height, isWall ? COLORS.wallFill : COLORS.platformFill)
      .setStrokeStyle(2, edge);
    // Keep the designer's notes on the rectangle (useful for debugging/testing).
    rect.setData({ kind: p.kind, flipWindow: p.flipWindow });
    if (isWall) rect.setData('decor', this.drawWallDecor(p));
    if (p.motion) {
      // Remember its middle position; GameScene slides it from there.
      rect.setData({ motion: p.motion, baseY: p.y });
      rect.setData('decor', this.drawRails(p));
      this.moving.push(rect);
    }
    this.group.add(rect); // adding to a static group makes it solid
  }

  // Spikes: an invisible deadly zone (for physics) plus a row of pink
  // triangles (what you see). The triangles are drawn a little taller than
  // the zone, so a near miss never looks like it should have counted.
  private addSpikes(p: PlatformData): void {
    const zone = this.scene.add.zone(p.x + p.width / 2, p.y + p.height / 2, p.width, p.height);
    this.hazards.add(zone); // touching anything in `hazards` = game over (see GameScene)

    const g = this.scene.add.graphics();
    const pointsUp = p.lane === 'bottom'; // floor spikes point up, ceiling spikes point down
    const surfaceY = pointsUp ? p.y + p.height : p.y;
    const tipY = pointsUp ? surfaceY - SPIKES.drawHeight : surfaceY + SPIKES.drawHeight;
    const teeth = Math.max(1, Math.round(p.width / SPIKES.toothWidth));
    const tooth = p.width / teeth;

    g.fillStyle(COLORS.danger, 1);
    for (let i = 0; i < teeth; i++) {
      const left = p.x + i * tooth;
      g.fillTriangle(left, surfaceY, left + tooth, surfaceY, left + tooth / 2, tipY);
    }
    // A thin bright line along the base, so the strip reads as one hazard.
    g.lineStyle(2, COLORS.danger, 1);
    g.lineBetween(p.x, surfaceY, p.x + p.width, surfaceY);
    zone.setData('decor', g);
  }

  // Faint guide rails at both ends of a moving platform, as tall as the
  // distance it travels, so you can see it moves and how far.
  private drawRails(p: PlatformData): Phaser.GameObjects.Graphics {
    const a = p.motion!.amplitude;
    const top = p.y - a;
    const bottom = p.y + p.height + a;
    const g = this.scene.add.graphics().setDepth(-2); // behind the platforms
    for (const x of [p.x + 10, p.x + p.width - 10]) {
      g.lineStyle(3, COLORS.movingRail, 0.45).lineBetween(x, top, x, bottom);
      g.lineStyle(3, COLORS.movingRail, 0.9); // small caps at each end
      g.lineBetween(x - 7, top, x + 7, top);
      g.lineBetween(x - 7, bottom, x + 7, bottom);
    }
    return g;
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
