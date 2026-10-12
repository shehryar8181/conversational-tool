import type { z } from 'zod';

import type { QueueConfig } from '@project/config';

import {
  SYSTEM_PING_JOB,
  systemPingPayloadSchema,
  systemPingResultSchema,
  type SystemPingPayload,
  type SystemPingResult,
} from './system-ping.js';
import {
  emptyTestPayloadSchema,
  SYSTEM_ALWAYS_FAIL_JOB,
  SYSTEM_RETRY_ONCE_JOB,
  type EmptyTestPayload,
} from './test-jobs.js';
import {
  USAGE_PERSIST_JOB,
  usagePersistPayloadSchema,
  usagePersistResultSchema,
  type UsagePersistPayload,
  type UsagePersistResult,
} from './usage-persist.js';
import {
  NOTIFICATION_EMAIL_DELIVER_JOB,
  notificationEmailDeliverPayloadSchema,
  notificationEmailDeliverResultSchema,
  type NotificationEmailDeliverPayload,
  type NotificationEmailDeliverResult,
} from './notification-email-deliver.js';
import {
  PRIVACY_EXPORT_JOB,
  privacyExportPayloadSchema,
  privacyExportResultSchema,
  type PrivacyExportPayload,
  type PrivacyExportResult,
} from './privacy-export.js';
import {
  PRIVACY_PURGE_JOB,
  privacyPurgePayloadSchema,
  privacyPurgeResultSchema,
  type PrivacyPurgePayload,
  type PrivacyPurgeResult,
} from './privacy-purge.js';
import {
  PRIVACY_RETENTION_JOB,
  privacyRetentionPayloadSchema,
  privacyRetentionResultSchema,
  type PrivacyRetentionPayload,
  type PrivacyRetentionResult,
} from './privacy-retention.js';

export const SYSTEM_QUEUE_NAME = 'system' as const;

export type JobDefinition<TPayload, TResult = unknown> = {
  name: string;
  queue: typeof SYSTEM_QUEUE_NAME;
  payloadSchema: z.ZodType<TPayload>;
  resultSchema?: z.ZodType<TResult>;
  attempts: number;
  backoffMs: number;
  timeoutMs: number;
  removeOnComplete: number;
  removeOnFail: number;
  /** Infrastructure / test-only marker */
  infrastructureOnly: boolean;
};

export type RegisteredJobName =
  | typeof SYSTEM_PING_JOB
  | typeof SYSTEM_RETRY_ONCE_JOB
  | typeof SYSTEM_ALWAYS_FAIL_JOB
  | typeof USAGE_PERSIST_JOB
  | typeof NOTIFICATION_EMAIL_DELIVER_JOB
  | typeof PRIVACY_EXPORT_JOB
  | typeof PRIVACY_PURGE_JOB
  | typeof PRIVACY_RETENTION_JOB;

export interface JobPayloadMap {
  [SYSTEM_PING_JOB]: SystemPingPayload;
  [SYSTEM_RETRY_ONCE_JOB]: EmptyTestPayload;
  [SYSTEM_ALWAYS_FAIL_JOB]: EmptyTestPayload;
  [USAGE_PERSIST_JOB]: UsagePersistPayload;
  [NOTIFICATION_EMAIL_DELIVER_JOB]: NotificationEmailDeliverPayload;
  [PRIVACY_EXPORT_JOB]: PrivacyExportPayload;
  [PRIVACY_PURGE_JOB]: PrivacyPurgePayload;
  [PRIVACY_RETENTION_JOB]: PrivacyRetentionPayload;
}

export interface JobResultMap {
  [SYSTEM_PING_JOB]: SystemPingResult;
  [SYSTEM_RETRY_ONCE_JOB]: { ok: true; attemptsMade: number };
  [SYSTEM_ALWAYS_FAIL_JOB]: never;
  [USAGE_PERSIST_JOB]: UsagePersistResult;
  [NOTIFICATION_EMAIL_DELIVER_JOB]: NotificationEmailDeliverResult;
  [PRIVACY_EXPORT_JOB]: PrivacyExportResult;
  [PRIVACY_PURGE_JOB]: PrivacyPurgeResult;
  [PRIVACY_RETENTION_JOB]: PrivacyRetentionResult;
}

