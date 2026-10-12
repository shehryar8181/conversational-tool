export {
  NOTIFICATION_CATALOG,
  NOTIFICATION_TYPES,
  getNotificationDefinition,
  isNotificationType,
  notificationTypeSchema,
  type NotificationCategory,
  type NotificationChannel,
  type NotificationType,
  type NotificationTypeDefinition,
  type PreferencePolicy,
} from './catalog/notification-types.js';

export {
  DELIVERY_STATUSES,
  TERMINAL_DELIVERY_STATUSES,
  isTerminalDeliveryStatus,
  type DeliveryStatus,
} from './delivery/delivery-status.js';

export type {
  CreateDeliveryInput,
  NotificationDeliveryRecord,
  NotificationDeliveryStore,
} from './delivery/delivery-store.js';

export {
  NotificationError,
  isNotificationError,
  type NotificationErrorCode,
} from './errors/notification-error.js';

export {
  createNotificationService,
  NotificationService,
  type DispatchNotificationInput,
  type DispatchNotificationResult,
  type NotificationServiceDeps,
} from './service/notification-service.js';

export {
  PRODUCT_EMAIL_NAME,
  renderAuthEmailTemplate,
  type AuthEmailVariables,
  type RenderedEmail,
} from './templates/auth-templates.js';

export { assertTrustedActionUrl } from './security/action-url.js';
export { assertSafeHeaderValue, escapeHtml } from './security/escape.js';

export { createEmailTransport } from './transport/create-email-transport.js';
export type {
  EmailSendOutcome,
  EmailSendRequest,
  EmailSendResult,
  EmailTransport,
} from './transport/email-transport.js';
export { MemoryEmailTransport } from './transport/memory-email-transport.js';
export { SmtpEmailTransport } from './transport/smtp-email-transport.js';
export { UnavailableEmailTransport } from './transport/unavailable-email-transport.js';
export { MemoryDeliveryStore } from './testing/memory-delivery-store.js';
