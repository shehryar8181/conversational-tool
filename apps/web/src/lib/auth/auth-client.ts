'use client';

import { createAuthClient } from 'better-auth/react';

import { getAuthBasePath, getAuthBaseURL } from '../config/public-config';

/**
 * Single Better Auth React client for the customer web app.
 * Talks to Fastify `/api/v1/auth/*` — never instantiates a server auth instance.
 */
export const authClient = createAuthClient({
  baseURL: getAuthBaseURL(),
  basePath: getAuthBasePath(),
  fetchOptions: {
    credentials: 'include',
  },
});

export function useSession() {
  return authClient.useSession();
}
