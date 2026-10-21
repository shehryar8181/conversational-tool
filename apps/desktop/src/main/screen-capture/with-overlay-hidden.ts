import type { BrowserWindow } from 'electron';

/**
 * Briefly hide the ORVAYA overlay from desktopCapturer samples so captures
 * reflect the user's work screen, not this app. Restores prior opacity.
 * Does not toggle always-on-top.
 */
export async function withOverlayHiddenForCapture<T>(
  getPrimaryWindow: () => BrowserWindow | null,
  work: () => Promise<T>,
  settleMs = 40,
): Promise<T> {
  const window = getPrimaryWindow();
  if (!window || window.isDestroyed()) {
    return work();
  }

  let previousOpacity = 1;
  let changed = false;
  try {
    previousOpacity = window.getOpacity();
    if (previousOpacity > 0.01) {
      window.setOpacity(0);
      changed = true;
      await delay(settleMs);
    }
    return await work();
  } finally {
    if (changed && !window.isDestroyed()) {
      try {
        window.setOpacity(previousOpacity > 0 ? previousOpacity : 1);
      } catch {
        // Best-effort restore — avoid crashing capture paths.
      }
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
