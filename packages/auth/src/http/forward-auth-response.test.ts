import { describe, expect, it } from 'vitest';

import { buildAuthFetchRequest, forwardAuthResponse } from './forward-auth-response.js';

describe('forwardAuthResponse', () => {
  it('forwards multiple Set-Cookie headers without comma-joining', async () => {
    const headers = new Headers();
    headers.append('set-cookie', 'better-auth.session_token=FAKE_SESSION_TOKEN; Path=/; HttpOnly');
    headers.append('set-cookie', 'better-auth.session_data=x; Path=/; HttpOnly');

    const response = new Response(null, { status: 200, headers });
    const cookies: string[] = [];

    await forwardAuthResponse(response, {
      status: () => undefined,
      header: (name, value) => {
        if (name.toLowerCase() === 'set-cookie') {
          cookies.push(value);
        }
      },
      send: () => undefined,
    });

    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toContain('session_token');
    expect(cookies[1]).toContain('session_data');
    expect(cookies.join('|')).not.toMatch(/session_token=.*,.*session_data/);
  });
});

describe('buildAuthFetchRequest', () => {
  it('omits body for GET and serializes JSON for POST', () => {
    const getReq = buildAuthFetchRequest({
      url: 'http://127.0.0.1:3001/api/v1/auth/get-session',
      method: 'GET',
      headers: new Headers(),
      body: { ignored: true },
    });
    expect(getReq.body).toBeNull();

    const postReq = buildAuthFetchRequest({
      url: 'http://127.0.0.1:3001/api/v1/auth/sign-in/email',
      method: 'POST',
      headers: new Headers(),
      body: { email: 'a@b.com' },
    });
    expect(postReq.headers.get('content-type')).toContain('application/json');
  });
});
