import {
  ModelCatalog,
  ModelRouter,
  MODEL_ROUTING_OPERATIONS,
  getDefaultRoutingPolicy,
  isModelRoutingOperation,
  listOperationCapabilityRequirements,
  validateRoutingPolicy,
  type ModelRoutingOperation,
  type RoutingPolicy,
  type RoutingPolicyOverrideInput,
} from '@project/models';
import {
  ModelRoutingOverridesRepository,
  RoutingRevisionConflictError,
  type AppDatabase,
} from '@project/db';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import { AdminAuditService } from '../admin/admin-audit-service.js';

export interface ModelRoutingServiceDeps {
  readonly db: AppDatabase;
  readonly logger: Logger;
  readonly textModel: string;
  readonly visionModel: string;
  readonly transcriptionModel: string;
}

/**
 * Trusted operational service for the approved model catalog and routing policies.
 * Source-controlled defaults apply when no DB override exists.
 */
export class ModelRoutingService {
  readonly catalog: ModelCatalog;
  readonly router: ModelRouter;
  private readonly repo: ModelRoutingOverridesRepository;
  private readonly audit: AdminAuditService;
  private readonly logger: Logger;

  constructor(deps: ModelRoutingServiceDeps) {
    this.catalog = ModelCatalog.fromSeed({
      textModel: deps.textModel,
      visionModel: deps.visionModel,
      transcriptionModel: deps.transcriptionModel,
    });
    this.router = new ModelRouter({ catalog: this.catalog });
    this.repo = new ModelRoutingOverridesRepository(deps.db);
    this.audit = new AdminAuditService(deps.db);
    this.logger = deps.logger;
  }

  async hydrate(): Promise<void> {
    try {
      const rows = await this.repo.listAll();
      const overrides = new Map<ModelRoutingOperation, RoutingPolicy>();
      for (const row of rows) {
        if (!isModelRoutingOperation(row.operation)) {
          this.logger.warn('model-routing-ignore-unknown-operation', {
            operation: row.operation.slice(0, 64),
          });
          continue;
        }
        try {
          const policy = validateRoutingPolicy(this.catalog, {
            operation: row.operation,
            primaryModelId: row.primaryModelId as RoutingPolicyOverrideInput['primaryModelId'],
            fallbackModelIds:
              row.fallbackModelIds as RoutingPolicyOverrideInput['fallbackModelIds'],
            allowFallback: row.allowFallback,
            revision: row.revision,
          });
          overrides.set(row.operation, policy);
        } catch (error) {
          this.logger.warn('model-routing-ignore-invalid-override', {
            operation: row.operation,
            reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
          });
        }
      }
      this.router.setOverrides(overrides);
    } catch (error) {
      this.logger.warn('model-routing-hydrate-failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
      // Keep previously hydrated / default state.
    }
  }

  listCatalog() {
    return this.catalog.toPublicList();
  }

  listOperations() {
    return listOperationCapabilityRequirements();
  }

  listPolicies() {
    return MODEL_ROUTING_OPERATIONS.map((operation) => {
      const effective = this.router.getEffectivePolicy(operation);
      const defaultPolicy = getDefaultRoutingPolicy(operation);
      return {
        operation,
        source: effective.source,
        revision: effective.revision,
        primaryModelId: effective.primaryModelId,
        fallbackModelIds: effective.fallbackModelIds,
        allowFallback: effective.allowFallback,
        defaultPrimaryModelId: defaultPolicy.primaryModelId,
        defaultFallbackModelIds: defaultPolicy.fallbackModelIds,
        defaultAllowFallback: defaultPolicy.allowFallback,
      };
    });
  }

  getPolicy(operation: string) {
    if (!isModelRoutingOperation(operation)) {
      throw new ApiError('NOT_FOUND', 'Unknown routing operation.');
    }
    const effective = this.router.getEffectivePolicy(operation);
    const defaultPolicy = getDefaultRoutingPolicy(operation);
    return {
      operation,
      source: effective.source,
      revision: effective.revision,
      primaryModelId: effective.primaryModelId,
      fallbackModelIds: [...effective.fallbackModelIds],
      allowFallback: effective.allowFallback,
      default: {
        primaryModelId: defaultPolicy.primaryModelId,
        fallbackModelIds: [...defaultPolicy.fallbackModelIds],
        allowFallback: defaultPolicy.allowFallback,
      },
      requirements: listOperationCapabilityRequirements().find(
        (entry) => entry.operation === operation,
      )?.requirements,
    };
  }

  async publishOverride(input: {
    readonly operation: string;
    readonly primaryModelId: string;
    readonly fallbackModelIds: readonly string[];
    readonly allowFallback: boolean;
    readonly expectedRevision: number;
    readonly actorUserId: string;
  }) {
    if (!isModelRoutingOperation(input.operation)) {
      throw new ApiError('NOT_FOUND', 'Unknown routing operation.');
    }

    let validated: RoutingPolicy;
    try {
      validated = validateRoutingPolicy(this.catalog, {
        operation: input.operation,
        primaryModelId: input.primaryModelId as RoutingPolicyOverrideInput['primaryModelId'],
        fallbackModelIds:
          input.fallbackModelIds as RoutingPolicyOverrideInput['fallbackModelIds'],
        allowFallback: input.allowFallback,
      });
    } catch (error) {
      throw new ApiError(
        'VALIDATION_ERROR',
        error instanceof Error ? error.message : 'Invalid routing policy.',
      );
    }

    try {
      const row = await this.repo.upsertOverride({
        operation: input.operation,
        primaryModelId: validated.primaryModelId,
        fallbackModelIds: validated.fallbackModelIds,
        allowFallback: validated.allowFallback,
        expectedRevision: input.expectedRevision,
        actorUserId: input.actorUserId,
      });
      await this.hydrate();
      await this.audit.record({
        action: 'admin.model_routing.override.published',
        targetType: 'routing_policy',
        actorUserId: input.actorUserId,
        targetId: null,
        metadata: {
          outcome: 'succeeded',
          operation: input.operation,
          revision: row.revision,
          primaryModelId: validated.primaryModelId,
          fallbackCount: validated.fallbackModelIds.length,
          allowFallback: validated.allowFallback,
        },
      });
      this.logger.info('model-routing-override-published', {
        operation: input.operation,
        revision: row.revision,
      });
      return this.getPolicy(input.operation);
    } catch (error) {
      if (error instanceof RoutingRevisionConflictError) {
        throw new ApiError('CONFLICT', 'Routing policy was updated concurrently. Reload and retry.');
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async restoreDefault(operation: string, actorUserId: string) {
    if (!isModelRoutingOperation(operation)) {
      throw new ApiError('NOT_FOUND', 'Unknown routing operation.');
    }
    try {
      await this.repo.deleteOverride(operation);
      await this.hydrate();
      await this.audit.record({
        action: 'admin.model_routing.override.restored',
        targetType: 'routing_policy',
        actorUserId: actorUserId,
        targetId: null,
        metadata: {
          outcome: 'succeeded',
          operation,
        },
      });
      this.logger.info('model-routing-override-restored', {
        operation,
        actorUserId: actorUserId.slice(0, 8),
      });
      return this.getPolicy(operation);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  /** Resolve a model for an operation without provider I/O. */
  resolve(operation: ModelRoutingOperation) {
    return this.router.resolve({ operation });
  }
}

export function createModelRoutingService(deps: ModelRoutingServiceDeps): ModelRoutingService {
  return new ModelRoutingService(deps);
}
