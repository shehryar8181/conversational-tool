import { apiClient } from '../../../lib/api/api-client';

export interface PromptCatalogEntry {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly source: 'default' | 'override';
  readonly versionLabel: string;
  readonly versionId: string | null;
  readonly versionNumber: number | null;
  readonly adminEditable: boolean;
  readonly outputSchemaName: string | null;
}

export interface PromptDefinitionDetail {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly variables: ReadonlyArray<{
    readonly name: string;
    readonly type: string;
    readonly required: boolean;
    readonly maxLength: number;
    readonly description: string;
  }>;
  readonly outputSchemaName: string | null;
  readonly maxContentChars: number;
  readonly adminEditable: boolean;
  readonly active: {
    readonly source: 'default' | 'override';
    readonly content: string;
    readonly versionId: string | null;
    readonly versionNumber: number | null;
    readonly versionLabel: string;
  };
  readonly defaultContent: string;
}

export interface PromptVersionSummary {
  readonly id: string;
  readonly promptKey: string;
  readonly versionNumber: number;
  readonly status: string;
  readonly content: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly publishedAt: string | null;
}

export async function listPrompts(signal?: AbortSignal): Promise<readonly PromptCatalogEntry[]> {
  const response = await apiClient.get<{ data: { prompts: PromptCatalogEntry[] } }>(
    '/admin/prompts',
    { signal },
  );
  return response.data.prompts;
}

export async function getPrompt(
  promptKey: string,
  signal?: AbortSignal,
): Promise<PromptDefinitionDetail> {
  const response = await apiClient.get<{ data: PromptDefinitionDetail }>(
    `/admin/prompts/${encodeURIComponent(promptKey)}`,
    { signal },
  );
  return response.data;
}

export async function listPromptVersions(
  promptKey: string,
  signal?: AbortSignal,
): Promise<readonly PromptVersionSummary[]> {
  const response = await apiClient.get<{ data: { versions: PromptVersionSummary[] } }>(
    `/admin/prompts/${encodeURIComponent(promptKey)}/versions`,
    { signal },
  );
  return response.data.versions;
}

export async function savePromptDraft(
  promptKey: string,
  content: string,
): Promise<PromptVersionSummary> {
  const response = await apiClient.put<{ data: { draft: PromptVersionSummary } }>(
    `/admin/prompts/${encodeURIComponent(promptKey)}/draft`,
    { body: { content } },
  );
  return response.data.draft;
}

export async function previewPrompt(
  promptKey: string,
  content: string,
  variables?: Record<string, string>,
): Promise<{ rendered: string; variables: Record<string, string> }> {
  const response = await apiClient.post<{
    data: { rendered: string; variables: Record<string, string> };
  }>(`/admin/prompts/${encodeURIComponent(promptKey)}/preview`, {
    body: { content, variables },
  });
  return response.data;
}

export async function publishPromptVersion(versionId: string): Promise<PromptVersionSummary> {
  const response = await apiClient.post<{ data: { version: PromptVersionSummary } }>(
    `/admin/prompts/versions/${encodeURIComponent(versionId)}/publish`,
  );
  return response.data.version;
}

export async function rollbackPromptVersion(versionId: string): Promise<PromptVersionSummary> {
  const response = await apiClient.post<{ data: { version: PromptVersionSummary } }>(
    `/admin/prompts/versions/${encodeURIComponent(versionId)}/rollback`,
  );
  return response.data.version;
}

export async function restorePromptDefault(promptKey: string): Promise<PromptDefinitionDetail> {
  const response = await apiClient.post<{ data: PromptDefinitionDetail }>(
    `/admin/prompts/${encodeURIComponent(promptKey)}/restore-default`,
  );
  return response.data;
}
