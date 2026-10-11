import { useCallback, useEffect, useMemo, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type {
  ProfessionalProfile,
  ProfessionalProfileDraft,
} from '../../../../shared/types/professional-profile-types.js';
import {
  clearPersonalizationDisclosure,
  loadPersonalizationDisclosureAcknowledged,
  savePersonalizationDisclosureAcknowledged,
} from '../lib/personalization-disclosure.js';
import {
  draftToUpsertInput,
  draftsEqual,
  EMPTY_PROFILE_DRAFT,
  profileToDraft,
} from '../lib/profile-draft.js';

export type ProfileSaveState = 'idle' | 'saving' | 'saved' | 'error';

export function useDesktopProfessionalProfile(options: {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
}) {
  const { api, authenticated } = options;
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null);
  const [draft, setDraft] = useState<ProfessionalProfileDraft>(EMPTY_PROFILE_DRAFT);
  const [baseline, setBaseline] = useState<ProfessionalProfileDraft>(EMPTY_PROFILE_DRAFT);
  const [personalizationEnabled, setPersonalizationEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saveState, setSaveState] = useState<ProfileSaveState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPersonalizationDisclosure, setShowPersonalizationDisclosure] = useState(false);
  const [disclosureAcknowledged, setDisclosureAcknowledged] = useState(
    loadPersonalizationDisclosureAcknowledged,
  );

  const dirty = useMemo(() => !draftsEqual(draft, baseline), [draft, baseline]);

  const resetLocal = useCallback(() => {
    setProfile(null);
    setDraft(EMPTY_PROFILE_DRAFT);
    setBaseline(EMPTY_PROFILE_DRAFT);
    setPersonalizationEnabled(false);
    setSaveState('idle');
    setErrorMessage(null);
    setShowPersonalizationDisclosure(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!api || !authenticated) {
      resetLocal();
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    const result = await api.professionalProfile.get();
    setLoading(false);
    if (!result.ok) {
      setErrorMessage(result.message);
      return;
    }
    setProfile(result.profile);
    const nextDraft = profileToDraft(result.profile);
    setDraft(nextDraft);
    setBaseline(nextDraft);
    setPersonalizationEnabled(
      result.profile?.personalizationEnabled ?? result.personalizationEnabled,
    );
  }, [api, authenticated, resetLocal]);

  useEffect(() => {
    if (!authenticated) {
      resetLocal();
      clearPersonalizationDisclosure();
      setDisclosureAcknowledged(false);
      return;
    }
    void refresh();
  }, [authenticated, refresh, resetLocal]);

  const updateDraft = useCallback((patch: Partial<ProfessionalProfileDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setSaveState('idle');
  }, []);

  const discard = useCallback(() => {
    setDraft(baseline);
    setSaveState('idle');
    setErrorMessage(null);
  }, [baseline]);

  const save = useCallback(async () => {
    if (!api || !authenticated) {
      return;
    }
    setSaveState('saving');
    setErrorMessage(null);
    const result = await api.professionalProfile.save({
      ...draftToUpsertInput(draft),
      personalizationEnabled,
    });
    if (!result.ok) {
      setSaveState('error');
      setErrorMessage(result.message);
      return;
    }
    setProfile(result.profile);
    const nextDraft = profileToDraft(result.profile);
    setDraft(nextDraft);
    setBaseline(nextDraft);
    setPersonalizationEnabled(result.profile.personalizationEnabled);
    setSaveState('saved');
  }, [api, authenticated, draft, personalizationEnabled]);

  const remove = useCallback(async () => {
    if (!api || !authenticated) {
      return false;
    }
    setSaveState('saving');
    setErrorMessage(null);
    const result = await api.professionalProfile.delete();
    if (!result.ok) {
      setSaveState('error');
      setErrorMessage(result.message);
      return false;
    }
    setProfile(null);
    setDraft(EMPTY_PROFILE_DRAFT);
    setBaseline(EMPTY_PROFILE_DRAFT);
    setPersonalizationEnabled(false);
    setSaveState('saved');
    return true;
  }, [api, authenticated]);

  const requestEnablePersonalization = useCallback(() => {
    if (!disclosureAcknowledged) {
      setShowPersonalizationDisclosure(true);
      return;
    }
    void (async () => {
      if (!api) {
        return;
      }
      const result = await api.professionalProfile.setPersonalization(true);
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      setProfile(result.profile);
      setPersonalizationEnabled(true);
    })();
  }, [api, disclosureAcknowledged]);

  const acknowledgePersonalizationDisclosure = useCallback(() => {
    savePersonalizationDisclosureAcknowledged(true);
    setDisclosureAcknowledged(true);
    setShowPersonalizationDisclosure(false);
    void (async () => {
      if (!api) {
        return;
      }
      const result = await api.professionalProfile.setPersonalization(true);
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      setProfile(result.profile);
      setPersonalizationEnabled(true);
    })();
  }, [api]);

  const cancelPersonalizationDisclosure = useCallback(() => {
    setShowPersonalizationDisclosure(false);
  }, []);

  const disablePersonalization = useCallback(async () => {
    if (!api) {
      return;
    }
    const result = await api.professionalProfile.setPersonalization(false);
    if (!result.ok) {
      setErrorMessage(result.message);
      return;
    }
    setProfile(result.profile);
    setPersonalizationEnabled(false);
  }, [api]);

  return {
    profile,
    draft,
    dirty,
    loading,
    saveState,
    errorMessage,
    personalizationEnabled,
    showPersonalizationDisclosure,
    disclosureAcknowledged,
    refresh,
    updateDraft,
    discard,
    save,
    remove,
    requestEnablePersonalization,
    acknowledgePersonalizationDisclosure,
    cancelPersonalizationDisclosure,
    disablePersonalization,
  };
}
