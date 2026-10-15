/**
 * Shared Paddle environment helpers (M61).
 * Sandbox and live credentials must never be silently substituted.
 */

export type PaddleProviderEnvironment = 'sandbox' | 'production';

export function normalizePaddleEnvironment(
  value: string | undefined | null,
): PaddleProviderEnvironment | null {
  if (!value) {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'sandbox') {
    return 'sandbox';
  }
  if (normalized === 'production' || normalized === 'live') {
    return 'production';
  }
  return null;
}

/**
 * Detect obvious sandbox/live key mismatches from Paddle's documented prefixes.
 * Returns null when the key format is legacy/unknown (do not invent a match).
 */
export function detectPaddleApiKeyEnvironment(
  apiKey: string | null | undefined,
): PaddleProviderEnvironment | 'unknown' | null {
  if (!apiKey) {
    return null;
  }
  if (apiKey.includes('_sdbx_') || apiKey.startsWith('pdl_sdbx_')) {
    return 'sandbox';
  }
  if (apiKey.includes('_live_') || apiKey.startsWith('pdl_live_')) {
    return 'production';
  }
  return 'unknown';
}

export function detectPaddleClientTokenEnvironment(
  clientToken: string | null | undefined,
): PaddleProviderEnvironment | 'unknown' | null {
  if (!clientToken) {
    return null;
  }
  // Client-side tokens commonly include live_/test_ style markers; treat conservatively.
  if (/sdbx|sandbox|test/i.test(clientToken) && !/live/i.test(clientToken)) {
    return 'sandbox';
  }
  if (/_live_|live_/i.test(clientToken)) {
    return 'production';
  }
  return 'unknown';
}

export interface PaddleCredentialMismatch {
  readonly field: 'apiKey' | 'clientToken';
  readonly configuredEnvironment: PaddleProviderEnvironment;
  readonly detectedEnvironment: PaddleProviderEnvironment;
}

export function findPaddleCredentialEnvironmentMismatches(input: {
  readonly environment: PaddleProviderEnvironment;
  readonly apiKey: string | null;
  readonly clientToken: string | null;
}): readonly PaddleCredentialMismatch[] {
  const mismatches: PaddleCredentialMismatch[] = [];
  const apiEnv = detectPaddleApiKeyEnvironment(input.apiKey);
  if (apiEnv === 'sandbox' || apiEnv === 'production') {
    if (apiEnv !== input.environment) {
      mismatches.push({
        field: 'apiKey',
        configuredEnvironment: input.environment,
        detectedEnvironment: apiEnv,
      });
    }
  }
  const tokenEnv = detectPaddleClientTokenEnvironment(input.clientToken);
  if (tokenEnv === 'sandbox' || tokenEnv === 'production') {
    if (tokenEnv !== input.environment) {
      mismatches.push({
        field: 'clientToken',
        configuredEnvironment: input.environment,
        detectedEnvironment: tokenEnv,
      });
    }
  }
  return mismatches;
}

/** Safe summary for readiness artifacts — never includes secret values. */
export function redactSecretPresence(value: string | null | undefined): {
  readonly present: boolean;
  readonly length: number;
} {
  if (!value) {
    return { present: false, length: 0 };
  }
  return { present: true, length: value.length };
}
