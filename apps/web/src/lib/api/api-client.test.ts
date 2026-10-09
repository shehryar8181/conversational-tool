import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetPublicConfigCache } from '../config/public-config';
import { ApiClientError } from './api-error';
import { createApiClient } from './api-client';

describe('api client', () => {
  afterEach(() => {
    resetPublicConfigCache();
    vi.unstubAllEnvs();
  });

  it('uses the configured API origin and includes credentials', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3001');
    resetPublicConfigCache();
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { ok: true } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const client = createApiClient({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.get('/me');
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:3001/api/v1/me',
      expect.objectContaining({
        method: 'GET',
        credentials: 'include',
      }),
    );
  });

  it('parses standardized API errors', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'VALIDATION_ERROR', message: 'Invalid', requestId: 'req_1' },
          }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        ),
    );
    const client = createApiClient({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.post('/me', { displayName: '' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      requestId: 'req_1',
      statusCode: 400,
    } satisfies Partial<ApiClientError>);
  });

  it('maps network failures consistently', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const client = createApiClient({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.get('/me')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('handles malformed error payloads without crashing', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 500 }));
    const client = createApiClient({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.get('/me')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('sets JSON content-type for bodies', async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ data: {} }), { status: 200 }),
    );
    const client = createApiClient({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.patch('/me', { displayName: 'Ada' });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init).toEqual(
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({ 'content-type': 'application/json' }),
      }),
    );
  });
});
