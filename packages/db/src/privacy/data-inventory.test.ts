import { describe, expect, it } from 'vitest';

import {
  DATA_CATEGORIES,
  DATA_CATEGORY_REGISTRY,
  RETENTION_POLICIES,
} from './data-inventory.js';

describe('DATA_CATEGORY_REGISTRY', () => {
  it('covers every declared category id exactly once', () => {
    const ids = DATA_CATEGORY_REGISTRY.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...DATA_CATEGORIES].sort());
  });

  it('assigns a known retention policy to every category', () => {
    for (const category of DATA_CATEGORY_REGISTRY) {
      expect(RETENTION_POLICIES[category.retentionPolicyKey as keyof typeof RETENTION_POLICIES]).toBeDefined();
      expect(category.deletion).toMatch(/^(delete|anonymize|scrub|retain|local_only|external_boundary)$/);
      expect(category.export).toMatch(/^(include|exclude|metadata_only)$/);
    }
  });

  it('retains admin audit logs and treats electron prefs as local-only', () => {
    const audit = DATA_CATEGORY_REGISTRY.find((c) => c.id === 'admin_audit_logs');
    const local = DATA_CATEGORY_REGISTRY.find((c) => c.id === 'electron_local_prefs');
    expect(audit?.deletion).toBe('retain');
    expect(audit?.export).toBe('exclude');
    expect(local?.deletion).toBe('local_only');
  });
});
