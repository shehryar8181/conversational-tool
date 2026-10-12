export interface ResumeStructuredDraft {
  readonly professionalSummary?: string | null;
  readonly currentRole?: string | null;
  readonly industry?: string | null;
  readonly skills?: readonly string[];
  readonly experiences?: readonly {
    readonly title: string;
    readonly employer: string;
    readonly startDate?: string | null;
    readonly endDate?: string | null;
    readonly summary?: string | null;
  }[];
  readonly projects?: readonly { readonly title: string; readonly description: string }[];
  readonly achievements?: readonly string[];
  readonly education?: string | null;
  readonly certifications?: readonly string[];
  readonly languages?: readonly { readonly name: string; readonly proficiency?: string | null }[];
  readonly links?: readonly { readonly label: string; readonly url: string }[];
  readonly goals?: string | null;
  readonly sourceNotes?: readonly string[];
}

export interface ResumeImportRecord {
  readonly id: string;
  readonly status: 'extracted' | 'analyzed' | 'failed' | 'discarded' | 'saved';
  readonly originalFilename: string;
  readonly contentType: string;
  readonly byteSize: number;
  readonly extractedTextLength: number;
  readonly hasExtractedText: boolean;
  readonly structuredDraft: ResumeStructuredDraft | null;
  readonly failureCode: string | null;
  readonly failureMessage: string | null;
  readonly aiConsentAt: string | null;
  readonly analyzedAt: string | null;
  readonly savedAt: string | null;
  readonly discardedAt: string | null;
  readonly expiresAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly providerLabel?: string | null;
}

export interface ProfileConflict {
  readonly field: string;
  readonly existingPreview: string;
  readonly incomingPreview: string;
}

export type ResumeImportMutationResult =
  | { ok: true; import: ResumeImportRecord; conflicts?: ProfileConflict[] }
  | { ok: false; message: string };

export type ResumeImportPendingResult =
  | { ok: true; import: ResumeImportRecord | null }
  | { ok: false; message: string };

export type ResumeImportConfirmResult =
  | {
      ok: true;
      import: ResumeImportRecord;
      profileSaved: boolean;
      conflicts?: ProfileConflict[];
    }
  | { ok: false; message: string };

export type ResumeImportDiscardResult =
  { ok: true; discarded: boolean } | { ok: false; message: string };

export interface UploadResumeImportInput {
  readonly filename: string;
  readonly contentBase64: string;
  readonly declaredMimeType?: string;
}
