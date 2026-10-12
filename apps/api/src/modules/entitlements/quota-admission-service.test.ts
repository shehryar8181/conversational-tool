import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';

import { DEFAULT_ENTITLEMENT_POLICY } from '@project/billing';
import type { Logger } from '@project/telemetry';

import { QuotaAdmissionService } from './quota-admission-service.js';

describe('QuotaAdmissionService (unit)', () => {
  it('resolves builtin default policy', () => {
    const logger: Logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const service = new QuotaAdmissionService({
      db: {} as never,
      logger,
    });
    expect(service.resolvePolicy(DEFAULT_ENTITLEMENT_POLICY.key).quotas).toEqual([]);
  });

  it('rejects unknown policy keys', () => {
    const logger: Logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const service = new QuotaAdmissionService({
      db: {} as never,
      logger,
    });
    expect(() => service.resolvePolicy(`missing_${randomUUID()}`)).toThrowError(
      expect.objectContaining({ code: 'ENTITLEMENT_DENIED' }),
    );
  });
});
