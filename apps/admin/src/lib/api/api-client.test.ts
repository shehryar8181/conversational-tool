import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApiClient } from './api-client';
import { ApiClientError } from './api-error';
import { resetPublicConfigCache } from '../config/public-config';

describe('admin api client', () => {
  afterEach(() => {
    resetPublicConfigCache();
    vi.unstubAllGlobals();
  });

  it('uses configured API base URL and credentials', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { ok: true } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const client = createApiClient({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.get('/admin/me');
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:3001/api/v1/admin/me',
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
            error: { code: 'FORBIDDEN', message: 'Denied', requestId: 'req_1' },
          }),
          { status: 403, headers: { 'content-type': 'application/json' } },
        ),
    );
    const client = createApiClient({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.get('/admin/me')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      statusCode: 403,
      requestId: 'req_1',
    } satisfies Partial<ApiClientError>);
  });

  it('represents network failures consistently', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const client = createApiClient({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.get('/admin/me')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });
});
