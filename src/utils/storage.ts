// Saves the high score on the device so it's still there next time.
//
// We use the browser's "localStorage": a tiny notepad each website gets
// on your device. It survives closing the browser and restarting the phone.
//
// All saving goes through this one file on purpose: when we wrap the game
// as an iOS/Android app with Capacitor, we may swap localStorage for
// Capacitor's own storage, and only this file will need to change.

const HIGH_SCORE_KEY = 'flipwire.highScore';

export function loadHighScore(): number {
  try {
    return Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
  } catch {
    return 0; // some private-browsing modes block storage; just start at 0
  }
}

export function saveHighScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // If saving isn't allowed, the game still works; the best score just won't stick.
  }
}

// Remember whether sound is muted, so the game stays quiet next time too.
const MUTED_KEY = 'flipwire.muted';

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    // Not fatal: the setting just won't be remembered.
  }
}
