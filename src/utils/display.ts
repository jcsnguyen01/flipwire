import Phaser from 'phaser';
import { FONT, GAME_HEIGHT, GAME_WIDTH } from '../config';

// SHARPNESS: the game logic always thinks in 960x540 "game pixels", but we
// DRAW it with more real pixels when the screen has them, so it isn't
// stretched and blurry. On a modern phone this is about 2-2.5 real pixels
// per game pixel. We use the long and short sides of the screen, so the
// answer is the same whichever way you hold it. Capped at 2.5 to keep
// older phones fast.
export const RENDER_SCALE = computeRenderScale();

function computeRenderScale(): number {
  const dpr = window.devicePixelRatio || 1; // real pixels per CSS pixel
  const long = Math.max(window.innerWidth, window.innerHeight) * dpr;
  const short = Math.min(window.innerWidth, window.innerHeight) * dpr;
  const fit = Math.min(long / GAME_WIDTH, short / GAME_HEIGHT);
  return Math.min(2.5, Math.max(1, fit));
}

// Every scene calls this first. The camera "zooms in" by RENDER_SCALE from
// the top-left corner, so the 960x540 game world exactly fills the
// higher-resolution canvas. Shapes are redrawn crisply at the bigger size.
export function setupCamera(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera {
  return scene.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
}

// Text is drawn into its own little image, so it needs to be drawn at the
// higher resolution too (or it would be the only blurry thing on screen).
export function textStyle(size: number, color: string, bold = false): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: FONT,
    fontSize: `${size}px`,
    fontStyle: bold ? 'bold' : 'normal',
    color,
    resolution: RENDER_SCALE,
  };
}

// Images we draw ourselves are made RENDER_SCALE times bigger (for detail)
// and shown at this scale, so they end up the right size on screen.
export const IMAGE_SCALE = 1 / RENDER_SCALE;
