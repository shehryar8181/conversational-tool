export {
  MODEL_ROUTING_OPERATIONS,
  isModelRoutingOperation,
  modelRoutingOperationSchema,
  type ModelRoutingOperation,
} from './operations.js';

export {
  OPERATION_CAPABILITY_REQUIREMENTS,
  listOperationCapabilityRequirements,
  mergeCapabilityRequirements,
  modelCapabilitySchema,
  modelSatisfiesRequirements,
  type ModelCapabilities,
  type ModelCapabilityRequirements,
} from './capabilities.js';

export {
  INTERNAL_MODEL_IDS,
  MODEL_ADAPTER_KINDS,
  MODEL_AVAILABILITY,
  MODEL_PROVIDER_IDS,
  ModelCatalog,
  ModelCatalogError,
  buildModelCatalog,
  internalModelIdSchema,
  isInternalModelId,
  modelAvailabilitySchema,
  modelDefinitionSchema,
  modelProviderIdSchema,
  validateCatalogUniqueness,
  type InternalModelId,
  type ModelAdapterKind,
  type ModelAvailability,
  type ModelCatalogErrorCode,
  type ModelCatalogSeed,
  type ModelDefinition,
  type ModelProviderId,
} from './catalog.js';

export {
  DEFAULT_ROUTING_POLICIES,
  RoutingPolicyError,
  getDefaultRoutingPolicy,
  listDefaultRoutingPolicies,
  routingPolicyOverrideSchema,
  validateRoutingPolicy,
  type RoutingPolicy,
  type RoutingPolicyErrorCode,
  type RoutingPolicyOverrideInput,
} from './policy.js';

export {
  FALLBACK_ELIGIBLE_FAILURE_CATEGORIES,
  FALLBACK_FORBIDDEN_FAILURE_CATEGORIES,
  isFallbackEligibleCategory,
  shouldAttemptFallback,
  type FallbackDecisionReason,
  type FallbackEligibleFailureCategory,
} from './fallback.js';

export {
  ModelRouter,
  ModelRoutingError,
  type ModelRoutingDecision,
  type ModelRoutingErrorCode,
  type ModelRoutingRequest,
  type ModelRouterOptions,
  type RoutedModelCandidate,
} from './router.js';
