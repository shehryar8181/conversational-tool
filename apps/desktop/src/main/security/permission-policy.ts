import { session, type WebContents } from 'electron';

import { mainLogger } from '../lib/logger.js';

let microphoneCaptureAllowed = false;
let loopbackCaptureAllowed = false;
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

/** Gate system-audio / display-media loopback behind explicit Start Listening. */
export function setLoopbackCaptureAllowed(allowed: boolean): void {
  loopbackCaptureAllowed = allowed;
}

export function isLoopbackCaptureAllowed(): boolean {
  return loopbackCaptureAllowed;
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

function isDisplayCapturePermission(permission: string): boolean {
  return permission === 'display-capture' || permission === 'media';
}

/**
 * Default-deny Electron permission policy with a narrow microphone allowlist for M14.
 * Camera stays denied. Display-capture is allowed only when loopback capture is enabled.
 */
export function applyDefaultDenyPermissionPolicy(): void {
  const defaultSession = session.defaultSession;

  defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    void (async () => {
      // Enabled only via explicit Start Listening IPC from the trusted shell.
      if (!loopbackCaptureAllowed) {
        mainLogger.info('Denied display-media request (loopback not enabled)');
        callback({});
        return;
      }
      try {
        const { desktopCapturer } = await import('electron');
        const sources = await desktopCapturer.getSources({
          types: ['screen'],
          fetchWindowIcons: false,
        });
        const source = sources[0];
        if (!source) {
          callback({});
          return;
        }
        mainLogger.info('Allowed system-audio loopback display-media request');
        callback({ video: source, audio: 'loopback' });
      } catch {
        callback({});
      }
    })();
  });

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
      if (
        Array.isArray(mediaTypes) &&
        mediaTypes.some((type) => type !== 'audio' && type !== 'video')
      ) {
        mainLogger.info('Denied unsupported media permission request', { permission });
        callback(false);
        return;
      }
      // Video is only accepted when paired with an enabled loopback session; tracks are
      // discarded in the renderer immediately after the audio stream is obtained.
      if (Array.isArray(mediaTypes) && mediaTypes.includes('video') && !loopbackCaptureAllowed) {
        callback(false);
        return;
      }
      mainLogger.info('Allowed media permission request');
      callback(true);
      return;
    }

    if (
      isDisplayCapturePermission(permission) &&
      loopbackCaptureAllowed &&
      isTrustedRequester(webContents)
    ) {
      mainLogger.info('Allowed display-capture permission request');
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
    if (
      webContents &&
      isDisplayCapturePermission(permission) &&
      loopbackCaptureAllowed &&
      isTrustedRequester(webContents)
    ) {
      return true;
    }
    mainLogger.debug('Permission check denied', { permission });
    return false;
  });
}
