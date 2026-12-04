import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, RETRY_DELAY_MS } from '../config';
import { MuteButton } from '../objects/MuteButton';
import { setupCamera, textStyle } from '../utils/display';
import { sfx } from '../utils/sfx';

// What the game scene hands us when you crash.
export interface GameOverData {
  score: number;
  best: number;
  isNewBest: boolean;
}

// The game over screen. It runs ON TOP of the frozen game scene (Phaser
// can show several scenes at once, stacked like layers), so you still see
// exactly where you crashed behind a dark see-through layer.
export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  create(data: GameOverData): void {
    setupCamera(this);
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    // Dim the frozen game behind us.
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.6).setOrigin(0);

    // Everything on the card goes in a "container" so we can animate it as one piece.
    const card = this.add.container(cx, cy);
    const panel = this.add.rectangle(0, 0, 420, 300, COLORS.platformFill).setStrokeStyle(2, COLORS.platformEdge);
    const title = this.add
      .text(0, -105, 'GAME OVER', textStyle(22, COLORS.textDim, true))
      .setOrigin(0.5)
      .setLetterSpacing(6);
    const score = this.add
      .text(0, -30, String(data.score), textStyle(76, COLORS.text, true))
      .setOrigin(0.5);
    const best = this.add
      .text(0, 35, data.isNewBest ? 'NEW BEST!' : `BEST ${data.best}`, textStyle(20, data.isNewBest ? COLORS.textAccent : COLORS.textDim, data.isNewBest))
      .setOrigin(0.5)
      .setLetterSpacing(2);
    const prompt = this.add
      .text(0, 100, 'TAP TO RETRY', textStyle(24, COLORS.textAccent, true))
      .setOrigin(0.5)
      .setLetterSpacing(4)
      .setAlpha(0); // hidden until taps are allowed
    card.add([panel, title, score, best, prompt]);

    // Pop the card in: start slightly small and see-through, grow to full size.
    card.setScale(0.9).setAlpha(0);
    this.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' });

    // Sound on/off, bottom right (same spot as on the start screen).
    const mute = new MuteButton(this, GAME_WIDTH - 40, GAME_HEIGHT - 40);
    this.retrying = false;

    // Wait a moment before accepting taps, then show and pulse the prompt.
    this.time.delayedCall(RETRY_DELAY_MS, () => {
      prompt.setAlpha(1);
      this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if (!mute.wasTapped(over)) this.retry();
      });
      this.input.keyboard?.on('keydown-SPACE', () => this.retry());
    });
  }

  private retrying = false;

  private retry(): void {
    if (this.retrying) return; // ignore extra taps while switching screens
    this.retrying = true;
    sfx.start();
    // Closes this overlay and starts a fresh run. The old frozen game scene
    // is shut down and rebuilt from scratch.
    this.scene.start('Game');
  }
}
