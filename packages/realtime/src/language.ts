/**
 * M32 — Multilingual engine: language tags, preference validation, and
 * response-language precedence. Detection and translation services are out of scope.
 */

import { ASSISTANCE_LANGUAGE_PRESETS, type AssistanceLanguagePreset } from './assistance-constants.js';

/** Input / transcription language preference (separate from reply language). */
export const ASSISTANCE_INPUT_LANGUAGE_PRESETS = [
  'auto',
  'en',
  'ur',
  'es',
  'fr',
  'de',
  'ar',
  'hi',
  'zh',
] as const;

export type AssistanceInputLanguagePreset = (typeof ASSISTANCE_INPUT_LANGUAGE_PRESETS)[number];

const BCP47_TAG =
  /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8}){0,3}$/;

const CUSTOM_LANGUAGE_LABEL =
  /^[a-zA-Z][a-zA-Z0-9 _-]{1,31}$/;

const RTL_PRIMARY = new Set(['ar', 'ur', 'fa', 'he', 'ps', 'sd', 'yi']);

/** Map short preference codes to STT-friendly BCP-47 tags. */
const TRANSCRIPTION_HINT_MAP: Readonly<Record<string, string>> = {
  en: 'en',
  ur: 'ur',
  es: 'es',
  fr: 'fr',
  de: 'de',
  ar: 'ar',
  hi: 'hi',
  zh: 'zh',
  'zh-cn': 'zh',
  'zh-tw': 'zh',
  'pt-br': 'pt',
  'pt-pt': 'pt',
};

/**
 * Lightweight explicit-instruction patterns (current turn only).
 * Does not change saved preferences.
 */
const EXPLICIT_RESPONSE_LANGUAGE_PATTERNS: ReadonlyArray<{
  readonly pattern: RegExp;
  readonly language: string;
}> = [
  {
    pattern:
      /\b(?:answer|reply|respond|explain|write)(?:\s+\w+){0,4}\s+in\s+english\b/i,
    language: 'en',
  },
  {
    pattern:
      /\b(?:answer|reply|respond|explain|write)(?:\s+\w+){0,4}\s+in\s+urdu\b/i,
    language: 'ur',
  },
  {
    pattern:
      /\b(?:answer|reply|respond|explain|write)(?:\s+\w+){0,4}\s+in\s+arabic\b/i,
    language: 'ar',
  },
  {
    pattern:
      /\b(?:answer|reply|respond|explain|write)(?:\s+\w+){0,4}\s+in\s+spanish\b/i,
    language: 'es',
  },
  {
    pattern:
      /\b(?:answer|reply|respond|explain|write)(?:\s+\w+){0,4}\s+in\s+french\b/i,
    language: 'fr',
  },
  {
    pattern:
      /\b(?:answer|reply|respond|explain|write)(?:\s+\w+){0,4}\s+in\s+german\b/i,
    language: 'de',
  },
  {
    pattern:
      /\b(?:answer|reply|respond|explain|write)(?:\s+\w+){0,4}\s+in\s+hindi\b/i,
    language: 'hi',
  },
  {
    pattern:
      /\b(?:answer|reply|respond|explain|write)(?:\s+\w+){0,4}\s+in\s+chinese\b/i,
    language: 'zh',
  },
  { pattern: /\b(?:جواب|جواب دیں|جواب دو)\s+(?:انگریزی|انگریزی میں)\b/i, language: 'en' },
  { pattern: /\b(?:جواب|جواب دیں)\s+(?:اردو|اردو میں)\b/i, language: 'ur' },
];

export type LanguageResolutionSource =
  | 'explicit_instruction'
  | 'output_preference'
  | 'detected_input'
  | 'default';

export interface LanguageResolutionInput {
  readonly questionText?: string | null;
  readonly outputLanguagePreference: string;
  readonly detectedInputLanguage?: string | null;
  readonly sessionOutputLanguage?: string | null;
}

export interface LanguageResolutionResult {
  /** Effective output-language instruction for the answer engine (`same` or a tag/label). */
  readonly outputLanguage: string;
  /** Best-effort input/conversation language hint (may be null). */
  readonly languageHint: string | null;
  readonly source: LanguageResolutionSource;
  /** True when an explicit one-turn instruction should not mutate saved prefs. */
  readonly isPerTurnOverride: boolean;
}

