import {
  ensurePersonalWorkspaceForUser,
  UsersRepository,
  type AppDatabase,
  type UserRow,
} from '@project/db';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import type { AccountProfileResponse, UpdateAccountProfileInput } from './account-schemas.js';

function toProfileResponse(user: UserRow): AccountProfileResponse {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt.toISOString(),
  };
}

export class AccountService {
  constructor(private readonly db: AppDatabase) {}

  async getProfile(userId: string): Promise<AccountProfileResponse> {
    try {
      const users = new UsersRepository(this.db);
      const user = await users.findActiveById(userId);
      if (!user || user.status !== 'ACTIVE') {
        throw new ApiError('FORBIDDEN', 'Account is not available.');
      }

      // Reconcile personal workspace if signup-time provisioning failed.
      await ensurePersonalWorkspaceForUser(this.db, userId);

      return toProfileResponse(user);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async updateProfile(
    userId: string,
    input: UpdateAccountProfileInput,
  ): Promise<AccountProfileResponse> {
    try {
      const users = new UsersRepository(this.db);
      const existing = await users.findActiveById(userId);
      if (!existing || existing.status !== 'ACTIVE') {
        throw new ApiError('FORBIDDEN', 'Account is not available.');
      }

      const updated = await users.updateProfile(userId, {
        displayName: input.displayName,
        avatarUrl: input.avatarUrl,
      });

      return toProfileResponse(updated);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }
}
