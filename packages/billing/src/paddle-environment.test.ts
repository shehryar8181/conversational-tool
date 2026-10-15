import { describe, expect, it } from 'vitest';

import {
  detectPaddleApiKeyEnvironment,
  findPaddleCredentialEnvironmentMismatches,
  normalizePaddleEnvironment,
  redactSecretPresence,
} from './paddle-environment.js';

describe('paddle-environment helpers', () => {
  it('normalizes live aliases to production', () => {
    expect(normalizePaddleEnvironment('live')).toBe('production');
    expect(normalizePaddleEnvironment('production')).toBe('production');
    expect(normalizePaddleEnvironment('sandbox')).toBe('sandbox');
    expect(normalizePaddleEnvironment('staging')).toBeNull();
  });

  it('detects documented API key environment prefixes', () => {
    expect(
      detectPaddleApiKeyEnvironment(
        'pdl_sdbx_apikey_01abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUV_XYZ',
      ),
    ).toBe('sandbox');
    expect(
      detectPaddleApiKeyEnvironment(
        'pdl_live_apikey_01abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUV_XYZ',
      ),
    ).toBe('production');
  });

  it('reports credential mismatches without exposing secrets', () => {
    const mismatches = findPaddleCredentialEnvironmentMismatches({
      environment: 'sandbox',
      apiKey: 'pdl_live_apikey_01abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUV_XYZ',
      clientToken: null,
    });
    expect(mismatches).toHaveLength(1);
    expect(mismatches[0]?.field).toBe('apiKey');
    expect(JSON.stringify(mismatches)).not.toContain('pdl_live_apikey');
  });

  it('redacts secret presence only', () => {
    expect(redactSecretPresence('secret-value')).toEqual({ present: true, length: 12 });
    expect(redactSecretPresence(null)).toEqual({ present: false, length: 0 });
  });
});
