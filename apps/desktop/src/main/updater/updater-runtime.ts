import { app } from 'electron';

import { DESKTOP_EVENT_UPDATER_STATE_CHANGED } from '../../shared/types/desktop-events.js';
import type { DesktopUpdaterSnapshot } from '../../shared/types/updater-types.js';
import { mainLogger } from '../lib/logger.js';
import { isCriticalDesktopWorkActive } from './critical-work.js';
import { createDesktopUpdaterService, type DesktopUpdaterService } from './desktop-updater-service.js';
import { createElectronUpdaterEngine } from './electron-updater-engine.js';
import { createMockUpdaterEngine } from './mock-updater-engine.js';
import { loadDesktopUpdaterConfig } from './updater-config.js';

let updaterService: DesktopUpdaterService | null = null;

export function getDesktopUpdaterService(): DesktopUpdaterService | null {
  return updaterService;
}

export function initializeDesktopUpdater(options: {
  readonly getPrimaryWindow: () => Electron.BrowserWindow | null;
}): DesktopUpdaterService {
  disposeDesktopUpdater();

  const config = loadDesktopUpdaterConfig({ isPackaged: app.isPackaged });
  const createEngine = config.allowMock
    ? createMockUpdaterEngine({
        availableVersion: process.env.DESKTOP_UPDATE_MOCK_VERSION?.trim() || null,
        releaseNotes: process.env.DESKTOP_UPDATE_MOCK_NOTES?.trim() || null,
      })
    : createElectronUpdaterEngine();

  updaterService = createDesktopUpdaterService({
    config,
    currentVersion: app.getVersion(),
    createEngine,
    isCriticalWorkActive: isCriticalDesktopWorkActive,
    onSnapshot: (snapshot) => broadcastUpdaterSnapshot(options.getPrimaryWindow, snapshot),
  });

  mainLogger.info('Desktop updater initialized', {
    enabled: config.enabled,
    configured: Boolean(config.feedUrl),
    packaged: config.isPackaged,
    channel: config.channel,
    // Never log the full feed URL path with secrets; origin only.
    feedConfigured: Boolean(config.feedUrl),
    codeSigningConfigured: config.codeSigningConfigured,
  });

  return updaterService;
}

export function disposeDesktopUpdater(): void {
  updaterService?.dispose();
  updaterService = null;
}

function broadcastUpdaterSnapshot(
  getPrimaryWindow: () => Electron.BrowserWindow | null,
  snapshot: DesktopUpdaterSnapshot,
): void {
  const window = getPrimaryWindow();
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) {
    return;
  }
  window.webContents.send(DESKTOP_EVENT_UPDATER_STATE_CHANGED, snapshot);
}
