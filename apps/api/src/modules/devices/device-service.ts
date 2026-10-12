import { DevicesRepository, UsersRepository, type AppDatabase, type DeviceRow } from '@project/db';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import { ProductAnalyticsService } from '../product-analytics/product-analytics-service.js';
import type {
  DeviceHeartbeatInput,
  DeviceResponse,
  RegisterDeviceInput,
  UpdateDeviceInput,
} from './device-schemas.js';

function toDeviceResponse(row: DeviceRow): DeviceResponse {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform,
    appVersion: row.appVersion,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    lastSeenAt: row.lastSeenAt ? row.lastSeenAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    status: row.revokedAt ? 'REVOKED' : 'ACTIVE',
  };
}

export class DeviceService {
  private readonly devices: DevicesRepository;
  private readonly productAnalytics: ProductAnalyticsService;

  constructor(
    private readonly db: AppDatabase,
    logger?: Logger,
  ) {
    this.devices = new DevicesRepository(db);
    this.productAnalytics = new ProductAnalyticsService(db, logger);
  }

  private async assertActiveUser(userId: string): Promise<void> {
    const users = new UsersRepository(this.db);
    const user = await users.findActiveById(userId);
    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError('FORBIDDEN', 'Account is not available.');
    }
  }

  async list(userId: string): Promise<DeviceResponse[]> {
    try {
      await this.assertActiveUser(userId);
      const rows = await this.devices.listByOwner(userId);
      return rows.map(toDeviceResponse);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async register(userId: string, input: RegisterDeviceInput): Promise<DeviceResponse> {
    try {
      await this.assertActiveUser(userId);

      const existing = await this.devices.findByOwnerAndClientInstance(
        userId,
        input.clientInstanceId,
      );

      if (existing) {
        if (existing.revokedAt !== null) {
          throw new ApiError(
            'CONFLICT',
            'This installation identity was revoked. Register with a new client instance id.',
          );
        }

        const updated = await this.devices.updateMetadata(userId, existing.id, {
          name: input.name,
          appVersion: input.appVersion ?? existing.appVersion,
        });
        return toDeviceResponse(updated);
      }

      try {
        const created = await this.devices.create({
          userId,
          clientInstanceId: input.clientInstanceId,
          name: input.name,
          platform: input.platform,
          appVersion: input.appVersion ?? null,
        });
        // Server-authoritative M52 event: only on first successful registration.
        // Uses device id as event id for idempotency. Never blocks registration.
        void this.productAnalytics.recordDesktopAppConnected(userId, created.id);
        return toDeviceResponse(created);
      } catch (error) {
        // Concurrent duplicate registration — resolve the winner.
        const raced = await this.devices.findByOwnerAndClientInstance(
          userId,
          input.clientInstanceId,
        );
        if (raced) {
          if (raced.revokedAt !== null) {
            throw new ApiError(
              'CONFLICT',
              'This installation identity was revoked. Register with a new client instance id.',
            );
          }
          const updated = await this.devices.updateMetadata(userId, raced.id, {
            name: input.name,
            appVersion: input.appVersion ?? raced.appVersion,
          });
          return toDeviceResponse(updated);
        }
        throw error;
      }
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async update(
    userId: string,
    deviceId: string,
    input: UpdateDeviceInput,
  ): Promise<DeviceResponse> {
    try {
      await this.assertActiveUser(userId);
      const updated = await this.devices.updateMetadata(userId, deviceId, { name: input.name });
      return toDeviceResponse(updated);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async heartbeat(
    userId: string,
    deviceId: string,
    input: DeviceHeartbeatInput,
  ): Promise<DeviceResponse> {
    try {
      await this.assertActiveUser(userId);
      const updated = await this.devices.heartbeat(userId, deviceId, input.appVersion);
      return toDeviceResponse(updated);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async revoke(userId: string, deviceId: string): Promise<DeviceResponse> {
    try {
      await this.assertActiveUser(userId);
      const revoked = await this.devices.revoke(userId, deviceId);
      return toDeviceResponse(revoked);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }
}
