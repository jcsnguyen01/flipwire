import Phaser from 'phaser';
import { FONT, RENDER_SCALE } from '../config';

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
