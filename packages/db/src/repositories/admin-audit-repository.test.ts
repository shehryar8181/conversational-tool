import { describe, expect, it } from 'vitest';

import { sanitizeAdminAuditMetadata } from './admin-audit-repository.js';

describe('sanitizeAdminAuditMetadata', () => {
  it('strips sensitive keys while preserving sessionsRevoked', () => {
    expect(
      sanitizeAdminAuditMetadata({
        role: 'SUPER_ADMIN',
        password: 'secret',
        sessionToken: 'abc',
        sessionId: 'should-drop',
        sessionsRevoked: 3,
        nested: { apiKey: 'x', ok: true },
      }),
    ).toEqual({
      role: 'SUPER_ADMIN',
      sessionsRevoked: 3,
      nested: { ok: true },
    });
  });

  it('truncates overly long string values', () => {
    const truncated = sanitizeAdminAuditMetadata({
      note: 'x'.repeat(300),
    });
    expect(String(truncated.note).endsWith('…')).toBe(true);
    expect(String(truncated.note).length).toBe(257);
  });
});
