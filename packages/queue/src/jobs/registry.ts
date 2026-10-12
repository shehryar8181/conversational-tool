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
  | typeof NOTIFICATION_EMAIL_DELIVER_JOB;

export interface JobPayloadMap {
  [SYSTEM_PING_JOB]: SystemPingPayload;
  [SYSTEM_RETRY_ONCE_JOB]: EmptyTestPayload;
  [SYSTEM_ALWAYS_FAIL_JOB]: EmptyTestPayload;
  [USAGE_PERSIST_JOB]: UsagePersistPayload;
  [NOTIFICATION_EMAIL_DELIVER_JOB]: NotificationEmailDeliverPayload;
}

export interface JobResultMap {
  [SYSTEM_PING_JOB]: SystemPingResult;
  [SYSTEM_RETRY_ONCE_JOB]: { ok: true; attemptsMade: number };
  [SYSTEM_ALWAYS_FAIL_JOB]: never;
  [USAGE_PERSIST_JOB]: UsagePersistResult;
  [NOTIFICATION_EMAIL_DELIVER_JOB]: NotificationEmailDeliverResult;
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
      // Bounded durable retries for transient DB outages (not unbounded).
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
  };
}

export type JobDefinitions = ReturnType<typeof createJobDefinitions>;
