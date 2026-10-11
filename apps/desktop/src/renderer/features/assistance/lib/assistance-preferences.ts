import { z } from 'zod';

import {
  ASSISTANCE_CONVERSATION_MODES,
  ASSISTANCE_RESPONSE_STYLES,
} from '@project/realtime/browser';

const STORAGE_KEY = 'desktop.assistance.preferences.v1';

const persistedAssistancePreferencesSchema = z
  .object({
    automaticEnabled: z.boolean().optional(),
    disclosureAcknowledged: z.boolean().optional(),
    conversationMode: z.enum(ASSISTANCE_CONVERSATION_MODES).optional(),
    responseStyle: z.enum(ASSISTANCE_RESPONSE_STYLES).optional(),
    outputLanguage: z.string().min(2).max(32).optional(),
  })
  .strict();

export type PersistedAssistancePreferences = z.infer<typeof persistedAssistancePreferencesSchema>;

export interface AssistancePreferenceDefaults {
  readonly automaticEnabled: boolean;
  readonly disclosureAcknowledged: boolean;
  readonly conversationMode: (typeof ASSISTANCE_CONVERSATION_MODES)[number];
  readonly responseStyle: (typeof ASSISTANCE_RESPONSE_STYLES)[number];
  readonly outputLanguage: string;
}

/** Defaults when no saved preference exists. */
export const DEFAULT_ASSISTANCE_PREFERENCES: AssistancePreferenceDefaults = {
  automaticEnabled: true,
  disclosureAcknowledged: false,
  conversationMode: 'general',
  responseStyle: 'concise',
  outputLanguage: 'same',
};

export function loadAssistancePreferences(): AssistancePreferenceDefaults {
  if (typeof localStorage === 'undefined') {
    return { ...DEFAULT_ASSISTANCE_PREFERENCES };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_ASSISTANCE_PREFERENCES };
    }
    const parsed = persistedAssistancePreferencesSchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) {
      return { ...DEFAULT_ASSISTANCE_PREFERENCES };
    }
    return {
      automaticEnabled:
        parsed.data.automaticEnabled ?? DEFAULT_ASSISTANCE_PREFERENCES.automaticEnabled,
      disclosureAcknowledged:
        parsed.data.disclosureAcknowledged ?? DEFAULT_ASSISTANCE_PREFERENCES.disclosureAcknowledged,
      conversationMode:
        parsed.data.conversationMode ?? DEFAULT_ASSISTANCE_PREFERENCES.conversationMode,
      responseStyle: parsed.data.responseStyle ?? DEFAULT_ASSISTANCE_PREFERENCES.responseStyle,
      outputLanguage: parsed.data.outputLanguage ?? DEFAULT_ASSISTANCE_PREFERENCES.outputLanguage,
    };
  } catch {
    return { ...DEFAULT_ASSISTANCE_PREFERENCES };
  }
}

export function saveAssistancePreferences(prefs: PersistedAssistancePreferences): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  const parsed = persistedAssistancePreferencesSchema.safeParse(prefs);
  if (!parsed.success) {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.data));
  } catch {
    // Quota / private mode — keep in-memory defaults.
  }
}

export function clearAssistancePreferences(): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
