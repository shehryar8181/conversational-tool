import { z } from 'zod';

import { modelCapabilitySchema, type ModelCapabilities } from './capabilities.js';

/** Providers that have an installed adapter in this repository. */
export const MODEL_PROVIDER_IDS = ['openai', 'openai-realtime'] as const;
export type ModelProviderId = (typeof MODEL_PROVIDER_IDS)[number];

export const modelProviderIdSchema = z.enum(MODEL_PROVIDER_IDS);

export const MODEL_AVAILABILITY = ['available', 'disabled'] as const;
export type ModelAvailability = (typeof MODEL_AVAILABILITY)[number];

export const modelAvailabilitySchema = z.enum(MODEL_AVAILABILITY);

/** Which adapter stack consumes this catalog entry. */
export const MODEL_ADAPTER_KINDS = ['text', 'realtime_transcription'] as const;
export type ModelAdapterKind = (typeof MODEL_ADAPTER_KINDS)[number];

export const INTERNAL_MODEL_IDS = [
  'openai.text.default',
  'openai.vision.default',
  'openai.transcription.default',
] as const;

export type InternalModelId = (typeof INTERNAL_MODEL_IDS)[number];

export const internalModelIdSchema = z.enum(INTERNAL_MODEL_IDS);

export function isInternalModelId(value: string): value is InternalModelId {
  return (INTERNAL_MODEL_IDS as readonly string[]).includes(value);
}

export const modelDefinitionSchema = z
  .object({
    id: internalModelIdSchema,
    providerId: modelProviderIdSchema,
    /** Exact provider-facing model identifier (never a free-form client string). */
    providerFacingId: z.string().trim().min(1).max(128),
    name: z.string().trim().min(1).max(128),
    description: z.string().trim().min(1).max(512),
    adapterKind: z.enum(MODEL_ADAPTER_KINDS),
    capabilities: modelCapabilitySchema,
    availability: modelAvailabilitySchema,
  })
  .superRefine((value, ctx) => {
    if (value.adapterKind === 'text' && value.providerId !== 'openai') {
      ctx.addIssue({
        code: 'custom',
        message: 'Text adapter models must use the openai provider.',
        path: ['providerId'],
      });
    }
    if (value.adapterKind === 'realtime_transcription' && value.providerId !== 'openai-realtime') {
      ctx.addIssue({
        code: 'custom',
        message: 'Realtime transcription models must use openai-realtime.',
        path: ['providerId'],
      });
    }
    if (value.adapterKind === 'realtime_transcription' && !value.capabilities.realtimeTranscription) {
      ctx.addIssue({
        code: 'custom',
        message: 'Realtime transcription models must declare realtimeTranscription.',
        path: ['capabilities', 'realtimeTranscription'],
      });
    }
    if (value.adapterKind === 'text' && value.capabilities.realtimeTranscription) {
      ctx.addIssue({
        code: 'custom',
        message: 'Text adapter models cannot claim realtimeTranscription.',
        path: ['capabilities', 'realtimeTranscription'],
      });
    }
    if (value.adapterKind === 'text' && !value.capabilities.textGeneration) {
      ctx.addIssue({
        code: 'custom',
        message: 'Text adapter models must declare textGeneration.',
        path: ['capabilities', 'textGeneration'],
      });
    }
  });

export type ModelDefinition = z.infer<typeof modelDefinitionSchema>;

export interface ModelCatalogSeed {
  readonly textModel: string;
  readonly visionModel: string;
  readonly transcriptionModel: string;
}

const TEXT_CAPABILITIES: ModelCapabilities = {
  textGeneration: true,
  streaming: true,
  structuredOutput: true,
  imageInput: false,
  realtimeTranscription: false,
};

const VISION_CAPABILITIES: ModelCapabilities = {
  textGeneration: true,
  streaming: true,
  structuredOutput: true,
  imageInput: true,
  realtimeTranscription: false,
};

const TRANSCRIPTION_CAPABILITIES: ModelCapabilities = {
  textGeneration: false,
  streaming: false,
  structuredOutput: false,
  imageInput: false,
  realtimeTranscription: true,
};

/**
 * Builds the authoritative approved-model catalog from environment-backed identifiers.
 * Capabilities reflect the OpenAI Responses / realtime adapters actually installed (M16).
 */
