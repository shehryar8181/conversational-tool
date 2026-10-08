import { pgEnum } from 'drizzle-orm/pg-core';

/**
 * Controlled finite values use PostgreSQL enums via Drizzle.
 * See docs/decisions/0004-database-enum-strategy.md.
 */
export const userStatusEnum = pgEnum('user_status', ['ACTIVE', 'DISABLED']);

export const workspaceTypeEnum = pgEnum('workspace_type', ['PERSONAL', 'TEAM']);

export const workspaceMemberRoleEnum = pgEnum('workspace_member_role', ['OWNER', 'MEMBER']);