export function normalizeLanguageTag(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * Normalize a BCP-47-like tag to lowercase primary + preserved subtags.
 * Returns null when the value is not a plausible language tag.
 */
export function canonicalizeLanguageTag(value: string): string | null {
  const trimmed = normalizeLanguageTag(value);
  if (!trimmed || trimmed === 'same' || trimmed === 'auto') {
    return null;
  }
  const compact = trimmed.replace(/_/g, '-');
  if (!BCP47_TAG.test(compact)) {
    return null;
  }
  const parts = compact.split('-');
  const primary = parts[0]!.toLowerCase();
  const rest = parts.slice(1).map((part, index) => {
    if (part.length === 2 && index === 0) {
      return part.toUpperCase();
    }
    if (part.length === 4) {
      return part[0]!.toUpperCase() + part.slice(1).toLowerCase();
    }
    return part.toLowerCase();
  });
  return [primary, ...rest].join('-');
}

export function isAssistanceLanguagePreset(value: string): value is AssistanceLanguagePreset {
  return (ASSISTANCE_LANGUAGE_PRESETS as readonly string[]).includes(value);
}

export function isAssistanceInputLanguagePreset(
  value: string,
): value is AssistanceInputLanguagePreset {
  return (ASSISTANCE_INPUT_LANGUAGE_PRESETS as readonly string[]).includes(value);
}

/** Validate saved/configure output-language preference (presets + custom labels). */
export function isValidOutputLanguagePreference(value: string): boolean {
  const normalized = normalizeLanguageTag(value);
  if (!normalized) {
    return false;
  }
  if (isAssistanceLanguagePreset(normalized)) {
    return true;
  }
  if (canonicalizeLanguageTag(normalized)) {
    return true;
  }
  return CUSTOM_LANGUAGE_LABEL.test(normalized) && normalized.length >= 2 && normalized.length <= 32;
}

/** Validate input/transcription language preference. */
export function isValidInputLanguagePreference(value: string): boolean {
  const normalized = normalizeLanguageTag(value);
  if (!normalized) {
    return false;
  }
  if (isAssistanceInputLanguagePreset(normalized)) {
    return true;
  }
  return Boolean(canonicalizeLanguageTag(normalized));
}

/**
 * Map a preference to an OpenAI Realtime transcription language hint.
 * Returns undefined for auto/same/unknown so the provider can auto-detect.
 */
export function toTranscriptionLanguageHint(
  inputLanguagePreference: string | null | undefined,
): string | undefined {
  if (!inputLanguagePreference) {
    return undefined;
  }
  const normalized = normalizeLanguageTag(inputLanguagePreference).toLowerCase();
  if (!normalized || normalized === 'auto' || normalized === 'same') {
    return undefined;
  }
  const mapped = TRANSCRIPTION_HINT_MAP[normalized];
  if (mapped) {
    return mapped;
  }
  const canonical = canonicalizeLanguageTag(normalized);
  if (!canonical) {
    return undefined;
  }
  const primary = canonical.split('-')[0]!;
  return TRANSCRIPTION_HINT_MAP[primary] ?? (primary.length <= 3 ? primary : undefined);
}

export function isRtlLanguageTag(value: string | null | undefined): boolean {
  if (!value) {
    return false;
  }
  const canonical = canonicalizeLanguageTag(value) ?? normalizeLanguageTag(value).toLowerCase();
  const primary = canonical.split('-')[0] ?? '';
  return RTL_PRIMARY.has(primary);
}

/**
 * Extract an explicit per-turn response-language instruction from question text.
 * Conservative patterns only — does not invent language from technical English tokens.
 */
export function extractExplicitResponseLanguageInstruction(
  questionText: string | null | undefined,
): string | null {
  if (!questionText?.trim()) {
    return null;
  }
  for (const entry of EXPLICIT_RESPONSE_LANGUAGE_PATTERNS) {
    if (entry.pattern.test(questionText)) {
      return entry.language;
    }
  }
  return null;
}

/**
 * Deterministic response-language resolution (M32 precedence):
 * 1. Explicit instruction in the current request
 * 2. Saved/session output preference (when not `same`)
 * 3. Detected input language via `same` preference
 * 4. Default (`same` → natural language of the question)
 */
export function resolveResponseLanguagePolicy(
  input: LanguageResolutionInput,
): LanguageResolutionResult {
  const explicit = extractExplicitResponseLanguageInstruction(input.questionText);
  const preference = normalizeLanguageTag(input.outputLanguagePreference) || 'same';
  const detected =
    canonicalizeLanguageTag(input.detectedInputLanguage ?? '') ??
    (input.detectedInputLanguage ? normalizeLanguageTag(input.detectedInputLanguage) : null);
  const sessionOutput =
    input.sessionOutputLanguage && input.sessionOutputLanguage !== 'same'
      ? normalizeLanguageTag(input.sessionOutputLanguage)
      : null;

  if (explicit) {
    return {
      outputLanguage: explicit,
      languageHint: detected,
      source: 'explicit_instruction',
      isPerTurnOverride: true,
    };
  }

  if (preference !== 'same') {
    return {
      outputLanguage: preference,
      languageHint: detected,
      source: 'output_preference',
      isPerTurnOverride: false,
    };
  }

  if (sessionOutput) {
    return {
      outputLanguage: sessionOutput,
      languageHint: detected,
      source: 'output_preference',
      isPerTurnOverride: false,
    };
  }

  if (detected) {
    return {
      outputLanguage: 'same',
      languageHint: detected,
      source: 'detected_input',
      isPerTurnOverride: false,
    };
  }

  return {
    outputLanguage: 'same',
    languageHint: null,
    source: 'default',
    isPerTurnOverride: false,
  };
}
