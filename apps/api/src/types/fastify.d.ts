import type { AuthIdentity, AuthInstance } from '@project/auth';

import type { AppContext } from '../context/app-context.js';
import type { AdminPrincipal } from '../modules/admin/admin-principal.js';

declare module 'fastify' {
  interface FastifyInstance {
    appContext: AppContext;
    auth: AuthInstance;
  }

  interface FastifyRequest {
    authIdentity?: AuthIdentity;
    adminPrincipal?: AdminPrincipal;
  }
}

export {};
