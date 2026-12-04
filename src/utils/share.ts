import { PUBLIC_URL } from '../config';

// SHARING YOUR SCORE
//
// Phones (and some laptop browsers) have a built-in "share sheet": the menu
// with Messages, WhatsApp, Instagram, AirDrop and so on. Websites can open
// it with `navigator.share(...)`, which is called the Web Share API.
//
// If the browser doesn't have one, we copy the message to the clipboard
// instead, so the player can paste it anywhere.
//
// Browsers only allow this right after a real tap or click (so websites
// can't pop up share menus by themselves). That's why the button calls
// this when your finger LIFTS ("pointerup"), which iPhones count as a tap.

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export function shareMessage(score: number, isNewBest: boolean): string {
  return isNewBest
    ? `New best: ${score} in Flipwire! Can you beat it? 🟨`
    : `I scored ${score} in Flipwire. Can you beat me? 🟨`;
}

export async function shareScore(score: number, isNewBest: boolean): Promise<ShareResult> {
  const text = shareMessage(score, isNewBest);

  if (navigator.share) {
    try {
      await navigator.share({ title: 'Flipwire', text, url: PUBLIC_URL });
      return 'shared';
    } catch (err) {
      // Closing the share menu without picking anything counts as an "error".
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      // Any other problem: fall through and try the clipboard instead.
    }
  }

  try {
    await navigator.clipboard.writeText(`${text} ${PUBLIC_URL}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}
