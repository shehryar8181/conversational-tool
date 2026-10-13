import electronUpdater from 'electron-updater';

import type {
  CreateUpdaterEngine,
  UpdaterEngine,
  UpdaterEngineHandlers,
} from './updater-engine.js';

// electron-updater is CommonJS; Electron's ESM loader rejects named exports.
const { autoUpdater } = electronUpdater;

/**
 * Production engine backed by electron-updater (generic provider + electron-builder metadata).
 */
export function createElectronUpdaterEngine(): CreateUpdaterEngine {
  return (handlers: UpdaterEngineHandlers): UpdaterEngine => {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.allowDowngrade = false;

    const onChecking = () => handlers.onChecking();
    const onAvailable = (info: { version: string; releaseNotes?: unknown }) => {
      handlers.onUpdateAvailable({
        version: info.version,
        releaseNotes: info.releaseNotes ?? null,
      });
    };
    const onNotAvailable = () => handlers.onUpdateNotAvailable();
    const onProgress = (progress: {
      percent: number;
      bytesPerSecond: number;
      transferred: number;
      total: number;
    }) => {
      handlers.onDownloadProgress({
        percent: clampPercent(progress.percent),
        bytesPerSecond: Math.max(0, progress.bytesPerSecond || 0),
        transferred: Math.max(0, progress.transferred || 0),
        total: Math.max(0, progress.total || 0),
      });
    };
    const onDownloaded = (info: { version: string; releaseNotes?: unknown }) => {
      handlers.onDownloaded({
        version: info.version,
        releaseNotes: info.releaseNotes ?? null,
      });
    };
    const onError = (error: Error) => {
      handlers.onError(error.message || 'Update provider error');
    };

    autoUpdater.on('checking-for-update', onChecking);
    autoUpdater.on('update-available', onAvailable);
    autoUpdater.on('update-not-available', onNotAvailable);
    autoUpdater.on('download-progress', onProgress);
    autoUpdater.on('update-downloaded', onDownloaded);
    autoUpdater.on('error', onError);

    return {
      name: 'electron-updater',
      setFeedUrl(url: string) {
        autoUpdater.setFeedURL({
          provider: 'generic',
          url,
        });
      },
      async checkForUpdates() {
        await autoUpdater.checkForUpdates();
      },
      async downloadUpdate() {
        await autoUpdater.downloadUpdate();
      },
      quitAndInstall() {
        autoUpdater.quitAndInstall(false, true);
      },
      dispose() {
        autoUpdater.removeListener('checking-for-update', onChecking);
        autoUpdater.removeListener('update-available', onAvailable);
        autoUpdater.removeListener('update-not-available', onNotAvailable);
        autoUpdater.removeListener('download-progress', onProgress);
        autoUpdater.removeListener('update-downloaded', onDownloaded);
        autoUpdater.removeListener('error', onError);
      },
    };
  };
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, value));
}
