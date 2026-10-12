import { describe, expect, it } from 'vitest';

import {
  adminAuditListQuerySchema,
  resolveAuditListRange,
} from './admin-audit-schemas.js';

describe('admin audit schemas (M44)', () => {
  it('defaults page size and view', () => {
    const parsed = adminAuditListQuerySchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(25);
    expect(parsed.view).toBe('all');
  });

  it('rejects unknown actions', () => {
    expect(adminAuditListQuerySchema.safeParse({ action: 'not.a.real.action' }).success).toBe(
      false,
    );
  });

  it('rejects inverted ranges', () => {
    expect(
      adminAuditListQuerySchema.safeParse({
        from: '2026-10-12T00:00:00.000Z',
        to: '2026-10-01T00:00:00.000Z',
      }).success,
    ).toBe(false);
  });

  it('resolves default 7d range', () => {
    const range = resolveAuditListRange(adminAuditListQuerySchema.parse({}));
    expect(range.from).toBeInstanceOf(Date);
    expect(range.to).toBeInstanceOf(Date);
    expect(range.to!.getTime() - range.from!.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
  });
});
