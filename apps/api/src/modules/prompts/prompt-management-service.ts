import {
  getDefaultPromptContent,
  getPromptDefinition,
  isPromptKey,
  listPromptDefinitions,
  promptRuntime,
  PromptTemplateError,
  renderPromptTemplate,
  validatePromptTemplateSyntax,
  type PromptKey,
} from '@project/prompts';
import {
  PromptVersionsRepository,
  type AppDatabase,
  type PromptVersionRow,
} from '@project/db';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import { AdminAuditService } from '../admin/admin-audit-service.js';

export class PromptManagementService {
  private readonly repo: PromptVersionsRepository;
  private readonly audit: AdminAuditService;

  constructor(
    private readonly db: AppDatabase,
    private readonly logger: Logger,
  ) {
    this.repo = new PromptVersionsRepository(db);
    this.audit = new AdminAuditService(db);
  }

  async hydrateRuntime(): Promise<void> {
    try {
      const active = await this.repo.listActiveOverrides();
      promptRuntime.hydrate(
        active
          .filter((row) => isPromptKey(row.promptKey))
          .map((row) => ({
            promptKey: row.promptKey as PromptKey,
            versionId: row.versionId,
            versionNumber: row.versionNumber,
            content: row.content,
          })),
      );
    } catch (error) {
      this.logger.warn('prompt-runtime-hydrate-failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
      // Keep previously hydrated / default state rather than clearing to enabled-unknown.
    }
  }

  listCatalog() {
    return promptRuntime.listCatalog().map((entry) => {
      const definition = getPromptDefinition(entry.key);
      return {
        ...entry,
        outputSchemaName: definition.outputSchemaName,
        adminEditable: definition.adminEditable,
        defaultContentPreview: getDefaultPromptContent(entry.key).slice(0, 240),
      };
    });
  }

  getDefinition(promptKey: string) {
    if (!isPromptKey(promptKey)) {
      throw new ApiError('NOT_FOUND', 'Unknown prompt key.');
    }
    const definition = getPromptDefinition(promptKey);
    const active = promptRuntime.getActiveTemplate(promptKey);
    return {
      key: definition.key,
      name: definition.name,
      description: definition.description,
      category: definition.category,
      variables: definition.variables,
      outputSchemaName: definition.outputSchemaName,
      maxContentChars: definition.maxContentChars,
      adminEditable: definition.adminEditable,
      active: {
        source: active.source,
        content: active.content,
        versionId: active.versionId,
        versionNumber: active.versionNumber,
        versionLabel: active.versionNumber === null ? 'default' : String(active.versionNumber),
      },
      defaultContent: getDefaultPromptContent(promptKey),
    };
  }

  async listVersions(promptKey: string) {
    if (!isPromptKey(promptKey)) {
      throw new ApiError('NOT_FOUND', 'Unknown prompt key.');
    }
    try {
      const versions = await this.repo.listVersions(promptKey);
      return versions.map(serializeVersion);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async saveDraft(options: {
    readonly promptKey: string;
    readonly content: string;
    readonly actorUserId: string;
  }) {
    if (!isPromptKey(options.promptKey)) {
      throw new ApiError('NOT_FOUND', 'Unknown prompt key.');
    }
    const definition = getPromptDefinition(options.promptKey);
    if (!definition.adminEditable) {
      throw new ApiError('FORBIDDEN', 'This prompt cannot be edited.');
    }
    try {
      validatePromptTemplateSyntax(options.promptKey, options.content);
    } catch (error) {
      throw mapTemplateError(error);
    }
    try {
      const draft = await this.repo.upsertDraft({
        promptKey: options.promptKey,
        content: options.content,
        actorUserId: options.actorUserId,
      });
      await this.audit.record({
        action: 'admin.prompt.draft.saved',
        targetType: 'prompt',
        actorUserId: options.actorUserId,
        targetId: draft.id,
        metadata: {
          outcome: 'succeeded',
          promptKey: options.promptKey,
          versionNumber: draft.versionNumber,
          contentLength: options.content.length,
        },
      });
      return serializeVersion(draft);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  preview(options: {
    readonly promptKey: string;
    readonly content: string;
    readonly variables?: Readonly<Record<string, string>>;
  }) {
    if (!isPromptKey(options.promptKey)) {
      throw new ApiError('NOT_FOUND', 'Unknown prompt key.');
    }
    try {
      validatePromptTemplateSyntax(options.promptKey, options.content);
      const definition = getPromptDefinition(options.promptKey);
      const variables: Record<string, string> = {};
      for (const variable of definition.variables) {
        const provided = options.variables?.[variable.name];
        variables[variable.name] = provided ?? `example_${variable.name}`;
      }
      const rendered = renderPromptTemplate(options.promptKey, options.content, variables);
      return {
        promptKey: options.promptKey,
        rendered,
        variables,
        published: false,
      };
    } catch (error) {
      throw mapTemplateError(error);
    }
  }

  async publish(options: { readonly versionId: string; readonly actorUserId: string }) {
    try {
      const existing = await this.repo.findById(options.versionId);
      if (!existing) {
        throw new ApiError('NOT_FOUND', 'Prompt version not found.');
      }
      if (!isPromptKey(existing.promptKey)) {
        throw new ApiError('VALIDATION_ERROR', 'Stored prompt key is not registered.');
      }
      validatePromptTemplateSyntax(existing.promptKey, existing.content);
      const published = await this.repo.publishVersion({
        versionId: options.versionId,
        actorUserId: options.actorUserId,
        db: this.db,
      });
      await this.hydrateRuntime();
      await this.audit.record({
        action: 'admin.prompt.version.published',
        targetType: 'prompt',
        actorUserId: options.actorUserId,
        targetId: published.id,
        metadata: {
          outcome: 'succeeded',
          promptKey: published.promptKey,
          versionNumber: published.versionNumber,
        },
      });
      return serializeVersion(published);
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      if (error instanceof PromptTemplateError) {
        throw mapTemplateError(error);
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async rollback(options: { readonly versionId: string; readonly actorUserId: string }) {
    try {
      const version = await this.repo.activatePublishedVersion({
        versionId: options.versionId,
        actorUserId: options.actorUserId,
        db: this.db,
      });
      await this.hydrateRuntime();
      await this.audit.record({
        action: 'admin.prompt.version.rolled_back',
        targetType: 'prompt',
        actorUserId: options.actorUserId,
        targetId: version.id,
        metadata: {
          outcome: 'succeeded',
          promptKey: version.promptKey,
          versionNumber: version.versionNumber,
        },
      });
      return serializeVersion(version);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async restoreDefault(options: {
    readonly promptKey: string;
    readonly actorUserId: string;
  }) {
    if (!isPromptKey(options.promptKey)) {
      throw new ApiError('NOT_FOUND', 'Unknown prompt key.');
    }
    try {
      await this.repo.clearActiveOverride({ promptKey: options.promptKey, db: this.db });
      promptRuntime.removeOverride(options.promptKey);
      await this.audit.record({
        action: 'admin.prompt.default.restored',
        targetType: 'prompt',
        actorUserId: options.actorUserId,
        targetId: null,
        metadata: {
          outcome: 'succeeded',
          promptKey: options.promptKey,
        },
      });
      return this.getDefinition(options.promptKey);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }
}

function serializeVersion(row: PromptVersionRow) {
  return {
    id: row.id,
    promptKey: row.promptKey,
    versionNumber: row.versionNumber,
    status: row.status,
    content: row.content,
    createdByUserId: row.createdByUserId,
    publishedByUserId: row.publishedByUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    publishedAt: row.publishedAt?.toISOString() ?? null,
  };
}

function mapTemplateError(error: unknown): ApiError {
  if (error instanceof PromptTemplateError) {
    return new ApiError('VALIDATION_ERROR', error.message, {
      details: [{ path: 'content', message: error.code }],
    });
  }
  return new ApiError('VALIDATION_ERROR', 'Prompt template is invalid.');
}

export function createPromptManagementService(options: {
  readonly db: AppDatabase;
  readonly logger: Logger;
}): PromptManagementService {
  return new PromptManagementService(options.db, options.logger);
}

/** Ensure catalog keys are always registered (compile-time guard). */
void listPromptDefinitions;
