import { app } from 'electron';

export interface DesktopConfig {
  readonly apiOrigin: string;
  readonly webOrigin: string;
  /** Origin header sent on main-process auth requests (must be trusted by the API). */
  readonly authRequestOrigin: string;
  readonly authBasePath: string;
  readonly apiV1Prefix: string;
  readonly isPackaged: boolean;
}

const AUTH_BASE_PATH = '/api/v1/auth';
const API_V1_PREFIX = '/api/v1';
const DEV_DEFAULT_API = 'http://localhost:3001';
const DEV_DEFAULT_WEB = 'http://localhost:3000';
const DEV_AUTH_REQUEST_ORIGIN = 'http://localhost:5173';

let cachedConfig: DesktopConfig | null = null;

export function loadDesktopConfig(env: NodeJS.ProcessEnv = process.env): DesktopConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const isPackaged = app.isPackaged;
  const apiOrigin = readOrigin(env.DESKTOP_API_URL, {
    name: 'DESKTOP_API_URL',
    fallback: isPackaged ? null : DEV_DEFAULT_API,
    requireInPackaged: true,
  });
  const webOrigin = readOrigin(env.DESKTOP_WEB_URL, {
    name: 'DESKTOP_WEB_URL',
    fallback: isPackaged ? null : DEV_DEFAULT_WEB,
    requireInPackaged: true,
  });
  const authRequestOrigin = readOrigin(env.DESKTOP_AUTH_ORIGIN, {
    name: 'DESKTOP_AUTH_ORIGIN',
    fallback: isPackaged ? webOrigin : DEV_AUTH_REQUEST_ORIGIN,
    requireInPackaged: false,
  });

  cachedConfig = {
    apiOrigin,
    webOrigin,
    authRequestOrigin,
    authBasePath: AUTH_BASE_PATH,
    apiV1Prefix: API_V1_PREFIX,
    isPackaged,
  };
  return cachedConfig;
}

export function resetDesktopConfigCache(): void {
  cachedConfig = null;
}

function readOrigin(
  raw: string | undefined,
  options: {
    name: string;
    fallback: string | null;
    requireInPackaged: boolean;
  },
): string {
  const value = raw?.trim();
  if (!value) {
    if (options.fallback) {
      return options.fallback;
    }
    if (options.requireInPackaged) {
      throw new Error(
        `${options.name} is required for packaged desktop builds and must be an absolute http(s) origin.`,
      );
    }
    throw new Error(`${options.name} is required.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${options.name} is not a valid absolute URL.`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${options.name} must use http or https.`);
  }

  if (parsed.pathname !== '/' && parsed.pathname !== '') {
    throw new Error(`${options.name} must be an origin only (no path).`);
  }

  if (app.isPackaged && parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') {
    throw new Error(`${options.name} must use https in packaged builds (localhost http allowed).`);
  }

  return parsed.origin.replace(/\/+$/, '');
}
