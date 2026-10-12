import {
  mergeCapabilityRequirements,
  modelSatisfiesRequirements,
  type ModelCapabilityRequirements,
} from './capabilities.js';
import type { ModelCatalog, ModelDefinition } from './catalog.js';
import { ModelCatalogError } from './catalog.js';
import {
  MODEL_ROUTING_OPERATIONS,
  isModelRoutingOperation,
  type ModelRoutingOperation,
} from './operations.js';
import { getDefaultRoutingPolicy, type RoutingPolicy } from './policy.js';

export interface ModelRoutingRequest {
  readonly operation: string;
  /** Additional requirements from the concrete request (streaming, images, etc.). */
  readonly requirements?: ModelCapabilityRequirements;
}

export interface RoutedModelCandidate {
  readonly internalModelId: string;
  readonly providerId: ModelDefinition['providerId'];
  readonly providerFacingId: string;
  readonly adapterKind: ModelDefinition['adapterKind'];
  readonly capabilities: ModelDefinition['capabilities'];
}

export interface ModelRoutingDecision {
  readonly operation: ModelRoutingOperation;
  readonly policy: RoutingPolicy;
  readonly selected: RoutedModelCandidate;
  /** Ordered remaining fallbacks after the selected primary (compatible only). */
  readonly fallbacks: readonly RoutedModelCandidate[];
  readonly requirements: ModelCapabilityRequirements;
}

export type ModelRoutingErrorCode =
  | 'unknown_operation'
  | 'no_compatible_model'
  | 'model_unavailable'
  | 'invalid_request';

export class ModelRoutingError extends Error {
  readonly code: ModelRoutingErrorCode;

  constructor(code: ModelRoutingErrorCode, message: string) {
    super(message);
    this.name = 'ModelRoutingError';
    this.code = code;
  }
}

export interface ModelRouterOptions {
  readonly catalog: ModelCatalog;
  /**
   * Effective overrides keyed by operation.
   * Missing keys use source-controlled defaults.
   */
  readonly overrides?: ReadonlyMap<ModelRoutingOperation, RoutingPolicy>;
}

/**
 * Canonical model-selection service (M41).
 * Selection is local — no network I/O.
 */
export class ModelRouter {
  private readonly catalog: ModelCatalog;
  private overrides: ReadonlyMap<ModelRoutingOperation, RoutingPolicy>;

  constructor(options: ModelRouterOptions) {
    this.catalog = options.catalog;
    this.overrides = options.overrides ?? new Map();
  }

  /** Replace override map (e.g. after admin publish / hydrate). */
  setOverrides(overrides: ReadonlyMap<ModelRoutingOperation, RoutingPolicy>): void {
    this.overrides = overrides;
  }

  getEffectivePolicy(operation: ModelRoutingOperation): RoutingPolicy {
    return this.overrides.get(operation) ?? getDefaultRoutingPolicy(operation);
  }

  listEffectivePolicies(): readonly RoutingPolicy[] {
    return MODEL_ROUTING_OPERATIONS.map((operation) => this.getEffectivePolicy(operation));
  }

  resolve(request: ModelRoutingRequest): ModelRoutingDecision {
    if (!isModelRoutingOperation(request.operation)) {
      throw new ModelRoutingError(
        'unknown_operation',
        `Unknown routing operation: ${request.operation}`,
      );
    }

    const operation = request.operation;
    const requirements = mergeCapabilityRequirements(operation, request.requirements);
    const policy = this.getEffectivePolicy(operation);

    const chainIds = policy.allowFallback
      ? [policy.primaryModelId, ...policy.fallbackModelIds]
      : [policy.primaryModelId];

    const candidates: RoutedModelCandidate[] = [];
    for (const modelId of chainIds) {
      let model: ModelDefinition;
      try {
        model = this.catalog.require(modelId);
      } catch (error) {
        if (error instanceof ModelCatalogError) {
          throw new ModelRoutingError('no_compatible_model', error.message);
        }
        throw error;
      }
      if (model.availability !== 'available') {
        continue;
      }
      if (!modelSatisfiesRequirements(model.capabilities, requirements)) {
        continue;
      }
      candidates.push(toCandidate(model));
    }

    if (candidates.length === 0) {
      throw new ModelRoutingError(
        'no_compatible_model',
        `No compatible model for operation ${operation}`,
      );
    }

    const [selected, ...fallbacks] = candidates;
    return {
      operation,
      policy,
      selected,
      fallbacks: policy.allowFallback ? fallbacks : [],
      requirements,
    };
  }
}

function toCandidate(model: ModelDefinition): RoutedModelCandidate {
  return {
    internalModelId: model.id,
    providerId: model.providerId,
    providerFacingId: model.providerFacingId,
    adapterKind: model.adapterKind,
    capabilities: model.capabilities,
  };
}
