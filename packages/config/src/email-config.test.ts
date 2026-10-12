import { afterEach, describe, expect, it } from 'vitest';

import { loadEmailConfig } from './email-config.js';

const ORIGINAL = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL);
});

describe('loadEmailConfig (M47)', () => {
  it('defaults to unavailable without inventing a sender', () => {
    delete process.env.EMAIL_TRANSPORT;
    delete process.env.EMAIL_FROM;
    const config = loadEmailConfig({ environment: 'development' });
    expect(config.transport).toBe('unavailable');
    expect(config.fromAddress).toBeNull();
  });

  it('requires EMAIL_FROM for smtp', () => {
    process.env.EMAIL_TRANSPORT = 'smtp';
    process.env.EMAIL_SMTP_HOST = 'smtp.example.com';
    delete process.env.EMAIL_FROM;
    expect(() => loadEmailConfig({ environment: 'development' })).toThrow(/EMAIL_FROM/);
  });

  it('rejects memory transport in production', () => {
    process.env.EMAIL_TRANSPORT = 'memory';
    expect(() => loadEmailConfig({ environment: 'production' })).toThrow(/memory/);
  });
});
