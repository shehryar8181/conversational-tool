import { afterEach, describe, expect, it } from 'vitest';

import { assertProductionRuntimeGuards } from './production-guards.js';

const ENV_KEYS = [
  'PRODUCTION_ALLOW_LOOPBACK',
  'POSTGRES_PASSWORD',
  'QUEUE_PREFIX',
] as const;

describe('assertProductionRuntimeGuards', () => {
  const previous = new Map<string, string | undefined>();

  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = previous.get(key);
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    previous.clear();
  });

  function setEnv(key: (typeof ENV_KEYS)[number], value: string | undefined): void {
    previous.set(key, process.env[key]);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  it('rejects loopback database URLs by default', () => {
    setEnv('PRODUCTION_ALLOW_LOOPBACK', undefined);
    expect(() =>
      assertProductionRuntimeGuards({
        databaseUrl: 'postgresql://app:secret@localhost:5432/app',
        redisUrl: 'redis://redis:6379',
        authBaseUrl: 'https://api.example.com',
        corsOrigins: ['https://app.example.com'],
        queuePrefix: 'project:production',
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('allows loopback when explicitly enabled for local rehearsal', () => {
    setEnv('PRODUCTION_ALLOW_LOOPBACK', 'true');
    expect(() =>
      assertProductionRuntimeGuards({
        databaseUrl: 'postgresql://app:secret@127.0.0.1:5432/app',
        redisUrl: 'redis://127.0.0.1:6379',
        authBaseUrl: 'http://127.0.0.1:3001',
        corsOrigins: ['http://localhost:3000'],
        queuePrefix: 'project:production',
      }),
    ).not.toThrow();
  });

  it('rejects development queue prefixes and passwords', () => {
    setEnv('PRODUCTION_ALLOW_LOOPBACK', undefined);
    setEnv('POSTGRES_PASSWORD', 'local_dev_only_change_me');
    expect(() =>
      assertProductionRuntimeGuards({
        databaseUrl: 'postgresql://app:secret@postgres:5432/app',
        redisUrl: 'redis://redis:6379',
        authBaseUrl: 'https://api.example.com',
        corsOrigins: ['https://app.example.com'],
        queuePrefix: 'project:development',
      }),
    ).toThrow(/QUEUE_PREFIX|POSTGRES_PASSWORD/);
  });
});
