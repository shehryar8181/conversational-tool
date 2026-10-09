import { routes } from './routes';

const DEFAULT_RETURN = routes.app;

/**
 * Allow only relative in-app paths. Rejects open redirects and unsafe schemes.
 */
export function resolveSafeReturnPath(
  candidate: string | null | undefined,
  fallback: string = DEFAULT_RETURN,
): string {
  if (!candidate) {
    return fallback;
  }

  const value = candidate.trim();
  if (!value) {
    return fallback;
  }

  if (
    value.startsWith('//') ||
    value.includes('\\') ||
    /[\r\n\0]/.test(value) ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)
  ) {
    return fallback;
  }

  if (!value.startsWith('/')) {
    return fallback;
  }

  // Reject encoded protocol-relative and nested absolute URLs.
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return fallback;
  }

  if (
    decoded.startsWith('//') ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded) ||
    decoded.includes('\\')
  ) {
    return fallback;
  }

  // Keep path + optional query/hash within the app.
  if (!decoded.startsWith('/')) {
    return fallback;
  }

  return decoded;
}

export function withReturnPath(loginPath: string, returnPath: string): string {
  const safe = resolveSafeReturnPath(returnPath);
  if (safe === routes.app) {
    return loginPath;
  }
  const url = new URL(loginPath, 'http://local.invalid');
  url.searchParams.set('next', safe);
  return `${url.pathname}${url.search}`;
}
