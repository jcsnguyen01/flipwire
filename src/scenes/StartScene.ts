import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, PLAYER } from '../config';
import { IMAGE_SCALE, setupCamera, textStyle } from '../utils/display';
import { MuteButton } from '../objects/MuteButton';
import { sfx } from '../utils/sfx';
import { loadHighScore } from '../utils/storage';
import { makeTextures } from '../utils/textures';

// The title screen. It shows the name, a little runner that demonstrates
// the gravity flip, your best score, and waits for a tap.
export class StartScene extends Phaser.Scene {
  private background!: Phaser.GameObjects.TileSprite;
  private starting = false;

  constructor() {
    super('Start');
  }

  create(): void {
    makeTextures(this);
    setupCamera(this);
    const cx = GAME_WIDTH / 2;

    this.background = this.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'bgdot')
      .setTileScale(IMAGE_SCALE)
      .setOrigin(0);

    // Title
    this.add
      .text(cx, 150, 'FLIPWIRE', textStyle(84, COLORS.text, true))
      .setOrigin(0.5)
      .setLetterSpacing(10);
    this.add
      .text(cx, 218, 'Tap to flip gravity.  Don’t fall.', textStyle(20, COLORS.textDim))
      .setOrigin(0.5);

    // A glowing "wire" with a runner that flips over and under it:
    // a tiny demo of how the game plays.
    const wireY = 300;
    this.add.rectangle(cx, wireY, 360, 4, COLORS.platformEdge);
    const half = PLAYER.size / 2 + 2; // runner sits just above or below the wire
    const runner = this.add.image(cx, wireY - half, 'player').setScale(IMAGE_SCALE);
    this.time.addEvent({
      delay: 900,
      loop: true,
      callback: () => {
        const goingDown = runner.y < wireY;
        runner.setFlipY(goingDown); // upside down when hanging under the wire
        this.tweens.add({ targets: runner, y: goingDown ? wireY + half : wireY - half, duration: 160, ease: 'Quad.easeIn' });
      },
    });

    // "Tap to start", gently pulsing so it reads as the thing to do.
    const prompt = this.add
      .text(cx, 400, 'TAP TO START', textStyle(26, COLORS.textAccent, true))
      .setOrigin(0.5)
      .setLetterSpacing(4);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const best = loadHighScore();
    if (best > 0) {
      this.add
        .text(cx, 448, `BEST ${best}`, textStyle(18, COLORS.textDim))
        .setOrigin(0.5);
    }

    // Sound on/off, bottom right.
    const mute = new MuteButton(this, GAME_WIDTH - 40, GAME_HEIGHT - 40);

    // Tap anywhere (except the mute button) or press Space to begin.
    this.starting = false;
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!mute.wasTapped(over)) this.startGame();
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.startGame());
  }

  update(_time: number, delta: number): void {
    // Drift the dots slowly so the title screen feels alive.
    this.background.tilePositionX += 0.04 * delta;
  }

  private startGame(): void {
    if (this.starting) return; // ignore extra taps while switching screens
    this.starting = true;
    sfx.start();
    this.scene.start('Game'); // closes this screen and opens the gameplay
  }
}
