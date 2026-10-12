import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

const auditEventSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string(),
  actorUserId: z.string().uuid().nullable(),
  actorType: z.enum(['administrator', 'system']),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().uuid().nullable(),
  requestId: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  outcome: z.string(),
});

export type AuditEvent = z.infer<typeof auditEventSchema>;

const listResponseSchema = z.object({
  data: z.object({
    from: z.string().nullable(),
    to: z.string().nullable(),
    interval: z.string().nullable(),
    view: z.enum(['all', 'security']),
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
    totalPages: z.number(),
    events: z.array(auditEventSchema),
    note: z.string().optional(),
  }),
});

export interface AuditListFilters {
  readonly page?: number;
  readonly pageSize?: number;
  readonly view?: 'all' | 'security';
  readonly action?: string;
  readonly actorUserId?: string;
  readonly targetType?: string;
  readonly targetId?: string;
  readonly from?: string;
  readonly to?: string;
}

export async function listAuditEvents(
  filters: AuditListFilters = {},
  signal?: AbortSignal,
  client: ApiClient = apiClient,
) {
  const params = new URLSearchParams();
  params.set('page', String(filters.page ?? 1));
  params.set('pageSize', String(filters.pageSize ?? 25));
  params.set('view', filters.view ?? 'all');
  if (filters.action) params.set('action', filters.action);
  if (filters.actorUserId) params.set('actorUserId', filters.actorUserId);
  if (filters.targetType) params.set('targetType', filters.targetType);
  if (filters.targetId) params.set('targetId', filters.targetId);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);

  const payload = await client.get<unknown>(`/admin/audit/events?${params}`, { signal });
  const parsed = listResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error('Invalid audit events response.');
  }
  return parsed.data.data;
}

export async function getAuditEvent(
  eventId: string,
  signal?: AbortSignal,
  client: ApiClient = apiClient,
) {
  const payload = await client.get<unknown>(
    `/admin/audit/events/${encodeURIComponent(eventId)}`,
    { signal },
  );
  const parsed = z.object({ data: z.object({ event: auditEventSchema }) }).safeParse(payload);
  if (!parsed.success) {
    throw new Error('Invalid audit event response.');
  }
  return parsed.data.data.event;
}

export const AUDIT_ACTION_OPTIONS = [
  'admin.access.denied',
  'admin.authorization.failure',
  'admin.user.status.changed',
  'admin.user.sessions.revoked',
  'admin.user.device.revoked',
  'admin.prompt.draft.saved',
  'admin.prompt.version.published',
  'admin.prompt.version.rolled_back',
  'admin.prompt.default.restored',
  'admin.model_routing.override.published',
  'admin.model_routing.override.restored',
  'admin.support.diagnostics.viewed',
  'admin.bootstrap.completed',
] as const;
