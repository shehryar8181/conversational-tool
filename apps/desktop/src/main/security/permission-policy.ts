import { session, type WebContents } from 'electron';

import { mainLogger } from '../lib/logger.js';

let microphoneCaptureAllowed = false;
let trustedWebContentsId: number | null = null;

/**
 * Gate microphone permission behind an explicit user start-capture action.
 * Default remains deny for all other permission types and untrusted contents.
 */
export function setMicrophoneCaptureAllowed(allowed: boolean): void {
  microphoneCaptureAllowed = allowed;
}

export function isMicrophoneCaptureAllowed(): boolean {
  return microphoneCaptureAllowed;
}

export function setTrustedTranscriptionWebContents(webContents: WebContents | null): void {
  trustedWebContentsId = webContents && !webContents.isDestroyed() ? webContents.id : null;
}

function isTrustedRequester(webContents: WebContents): boolean {
  if (trustedWebContentsId === null) {
    return false;
  }
  if (webContents.isDestroyed() || webContents.id !== trustedWebContentsId) {
    return false;
  }
  try {
    const url = webContents.getURL();
    if (!url) {
      return false;
    }
    // Packaged app uses file:// for the renderer; dev uses the Vite origin.
    if (url.startsWith('file://')) {
      return true;
    }
    const parsed = new URL(url);
    return parsed.protocol === 'http:' && parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

function isMediaPermission(permission: string): boolean {
  return permission === 'media' || permission === 'microphone';
}

/**
 * Default-deny Electron permission policy with a narrow microphone allowlist for M14.
 * Camera, display-capture, and unrelated permissions stay denied.
 */
export function applyDefaultDenyPermissionPolicy(): void {
  const defaultSession = session.defaultSession;

  defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (
      isMediaPermission(permission) &&
      microphoneCaptureAllowed &&
      isTrustedRequester(webContents)
    ) {
      const mediaTypes =
        details && typeof details === 'object' && 'mediaTypes' in details
          ? (details as { mediaTypes?: string[] }).mediaTypes
          : undefined;
      if (Array.isArray(mediaTypes) && mediaTypes.some((type) => type !== 'audio')) {
        mainLogger.info('Denied non-audio media permission request', { permission });
        callback(false);
        return;
      }
      mainLogger.info('Allowed microphone permission request');
      callback(true);
      return;
    }

    mainLogger.info('Denied Electron permission request', { permission });
    callback(false);
  });

  defaultSession.setPermissionCheckHandler((webContents, permission) => {
    if (
      webContents &&
      isMediaPermission(permission) &&
      microphoneCaptureAllowed &&
      isTrustedRequester(webContents)
    ) {
      return true;
    }
    mainLogger.debug('Permission check denied', { permission });
    return false;
  });
}
