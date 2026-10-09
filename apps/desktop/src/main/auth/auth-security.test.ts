import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const authDir = path.dirname(fileURLToPath(import.meta.url));

function read(relative: string): string {
  return readFileSync(path.join(authDir, relative), 'utf8');
}

describe('desktop auth security boundaries', () => {
  it('uses a persistent Electron session partition for cookies', () => {
    const source = read('auth-session.ts');
    expect(source).toContain('persist:desktop-auth');
    expect(source).toContain('fromPartition');
  });

  it('never logs passwords, cookies, or auth response bodies', () => {
    const client = read('auth-api-client.ts');
    const handlers = read('auth-handlers.ts');
    const loggerCalls = [...client.matchAll(/mainLogger\.\w+\([\s\S]*?\);/g)].map(
      (match) => match[0],
    );

    expect(loggerCalls.join('\n')).not.toMatch(
      /password|cookie|authorization|bodyText|set-cookie/i,
    );
    expect(handlers).toContain("mainLogger.warn('Rejected auth IPC call from untrusted sender')");
    expect(handlers).not.toMatch(/mainLogger\.\w+\([\s\S]*password|cookie|authorization/i);
    expect(client).toContain("mainLogger.warn('Desktop auth request failed'");
    expect(client).toContain('path: options.path');
  });

  it('rejects untrusted IPC senders before auth operations', () => {
    const handlers = read('auth-handlers.ts');
    expect(handlers).toContain('isTrustedIpcSender');
    expect(handlers).toContain("throw new IpcValidationError('Untrusted IPC sender')");
    expect(handlers).toContain('desktopSignInRequestSchema.safeParse');
    expect(handlers).toContain('desktopExternalAuthPathSchema.safeParse');
  });

  it('opens only allowlisted customer-web account paths', () => {
    const handlers = read('auth-handlers.ts');
    expect(handlers).toContain("'/register'");
    expect(handlers).toContain("'/forgot-password'");
    expect(handlers).toContain("'/verify-email'");
    expect(handlers).toContain('allowedOrigins: [config.webOrigin]');
  });

  it('keeps auth requests on the configured API origin with credentials', () => {
    const client = read('auth-api-client.ts');
    expect(client).toContain("credentials: 'include'");
    expect(client).toContain('config.authRequestOrigin');
    expect(client).toContain('config.apiOrigin');
    expect(client).toContain('/sign-in/email');
    expect(client).toContain('/sign-out');
    expect(client).toContain('/me');
  });
});
