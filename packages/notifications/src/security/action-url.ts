import { NotificationError } from '../errors/notification-error.js';

/**
 * Ensure transactional links use a configured trusted origin.
 * Never derive allowed hosts from an inbound request Host header.
 */
export function assertTrustedActionUrl(
  actionUrl: string,
  allowedOrigins: readonly string[],
): string {
  let parsed: URL;
  try {
    parsed = new URL(actionUrl);
  } catch {
    throw new NotificationError('INVALID_LINK', 'Action URL is not a valid absolute URL.', {
      retryable: false,
    });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new NotificationError('INVALID_LINK', 'Action URL must use http or https.', {
      retryable: false,
    });
  }

  if (parsed.username || parsed.password) {
    throw new NotificationError('INVALID_LINK', 'Action URL must not include credentials.', {
      retryable: false,
    });
  }

  const origin = `${parsed.protocol}//${parsed.host}`;
  const normalizedAllowed = allowedOrigins.map((item) => item.replace(/\/+$/, ''));
  if (!normalizedAllowed.includes(origin)) {
    throw new NotificationError(
      'INVALID_LINK',
      'Action URL origin is not in the configured allowlist.',
      { retryable: false },
    );
  }

  return parsed.toString();
}
