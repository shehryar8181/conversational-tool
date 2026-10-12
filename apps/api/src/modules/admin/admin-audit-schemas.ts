import { z } from 'zod';
import {
  ADMIN_AUDIT_ACTIONS,
  ADMIN_AUDIT_TARGET_TYPES,
} from '@project/db';

const actionSchema = z.enum(ADMIN_AUDIT_ACTIONS);
const targetTypeSchema = z.enum(ADMIN_AUDIT_TARGET_TYPES);

const MAX_RANGE_MS = 90 * 24 * 60 * 60 * 1000;

export const adminAuditListQuerySchema = z
  .object({
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    action: actionSchema.optional(),
    actorUserId: z.string().uuid().optional(),
    targetType: targetTypeSchema.optional(),
    targetId: z.string().uuid().optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    view: z.enum(['all', 'security']).default('all'),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.from && value.to) {
      const from = new Date(value.from);
      const to = new Date(value.to);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
        ctx.addIssue({ code: 'custom', message: 'Invalid time range.', path: ['from'] });
        return;
      }
      if (from.getTime() >= to.getTime()) {
        ctx.addIssue({
          code: 'custom',
          message: 'from must be before to.',
          path: ['from'],
        });
      }
      if (to.getTime() - from.getTime() > MAX_RANGE_MS) {
        ctx.addIssue({
          code: 'custom',
          message: 'Time range cannot exceed 90 days.',
          path: ['to'],
        });
      }
    }
  });

export type AdminAuditListQuery = z.infer<typeof adminAuditListQuerySchema>;

export const adminAuditIdParamSchema = z
  .object({
    eventId: z.string().uuid(),
  })
  .strict();

export function resolveAuditListRange(query: AdminAuditListQuery): {
  from?: Date;
  to?: Date;
} {
  if (query.from || query.to) {
    return {
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    };
  }
  // Default: last 7 days half-open [now-7d, now)
  const to = new Date();
  const from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);
  return { from, to };
}
