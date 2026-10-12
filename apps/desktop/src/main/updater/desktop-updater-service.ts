import type {
  DesktopUpdaterActionResult,
  DesktopUpdaterCheckResult,
  DesktopUpdaterSnapshot,
  UpdaterErrorCode,
  UpdaterPhase,
} from '../../shared/types/updater-types.js';
import { mainLogger } from '../lib/logger.js';
import {
  canContactRemoteFeed,
  canInstallUnderTrustPolicy,
  type DesktopUpdaterConfig,
} from './updater-config.js';
import { sanitizeReleaseNotes } from './sanitize-release-notes.js';
import type { CreateUpdaterEngine, UpdaterEngine } from './updater-engine.js';

export interface DesktopUpdaterServiceOptions {
  readonly config: DesktopUpdaterConfig;
  readonly currentVersion: string;
  readonly createEngine: CreateUpdaterEngine;
  readonly isCriticalWorkActive?: () => boolean;
  readonly onSnapshot?: (snapshot: DesktopUpdaterSnapshot) => void;
}

export class DesktopUpdaterService {
  private readonly config: DesktopUpdaterConfig;
  private readonly currentVersion: string;
  private readonly isCriticalWorkActive: () => boolean;
  private readonly onSnapshot?: (snapshot: DesktopUpdaterSnapshot) => void;
  private engine: UpdaterEngine | null = null;
  private phase: UpdaterPhase = 'disabled';
  private availableVersion: string | null = null;
  private releaseNotes: string | null = null;
  private progress: DesktopUpdaterSnapshot['progress'] = null;
  private errorCode: UpdaterErrorCode | null = null;
  private errorMessage: string | null = null;
  private checkInFlight = false;
  private downloadInFlight = false;
  private disposed = false;

  constructor(options: DesktopUpdaterServiceOptions) {
    this.config = options.config;
    this.currentVersion = options.currentVersion;
    this.isCriticalWorkActive = options.isCriticalWorkActive ?? (() => false);
    this.onSnapshot = options.onSnapshot;

    if (!canContactRemoteFeed(this.config)) {
      this.phase = 'disabled';
      this.errorCode = this.config.enabled ? 'FEED_UNAVAILABLE' : 'UPDATES_DISABLED';
      this.errorMessage = this.describeDisabledReason();
      return;
    }

    this.engine = options.createEngine({
      onChecking: () => this.applyPhase('checking'),
      onUpdateAvailable: (info) => {
        this.availableVersion = info.version;
        this.releaseNotes = sanitizeReleaseNotes(info.releaseNotes);
        this.progress = null;
        this.errorCode = null;
        this.errorMessage = null;
        this.applyPhase('available');
      },
      onUpdateNotAvailable: () => {
        this.availableVersion = null;
        this.releaseNotes = null;
        this.progress = null;
        this.errorCode = null;
        this.errorMessage = null;
        this.applyPhase('idle');
      },
      onDownloadProgress: (progress) => {
        this.progress = progress;
        this.applyPhase('downloading');
      },
      onDownloaded: (info) => {
        this.availableVersion = info.version;
        this.releaseNotes = sanitizeReleaseNotes(info.releaseNotes);
        this.progress = {
          percent: 100,
          bytesPerSecond: 0,
          transferred: this.progress?.total ?? 0,
          total: this.progress?.total ?? 0,
        };
        this.errorCode = null;
        this.errorMessage = null;
        if (!canInstallUnderTrustPolicy(this.config)) {
          this.errorCode = 'SIGNATURE_REQUIRED';
          this.errorMessage =
            'Update downloaded, but installation is disabled until code signing is configured (deferred to production cutover).';
          this.applyPhase('error');
          return;
        }
        this.applyPhase('ready');
      },
      onError: (message) => {
        this.checkInFlight = false;
        this.downloadInFlight = false;
        this.progress = null;
        this.errorCode = 'UNKNOWN';
        this.errorMessage = 'Update check or download failed.';
        mainLogger.warn('Desktop updater error', {
          reason: message.slice(0, 200),
        });
        this.applyPhase('error');
      },
    });

    this.engine.setFeedUrl(this.config.feedUrl!);
    this.phase = 'idle';
    this.errorCode = null;
    this.errorMessage = null;
  }

