import { z } from 'zod';

import {
  isValidInputLanguagePreference,
  isValidOutputLanguagePreference,
} from '@project/realtime/browser';

const STORAGE_KEY = 'desktop.language-barrier.preferences.v1';

const persistedSchema = z
  .object({
    enabled: z.boolean().optional(),
    sourceLanguage: z.string().min(2).max(32).optional(),
    comprehensionLanguage: z.string().min(2).max(32).optional(),
    replyLanguage: z.string().min(2).max(32).optional(),
  })
  .strict();

export interface LanguageBarrierPreferenceDefaults {
  readonly enabled: boolean;
  readonly sourceLanguage: string;
  readonly comprehensionLanguage: string;
  readonly replyLanguage: string;
}

export const DEFAULT_LANGUAGE_BARRIER_PREFERENCES: LanguageBarrierPreferenceDefaults = {
  enabled: false,
  sourceLanguage: 'auto',
  comprehensionLanguage: 'en',
  replyLanguage: 'en',
};

function sanitizeSource(value: string | undefined): string {
  if (!value || !isValidInputLanguagePreference(value)) {
    return DEFAULT_LANGUAGE_BARRIER_PREFERENCES.sourceLanguage;
  }
  return value.trim();
}

function sanitizeConcrete(value: string | undefined, fallback: string): string {
  if (!value) {
    return fallback;
  }
  const trimmed = value.trim();
  if (trimmed === 'same' || trimmed === 'auto') {
    return fallback;
  }
  if (!isValidOutputLanguagePreference(trimmed) && !isValidInputLanguagePreference(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export function loadLanguageBarrierPreferences(): LanguageBarrierPreferenceDefaults {
  if (typeof localStorage === 'undefined') {
    return { ...DEFAULT_LANGUAGE_BARRIER_PREFERENCES };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_LANGUAGE_BARRIER_PREFERENCES };
    }
    const parsed = persistedSchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) {
      return { ...DEFAULT_LANGUAGE_BARRIER_PREFERENCES };
    }
    return {
      enabled: parsed.data.enabled ?? DEFAULT_LANGUAGE_BARRIER_PREFERENCES.enabled,
      sourceLanguage: sanitizeSource(parsed.data.sourceLanguage),
      comprehensionLanguage: sanitizeConcrete(
        parsed.data.comprehensionLanguage,
        DEFAULT_LANGUAGE_BARRIER_PREFERENCES.comprehensionLanguage,
      ),
      replyLanguage: sanitizeConcrete(
        parsed.data.replyLanguage,
        DEFAULT_LANGUAGE_BARRIER_PREFERENCES.replyLanguage,
      ),
    };
  } catch {
    return { ...DEFAULT_LANGUAGE_BARRIER_PREFERENCES };
  }
}

export function saveLanguageBarrierPreferences(
  prefs: Partial<LanguageBarrierPreferenceDefaults>,
): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  const current = loadLanguageBarrierPreferences();
  const next = {
    enabled: prefs.enabled ?? current.enabled,
    sourceLanguage: sanitizeSource(prefs.sourceLanguage ?? current.sourceLanguage),
    comprehensionLanguage: sanitizeConcrete(
      prefs.comprehensionLanguage ?? current.comprehensionLanguage,
      DEFAULT_LANGUAGE_BARRIER_PREFERENCES.comprehensionLanguage,
    ),
    replyLanguage: sanitizeConcrete(
      prefs.replyLanguage ?? current.replyLanguage,
      DEFAULT_LANGUAGE_BARRIER_PREFERENCES.replyLanguage,
    ),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Quota / private mode
  }
}
