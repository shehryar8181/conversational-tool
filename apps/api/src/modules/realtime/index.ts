/** REALTIME domain boundary: authenticated WebSocket protocol. */
export const REALTIME_MODULE = 'realtime' as const;

export { registerRealtimeRoutes } from './realtime-routes.js';
export { RealtimeConnectionRegistry } from './connection-registry.js';
export { isTrustedRealtimeOrigin } from './origin-policy.js';