  getSnapshot(): DesktopUpdaterSnapshot {
    return {
      phase: this.phase,
      currentVersion: this.currentVersion,
      availableVersion: this.availableVersion,
      releaseNotes: this.releaseNotes,
      progress: this.progress,
      errorCode: this.errorCode,
      errorMessage: this.errorMessage,
      canInstall: this.phase === 'ready' && canInstallUnderTrustPolicy(this.config),
      updatesConfigured: canContactRemoteFeed(this.config),
      channel: this.config.channel,
    };
  }

  async checkForUpdates(): Promise<DesktopUpdaterCheckResult> {
    if (!this.engine || this.phase === 'disabled') {
      return {
        ok: false,
        snapshot: this.getSnapshot(),
        message: this.errorMessage ?? 'Updates are not available.',
      };
    }
    if (this.checkInFlight || this.downloadInFlight || this.phase === 'downloading') {
      return {
        ok: false,
        snapshot: this.getSnapshot(),
        message: 'An update operation is already in progress.',
      };
    }

    this.checkInFlight = true;
    try {
      await this.engine.checkForUpdates();
      return { ok: true, snapshot: this.getSnapshot() };
    } catch {
      this.errorCode = 'NETWORK';
      this.errorMessage = 'Unable to check for updates.';
      this.applyPhase('error');
      return { ok: false, snapshot: this.getSnapshot(), message: this.errorMessage };
    } finally {
      this.checkInFlight = false;
    }
  }

  async downloadUpdate(): Promise<DesktopUpdaterActionResult> {
    if (!this.engine) {
      return { ok: false, snapshot: this.getSnapshot(), message: 'Updates are not available.' };
    }
    if (this.phase !== 'available' && this.phase !== 'error') {
      return {
        ok: false,
        snapshot: this.getSnapshot(),
        message: 'No update is ready to download.',
      };
    }
    if (this.phase === 'error' && this.errorCode === 'SIGNATURE_REQUIRED') {
      return {
        ok: false,
        snapshot: this.getSnapshot(),
        message: this.errorMessage ?? 'Installation is not permitted.',
      };
    }
    if (!this.availableVersion) {
      return { ok: false, snapshot: this.getSnapshot(), message: 'No update is available.' };
    }
    if (this.downloadInFlight || this.checkInFlight) {
      return {
        ok: false,
        snapshot: this.getSnapshot(),
        message: 'An update operation is already in progress.',
      };
    }

    this.downloadInFlight = true;
    this.applyPhase('downloading');
    try {
      await this.engine.downloadUpdate();
      return { ok: true, snapshot: this.getSnapshot() };
    } catch {
      this.errorCode = 'DOWNLOAD_FAILED';
      this.errorMessage = 'Update download failed.';
      this.applyPhase('error');
      return { ok: false, snapshot: this.getSnapshot(), message: this.errorMessage };
    } finally {
      this.downloadInFlight = false;
    }
  }

  installUpdate(): DesktopUpdaterActionResult {
    if (!this.engine) {
      return { ok: false, snapshot: this.getSnapshot(), message: 'Updates are not available.' };
    }
    if (this.phase !== 'ready' || !canInstallUnderTrustPolicy(this.config)) {
      return {
        ok: false,
        snapshot: this.getSnapshot(),
        message:
          this.errorMessage ??
          'Installation is not available. Signing readiness or download completion is missing.',
      };
    }
    if (this.isCriticalWorkActive()) {
      return {
        ok: false,
        snapshot: this.getSnapshot(),
        message: 'Stop listening / active capture before installing the update.',
      };
    }

    try {
      this.engine.quitAndInstall();
      return { ok: true, snapshot: this.getSnapshot() };
    } catch {
      this.errorCode = 'INSTALL_BLOCKED';
      this.errorMessage = 'Unable to start the installer.';
      this.applyPhase('error');
      return { ok: false, snapshot: this.getSnapshot(), message: this.errorMessage };
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.engine?.dispose();
    this.engine = null;
  }

  private describeDisabledReason(): string {
    if (!this.config.enabled) {
      return 'Automatic updates are disabled in this build configuration.';
    }
    if (!this.config.feedUrl) {
      return 'No trusted update feed is configured.';
    }
    if (!this.config.isPackaged && !this.config.allowMock) {
      return 'Update checks are disabled in development unless a mock feed is explicitly enabled.';
    }
    return 'Updates are not available.';
  }

  private applyPhase(phase: UpdaterPhase): void {
    this.phase = phase;
    this.onSnapshot?.(this.getSnapshot());
  }
}

export function createDesktopUpdaterService(
  options: DesktopUpdaterServiceOptions,
): DesktopUpdaterService {
  return new DesktopUpdaterService(options);
}
