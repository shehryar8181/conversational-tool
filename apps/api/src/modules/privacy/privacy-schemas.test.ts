import { describe, expect, it } from 'vitest';

import {
  requestPrivacyDeletionSchema,
  requestPrivacyExportSchema,
} from './privacy-schemas.js';

describe('privacy request schemas', () => {
  it('requires explicit export confirmation', () => {
    expect(requestPrivacyExportSchema.parse({ confirm: true })).toEqual({ confirm: true });
    expect(() => requestPrivacyExportSchema.parse({ confirm: false })).toThrow();
    expect(() => requestPrivacyExportSchema.parse({})).toThrow();
  });

  it('requires DELETE phrase and email for deletion', () => {
    expect(
      requestPrivacyDeletionSchema.parse({
        confirmPhrase: 'DELETE',
        emailConfirmation: 'user@example.com',
      }),
    ).toEqual({
      confirmPhrase: 'DELETE',
      emailConfirmation: 'user@example.com',
    });
    expect(() =>
      requestPrivacyDeletionSchema.parse({
        confirmPhrase: 'delete',
        emailConfirmation: 'user@example.com',
      }),
    ).toThrow();
  });
});
