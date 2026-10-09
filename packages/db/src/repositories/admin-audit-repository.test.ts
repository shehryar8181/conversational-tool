import { describe, expect, it } from 'vitest';

import { sanitizeAdminAuditMetadata } from './admin-audit-repository.js';

describe('sanitizeAdminAuditMetadata', () => {
  it('strips sensitive keys', () => {
    expect(
      sanitizeAdminAuditMetadata({
        role: 'SUPER_ADMIN',
        password: 'secret',
        sessionToken: 'abc',
        nested: { apiKey: 'x', ok: true },
      }),
    ).toEqual({
      role: 'SUPER_ADMIN',
      nested: { ok: true },
    });
  });
});
