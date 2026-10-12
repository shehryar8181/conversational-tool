import { describe, expect, it } from 'vitest';

import { privacyExportPayloadSchema } from './privacy-export.js';
import { privacyPurgePayloadSchema } from './privacy-purge.js';
import { privacyRetentionPayloadSchema } from './privacy-retention.js';

describe('privacy job payloads', () => {
  it('accepts export/purge ids and rejects extra fields', () => {
    const exportId = '11111111-1111-4111-8111-111111111111';
    const userId = '22222222-2222-4222-8222-222222222222';

    expect(
      privacyExportPayloadSchema.parse({ exportRequestId: exportId, userId }),
    ).toEqual({ exportRequestId: exportId, userId });

    expect(() =>
      privacyExportPayloadSchema.parse({
        exportRequestId: exportId,
        userId,
        email: 'leak@example.com',
      }),
    ).toThrow();

    expect(
      privacyPurgePayloadSchema.parse({ deletionRequestId: exportId, userId }),
    ).toEqual({ deletionRequestId: exportId, userId });

    expect(privacyRetentionPayloadSchema.parse({})).toEqual({});
  });
});
