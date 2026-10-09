import { describe, expect, it } from 'vitest';

import { assertNoPayload, parseAlwaysOnTopPayload } from './ipc-validation.js';

describe('IPC validation', () => {
  it('parses always-on-top booleans only', () => {
    expect(parseAlwaysOnTopPayload({ enabled: true })).toBe(true);
    expect(() => parseAlwaysOnTopPayload({ enabled: 'true' })).toThrow(
      'Invalid always-on-top payload',
    );
  });

  it('rejects unexpected payloads for no-arg operations', () => {
    expect(() => assertNoPayload(undefined)).not.toThrow();
    expect(() => assertNoPayload(null)).not.toThrow();
    expect(() => assertNoPayload({ unexpected: true })).toThrow('Unexpected IPC payload');
  });
});
