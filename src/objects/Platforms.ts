import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, SPIKES } from '../config';
import { LevelGenerator, type PlatformData } from '../level/LevelGenerator';
import { themeAtX } from '../utils/theme';

// Turns the level designer's list of rectangles into solid, visible
// platforms, and removes ones that have scrolled away behind the screen.
// (WHERE platforms go is decided in level/LevelGenerator.ts.)
export class PlatformSpawner {
  private level: LevelGenerator;
  // Moving things currently in the world: lifts (solid rectangles) and
  // gates (deadly zones). GameScene moves them each frame.
  moving: (Phaser.GameObjects.Rectangle | Phaser.GameObjects.Zone)[] = [];
  // Crumbling platforms currently in the world (GameScene times and drops them).
  crumbling: Phaser.GameObjects.Rectangle[] = [];
  // No-flip zones currently in the world (GameScene checks them each frame).
  noFlipZones: { from: number; to: number; look: Phaser.GameObjects.Graphics }[] = [];

  constructor(
    private scene: Phaser.Scene,
    private group: Phaser.Physics.Arcade.StaticGroup, // solid: platforms and walls
    private hazards: Phaser.Physics.Arcade.StaticGroup, // deadly: spikes and gates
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
      else if (p.kind === 'gate') this.addGate(p);
      else if (p.kind === 'noflip') this.addNoFlipZone(p);
      else this.addPlatform(p);
    }
  }

  // Delete platforms that are fully off the left side of the screen,
  // so the game doesn't slowly fill up memory.
  removeBehind(leftEdgeX: number): void {
    for (const child of [...this.group.getChildren(), ...this.hazards.getChildren()]) {
      const obj = child as Phaser.GameObjects.Rectangle | Phaser.GameObjects.Zone;
      if (obj.x + obj.width / 2 < leftEdgeX - 50) {
        (obj.getData('decor') as Phaser.GameObjects.Graphics | undefined)?.destroy(); // stripes, spikes or rails
        (obj.getData('fill') as Phaser.GameObjects.Graphics | undefined)?.destroy(); // a tunnel's wall
        const skin = obj.getData('skin') as Phaser.GameObjects.Graphics | undefined; // a gate's drawing
        if (skin) this.scene.tweens.killTweensOf(skin);
        skin?.destroy();
        obj.destroy();
      }
    }
    this.moving = this.moving.filter((r) => r.active); // forget destroyed ones
    this.crumbling = this.crumbling.filter((r) => r.active);
    this.noFlipZones = this.noFlipZones.filter((z) => {
      if (z.to >= leftEdgeX - 50) return true;
      z.look.destroy();
      return false;
    });
  }

  // The no-flip zone the runner's center is in right now, if any.
  noFlipZoneAt(x: number): { from: number; to: number; look: Phaser.GameObjects.Graphics } | undefined {
    return this.noFlipZones.find((z) => x >= z.from && x <= z.to);
  }

  private addPlatform(p: PlatformData): void {
    const isWall = p.kind === 'wall';
    // Colors come from the world (theme) this piece is in. Walls get their
    // own obstacle color; middle-row platforms get a different edge so a
    // three-row section is easy to spot.
    const t = themeAtX(p.x);
    const edge = isWall ? t.wallEdge : p.row === 'middle' ? t.middleEdge : t.platformEdge;
    // Rectangles are positioned by their center, so shift by half the size.
    const rect = this.scene.add
      .rectangle(p.x + p.width / 2, p.y + p.height / 2, p.width, p.height, isWall ? t.wallFill : t.platformFill)
      .setStrokeStyle(2, edge);
    // Keep the designer's notes on the rectangle (useful for debugging/testing).
    rect.setData({ kind: p.kind, flipWindow: p.flipWindow, lane: p.lane });
    if (isWall) rect.setData('decor', this.drawWallDecor(p));
    if (p.tight && !isWall) rect.setData('fill', this.drawTunnelWall(p, t.platformFill, edge));
    if (p.crumbleSec) {
      rect.setStrokeStyle(2, edge, 0.6); // a slightly faded edge...
      rect.setData({ crumbleSec: p.crumbleSec, homeX: rect.x });
      rect.setData('decor', this.drawCracks(p, edge)); // ...and cracks
      this.crumbling.push(rect);
    }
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

    // Drawn in front of platforms, so a lift sinks INTO its pit's spikes.
    const g = this.scene.add.graphics().setDepth(1);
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

  // A GATE: a pink energy bar that sweeps up and down across both lanes.
  // Deadly like spikes. A faint track shows the whole path it covers.
  private addGate(p: PlatformData): void {
    const cx = p.x + p.width / 2;
    const cy = p.y + p.height / 2;
    const zone = this.scene.add.zone(cx, cy, p.width, p.height);
    zone.setData({ kind: 'gate', motion: p.motion, baseY: p.y });
    this.hazards.add(zone);

    // The track (stays still).
    const a = p.motion!.amplitude;
    const track = this.scene.add.graphics().setDepth(-2);
    track.lineStyle(2, COLORS.gate, 0.3).lineBetween(cx, p.y - a, cx, p.y + p.height + a);
    zone.setData('decor', track);

    // The bar itself, drawn around (0, 0) so GameScene can move it by its y.
    const { width: w, height: h } = p;
    const bar = this.scene.add.graphics({ x: cx, y: cy }).setDepth(1);
    bar.fillStyle(COLORS.gate, 0.25).fillRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 10); // soft glow
    bar.fillStyle(COLORS.gate, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 6);
    bar.fillStyle(COLORS.gateCore, 1).fillRoundedRect(-4, -h / 2 + 8, 8, h - 16, 4); // bright core
    zone.setData('skin', bar);
    this.scene.tweens.add({ targets: bar, alpha: 0.75, duration: 260, yoyo: true, repeat: -1 }); // a gentle buzz
    this.moving.push(zone);
  }

  // A NO-FLIP ZONE: a frosted band across the whole screen, with dashed
  // edges and a lock in the middle. White, so it suits every world, and
  // drawn behind everything else, so it never hides a platform or spikes.
  private addNoFlipZone(p: PlatformData): void {
    const g = this.scene.add.graphics().setDepth(-2.5);
    g.fillStyle(0xffffff, 0.07).fillRect(p.x, 0, p.width, GAME_HEIGHT);

    // Dashed lines down both edges.
    g.lineStyle(2, 0xffffff, 0.45);
    for (const x of [p.x, p.x + p.width]) {
      for (let y = 4; y < GAME_HEIGHT; y += 18) g.lineBetween(x, y, x, y + 10);
    }

    // Padlocks (a rounded body and a curved "shackle" on top): one in the
    // middle and one near the bottom edge, where platforms rarely cover it.
    const cx = p.x + p.width / 2;
    for (const cy of [GAME_HEIGHT / 2, GAME_HEIGHT - 26]) {
      g.fillStyle(0xffffff, 0.4).fillRoundedRect(cx - 11, cy - 4, 22, 18, 4);
      g.lineStyle(4, 0xffffff, 0.4).beginPath().arc(cx, cy - 4, 7, Math.PI, 0).strokePath();
    }

    this.noFlipZones.push({ from: p.x, to: p.x + p.width, look: g });
  }

  // Faint guide rails at both ends of a moving platform, as tall as the
  // distance it travels, so you can see it moves and how far.
  private drawRails(p: PlatformData): Phaser.GameObjects.Graphics {
    const a = p.motion!.amplitude;
    const top = p.y - a;
    const bottom = p.y + p.height + a;
    const rail = themeAtX(p.x).platformEdge;
    const g = this.scene.add.graphics().setDepth(-2); // behind the platforms
    for (const x of [p.x + 10, p.x + p.width - 10]) {
      g.lineStyle(3, rail, 0.45).lineBetween(x, top, x, bottom);
      g.lineStyle(3, rail, 0.9); // small caps at each end
      g.lineBetween(x - 7, top, x + 7, top);
      g.lineBetween(x - 7, bottom, x + 7, bottom);
    }
    return g;
  }

  // A TUNNEL's wall: the platform's back side is filled in all the way to
  // the edge of the screen, with faint lines like stacked blocks, so the
  // floor and ceiling look like they've closed in around you.
  private drawTunnelWall(p: PlatformData, fill: number, lines: number): Phaser.GameObjects.Graphics {
    const top = p.lane === 'bottom' ? p.y + p.height : 0;
    const bottom = p.lane === 'bottom' ? GAME_HEIGHT : p.y;
    const g = this.scene.add.graphics().setDepth(-1); // behind the platform's own outline
    g.fillStyle(fill, 0.95).fillRect(p.x, top, p.width, bottom - top);
    g.lineStyle(2, lines, 0.12);
    for (let y = top + 22; y < bottom; y += 22) g.lineBetween(p.x, y, p.x + p.width, y);
    return g;
  }

  // Cracks across a crumbling platform: little zigzags every ~60 pixels.
  // Drawn from the platform's top-left corner, so GameScene can shake and
  // drop the drawing together with the platform.
  private drawCracks(p: PlatformData, color: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics({ x: p.x, y: p.y });
    const h = p.height;
    g.lineStyle(2, color, 0.55);
    for (let x = 30; x < p.width - 10; x += 60) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 7, h * 0.35);
      g.lineTo(x - 4, h * 0.65);
      g.lineTo(x + 4, h);
      g.strokePath();
    }
    return g;
  }

  // Warning stripes and a bright front face, drawn on top of a wall.
  private drawWallDecor(p: PlatformData): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics({ x: p.x, y: p.y });
    const { width: w, height: h } = p;
    const t = themeAtX(p.x);

    // Diagonal "/" stripes. Each one is the line x + y = k; we work out
    // where it enters and leaves the box so it never spills outside.
    g.lineStyle(3, t.wallEdge, 0.35);
    for (let k = 10; k < w + h; k += 14) {
      const x1 = Math.max(0, k - h); // where the line starts (bottom or left edge)
      const x2 = Math.min(w, k); // where it ends (right or top edge)
      g.lineBetween(x1, k - x1, x2, k - x2);
    }

    // The side you'd crash into: a brighter, thicker edge.
    g.lineStyle(3, t.wallFace, 1);
    g.lineBetween(0, 0, 0, h);
    return g;
  }
}
