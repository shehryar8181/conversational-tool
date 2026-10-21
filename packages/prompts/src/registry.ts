import { z } from 'zod';

export const PROMPT_KEYS = [
  'detection.system',
  'answer.system',
  'translation.system',
  'language_barrier.suggest_reply.system',
  'resume.extraction.system',
] as const;

export type PromptKey = (typeof PROMPT_KEYS)[number];

export const promptKeySchema = z.enum(PROMPT_KEYS);

export function isPromptKey(value: string): value is PromptKey {
  return (PROMPT_KEYS as readonly string[]).includes(value);
}

export const PROMPT_VARIABLE_TYPES = ['string'] as const;
export type PromptVariableType = (typeof PROMPT_VARIABLE_TYPES)[number];

export interface PromptVariableDefinition {
  readonly name: string;
  readonly type: PromptVariableType;
  readonly required: boolean;
  readonly maxLength: number;
  readonly description: string;
}

export interface PromptDefinition {
  readonly key: PromptKey;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly variables: readonly PromptVariableDefinition[];
  /** Code-owned output schema name; never editable via prompt APIs. */
  readonly outputSchemaName: string | null;
  readonly maxContentChars: number;
  readonly adminEditable: boolean;
}

export const PROMPT_REGISTRY: Readonly<Record<PromptKey, PromptDefinition>> = {
  'detection.system': {
    key: 'detection.system',
    name: 'Question detection system',
    description: 'Trusted instructions for eligibility/completeness classification (M15).',
    category: 'question_detection',
    variables: [],
    outputSchemaName: 'question_detection_result',
    // Must stay within provider maxInstructionsChars (packages/ai TEXT_GENERATION_BOUNDS).
    maxContentChars: 8_000,
    adminEditable: true,
  },
  'answer.system': {
    key: 'answer.system',
    name: 'Answer generation system',
    description: 'Trusted answer-engine instructions including humanization policy (M17/M18).',
    category: 'answer_generation',
    variables: [],
    outputSchemaName: 'answer_result',
    // Must stay within provider maxInstructionsChars (packages/ai TEXT_GENERATION_BOUNDS).
    maxContentChars: 8_000,
    adminEditable: true,
  },
  'translation.system': {
    key: 'translation.system',
    name: 'Translation system',
    description: 'Faithful cross-language translation instructions (M33).',
    category: 'translation',
    variables: [
      {
        name: 'sourceHint',
        type: 'string',
        required: true,
        maxLength: 400,
        description: 'Code-built source-language hint (not user free text).',
      },
      {
        name: 'targetLanguage',
        type: 'string',
        required: true,
        maxLength: 64,
        description: 'Validated target language tag.',
      },
      {
        name: 'formalityHint',
        type: 'string',
        required: true,
        maxLength: 400,
        description: 'Code-built formality guidance.',
      },
    ],
    outputSchemaName: 'translation_result',
    maxContentChars: 8_000,
    adminEditable: true,
  },
  'language_barrier.suggest_reply.system': {
    key: 'language_barrier.suggest_reply.system',
    name: 'Language-barrier suggest-reply system',
    description: 'Draft reply instructions distinct from translation (M33).',
    category: 'language_barrier',
    variables: [
      {
        name: 'replyLanguage',
        type: 'string',
        required: true,
        maxLength: 64,
        description: 'Validated reply language tag.',
      },
      {
        name: 'explanationRule',
        type: 'string',
        required: true,
        maxLength: 400,
        description: 'Code-built explanation-language rule.',
      },
    ],
    outputSchemaName: 'language_barrier_suggest_reply',
    maxContentChars: 8_000,
    adminEditable: true,
  },
  'resume.extraction.system': {
    key: 'resume.extraction.system',
    name: 'Resume extraction system',
    description: 'Structured resume fact extraction after explicit consent (M36).',
    category: 'resume_profile',
    variables: [],
    outputSchemaName: 'resume_professional_facts',
    maxContentChars: 8_000,
    adminEditable: true,
  },
};

export function getPromptDefinition(key: PromptKey): PromptDefinition {
  return PROMPT_REGISTRY[key];
}

export function listPromptDefinitions(): readonly PromptDefinition[] {
  return PROMPT_KEYS.map((key) => PROMPT_REGISTRY[key]);
}
