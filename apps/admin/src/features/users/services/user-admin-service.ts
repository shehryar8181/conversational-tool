import { apiClient } from '../../../lib/api/api-client';

export interface AdminDirectoryUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly emailVerified: boolean;
  readonly status: 'ACTIVE' | 'DISABLED';
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AdminUserDetail extends AdminDirectoryUser {
  readonly avatarUrl: string | null;
}

export interface AdminUserListResult {
  readonly users: readonly AdminDirectoryUser[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface AdminUserSession {
  readonly id: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly expiresAt: string;
  readonly ipAddress: string | null;
  readonly userAgent: string | null;
}

export interface AdminUserDevice {
  readonly id: string;
  readonly name: string;
  readonly platform: string;
  readonly appVersion: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly lastSeenAt: string | null;
  readonly revokedAt: string | null;
}

export interface AdminUserUsageSummary {
  readonly from: string;
  readonly to: string;
  readonly summary: {
    readonly eventCount: number;
    readonly succeededCount: number;
    readonly failedCount: number;
    readonly cancelledCount: number;
    readonly incompleteCount: number;
    readonly eventsWithUsageCount: number;
    readonly eventsWithoutUsageCount: number;
    readonly inputTokensSum: number | null;
    readonly outputTokensSum: number | null;
    readonly totalTokensSum: number | null;
  };
}

export async function listAdminUsers(
  params: {
    q?: string;
    status?: 'ACTIVE' | 'DISABLED';
    sort?: 'createdAt_desc' | 'createdAt_asc' | 'email_asc';
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal,
): Promise<AdminUserListResult> {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.status) search.set('status', params.status);
  if (params.sort) search.set('sort', params.sort);
  if (params.page) search.set('page', String(params.page));
  if (params.pageSize) search.set('pageSize', String(params.pageSize));
  const query = search.toString();
  const response = await apiClient.get<{ data: AdminUserListResult }>(
    `/admin/users${query ? `?${query}` : ''}`,
    { signal },
  );
  return response.data;
}

export async function getAdminUser(
  userId: string,
  signal?: AbortSignal,
): Promise<AdminUserDetail> {
  const response = await apiClient.get<{ data: { user: AdminUserDetail } }>(
    `/admin/users/${encodeURIComponent(userId)}`,
    { signal },
  );
  return response.data.user;
}

export async function setAdminUserStatus(
  userId: string,
  body: {
    status: 'ACTIVE' | 'DISABLED';
    expectedStatus: 'ACTIVE' | 'DISABLED';
    revokeSessions?: boolean;
  },
): Promise<{ user: AdminUserDetail; sessionsRevoked: number }> {
  const response = await apiClient.post<{
    data: { user: AdminUserDetail; sessionsRevoked: number };
  }>(`/admin/users/${encodeURIComponent(userId)}/status`, { body });
  return response.data;
}

export async function listAdminUserSessions(
  userId: string,
  signal?: AbortSignal,
): Promise<readonly AdminUserSession[]> {
  const response = await apiClient.get<{ data: { sessions: AdminUserSession[] } }>(
    `/admin/users/${encodeURIComponent(userId)}/sessions`,
    { signal },
  );
  return response.data.sessions;
}

export async function revokeAdminUserSession(
  userId: string,
  sessionId: string,
): Promise<void> {
  await apiClient.delete(`/admin/users/${encodeURIComponent(userId)}/sessions/${encodeURIComponent(sessionId)}`);
}

export async function revokeAllAdminUserSessions(userId: string): Promise<number> {
  const response = await apiClient.post<{ data: { revokedCount: number } }>(
    `/admin/users/${encodeURIComponent(userId)}/sessions/revoke-all`,
  );
  return response.data.revokedCount;
}

export async function listAdminUserDevices(
  userId: string,
  signal?: AbortSignal,
): Promise<readonly AdminUserDevice[]> {
  const response = await apiClient.get<{ data: { devices: AdminUserDevice[] } }>(
    `/admin/users/${encodeURIComponent(userId)}/devices`,
    { signal },
  );
  return response.data.devices;
}

export async function revokeAdminUserDevice(
  userId: string,
  deviceId: string,
): Promise<void> {
  await apiClient.post(
    `/admin/users/${encodeURIComponent(userId)}/devices/${encodeURIComponent(deviceId)}/revoke`,
  );
}

export async function getAdminUserUsageSummary(
  userId: string,
  signal?: AbortSignal,
): Promise<AdminUserUsageSummary> {
  const response = await apiClient.get<{ data: AdminUserUsageSummary }>(
    `/admin/users/${encodeURIComponent(userId)}/usage/summary`,
    { signal },
  );
  return response.data;
}
