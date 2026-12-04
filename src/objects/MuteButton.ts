import Phaser from 'phaser';
import { COLORS } from '../config';
import { sfx } from '../utils/sfx';

// A speaker icon you can tap to turn sound on and off.
// Drawn with simple shapes: sound waves when on, an X when muted.
// Pressing M on a keyboard does the same thing.
export class MuteButton {
  // An invisible square that catches taps. It's bigger than the icon,
  // because small targets are hard to hit with a thumb.
  readonly hitArea: Phaser.GameObjects.Zone;
  private icon: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.icon = scene.add.graphics({ x, y }).setScrollFactor(0).setDepth(20);
    this.hitArea = scene.add.zone(x, y, 56, 56).setScrollFactor(0).setInteractive({ useHandCursor: true });

    this.hitArea.on('pointerdown', () => this.toggle());
    scene.input.keyboard?.on('keydown-M', () => this.toggle());
    this.draw();
  }

  // True if this tap landed on the button, so the screen behind it
  // can ignore it (otherwise muting would also start the game).
  wasTapped(objectsUnderPointer: Phaser.GameObjects.GameObject[]): boolean {
    return objectsUnderPointer.includes(this.hitArea);
  }

  private toggle(): void {
    sfx.toggleMute();
    this.draw();
  }

  private draw(): void {
    const muted = sfx.isMuted();
    const color = muted ? 0x7d84b2 : 0xe8ecff; // dimmer when muted
    const g = this.icon.clear();

    // Speaker: a small box plus a cone.
    g.fillStyle(color, 1);
    g.fillRect(-13, -5, 6, 10);
    g.fillTriangle(-8, 0, 1, -10, 1, 10);
    g.fillRect(-8, -5, 9, 10);

    g.lineStyle(2.5, muted ? COLORS.danger : color, 1);
    if (muted) {
      // An X to the right of the speaker.
      g.lineBetween(6, -6, 15, 6);
      g.lineBetween(6, 6, 15, -6);
    } else {
      // Two curved sound waves.
      g.beginPath();
      g.arc(2, 0, 6, -0.9, 0.9);
      g.strokePath();
      g.beginPath();
      g.arc(2, 0, 11, -0.9, 0.9);
      g.strokePath();
    }
  }
}
