import { BrowserWindow } from 'electron';

import { applyContentSecurityPolicy } from '../security/content-security-policy.js';
import { applyNavigationPolicy } from '../security/navigation-policy.js';
import { resolveRendererRootDir } from '../security/renderer-path-trust.js';
import { mainLogger } from '../lib/logger.js';
import { PRODUCT_NAME, WINDOW_DEFAULTS } from './window-config.js';
import {
  capturePersistedSettings,
  loadPersistedWindowSettings,
  resolveInitialBounds,
  savePersistedWindowSettings,
} from './window-state.js';

export interface CreateMainWindowOptions {
  readonly preloadPath: string;
  readonly rendererDevUrl?: string;
  readonly rendererFilePath: string;
  readonly userDataPath: string;
  readonly isPackaged: boolean;
  /** Origins allowed for `window.open` → system browser (e.g. customer web). */
  readonly allowedExternalOrigins: readonly string[];
}

export function createMainWindow(options: CreateMainWindowOptions): BrowserWindow {
  const settings = loadPersistedWindowSettings(options.userDataPath);
  const bounds = resolveInitialBounds(settings.bounds);

  applyContentSecurityPolicy({
    isPackaged: options.isPackaged,
    rendererDevUrl: options.rendererDevUrl,
  });

  const window = new BrowserWindow({
    title: PRODUCT_NAME,
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: WINDOW_DEFAULTS.minWidth,
    minHeight: WINDOW_DEFAULTS.minHeight,
    show: false,
    frame: false,
    transparent: false,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: settings.alwaysOnTop,
    backgroundColor: '#0b0a14',
    autoHideMenuBar: true,
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
    },
  });

  applyNavigationPolicy(window, {
    isPackaged: options.isPackaged,
    rendererDevUrl: options.rendererDevUrl,
    rendererRootDir: resolveRendererRootDir(options.rendererFilePath),
    allowedExternalOrigins: options.allowedExternalOrigins,
  });

  window.once('ready-to-show', () => {
    if (!window.isDestroyed()) {
      window.show();
    }
  });

  const persist = () => {
    if (window.isDestroyed()) {
      return;
    }
    try {
      savePersistedWindowSettings(options.userDataPath, capturePersistedSettings(window));
    } catch (error) {
      mainLogger.warn('Failed to persist window geometry', {
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }
  };

  window.on('close', persist);
  window.on('moved', persist);
  window.on('resized', persist);

  let fellBackToBuiltRenderer = false;

  if (!options.isPackaged && options.rendererDevUrl) {
    void window.loadURL(options.rendererDevUrl);
  } else {
    void window.loadFile(options.rendererFilePath);
  }

  window.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      mainLogger.error('Renderer failed to load', {
        errorCode,
        reason: errorDescription,
      });

      // Leftover VITE_DEV_SERVER_URL with Vite not running leaves a dead window.
      // Fall back once to the built renderer so unpackaged `electron .` still works.
      if (
        isMainFrame &&
        !options.isPackaged &&
        options.rendererDevUrl &&
        !fellBackToBuiltRenderer &&
        validatedURL.startsWith(options.rendererDevUrl)
      ) {
        fellBackToBuiltRenderer = true;
        mainLogger.warn('Dev server unavailable; loading built renderer from disk');
        void window.loadFile(options.rendererFilePath);
      }
    },
  );

  return window;
}
