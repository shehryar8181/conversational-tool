import { shell } from 'electron';

import { mainLogger } from '../lib/logger.js';

/**
 * Opens only https: URLs in the system browser.
 * No unrestricted shell.openExternal exposure to the renderer.
 */
export async function openExternalHttpsUrl(url: string): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') {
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