export function createJobDefinitions(queueConfig: QueueConfig): {
  [SYSTEM_PING_JOB]: JobDefinition<SystemPingPayload, SystemPingResult>;
  [SYSTEM_RETRY_ONCE_JOB]: JobDefinition<EmptyTestPayload, { ok: true; attemptsMade: number }>;
  [SYSTEM_ALWAYS_FAIL_JOB]: JobDefinition<EmptyTestPayload, never>;
  [USAGE_PERSIST_JOB]: JobDefinition<UsagePersistPayload, UsagePersistResult>;
  [NOTIFICATION_EMAIL_DELIVER_JOB]: JobDefinition<
    NotificationEmailDeliverPayload,
    NotificationEmailDeliverResult
  >;
  [PRIVACY_EXPORT_JOB]: JobDefinition<PrivacyExportPayload, PrivacyExportResult>;
  [PRIVACY_PURGE_JOB]: JobDefinition<PrivacyPurgePayload, PrivacyPurgeResult>;
  [PRIVACY_RETENTION_JOB]: JobDefinition<PrivacyRetentionPayload, PrivacyRetentionResult>;
} {
  return {
    [SYSTEM_PING_JOB]: {
      name: SYSTEM_PING_JOB,
      queue: SYSTEM_QUEUE_NAME,
      payloadSchema: systemPingPayloadSchema,
      resultSchema: systemPingResultSchema,
      attempts: queueConfig.defaultAttempts,
      backoffMs: queueConfig.defaultBackoffMs,
      timeoutMs: queueConfig.systemPingTimeoutMs,
      removeOnComplete: queueConfig.removeOnComplete,
      removeOnFail: queueConfig.removeOnFail,
      infrastructureOnly: true,
    },
    [SYSTEM_RETRY_ONCE_JOB]: {
      name: SYSTEM_RETRY_ONCE_JOB,
      queue: SYSTEM_QUEUE_NAME,
      payloadSchema: emptyTestPayloadSchema,
      attempts: 3,
      backoffMs: 50,
      timeoutMs: 5_000,
      removeOnComplete: queueConfig.removeOnComplete,
      removeOnFail: queueConfig.removeOnFail,
      infrastructureOnly: true,
    },
    [SYSTEM_ALWAYS_FAIL_JOB]: {
      name: SYSTEM_ALWAYS_FAIL_JOB,
      queue: SYSTEM_QUEUE_NAME,
      payloadSchema: emptyTestPayloadSchema,
      attempts: 3,
      backoffMs: 50,
      timeoutMs: 5_000,
      removeOnComplete: queueConfig.removeOnComplete,
      removeOnFail: queueConfig.removeOnFail,
      infrastructureOnly: true,
    },
    [USAGE_PERSIST_JOB]: {
      name: USAGE_PERSIST_JOB,
      queue: SYSTEM_QUEUE_NAME,
      payloadSchema: usagePersistPayloadSchema,
      resultSchema: usagePersistResultSchema,
      attempts: Math.max(queueConfig.defaultAttempts, 5),
      backoffMs: Math.max(queueConfig.defaultBackoffMs, 1_000),
      timeoutMs: 15_000,
      removeOnComplete: queueConfig.removeOnComplete,
      removeOnFail: queueConfig.removeOnFail,
      infrastructureOnly: false,
    },
    [NOTIFICATION_EMAIL_DELIVER_JOB]: {
      name: NOTIFICATION_EMAIL_DELIVER_JOB,
      queue: SYSTEM_QUEUE_NAME,
      payloadSchema: notificationEmailDeliverPayloadSchema,
      resultSchema: notificationEmailDeliverResultSchema,
      attempts: Math.max(queueConfig.defaultAttempts, 5),
      backoffMs: Math.max(queueConfig.defaultBackoffMs, 2_000),
      timeoutMs: 30_000,
      removeOnComplete: queueConfig.removeOnComplete,
      removeOnFail: queueConfig.removeOnFail,
      infrastructureOnly: false,
    },
    [PRIVACY_EXPORT_JOB]: {
      name: PRIVACY_EXPORT_JOB,
      queue: SYSTEM_QUEUE_NAME,
      payloadSchema: privacyExportPayloadSchema,
      resultSchema: privacyExportResultSchema,
      attempts: Math.max(queueConfig.defaultAttempts, 5),
      backoffMs: Math.max(queueConfig.defaultBackoffMs, 2_000),
      timeoutMs: 60_000,
      removeOnComplete: queueConfig.removeOnComplete,
      removeOnFail: queueConfig.removeOnFail,
      infrastructureOnly: false,
    },
    [PRIVACY_PURGE_JOB]: {
      name: PRIVACY_PURGE_JOB,
      queue: SYSTEM_QUEUE_NAME,
      payloadSchema: privacyPurgePayloadSchema,
      resultSchema: privacyPurgeResultSchema,
      attempts: Math.max(queueConfig.defaultAttempts, 5),
      backoffMs: Math.max(queueConfig.defaultBackoffMs, 2_000),
      timeoutMs: 120_000,
      removeOnComplete: queueConfig.removeOnComplete,
      removeOnFail: queueConfig.removeOnFail,
      infrastructureOnly: false,
    },
    [PRIVACY_RETENTION_JOB]: {
      name: PRIVACY_RETENTION_JOB,
      queue: SYSTEM_QUEUE_NAME,
      payloadSchema: privacyRetentionPayloadSchema,
      resultSchema: privacyRetentionResultSchema,
      attempts: Math.max(queueConfig.defaultAttempts, 3),
      backoffMs: Math.max(queueConfig.defaultBackoffMs, 5_000),
      timeoutMs: 60_000,
      removeOnComplete: queueConfig.removeOnComplete,
      removeOnFail: queueConfig.removeOnFail,
      infrastructureOnly: false,
    },
  };
}

export type JobDefinitions = ReturnType<typeof createJobDefinitions>;
