import type { WebContents } from 'electron';

import { DEV_RENDERER_ORIGIN } from '../windows/window-config.js';

export interface SenderTrustContext {
  readonly isPackaged: boolean;
  readonly primaryWebContentsId: number | null;
  readonly devServerOrigin?: string;
  /**
   * When the unpackaged shell loads the built renderer via `loadFile` (no Vite URL),
   * the primary window's `file:` URL must be trusted the same way as packaged builds.
   */
  readonly allowFileRenderer?: boolean;
}

/**
 * Privileged IPC is accepted only from the primary BrowserWindow renderer.
 * - Packaged: file: renderer URLs
 * - Unpackaged + Vite: configured dev-server origin (localhost/127.0.0.1 equivalent)
 * - Unpackaged + built files (`electron .`): file: renderer URLs when allowFileRenderer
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

  if (url.startsWith('file:')) {
    return context.isPackaged || Boolean(context.allowFileRenderer);
  }

  if (context.isPackaged) {
    return false;
  }

  const allowedOrigins = collectDevOrigins(context.devServerOrigin ?? DEV_RENDERER_ORIGIN);
  try {
    return allowedOrigins.has(new URL(url).origin);
  } catch {
    return false;
  }
}

function collectDevOrigins(primaryOrigin: string): Set<string> {
  const origins = new Set<string>([primaryOrigin]);
  try {
    const parsed = new URL(primaryOrigin);
    const portSuffix = parsed.port ? `:${parsed.port}` : '';
    if (parsed.hostname === 'localhost') {
      origins.add(`${parsed.protocol}//127.0.0.1${portSuffix}`);
    } else if (parsed.hostname === '127.0.0.1') {
      origins.add(`${parsed.protocol}//localhost${portSuffix}`);
    }
  } catch {
    // Keep the primary origin only.
  }
  return origins;
}
