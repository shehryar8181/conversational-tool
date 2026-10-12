import { apiClient } from '../../../lib/api/api-client';

export interface ModelCatalogEntry {
  readonly id: string;
  readonly providerId: string;
  readonly providerFacingId: string;
  readonly name: string;
  readonly description: string;
  readonly adapterKind: string;
  readonly capabilities: {
    readonly textGeneration: boolean;
    readonly streaming: boolean;
    readonly structuredOutput: boolean;
    readonly imageInput: boolean;
    readonly realtimeTranscription: boolean;
  };
  readonly availability: string;
}

export interface RoutingPolicySummary {
  readonly operation: string;
  readonly source: 'default' | 'override';
  readonly revision: number | null;
  readonly primaryModelId: string;
  readonly fallbackModelIds: readonly string[];
  readonly allowFallback: boolean;
  readonly defaultPrimaryModelId: string;
  readonly defaultFallbackModelIds: readonly string[];
  readonly defaultAllowFallback: boolean;
}

export interface RoutingPolicyDetail extends RoutingPolicySummary {
  readonly default: {
    readonly primaryModelId: string;
    readonly fallbackModelIds: readonly string[];
    readonly allowFallback: boolean;
  };
  readonly requirements?: Record<string, boolean | undefined>;
}

export async function listModels(signal?: AbortSignal): Promise<{
  models: readonly ModelCatalogEntry[];
  operations: ReadonlyArray<{ operation: string; requirements: Record<string, boolean | undefined> }>;
}> {
  const response = await apiClient.get<{
    data: {
      models: ModelCatalogEntry[];
      operations: Array<{ operation: string; requirements: Record<string, boolean | undefined> }>;
    };
  }>('/admin/models', { signal });
  return response.data;
}

export async function listRoutingPolicies(
  signal?: AbortSignal,
): Promise<readonly RoutingPolicySummary[]> {
  const response = await apiClient.get<{ data: { policies: RoutingPolicySummary[] } }>(
    '/admin/models/routing',
    { signal },
  );
  return response.data.policies;
}

export async function publishRoutingPolicy(
  operation: string,
  body: {
    primaryModelId: string;
    fallbackModelIds: readonly string[];
    allowFallback: boolean;
    expectedRevision: number;
  },
): Promise<RoutingPolicyDetail> {
  const response = await apiClient.put<{ data: RoutingPolicyDetail }>(
    `/admin/models/routing/${encodeURIComponent(operation)}`,
    { body },
  );
  return response.data;
}

export async function restoreRoutingDefault(operation: string): Promise<RoutingPolicyDetail> {
  const response = await apiClient.delete<{ data: RoutingPolicyDetail }>(
    `/admin/models/routing/${encodeURIComponent(operation)}`,
  );
  return response.data;
}
