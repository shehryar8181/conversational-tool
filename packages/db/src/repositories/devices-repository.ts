import { and, desc, eq, isNull } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import { devices, type DeviceRow } from '../schema/devices.js';

type DbExecutor = AppDatabase | TransactionClient;

export type DevicePlatform = 'WINDOWS' | 'MACOS' | 'LINUX';

export interface CreateDeviceInput {
  userId: string;
  clientInstanceId: string;
  name: string;
  platform: DevicePlatform;
  appVersion?: string | null;
  id?: string;
}

export interface UpdateDeviceMetadataInput {
  name?: string;
  appVersion?: string | null;
}

const DEVICE_LIST_LIMIT = 100;

export class DevicesRepository {
  constructor(private readonly db: DbExecutor) {}

  async findByOwnerAndClientInstance(
    userId: string,
    clientInstanceId: string,
  ): Promise<DeviceRow | null> {
    const [row] = await this.db
      .select()
      .from(devices)
      .where(and(eq(devices.userId, userId), eq(devices.clientInstanceId, clientInstanceId)))
      .limit(1);
    return row ?? null;
  }

  async findByOwnerAndId(userId: string, deviceId: string): Promise<DeviceRow | null> {
    const [row] = await this.db
      .select()
      .from(devices)
      .where(and(eq(devices.userId, userId), eq(devices.id, deviceId)))
      .limit(1);
    return row ?? null;
  }

  async listByOwner(userId: string): Promise<DeviceRow[]> {
    return this.db
      .select()
      .from(devices)
      .where(eq(devices.userId, userId))
      .orderBy(desc(devices.createdAt))
      .limit(DEVICE_LIST_LIMIT);
  }

  async create(input: CreateDeviceInput): Promise<DeviceRow> {
    const now = utcNow();

    try {
      const [row] = await this.db
        .insert(devices)
        .values({
          id: input.id ?? createId(),
          userId: input.userId,
          clientInstanceId: input.clientInstanceId,
          name: input.name.trim(),
          platform: input.platform,
          appVersion: input.appVersion ?? null,
          createdAt: now,
          updatedAt: now,
          lastSeenAt: now,
          revokedAt: null,
        })
        .returning();

      if (!row) {
        throw new DatabaseError('UNKNOWN', 'Failed to create device.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  /**
   * Update mutable metadata for an active (non-revoked) owned device.
   */
  async updateMetadata(
    userId: string,
    deviceId: string,
    input: UpdateDeviceMetadataInput,
  ): Promise<DeviceRow> {
    const existing = await this.findByOwnerAndId(userId, deviceId);
    if (!existing || existing.revokedAt !== null) {
      throw new DatabaseError('NOT_FOUND', 'Device not found.');
    }

    try {
      const [row] = await this.db
        .update(devices)
        .set({
          name: input.name === undefined ? existing.name : input.name.trim(),
          appVersion: input.appVersion === undefined ? existing.appVersion : input.appVersion,
          updatedAt: utcNow(),
        })
        .where(and(eq(devices.userId, userId), eq(devices.id, deviceId), isNull(devices.revokedAt)))
        .returning();

      if (!row) {
        throw new DatabaseError('NOT_FOUND', 'Device not found.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async heartbeat(
    userId: string,
    deviceId: string,
    appVersion?: string | null,
  ): Promise<DeviceRow> {
    const existing = await this.findByOwnerAndId(userId, deviceId);
    if (!existing || existing.revokedAt !== null) {
      throw new DatabaseError('NOT_FOUND', 'Device not found.');
    }

    const now = utcNow();
    try {
      const [row] = await this.db
        .update(devices)
        .set({
          lastSeenAt: now,
          updatedAt: now,
          appVersion: appVersion === undefined ? existing.appVersion : appVersion,
        })
        .where(and(eq(devices.userId, userId), eq(devices.id, deviceId), isNull(devices.revokedAt)))
        .returning();

      if (!row) {
        throw new DatabaseError('NOT_FOUND', 'Device not found.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  /**
   * Soft-revoke a device. Idempotent when already revoked.
   */
  async revoke(userId: string, deviceId: string): Promise<DeviceRow> {
    const existing = await this.findByOwnerAndId(userId, deviceId);
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'Device not found.');
    }

    if (existing.revokedAt !== null) {
      return existing;
    }

    const now = utcNow();
    try {
      const [row] = await this.db
        .update(devices)
        .set({
          revokedAt: now,
          updatedAt: now,
        })
        .where(and(eq(devices.userId, userId), eq(devices.id, deviceId), isNull(devices.revokedAt)))
        .returning();

      if (!row) {
        // Concurrent revoke — return current state.
        const again = await this.findByOwnerAndId(userId, deviceId);
        if (!again) {
          throw new DatabaseError('NOT_FOUND', 'Device not found.');
        }
        return again;
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}
