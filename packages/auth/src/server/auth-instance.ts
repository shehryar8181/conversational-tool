import type { AuthInstance } from './create-auth.js';

/**
 * Process-scoped auth holder for applications that need a single instance.
 * Prefer injecting AuthInstance via AppContext rather than importing this module.
 */
let authInstance: AuthInstance | null = null;

export function setAuthInstance(instance: AuthInstance): void {
  authInstance = instance;
}

export function getAuthInstance(): AuthInstance {
  if (!authInstance) {
    throw new Error('Authentication has not been initialized.');
  }
  return authInstance;
}

export function clearAuthInstance(): void {
  authInstance = null;
}
