/**
 * Validate WebSocket Origin against the same trusted-origin allowlist used by Better Auth / CORS.
 * Missing Origin is rejected — desktop main-process clients must send DESKTOP_AUTH_ORIGIN.
 */
export function isTrustedRealtimeOrigin(
  originHeader: string | string[] | undefined,
  trustedOrigins: readonly string[],
): boolean {
  if (typeof originHeader !== 'string' || originHeader.trim() === '') {
    return false;
  }
  if (originHeader === 'null') {
    return false;
  }

  let origin: string;
  try {
    origin = new URL(originHeader).origin;
  } catch {
    return false;
  }

  return trustedOrigins.includes(origin);
}
