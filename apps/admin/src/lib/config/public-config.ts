/**
 * Browser-visible configuration only.
 * Never read server secrets (DATABASE_URL, BETTER_AUTH_SECRET, REDIS_URL, etc.).
 */

const AUTH_BASE_PATH = '/api/v1/auth';
const API_V1_PREFIX = '/api/v1';

export const ADMIN_PASSWORD_POLICY = {
  minLength: 12,
  maxLength: 128,
} as const;

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function readPublicApiOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'NEXT_PUBLIC_API_URL is required. Set it to the Fastify API origin (e.g. http://localhost:3001).',
      );
    }
    return 'http://localhost:3001';
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('NEXT_PUBLIC_API_URL is not a valid absolute URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('NEXT_PUBLIC_API_URL must use http or https.');
  }

  if (parsed.pathname !== '/' && parsed.pathname !== '') {
    throw new Error(
      'NEXT_PUBLIC_API_URL must be an origin only (no path). Auth uses basePath /api/v1/auth separately.',
    );
  }

  return trimTrailingSlash(parsed.origin);
}

let cachedOrigin: string | undefined;

export function getPublicApiOrigin(): string {
  if (!cachedOrigin) {
    cachedOrigin = readPublicApiOrigin();
  }
  return cachedOrigin;
}

export function getAuthBasePath(): string {
  return AUTH_BASE_PATH;
}

export function getApiV1Prefix(): string {
  return API_V1_PREFIX;
}

export function getAuthBaseURL(): string {
  return getPublicApiOrigin();
}

export function buildApiV1Url(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getPublicApiOrigin()}${API_V1_PREFIX}${normalized}`;
}

export function resetPublicConfigCache(): void {
  cachedOrigin = undefined;
}
