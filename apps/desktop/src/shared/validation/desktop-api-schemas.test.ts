import { describe, expect, it } from 'vitest';

import { alwaysOnTopPayloadSchema, persistedWindowSettingsSchema } from './desktop-api-schemas.js';

describe('desktop API schemas', () => {
  it('accepts boolean always-on-top payloads', () => {
    expect(alwaysOnTopPayloadSchema.parse({ enabled: true })).toEqual({ enabled: true });
    expect(alwaysOnTopPayloadSchema.parse({ enabled: false })).toEqual({ enabled: false });
  });

  it('rejects non-boolean always-on-top payloads', () => {
    expect(alwaysOnTopPayloadSchema.safeParse({ enabled: 'yes' }).success).toBe(false);
    expect(alwaysOnTopPayloadSchema.safeParse({ enabled: 1 }).success).toBe(false);
    expect(alwaysOnTopPayloadSchema.safeParse({}).success).toBe(false);
    expect(alwaysOnTopPayloadSchema.safeParse({ enabled: true, extra: true }).success).toBe(false);
  });

  it('rejects malformed persisted bounds', () => {
    expect(
      persistedWindowSettingsSchema.safeParse({
        alwaysOnTop: true,
        bounds: { x: 0, y: 0, width: -10, height: 100 },
      }).success,
    ).toBe(false);
  });
});
