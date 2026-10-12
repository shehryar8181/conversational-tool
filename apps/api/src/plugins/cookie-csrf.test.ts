import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';

import { registerErrorHandler } from './error-handler.js';
import { registerCookieCsrfGuard } from './cookie-csrf.js';

function baseConfig(environment: 'test' | 'production' = 'test') {
  return {
    environment,
    corsOrigins: ['http://localhost:3000'],
    auth: { trustedOrigins: ['http://localhost:3000', 'http://localhost:5173'] },
  } as never;
}

describe('cookie CSRF guard (M49)', () => {
  it('rejects cookie mutations from untrusted origins', async () => {
    const app = Fastify();
    registerErrorHandler(app);
    await registerCookieCsrfGuard(app, baseConfig());
    app.post('/api/v1/me', async () => ({ ok: true }));

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/me',
      headers: {
        cookie: 'session=abc',
        origin: 'https://evil.example',
      },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('FORBIDDEN');
    await app.close();
  });

  it('allows trusted origins and skips auth routes', async () => {
    const app = Fastify();
    registerErrorHandler(app);
    await registerCookieCsrfGuard(app, baseConfig());
    app.post('/api/v1/me', async () => ({ ok: true }));
    app.post('/api/v1/auth/sign-in/email', async () => ({ ok: true }));

    const allowed = await app.inject({
      method: 'POST',
      url: '/api/v1/me',
      headers: {
        cookie: 'session=abc',
        origin: 'http://localhost:3000',
      },
    });
    expect(allowed.statusCode).toBe(200);

    const auth = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/sign-in/email',
      headers: {
        cookie: 'session=abc',
        origin: 'https://evil.example',
      },
    });
    expect(auth.statusCode).toBe(200);
    await app.close();
  });

  it('fails closed on missing Origin in production when cookies are present', async () => {
    const app = Fastify();
    registerErrorHandler(app);
    await registerCookieCsrfGuard(app, baseConfig('production'));
    app.post('/api/v1/me', async () => ({ ok: true }));

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/me',
      headers: { cookie: 'session=abc' },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('FORBIDDEN');
    await app.close();
  });

  it('does not apply without cookies', async () => {
    const app = Fastify();
    await registerCookieCsrfGuard(app, baseConfig('production'));
    app.post('/api/v1/me', async () => ({ ok: true }));
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/me',
      headers: { origin: 'https://evil.example' },
    });
    expect(response.statusCode).toBe(200);
    await app.close();
  });
});
