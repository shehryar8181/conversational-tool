/**
 * PROFILES domain boundary.
 * M19: explicit user-owned professional context (`/me/professional-profile`).
 * M36: resume upload / structured extraction (`/me/resume-imports`).
 */
export const PROFILES_MODULE = 'profiles' as const;
export { registerProfessionalProfileRoutes } from '../professional-profile/index.js';
export { registerResumeImportRoutes } from '../resume-import/index.js';
