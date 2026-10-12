import { buildApiV1Url } from '../config/public-config';
import { ApiClientError, parseApiErrorPayload } from './api-error';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
  /** Defaults to true for authenticated account APIs. */
  credentials?: RequestCredentials;
  headers?: Record<string, string>;
}

export type FetchLike = typeof fetch;

export interface ApiClientOptions {
  fetchImpl?: FetchLike;
}

async function readJsonSafe(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/**
 * Typed JSON client for Fastify `/api/v1` account APIs.
 * Never logs cookies, passwords, or response bodies.
 */
export function createApiClient(options: ApiClientOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;

  async function request<T>(path: string, requestOptions: ApiRequestOptions = {}): Promise<T> {
    const method = requestOptions.method ?? 'GET';
    const headers: Record<string, string> = {
      accept: 'application/json',
      ...requestOptions.headers,
    };

    let body: string | undefined;
    if (requestOptions.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(requestOptions.body);
    }

    let response: Response;
    try {
      response = await fetchImpl(buildApiV1Url(path), {
        method,
        headers,
        body,
        signal: requestOptions.signal,
        credentials: requestOptions.credentials ?? 'include',
      });
    } catch (error) {
      if (
        (error instanceof DOMException && error.name === 'AbortError') ||
        (error instanceof Error && error.name === 'AbortError')
      ) {
        throw error;
      }
      throw new ApiClientError('NETWORK_ERROR', 'The API could not be reached.', {
        cause: error,
      });
    }

    const payload = await readJsonSafe(response);

    if (!response.ok) {
      throw parseApiErrorPayload(payload, response.status);
    }

    return payload as T;
  }

  async function getBlob(
    path: string,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
  ): Promise<Blob> {
    let response: Response;
    try {
      response = await fetchImpl(buildApiV1Url(path), {
        method: 'GET',
        headers: {
          accept: 'application/json',
          ...options.headers,
        },
        signal: options.signal,
        credentials: options.credentials ?? 'include',
      });
    } catch (error) {
      if (
        (error instanceof DOMException && error.name === 'AbortError') ||
        (error instanceof Error && error.name === 'AbortError')
      ) {
        throw error;
      }
      throw new ApiClientError('NETWORK_ERROR', 'The API could not be reached.', {
        cause: error,
      });
    }

    if (!response.ok) {
      const payload = await readJsonSafe(response);
      throw parseApiErrorPayload(payload, response.status);
    }

    return response.blob();
  }

  return {
    request,
    getBlob,
    get: <T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
      request<T>(path, { ...options, method: 'GET' }),
    post: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
      request<T>(path, { ...options, method: 'POST', body }),
    put: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
      request<T>(path, { ...options, method: 'PUT', body }),
    patch: <T>(
      path: string,
      body?: unknown,
      options?: Omit<ApiRequestOptions, 'method' | 'body'>,
    ) => request<T>(path, { ...options, method: 'PATCH', body }),
    delete: <T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
      request<T>(path, { ...options, method: 'DELETE' }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export const apiClient = createApiClient();
