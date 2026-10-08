/** AUTH domain boundary: identity, sessions, login, token management. */
export const AUTH_MODULE = 'auth' as const;

export { registerAuthRoutes } from './register-auth-routes.js';
