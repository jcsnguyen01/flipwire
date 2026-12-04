import { describe, expect, it } from 'vitest';
import { COLORS, PLAYER, SCORE, THEME_EVERY, THEMES } from '../config';
import { themeAtX, themeIndexAtScore } from './theme';

// Split 0xRRGGBB into red, green, blue (0-255 each).
const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
// How different two colors look (a simple distance; 0 = identical, ~441 = black vs white).
const distance = (a: number, b: number) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
// How bright a color is, 0 (black) to 1 (white).
const brightness = (c: number) => {
  const [r, g, b] = rgb(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

describe('world themes', () => {
  it('changes world every THEME_EVERY points, then starts over', () => {
    expect(themeIndexAtScore(0)).toBe(0);
    expect(themeIndexAtScore(THEME_EVERY - 1)).toBe(0);
    expect(themeIndexAtScore(THEME_EVERY)).toBe(1);
    expect(themeIndexAtScore(THEME_EVERY * THEMES.length)).toBe(0);
  });

  it('colors the level by where it is, so the new world appears ahead of you', () => {
    const line = THEME_EVERY * SCORE.pixelsPerPoint + PLAYER.x; // where the runner crosses into world 2
    expect(themeAtX(line - 1)).toBe(THEMES[0]);
    expect(themeAtX(line + 1)).toBe(THEMES[1]);
  });

  for (const t of THEMES) {
    it(`${t.name}: danger and the runner still stand out`, () => {
      for (const c of [t.platformEdge, t.middleEdge, t.wallEdge]) {
        expect(distance(c, COLORS.danger)).toBeGreaterThan(120); // never mistaken for spikes or gates
        expect(distance(c, COLORS.player)).toBeGreaterThan(90); // never mistaken for the runner
      }
      expect(distance(t.wallEdge, t.platformEdge)).toBeGreaterThan(90); // walls look different from platforms
      expect(distance(t.middleEdge, t.platformEdge)).toBeGreaterThan(65); // so do middle-row platforms (as different as in the original NIGHT look)
      expect(brightness(t.background)).toBeLessThan(0.12); // dark sky, so bright things pop
      expect(brightness(t.platformEdge)).toBeGreaterThan(0.5); // platforms are easy to see
    });
  }
});
