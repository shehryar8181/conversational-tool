import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { app, type BrowserWindow } from 'electron';

import {
  disposeScreenChangeMonitoring,
  registerIpcHandlers,
} from '../ipc/register-ipc-handlers.js';
import { attachWindowStateEmitters } from '../ipc/window-handlers.js';
import { loadDesktopConfig } from '../config/desktop-config.js';
import { disposeRealtimeManager } from '../realtime/realtime-manager.js';
import { DESKTOP_EVENT_WINDOW_STATE_CHANGED } from '../../shared/types/desktop-events.js';
import { mainErrorReporter, mainLogger } from '../lib/logger.js';
import { applyDefaultDenyPermissionPolicy } from '../security/permission-policy.js';
import { resolveRendererRootDir } from '../security/renderer-path-trust.js';
import {
  disposeDesktopUpdater,
  initializeDesktopUpdater,
} from '../updater/updater-runtime.js';
import { createMainWindow } from '../windows/create-main-window.js';
import { installApplicationMenu } from './app-menu.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

export interface DesktopRuntimePaths {
  readonly preloadPath: string;
  readonly rendererFilePath: string;
  readonly rendererDevUrl?: string;
}

let primaryWindow: BrowserWindow | null = null;
let detachStateEmitters: (() => void) | null = null;

export function getPrimaryWindow(): BrowserWindow | null {
  return primaryWindow && !primaryWindow.isDestroyed() ? primaryWindow : null;
}

export function resolveDesktopRuntimePaths(): DesktopRuntimePaths {
  const preloadPath = path.join(currentDir, '../../preload/index.js');
  const rendererFilePath = path.join(currentDir, '../../renderer/index.html');
  const rendererDevUrl = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL;

  return {
    preloadPath,
    rendererFilePath,
    rendererDevUrl,
  };
}

export async function startDesktopApplication(): Promise<void> {
  await app.whenReady();

  const config = loadDesktopConfig();
  applyDefaultDenyPermissionPolicy();

  registerIpcHandlers({
    getPrimaryWindow,
    getConfig: () => config,
    getSenderTrustContext: () => {
      const paths = resolveDesktopRuntimePaths();
      let devServerOrigin: string | undefined;
      if (paths.rendererDevUrl) {
        try {
          devServerOrigin = new URL(paths.rendererDevUrl).origin;
        } catch {
          devServerOrigin = undefined;
        }
      }
      return {
        isPackaged: app.isPackaged,
        primaryWebContentsId: getPrimaryWindow()?.webContents.id ?? null,
        devServerOrigin,
        rendererRootDir: resolveRendererRootDir(paths.rendererFilePath),
      };
    },
    userDataPath: app.getPath('userData'),
  });

  initializeDesktopUpdater({ getPrimaryWindow });

  installApplicationMenu({
    isPackaged: app.isPackaged,
    getPrimaryWindow,
  });

  createOrFocusPrimaryWindow();

  app.on('activate', () => {
    if (getPrimaryWindow() === null) {
      createOrFocusPrimaryWindow();
    } else {
      getPrimaryWindow()?.show();
    }
  });

  mainLogger.info('Desktop application ready', {
    packaged: app.isPackaged,
    apiOrigin: config.apiOrigin,
  });
}

export function createOrFocusPrimaryWindow(): BrowserWindow {
  const existing = getPrimaryWindow();
  if (existing) {
    if (existing.isMinimized()) {
      existing.restore();
    }
    existing.show();
    existing.focus();
    return existing;
  }

  const paths = resolveDesktopRuntimePaths();
  const config = loadDesktopConfig();
  const window = createMainWindow({
    preloadPath: paths.preloadPath,
    rendererDevUrl: paths.rendererDevUrl,
    rendererFilePath: paths.rendererFilePath,
    userDataPath: app.getPath('userData'),
    isPackaged: app.isPackaged,
    allowedExternalOrigins: [config.webOrigin],
  });

  primaryWindow = window;
  detachStateEmitters?.();
  detachStateEmitters = attachWindowStateEmitters(window, (state) => {
    if (!window.isDestroyed()) {
      window.webContents.send(DESKTOP_EVENT_WINDOW_STATE_CHANGED, state);
    }
  });

  window.on('closed', () => {
    detachStateEmitters?.();
    detachStateEmitters = null;
    disposeScreenChangeMonitoring();
    if (primaryWindow === window) {
      primaryWindow = null;
    }
  });

  return window;
}

export function registerProcessLifecycleHandlers(): void {
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    disposeScreenChangeMonitoring();
    disposeRealtimeManager();
    disposeDesktopUpdater();
    mainLogger.info('Desktop application shutting down');
  });

  // Local-only capture — never blocks startup; never includes IPC/user payloads.
  process.on('uncaughtException', (error) => {
    mainErrorReporter.captureException({
      error,
      category: 'internal',
      severity: 'unexpected',
      component: 'desktop-main',
    });
    mainLogger.error('uncaught-exception', {
      errorName: error.name,
    });
  });

  process.on('unhandledRejection', (reason) => {
    mainErrorReporter.captureException({
      error: reason instanceof Error ? reason : new Error('unhandledRejection'),
      category: 'internal',
      severity: 'unexpected',
      component: 'desktop-main',
    });
    mainLogger.error('unhandled-rejection', {
      errorName: reason instanceof Error ? reason.name : 'unknown',
    });
  });
}
