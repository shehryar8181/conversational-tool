import { z } from 'zod';

export const NOTIFICATION_TYPES = ['email_verification', 'password_reset'] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const notificationTypeSchema = z.enum(NOTIFICATION_TYPES);

export type NotificationCategory = 'security_transactional';

export type NotificationChannel = 'email';

export type PreferencePolicy = 'essential_cannot_suppress';

export interface NotificationTypeDefinition {
  readonly type: NotificationType;
  readonly channel: NotificationChannel;
  readonly category: NotificationCategory;
  readonly preferencePolicy: PreferencePolicy;
  readonly templateId: string;
  readonly description: string;
}

export const NOTIFICATION_CATALOG: Record<NotificationType, NotificationTypeDefinition> = {
  email_verification: {
    type: 'email_verification',
    channel: 'email',
    category: 'security_transactional',
    preferencePolicy: 'essential_cannot_suppress',
    templateId: 'auth.email_verification.v1',
    description: 'Verify a newly registered email address.',
  },
  password_reset: {
    type: 'password_reset',
    channel: 'email',
    category: 'security_transactional',
    preferencePolicy: 'essential_cannot_suppress',
    templateId: 'auth.password_reset.v1',
    description: 'Reset account password via a single-use link.',
  },
};

export function getNotificationDefinition(type: string): NotificationTypeDefinition {
  if (!NOTIFICATION_TYPES.includes(type as NotificationType)) {
    throw new Error(`Unknown notification type: ${type}`);
  }
  return NOTIFICATION_CATALOG[type as NotificationType];
}

export function isNotificationType(value: string): value is NotificationType {
  return NOTIFICATION_TYPES.includes(value as NotificationType);
}
