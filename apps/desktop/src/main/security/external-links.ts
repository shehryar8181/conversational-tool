import { shell } from 'electron';

import { mainLogger } from '../lib/logger.js';

export interface OpenExternalOptions {
  readonly allowedOrigins?: readonly string[];
  readonly allowHttpLocalhost?: boolean;
}

/**
 * Opens approved http(s) URLs in the system browser.
 * No unrestricted shell.openExternal exposure to the renderer.
 */
export async function openApprovedExternalUrl(
  url: string,
  options: OpenExternalOptions = {},
): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }

  if (parsed.protocol === 'http:') {
    if (!options.allowHttpLocalhost) {
      return false;
    }
    if (parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return false;
    }
  }

  // M49: always require an explicit origin allowlist (no arbitrary https open).
  if (!options.allowedOrigins || options.allowedOrigins.length === 0) {
    return false;
  }
  if (!options.allowedOrigins.includes(parsed.origin)) {
    return false;
  }

  try {
    await shell.openExternal(parsed.toString());
    return true;
  } catch (error) {
    mainLogger.warn('Failed to open external URL', {
      reason: error instanceof Error ? error.message : 'unknown',
    });
    return false;
  }
}

/** @deprecated Prefer openApprovedExternalUrl with an explicit allowlist. */
export async function openExternalHttpsUrl(
  url: string,
  allowedOrigins: readonly string[] = [],
): Promise<boolean> {
  return openApprovedExternalUrl(url, { allowedOrigins });
}
