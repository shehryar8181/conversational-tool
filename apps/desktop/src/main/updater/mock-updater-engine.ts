import type {
  CreateUpdaterEngine,
  UpdaterEngine,
  UpdaterEngineHandlers,
} from './updater-engine.js';

export interface MockUpdaterOptions {
  readonly availableVersion?: string | null;
  readonly releaseNotes?: string | null;
  readonly failCheck?: boolean;
  readonly failDownload?: boolean;
}

/**
 * Deterministic updater engine for unit tests and local mock validation.
 * Never contacts a network feed.
 */
export function createMockUpdaterEngine(options: MockUpdaterOptions = {}): CreateUpdaterEngine {
  return (handlers: UpdaterEngineHandlers): UpdaterEngine => {
    let feedUrl: string | null = null;
    let disposed = false;

    return {
      name: 'mock',
      setFeedUrl(url: string) {
        feedUrl = url;
      },
      async checkForUpdates() {
        if (disposed) {
          return;
        }
        handlers.onChecking();
        if (!feedUrl) {
          handlers.onError('Mock updater feed URL is not configured.');
          return;
        }
        if (options.failCheck) {
          handlers.onError('Mock update check failed.');
          return;
        }
        if (options.availableVersion) {
          handlers.onUpdateAvailable({
            version: options.availableVersion,
            releaseNotes: options.releaseNotes ?? null,
          });
          return;
        }
        handlers.onUpdateNotAvailable();
      },
      async downloadUpdate() {
        if (disposed) {
          return;
        }
        if (options.failDownload) {
          handlers.onError('Mock download failed.');
          return;
        }
        handlers.onDownloadProgress({
          percent: 50,
          bytesPerSecond: 1_000,
          transferred: 50,
          total: 100,
        });
        handlers.onDownloadProgress({
          percent: 100,
          bytesPerSecond: 1_000,
          transferred: 100,
          total: 100,
        });
        handlers.onDownloaded({
          version: options.availableVersion ?? '0.0.1',
          releaseNotes: options.releaseNotes ?? null,
        });
      },
      quitAndInstall() {
        // No-op in tests — real quitAndInstall restarts the process.
      },
      dispose() {
        disposed = true;
      },
    };
  };
}
