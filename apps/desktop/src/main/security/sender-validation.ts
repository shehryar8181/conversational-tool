import type { WebContents } from 'electron';

import { DEV_RENDERER_ORIGIN } from '../windows/window-config.js';

export interface SenderTrustContext {
  readonly isPackaged: boolean;
  readonly primaryWebContentsId: number | null;
  readonly devServerOrigin?: string;
}

/**
 * Privileged IPC is accepted only from the primary BrowserWindow renderer.
 * Development: Vite origin (default http://localhost:5173).
 * Packaged: file:// URLs that load the bundled renderer.
 */
export function isTrustedIpcSender(sender: WebContents, context: SenderTrustContext): boolean {
  if (context.primaryWebContentsId === null) {
    return false;
  }

  if (sender.isDestroyed()) {
    return false;
  }

  if (sender.id !== context.primaryWebContentsId) {
    return false;
  }

  let url: string;
  try {
    url = sender.getURL();
  } catch {
    return false;
  }

  if (!url) {
    return false;
  }

  if (context.isPackaged) {
    return url.startsWith('file:');
  }

  const allowedOrigin = context.devServerOrigin ?? DEV_RENDERER_ORIGIN;
  return url === allowedOrigin || url.startsWith(`${allowedOrigin}/`);
}
