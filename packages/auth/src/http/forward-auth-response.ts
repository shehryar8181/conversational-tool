/**
 * Copy a Better Auth Fetch Response onto a header/status/body sink (e.g. Fastify reply).
 * Preserves multiple Set-Cookie headers via getSetCookie() — never comma-split cookies.
 */
export interface AuthResponseSink {
  status(code: number): unknown;
  header(name: string, value: string): unknown;
  send(payload: string | Buffer | null): unknown;
}

export async function forwardAuthResponse(
  response: Response,
  sink: AuthResponseSink,
): Promise<unknown> {
  sink.status(response.status);

  const setCookies =
    typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];

  for (const cookie of setCookies) {
    sink.header('set-cookie', cookie);
  }

  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      return;
    }
    sink.header(key, value);
  });

  if (response.status === 204 || response.status === 205 || response.status === 304) {
    return sink.send(null);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  return sink.send(buffer.length > 0 ? buffer : null);
}

/**
 * Build a Fetch API Request from a Node-style HTTP request surface.
 */
export function buildAuthFetchRequest(input: {
  url: string;
  method: string;
  headers: Headers;
  body?: unknown;
}): Request {
  const method = input.method.toUpperCase();
  const hasBody =
    method !== 'GET' && method !== 'HEAD' && input.body !== undefined && input.body !== null;

  let body: string | undefined;
  if (hasBody) {
    body = typeof input.body === 'string' ? input.body : JSON.stringify(input.body);
  }

  const headers = new Headers(input.headers);
  if (hasBody && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  return new Request(input.url, {
    method,
    headers,
    body,
  });
}