export function buildModelCatalog(seed: ModelCatalogSeed): readonly ModelDefinition[] {
  const textModel = seed.textModel.trim();
  const visionModel = seed.visionModel.trim();
  const transcriptionModel = seed.transcriptionModel.trim();
  if (!textModel || !visionModel || !transcriptionModel) {
    throw new ModelCatalogError('invalid_seed', 'Model catalog seed values must be non-empty.');
  }

  // When OPENAI_MODEL and OPENAI_VISION_MODEL resolve to the same provider id
  // (default: gpt-4.1-nano), the text catalog entry must also declare imageInput.
  // Otherwise mis-routed multimodal requests falsely claim the model cannot see images.
  const textCapabilities: ModelCapabilities =
    textModel === visionModel
      ? { ...TEXT_CAPABILITIES, imageInput: true }
      : TEXT_CAPABILITIES;

  const definitions: ModelDefinition[] = [
    modelDefinitionSchema.parse({
      id: 'openai.text.default',
      providerId: 'openai',
      providerFacingId: textModel,
      name: 'Default text model',
      description:
        'Source-controlled default for text generation, classification, and structured extraction (OPENAI_MODEL).',
      adapterKind: 'text',
      capabilities: textCapabilities,
      availability: 'available',
    }),
    modelDefinitionSchema.parse({
      id: 'openai.vision.default',
      providerId: 'openai',
      providerFacingId: visionModel,
      name: 'Default vision model',
      description:
        'Source-controlled default for multimodal vision requests (OPENAI_VISION_MODEL / OPENAI_MODEL).',
      adapterKind: 'text',
      capabilities: VISION_CAPABILITIES,
      availability: 'available',
    }),
    modelDefinitionSchema.parse({
      id: 'openai.transcription.default',
      providerId: 'openai-realtime',
      providerFacingId: transcriptionModel,
      name: 'Default realtime transcription model',
      description:
        'Source-controlled default for live transcription sessions (TRANSCRIPTION_MODEL).',
      adapterKind: 'realtime_transcription',
      capabilities: TRANSCRIPTION_CAPABILITIES,
      availability: 'available',
    }),
  ];

  validateCatalogUniqueness(definitions);
  return definitions;
}

export function validateCatalogUniqueness(definitions: readonly ModelDefinition[]): void {
  const seen = new Set<string>();
  for (const definition of definitions) {
    if (seen.has(definition.id)) {
      throw new ModelCatalogError(
        'duplicate_model_id',
        `Duplicate internal model id: ${definition.id}`,
      );
    }
    seen.add(definition.id);
  }
}

export class ModelCatalog {
  private readonly byId: ReadonlyMap<string, ModelDefinition>;

  constructor(definitions: readonly ModelDefinition[]) {
    validateCatalogUniqueness(definitions);
    for (const definition of definitions) {
      modelDefinitionSchema.parse(definition);
    }
    this.byId = new Map(definitions.map((definition) => [definition.id, definition]));
  }

  static fromSeed(seed: ModelCatalogSeed): ModelCatalog {
    return new ModelCatalog(buildModelCatalog(seed));
  }

  list(): readonly ModelDefinition[] {
    return [...this.byId.values()];
  }

  get(id: string): ModelDefinition | undefined {
    return this.byId.get(id);
  }

  require(id: string): ModelDefinition {
    const found = this.byId.get(id);
    if (!found) {
      throw new ModelCatalogError('unknown_model', `Unknown model: ${id}`);
    }
    return found;
  }

  /** Safe public serialization — never includes credentials. */
  toPublicList(): ReadonlyArray<{
    id: string;
    providerId: ModelProviderId;
    providerFacingId: string;
    name: string;
    description: string;
    adapterKind: ModelAdapterKind;
    capabilities: ModelCapabilities;
    availability: ModelAvailability;
  }> {
    return this.list().map((definition) => ({
      id: definition.id,
      providerId: definition.providerId,
      providerFacingId: definition.providerFacingId,
      name: definition.name,
      description: definition.description,
      adapterKind: definition.adapterKind,
      capabilities: definition.capabilities,
      availability: definition.availability,
    }));
  }
}

export type ModelCatalogErrorCode =
  | 'invalid_seed'
  | 'duplicate_model_id'
  | 'unknown_model'
  | 'invalid_definition';

export class ModelCatalogError extends Error {
  readonly code: ModelCatalogErrorCode;

  constructor(code: ModelCatalogErrorCode, message: string) {
    super(message);
    this.name = 'ModelCatalogError';
    this.code = code;
  }
}
