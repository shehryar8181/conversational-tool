import { afterEach, describe, expect, it } from 'vitest';

import {
  clearAssistancePreferences,
  DEFAULT_ASSISTANCE_PREFERENCES,
  loadAssistancePreferences,
  saveAssistancePreferences,
} from './assistance-preferences.js';

describe('assistance preferences', () => {
  afterEach(() => {
    clearAssistancePreferences();
  });

  it('defaults automatic answers on when no preference is saved', () => {
    clearAssistancePreferences();
    const prefs = loadAssistancePreferences();
    expect(prefs.automaticEnabled).toBe(true);
    expect(prefs.disclosureAcknowledged).toBe(false);
    expect(prefs).toMatchObject(DEFAULT_ASSISTANCE_PREFERENCES);
  });

  it('preserves an explicit saved false value', () => {
    saveAssistancePreferences({ automaticEnabled: false, disclosureAcknowledged: true });
    expect(loadAssistancePreferences().automaticEnabled).toBe(false);
    expect(loadAssistancePreferences().disclosureAcknowledged).toBe(true);
  });

  it('preserves an explicit saved true value', () => {
    saveAssistancePreferences({ automaticEnabled: true, disclosureAcknowledged: true });
    expect(loadAssistancePreferences().automaticEnabled).toBe(true);
  });
});
