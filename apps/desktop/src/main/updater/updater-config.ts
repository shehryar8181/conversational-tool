/**
 * Desktop updater configuration (M48).
 * Production automatic updates remain fail-closed until a trusted HTTPS feed
 * and code-signing readiness are explicitly configured (Authenticode → M62).
 */

export interface DesktopUpdaterConfig {
  readonly enabled: boolean;
  readonly feedUrl: string | null;
  readonly channel: 'stable';
  /** Operator assertion that release artifacts are signed for production installs. */
  readonly codeSigningConfigured: boolean;
  /** Allow mock/local updater engines outside packaged production. */
  readonly allowMock: boolean;
  readonly isPackaged: boolean;
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') {
    return true;
  }
  if (normalized === 'false' || normalized === '0') {
    return false;
  }
  throw new Error('Invalid boolean updater configuration value.');
}

function normalizeFeedUrl(raw: string | undefined, isPackaged: boolean): string | null {
  const value = raw?.trim();
  if (!value) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('DESKTOP_UPDATE_FEED_URL is not a valid absolute URL.');
  }
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
    throw new Error('DESKTOP_UPDATE_FEED_URL must use https (localhost http allowed for fixtures).');
  }
  if (isPackaged && parsed.protocol !== 'https:') {
    throw new Error('Packaged desktop updates require an https DESKTOP_UPDATE_FEED_URL.');
  }
  // Origin + optional path; strip trailing slash for consistency.
  return value.replace(/\/+$/, '');
}

export function loadDesktopUpdaterConfig(options: {
  readonly env?: NodeJS.ProcessEnv;
  readonly isPackaged: boolean;
}): DesktopUpdaterConfig {
  const env = options.env ?? process.env;
  const enabled = parseBoolean(env.DESKTOP_UPDATES_ENABLED, false);
  const codeSigningConfigured = parseBoolean(env.DESKTOP_CODE_SIGNING_CONFIGURED, false);
  const allowMock = parseBoolean(env.DESKTOP_UPDATE_ALLOW_MOCK, false);
  const feedUrl = normalizeFeedUrl(env.DESKTOP_UPDATE_FEED_URL, options.isPackaged);

  return {
    enabled,
    feedUrl,
    channel: 'stable',
    codeSigningConfigured,
    allowMock: allowMock && !options.isPackaged,
    isPackaged: options.isPackaged,
  };
}

/**
 * Whether production-style update checks may contact a remote feed.
 */
export function canContactRemoteFeed(config: DesktopUpdaterConfig): boolean {
  return config.enabled && Boolean(config.feedUrl) && (config.isPackaged || config.allowMock);
}

/**
 * Installs require explicit signing readiness in packaged builds (M62 Authenticode).
 */
export function canInstallUnderTrustPolicy(config: DesktopUpdaterConfig): boolean {
  if (!config.isPackaged) {
    return config.allowMock;
  }
  return config.codeSigningConfigured;
}
