import type { BrowserWindow, HandlerDetails } from 'electron';

import { mainLogger } from '../lib/logger.js';
import { DEV_RENDERER_ORIGIN } from '../windows/window-config.js';
import { openApprovedExternalUrl } from './external-links.js';

export interface NavigationPolicyOptions {
  readonly isPackaged: boolean;
  readonly rendererDevUrl?: string;
}

export function applyNavigationPolicy(
  window: BrowserWindow,
  options: NavigationPolicyOptions,
): void {
  const allowedOrigins = buildAllowedOrigins(options);

  window.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url, allowedOrigins)) {
      event.preventDefault();
      mainLogger.warn('Blocked untrusted navigation', { url: sanitizeUrlForLog(url) });
    }
  });

  window.webContents.setWindowOpenHandler((details: HandlerDetails) => {
    void maybeOpenExternal(details.url);
    return { action: 'deny' };
  });
}

export function isAllowedNavigation(url: string, allowedOrigins: readonly string[]): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'file:') {
      return allowedOrigins.includes('file:');
    }
    const origin = parsed.origin;
    return allowedOrigins.includes(origin);
  } catch {
    return false;
  }
}

function buildAllowedOrigins(options: NavigationPolicyOptions): string[] {
  if (options.isPackaged || !options.rendererDevUrl) {
    // Packaged builds and unpackaged `loadFile` shells both use the local renderer.
    return ['file:'];
  }

  const origins = [DEV_RENDERER_ORIGIN, 'file:'];
  try {
    const parsed = new URL(options.rendererDevUrl);
    origins.push(parsed.origin);
    const portSuffix = parsed.port ? `:${parsed.port}` : '';
    if (parsed.hostname === 'localhost') {
      origins.push(`${parsed.protocol}//127.0.0.1${portSuffix}`);
    } else if (parsed.hostname === '127.0.0.1') {
      origins.push(`${parsed.protocol}//localhost${portSuffix}`);
    }
  } catch {
    // Ignore malformed development URLs; fall back to the default origin.
  }
  return [...new Set(origins)];
}

async function maybeOpenExternal(url: string): Promise<void> {
  const opened = await openApprovedExternalUrl(url);
  if (!opened) {
    mainLogger.warn('Blocked window.open / external navigation', {
      url: sanitizeUrlForLog(url),
    });
  }
}

function sanitizeUrlForLog(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
  } catch {
    return '[invalid-url]';
  }
}
