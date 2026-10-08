import {
  ensurePersonalWorkspaceForUser,
  listUserWorkspaceMemberships,
  UsersRepository,
  type AppDatabase,
} from '@project/db';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import type { WorkspaceMembershipResponse } from './workspace-schemas.js';

export class WorkspaceService {
  constructor(private readonly db: AppDatabase) {}

  async listMemberships(userId: string): Promise<WorkspaceMembershipResponse[]> {
    try {
      const users = new UsersRepository(this.db);
      const user = await users.findActiveById(userId);
      if (!user || user.status !== 'ACTIVE') {
        throw new ApiError('FORBIDDEN', 'Account is not available.');
      }

      await ensurePersonalWorkspaceForUser(this.db, userId);

      const rows = await listUserWorkspaceMemberships(this.db, userId);
      return rows.map((row) => ({
        workspaceId: row.workspaceId,
        name: row.name,
        slug: row.slug,
        type: row.type,
        role: row.role,
        createdAt: row.createdAt.toISOString(),
      }));
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }
}
