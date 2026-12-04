import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from './config';
import { GameOverScene } from './scenes/GameOverScene';
import { GameScene } from './scenes/GameScene';
import { PauseScene } from './scenes/PauseScene';
import { StartScene } from './scenes/StartScene';
import { RENDER_SCALE } from './utils/display';

// This is the entry point: it creates the game and tells Phaser
// how big it is, how to scale it, and which physics to use.
const game = new Phaser.Game({
  type: Phaser.AUTO, // use WebGL if the device supports it, else Canvas
  parent: 'game', // the <div id="game"> in index.html
  backgroundColor: COLORS.background,
  scale: {
    // FIT keeps the 16:9 shape and scales it to fill as much of the
    // screen as possible, adding bars on the sides if needed.
    // The canvas has RENDER_SCALE times more pixels than the 960x540 game
    // world, so it looks sharp; each scene's camera zooms to match.
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: Math.round(GAME_WIDTH * RENDER_SCALE),
    height: Math.round(GAME_HEIGHT * RENDER_SCALE),
  },
  // We make our own sounds (see utils/sfx.ts), so switch off Phaser's
  // file-based audio system rather than have two running.
  audio: { noAudio: true },
  physics: {
    // "Arcade" physics: simple boxes, fast, ideal for a runner.
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 }, // no global gravity; the player has its own
      debug: false, // set to true to see collision boxes
    },
  },
  // The first scene in the list opens first.
  scene: [StartScene, GameScene, GameOverScene, PauseScene],
});

// While developing (not in the final app), expose the game so we can
// inspect it from the browser's developer console.
if (import.meta.env.DEV) {
  (window as unknown as { game: Phaser.Game }).game = game;
}
