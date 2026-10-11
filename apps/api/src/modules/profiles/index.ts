/**
 * PROFILES domain boundary.
 * M19: explicit user-owned professional context (`/me/professional-profile`).
 * M36 (future): resume upload / automated extraction — not implemented here.
 */
export const PROFILES_MODULE = 'profiles' as const;
export { registerProfessionalProfileRoutes } from '../professional-profile/index.js';
