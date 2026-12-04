/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths ('./') so the built game also works when Capacitor
  // loads it from inside an iOS/Android app instead of from a web server.
  base: './',
  build: {
    // Phaser alone is ~1.5 MB, which trips Vite's default "big file" warning.
    // That's expected for a Phaser game, so raise the limit.
    chunkSizeWarningLimit: 1600,
  },
  server: {
    // Listen on your local network, not just this laptop,
    // so your phone (on the same wifi) can open the game.
    host: true,
    port: 5173,
  },
  test: {
    // The "every level is beatable" tests build and play hundreds of long
    // levels, which takes more than Vitest's default 5 seconds (and can take
    // over a minute on a busy computer).
    testTimeout: 300_000,
  },
});
