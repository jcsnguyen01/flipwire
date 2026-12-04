import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { MuteButton } from '../objects/MuteButton';
import { setupCamera, textStyle } from '../utils/display';
import { sfx } from '../utils/sfx';

// The pause screen. Like the game over screen, it sits ON TOP of the game
// scene, which is frozen underneath (Phaser's scene.pause stops its
// physics, timers and animations exactly where they were).
//
// Resuming shows a quick 3-2-1 countdown first, so you have a moment to
// see where you are before the game moves again.

const COUNT_STEP_MS = 400; // how long each number of the countdown shows

export class PauseScene extends Phaser.Scene {
  private resuming = false;

  constructor() {
    super('Pause');
  }

  create(): void {
    setupCamera(this);
    this.resuming = false;
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    const dim = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.6).setOrigin(0);

    // The card: "PAUSED" and a pulsing "TAP TO RESUME".
    const card = this.add.container(cx, cy);
    const panel = this.add.rectangle(0, 0, 360, 180, COLORS.platformFill).setStrokeStyle(2, COLORS.platformEdge);
    const title = this.add.text(0, -32, 'PAUSED', textStyle(40, COLORS.text, true)).setOrigin(0.5).setLetterSpacing(8);
    const prompt = this.add.text(0, 38, 'TAP TO RESUME', textStyle(22, COLORS.textAccent, true)).setOrigin(0.5).setLetterSpacing(4);
    card.add([panel, title, prompt]);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const mute = new MuteButton(this, GAME_WIDTH - 40, GAME_HEIGHT - 40);

    // Tap anywhere (except the mute button), or press Space / P / Esc.
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!mute.wasTapped(over)) this.resume(card, dim);
    });
    for (const key of ['SPACE', 'P', 'ESC']) this.input.keyboard?.on(`keydown-${key}`, () => this.resume(card, dim));
  }

  private resume(card: Phaser.GameObjects.Container, dim: Phaser.GameObjects.Rectangle): void {
    if (this.resuming) return; // ignore extra taps during the countdown
    this.resuming = true;
    card.setVisible(false);

    // 3... 2... 1... Each number pops in big and shrinks a little.
    const number = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '', textStyle(110, COLORS.textAccent, true)).setOrigin(0.5);
    const show = (n: number) => {
      if (n === 0) {
        this.scene.resume('Game'); // unfreeze the game...
        this.scene.stop(); // ...and close this screen
        return;
      }
      number.setText(String(n)).setScale(1.3).setAlpha(1);
      this.tweens.add({ targets: number, scale: 1, alpha: 0.6, duration: COUNT_STEP_MS, ease: 'Quad.easeOut' });
      sfx.milestone(); // a little tick for each number
      dim.setAlpha(0.15 * n); // the dark layer fades as the game comes back
      this.time.delayedCall(COUNT_STEP_MS, () => show(n - 1));
    };
    show(3);
  }
}
