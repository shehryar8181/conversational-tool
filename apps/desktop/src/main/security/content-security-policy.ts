import { session } from 'electron';

import { DEV_RENDERER_ORIGIN } from '../windows/window-config.js';

export interface ContentSecurityPolicyOptions {
  readonly isPackaged: boolean;
  readonly rendererDevUrl?: string;
}

/**
 * Development allows the Vite origin (and HMR websocket).
 * Packaged builds restrict scripts and connections to 'self'.
 * `style-src 'unsafe-inline'` is required for Tailwind/shadcn CSS variables.
 * Development also allows `script-src 'unsafe-inline'` so Vite's React Refresh
 * preamble can run; without it the renderer throws and the window stays blank.
 */
export function applyContentSecurityPolicy(options: ContentSecurityPolicyOptions): void {
  const policy = buildContentSecurityPolicy(options);

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...(details.responseHeaders ?? {}) };
    responseHeaders['Content-Security-Policy'] = [policy];
    callback({ responseHeaders });
  });
}

export function buildContentSecurityPolicy(options: ContentSecurityPolicyOptions): string {
  if (options.isPackaged) {
    return [
      "default-src 'self'",
      "script-src 'self'",
      "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ');
  }

  let origin = DEV_RENDERER_ORIGIN;
  if (options.rendererDevUrl) {
    try {
      origin = new URL(options.rendererDevUrl).origin;
    } catch {
      // Keep default development origin.
    }
  }

  const wsOrigin = origin.replace(/^http/, 'ws');

  return [
    "default-src 'self'",
    // Vite injects an inline React Refresh preamble; blocking it crashes mount.
    `script-src 'self' 'unsafe-inline' ${origin}`,
    // AudioWorklet modules are governed by worker-src in Chromium/Electron.
    `worker-src 'self' blob: ${origin}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${origin} ${wsOrigin}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}
