import { useCallback, useEffect, useRef, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type {
  ProfileConflict,
  ResumeImportRecord,
  ResumeStructuredDraft,
} from '../../../../shared/types/resume-import-types.js';
import type { ProfessionalProfileDraft } from '../../../../shared/types/professional-profile-types.js';
import {
  draftToResumeStructuredDraft,
  resumeDraftToProfileDraft,
} from '../lib/profile-draft.js';

export type ResumeImportUiState =
  | 'idle'
  | 'uploading'
  | 'extracted'
  | 'analyzing'
  | 'review'
  | 'confirming'
  | 'error';

export interface UseDesktopResumeImportOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  readonly onAppliedToDraft: (draft: ProfessionalProfileDraft) => void;
  readonly onSaved: () => void;
}

export function useDesktopResumeImport(options: UseDesktopResumeImportOptions) {
  const { api, authenticated, onAppliedToDraft, onSaved } = options;
  const [uiState, setUiState] = useState<ResumeImportUiState>('idle');
  const [current, setCurrent] = useState<ResumeImportRecord | null>(null);
  const [conflicts, setConflicts] = useState<ProfileConflict[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const generationRef = useRef(0);

  const refreshPending = useCallback(async () => {
    if (!api || !authenticated) {
      setCurrent(null);
      setUiState('idle');
      return;
    }
    const result = await api.resumeImport.getPending();
    if (!result.ok) {
      setErrorMessage(result.message);
      setUiState('error');
      return;
    }
    setCurrent(result.import);
    if (!result.import) {
      setUiState('idle');
      return;
    }
    if (result.import.status === 'analyzed' && result.import.structuredDraft) {
      onAppliedToDraft(resumeDraftToProfileDraft(result.import.structuredDraft));
      setUiState('review');
      return;
    }
    if (result.import.status === 'extracted' || result.import.status === 'failed') {
      setUiState('extracted');
    }
  }, [api, authenticated, onAppliedToDraft]);

  useEffect(() => {
    void refreshPending();
  }, [refreshPending]);

  const uploadFile = useCallback(
    async (file: File) => {
      if (!api || !authenticated) {
        return;
      }
      const gen = ++generationRef.current;
      setErrorMessage(null);
      setConsentChecked(false);
      setConflicts([]);
      setUiState('uploading');
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i]!);
      }
      const contentBase64 = btoa(binary);
      const result = await api.resumeImport.upload({
        filename: file.name,
        contentBase64,
        declaredMimeType: file.type || undefined,
      });
      if (gen !== generationRef.current) {
        return;
      }
      if (!result.ok) {
        setErrorMessage(result.message);
        setUiState('error');
        return;
      }
      setCurrent(result.import);
      setUiState('extracted');
    },
    [api, authenticated],
  );

  const analyze = useCallback(async () => {
    if (!api || !current || !consentChecked) {
      return;
    }
    const gen = ++generationRef.current;
    setErrorMessage(null);
    setUiState('analyzing');
    const result = await api.resumeImport.analyze(current.id);
    if (gen !== generationRef.current) {
      return;
    }
    if (!result.ok) {
      setErrorMessage(result.message);
      setUiState('error');
      return;
    }
    setCurrent(result.import);
    setConflicts(result.conflicts ?? []);
    if (result.import.structuredDraft) {
      onAppliedToDraft(resumeDraftToProfileDraft(result.import.structuredDraft));
    }
    setUiState('review');
  }, [api, consentChecked, current, onAppliedToDraft]);

  const confirm = useCallback(
    async (draft: ProfessionalProfileDraft, acceptAllConflicts: boolean) => {
      if (!api || !current) {
        return;
      }
      const gen = ++generationRef.current;
      setErrorMessage(null);
      setUiState('confirming');
      const structured: ResumeStructuredDraft = draftToResumeStructuredDraft(draft);
      const acceptedOverwriteFields = acceptAllConflicts
        ? conflicts.map((conflict) => conflict.field)
        : [];
      const result = await api.resumeImport.confirm(
        current.id,
        structured,
        acceptedOverwriteFields,
      );
      if (gen !== generationRef.current) {
        return;
      }
      if (!result.ok) {
        setErrorMessage(result.message);
        setUiState('error');
        return;
      }
      setCurrent(result.import);
      if (!result.profileSaved && result.conflicts?.length) {
        setConflicts(result.conflicts);
        setUiState('review');
        setErrorMessage(
          'Some fields conflict with your saved profile. Review them and confirm overwrites.',
        );
        return;
      }
      setConflicts([]);
      setConsentChecked(false);
      setUiState('idle');
      setCurrent(null);
      onSaved();
    },
    [api, conflicts, current, onSaved],
  );

  const discard = useCallback(async () => {
    if (!api || !current) {
      setCurrent(null);
      setUiState('idle');
      return;
    }
    const gen = ++generationRef.current;
    const result = await api.resumeImport.discard(current.id);
    if (gen !== generationRef.current) {
      return;
    }
    if (!result.ok) {
      setErrorMessage(result.message);
      setUiState('error');
      return;
    }
    setCurrent(null);
    setConflicts([]);
    setConsentChecked(false);
    setErrorMessage(null);
    setUiState('idle');
  }, [api, current]);

  return {
    uiState,
    current,
    conflicts,
    errorMessage,
    consentChecked,
    setConsentChecked,
    uploadFile,
    analyze,
    confirm,
    discard,
    refreshPending,
  };
}
