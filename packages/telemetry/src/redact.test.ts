import { describe, expect, it } from 'vitest';

import {
  REDACTION_PLACEHOLDER,
  redactFields,
  redactUrl,
  redactValue,
  sanitizeErrorMessage,
} from './redact.js';

describe('redactValue', () => {
  it('redacts password, token, and api key fields', () => {
    const result = redactValue({
      password: 'secret',
      accessToken: 'abc',
      api_key: 'sk-abcdefghijklmnopqrstuvwxyz',
      ok: true,
    }) as Record<string, unknown>;
    expect(result.password).toBe(REDACTION_PLACEHOLDER);
    expect(result.accessToken).toBe(REDACTION_PLACEHOLDER);
    expect(result.api_key).toBe(REDACTION_PLACEHOLDER);
    expect(result.ok).toBe(true);
  });

  it('redacts prompt/answer/transcript content keys', () => {
    const result = redactValue({
      prompt: 'full user prompt',
      answer: 'model answer',
      transcript: 'spoken words',
      feature: 'assistance',
    }) as Record<string, unknown>;
    expect(result.prompt).toBe(REDACTION_PLACEHOLDER);
    expect(result.answer).toBe(REDACTION_PLACEHOLDER);
    expect(result.transcript).toBe(REDACTION_PLACEHOLDER);
    expect(result.feature).toBe('assistance');
  });

  it('redacts nested secrets and credential-bearing URLs', () => {
    const result = redactValue({
      nested: { refresh_token: 'xyz', note: 'safe' },
      link: 'https://example.com/reset?token=abc123&email=user@example.com',
    }) as Record<string, unknown>;
    const nested = result.nested as Record<string, unknown>;
    expect(nested.refresh_token).toBe(REDACTION_PLACEHOLDER);
    expect(nested.note).toBe('safe');
    expect(String(result.link)).toContain(REDACTION_PLACEHOLDER);
    expect(String(result.link)).not.toContain('abc123');
  });

  it('does not throw on circular or exotic values', () => {
    const circular: Record<string, unknown> = { a: 1 };
    circular.self = circular;
    expect(() => redactValue(circular)).not.toThrow();
    expect(redactValue(undefined)).toBeNull();
  });
});

describe('redactUrl / sanitizeErrorMessage', () => {
  it('strips sensitive query params', () => {
    expect(redactUrl('https://api.example.com/x?api_key=secret&q=1')).toContain(
      REDACTION_PLACEHOLDER,
    );
  });

  it('sanitizes error messages that look like secrets', () => {
    expect(sanitizeErrorMessage('Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc')).toBe(
      'An unexpected error occurred.',
    );
    expect(sanitizeErrorMessage('Connection refused')).toBe('Connection refused');
  });
});

describe('redactFields', () => {
  it('flattens nested values to safe scalars', () => {
    const fields = redactFields({
      password: 'x',
      count: 2,
      nested: { token: 'y', ok: true },
    });
    expect(fields?.password).toBe(REDACTION_PLACEHOLDER);
    expect(fields?.count).toBe(2);
    expect(String(fields?.nested)).toContain(REDACTION_PLACEHOLDER);
  });
});
