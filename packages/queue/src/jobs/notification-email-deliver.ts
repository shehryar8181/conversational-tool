import { z } from 'zod';

/**
 * Durable retry for transactional email delivery (M47).
 * Payload is deliveryId only — never tokens, bodies, or recipient addresses.
 */
export const NOTIFICATION_EMAIL_DELIVER_JOB = 'notification.email.deliver' as const;

export const notificationEmailDeliverPayloadSchema = z
  .object({
    deliveryId: z.string().uuid(),
  })
  .strict();

export const notificationEmailDeliverResultSchema = z.object({
  deliveryId: z.string().uuid(),
  status: z.enum(['provider_accepted', 'queued']),
});

export type NotificationEmailDeliverPayload = z.infer<
  typeof notificationEmailDeliverPayloadSchema
>;
export type NotificationEmailDeliverResult = z.infer<typeof notificationEmailDeliverResultSchema>;
