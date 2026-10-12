import type { BrowserWindow, HandlerDetails } from 'electron';

import { mainLogger } from '../lib/logger.js';
import { DEV_RENDERER_ORIGIN } from '../windows/window-config.js';
import { openApprovedExternalUrl } from './external-links.js';
import { isTrustedRendererFileUrl } from './renderer-path-trust.js';

export interface NavigationPolicyOptions {
  readonly isPackaged: boolean;
  readonly rendererDevUrl?: string;
  /** Absolute directory containing the built renderer `index.html`. */
  readonly rendererRootDir: string;
  /** HTTPS origins allowed for `window.open` → system browser. */
  readonly allowedExternalOrigins: readonly string[];
}

export function applyNavigationPolicy(
  window: BrowserWindow,
  options: NavigationPolicyOptions,
): void {
  const allowedHttpOrigins = buildAllowedHttpOrigins(options);

  window.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url, {
      allowedHttpOrigins,
      rendererRootDir: options.rendererRootDir,
    })) {
      event.preventDefault();
      mainLogger.warn('Blocked untrusted navigation', { url: sanitizeUrlForLog(url) });
    }
  });

  window.webContents.setWindowOpenHandler((details: HandlerDetails) => {
    void maybeOpenExternal(details.url, options.allowedExternalOrigins);
    return { action: 'deny' };
  });
}

export function isAllowedNavigation(
  url: string,
  options: {
    readonly allowedHttpOrigins: readonly string[];
    readonly rendererRootDir: string;
  },
): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'file:') {
      return isTrustedRendererFileUrl(url, options.rendererRootDir);
    }
    return options.allowedHttpOrigins.includes(parsed.origin);
  } catch {
    return false;
  }
}

function buildAllowedHttpOrigins(options: NavigationPolicyOptions): string[] {
  if (options.isPackaged || !options.rendererDevUrl) {
    return [];
  }

  const origins = [DEV_RENDERER_ORIGIN];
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

async function maybeOpenExternal(
  url: string,
  allowedExternalOrigins: readonly string[],
): Promise<void> {
  const opened = await openApprovedExternalUrl(url, {
    allowedOrigins: allowedExternalOrigins,
    allowHttpLocalhost: allowedExternalOrigins.some((origin) => {
      try {
        const parsed = new URL(origin);
        return parsed.protocol === 'http:' &&
          (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      } catch {
        return false;
      }
    }),
  });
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
