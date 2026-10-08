import type { AppContext } from '../context/app-context.js';

declare module 'fastify' {
  interface FastifyInstance {
    appContext: AppContext;
  }
}

export {};
