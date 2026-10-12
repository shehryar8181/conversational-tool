import type { WebContents } from 'electron';

import { DEV_RENDERER_ORIGIN } from '../windows/window-config.js';
import { isTrustedRendererFileUrl } from './renderer-path-trust.js';

export interface SenderTrustContext {
  readonly isPackaged: boolean;
  readonly primaryWebContentsId: number | null;
  readonly devServerOrigin?: string;
  /** Absolute directory containing the built renderer `index.html`. Required for `file:` trust. */
  readonly rendererRootDir: string | null;
  /**
   * @deprecated Prefer trusting primary-window renderer-root `file:` URLs.
   * Retained so older callers that set the flag remain compatible.
   */
  readonly allowFileRenderer?: boolean;
}

/**
 * Privileged IPC is accepted only from the primary BrowserWindow renderer.
 * - `file:` URLs: only under the configured renderer root (packaged `loadFile` / unpackaged build).
 * - Unpackaged HTTP: configured Vite origin, with localhost ↔ 127.0.0.1 equivalence.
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
    if (!context.rendererRootDir) {
      return false;
    }
    return isTrustedRendererFileUrl(url, context.rendererRootDir);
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

/** Safe diagnostic fields for trust decisions (no full file paths or query strings). */
export function describeSenderTrust(
  sender: WebContents,
  context: SenderTrustContext,
): {
  readonly trusted: boolean;
  readonly senderId: number | null;
  readonly primaryId: number | null;
  readonly urlScheme: string;
  readonly urlOrigin: string | null;
  readonly isPackaged: boolean;
} {
  let senderId: number | null = null;
  let urlScheme = 'unknown';
  let urlOrigin: string | null = null;
  try {
    if (!sender.isDestroyed()) {
      senderId = sender.id;
      const url = sender.getURL();
      if (url) {
        try {
          const parsed = new URL(url);
          urlScheme = parsed.protocol.replace(/:$/, '');
          urlOrigin = parsed.protocol === 'file:' ? 'file:' : parsed.origin;
        } catch {
          urlScheme = 'invalid';
        }
      }
    }
  } catch {
    // Keep defaults.
  }

  return {
    trusted: isTrustedIpcSender(sender, context),
    senderId,
    primaryId: context.primaryWebContentsId,
    urlScheme,
    urlOrigin,
    isPackaged: context.isPackaged,
  };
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
