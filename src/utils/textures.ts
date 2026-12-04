import Phaser from 'phaser';
import { COLORS, PLAYER } from '../config';
import { RENDER_SCALE } from './display';

// We have no image files, so we draw shapes once with code and save
// them as "textures" (in-memory images) that sprites can use.
// Everything is drawn RENDER_SCALE times bigger so it stays sharp on
// high-resolution screens (see IMAGE_SCALE in display.ts).
export function makeTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('player')) return; // only make them once

  const r = RENDER_SCALE;
  const s = PLAYER.size * r;
  const g = scene.add.graphics();

  // Runner: rounded yellow square...
  g.fillStyle(COLORS.player, 1);
  g.fillRoundedRect(0, 0, s, s, 7 * r);
  // ...with a dark visor on the right side, so you can see it faces forward.
  g.fillStyle(COLORS.playerVisor, 1);
  g.fillRoundedRect(s * 0.55, s * 0.22, s * 0.32, s * 0.2, 3 * r);
  g.generateTexture('player', s, s);

  // Background tile: one small dot in a 48x48 square. Repeated across the
  // screen it makes a subtle grid that scrolls, so you can feel the speed.
  // It's white, so each world can tint it its own color.
  g.clear();
  g.fillStyle(0xffffff, 1);
  g.fillCircle(24 * r, 24 * r, 2 * r);
  g.generateTexture('bgdot', 48 * r, 48 * r);

  // Spark: a tiny white rounded square for particle effects. It's white so
  // we can "tint" it any color: yellow for the trail, cyan for dust, etc.
  g.clear();
  g.fillStyle(0xffffff, 1);
  g.fillRoundedRect(0, 0, 10 * r, 10 * r, 3 * r);
  g.generateTexture('spark', 10 * r, 10 * r);

  g.destroy(); // the drawing tool is no longer needed
}
