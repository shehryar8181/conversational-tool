import type { DesktopUpdaterProgress } from '../../shared/types/updater-types.js';

export interface UpdaterEngineUpdateInfo {
  readonly version: string;
  readonly releaseNotes: unknown;
}

export interface UpdaterEngineHandlers {
  readonly onChecking: () => void;
  readonly onUpdateAvailable: (info: UpdaterEngineUpdateInfo) => void;
  readonly onUpdateNotAvailable: () => void;
  readonly onDownloadProgress: (progress: DesktopUpdaterProgress) => void;
  readonly onDownloaded: (info: UpdaterEngineUpdateInfo) => void;
  readonly onError: (message: string) => void;
}

/**
 * Narrow adapter over electron-updater (or a test double).
 * The renderer never sees this interface.
 */
export interface UpdaterEngine {
  readonly name: string;
  setFeedUrl(url: string): void;
  checkForUpdates(): Promise<void>;
  downloadUpdate(): Promise<void>;
  quitAndInstall(): void;
  dispose(): void;
}

export type CreateUpdaterEngine = (handlers: UpdaterEngineHandlers) => UpdaterEngine;
