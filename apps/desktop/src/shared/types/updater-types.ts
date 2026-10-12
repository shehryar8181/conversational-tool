export const UPDATER_PHASES = [
  'disabled',
  'idle',
  'checking',
  'available',
  'downloading',
  'ready',
  'error',
] as const;

export type UpdaterPhase = (typeof UPDATER_PHASES)[number];

export type UpdaterErrorCode =
  | 'UPDATES_DISABLED'
  | 'FEED_UNAVAILABLE'
  | 'NETWORK'
  | 'MANIFEST_INVALID'
  | 'SIGNATURE_REQUIRED'
  | 'DOWNLOAD_FAILED'
  | 'INSTALL_BLOCKED'
  | 'BUSY'
  | 'UNSUPPORTED'
  | 'UNKNOWN';

export interface DesktopUpdaterProgress {
  readonly percent: number;
  readonly bytesPerSecond: number;
  readonly transferred: number;
  readonly total: number;
}

export interface DesktopUpdaterSnapshot {
  readonly phase: UpdaterPhase;
  readonly currentVersion: string;
  readonly availableVersion: string | null;
  /** Plain-text release notes only — never HTML. */
  readonly releaseNotes: string | null;
  readonly progress: DesktopUpdaterProgress | null;
  readonly errorCode: UpdaterErrorCode | null;
  readonly errorMessage: string | null;
  /** True only when a downloaded update may be installed under current trust policy. */
  readonly canInstall: boolean;
  readonly updatesConfigured: boolean;
  readonly channel: 'stable';
}

export interface DesktopUpdaterCheckResult {
  readonly ok: boolean;
  readonly snapshot: DesktopUpdaterSnapshot;
  readonly message?: string;
}

export interface DesktopUpdaterActionResult {
  readonly ok: boolean;
  readonly snapshot: DesktopUpdaterSnapshot;
  readonly message?: string;
}
