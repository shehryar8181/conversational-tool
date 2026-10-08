const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * Validate an optional caller-provided request ID.
 * Untrusted/invalid values are ignored; Fastify generates an internal ID.
 */
export function sanitizeIncomingRequestId(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!REQUEST_ID_PATTERN.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export function createRequestId(): string {
  return crypto.randomUUID();
}
