import { pgEnum } from 'drizzle-orm/pg-core';

/**
 * Controlled finite values use PostgreSQL enums via Drizzle.
 * See docs/decisions/0004-database-enum-strategy.md.
 */
export const userStatusEnum = pgEnum('user_status', ['ACTIVE', 'DISABLED']);

export const workspaceTypeEnum = pgEnum('workspace_type', ['PERSONAL', 'TEAM']);

export const workspaceMemberRoleEnum = pgEnum('workspace_member_role', ['OWNER', 'MEMBER']);

/** Desktop client platforms for the device registry (M7). */
export const devicePlatformEnum = pgEnum('device_platform', ['WINDOWS', 'MACOS', 'LINUX']);

/** Platform administration roles (M9). Workspace OWNER is unrelated. */
export const adminRoleEnum = pgEnum('admin_role', ['SUPER_ADMIN', 'ADMIN', 'SUPPORT', 'ANALYST']);

/** Administrative grant lifecycle (M9). */
export const adminStatusEnum = pgEnum('admin_status', ['ACTIVE', 'SUSPENDED']);
