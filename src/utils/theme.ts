import { PLAYER, THEME_EVERY, THEMES, type Theme } from '../config';
import { scoreAt } from '../level/difficulty';

// Which world you're in at this score (0 = the first one).
export function themeIndexAtScore(score: number): number {
  return Math.floor(score / THEME_EVERY) % THEMES.length;
}

// The world a piece of the level belongs to, from its x position.
// (The score counts how far the screen has scrolled, and the runner sits
// PLAYER.x in from the screen's left edge.) So the colors change at a
// fixed line in the level: you see the new world coming before you get there.
export function themeAtX(x: number): Theme {
  return THEMES[themeIndexAtScore(scoreAt(x - PLAYER.x))];
}

