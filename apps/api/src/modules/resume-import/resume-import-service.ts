import { randomUUID } from 'node:crypto';

import {
  createTextModelProvider,
  extractResumeFactsWithProvider,
  isAiProviderError,
  runWithAiUsageAttributionAsync,
  type ExtractedResumeDraft,
} from '@project/ai';
import type { AssistanceConfig, ResumeImportConfig } from '@project/config';
import {
  ProfessionalProfileRepository,
  ResumeImportRepository,
  type AppDatabase,
  type ResumeImportRow,
  type ResumeStructuredDraft,
  type UserProfessionalProfileRow,
} from '@project/db';
import type { ModelRouter } from '@project/models';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import type { QuotaAdmissionService } from '../entitlements/quota-admission-service.js';
import { createRoutedEntitledTextProvider } from '../model-routing/create-routed-entitled-provider.js';
import type { FeatureFlagService } from '../feature-flags/feature-flag-service.js';
import type { UsageMeteringService } from '../usage/usage-metering-service.js';
import { DocumentExtractError, extractResumeDocumentText } from './document-extract.js';
import type {
  ConfirmResumeImportBody,
  CreateResumeImportBody,
  ProfileConflict,
  ProfileConflictField,
  ResumeImportResponse,
  ResumeStructuredDraftBody,
} from './resume-import-schemas.js';

export interface ResumeImportServiceDeps {
  readonly db: AppDatabase;
  readonly resumeConfig: ResumeImportConfig;
  readonly assistance: AssistanceConfig;
  readonly metering?: UsageMeteringService;
  readonly admission?: QuotaAdmissionService;
  readonly featureFlags?: FeatureFlagService;
  readonly modelRouter?: ModelRouter;
}

function previewValue(value: unknown, max = 160): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string') {
    return value.trim().slice(0, max);
  }
  try {
    return JSON.stringify(value).slice(0, max);
  } catch {
    return '';
  }
}

function listsEqual(a: readonly unknown[] | undefined, b: readonly unknown[] | undefined): boolean {
  return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
}

function textEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? '').trim() === (b ?? '').trim();
}

export function detectProfileConflicts(
  existing: UserProfessionalProfileRow | null,
  draft: ResumeStructuredDraftBody,
): ProfileConflict[] {
  if (!existing) {
    return [];
  }
  const conflicts: ProfileConflict[] = [];

  const maybe = (
    field: ProfileConflictField,
    hasIncoming: boolean,
    equal: boolean,
    existingPreview: string,
    incomingPreview: string,
  ) => {
    if (!hasIncoming || equal) {
      return;
    }
    if (!existingPreview.trim() && !Array.isArray((existing as Record<string, unknown>)[field])) {
      return;
    }
    const existingEmpty =
      !existingPreview.trim() ||
      existingPreview === '[]' ||
      existingPreview === 'null' ||
      existingPreview === '""';
    if (existingEmpty) {
      return;
    }
    conflicts.push({ field, existingPreview, incomingPreview });
  };

  if (draft.professionalSummary !== undefined) {
    maybe(
      'professionalSummary',
      true,
      textEqual(existing.professionalSummary, draft.professionalSummary),
      previewValue(existing.professionalSummary),
      previewValue(draft.professionalSummary),
    );
  }
  if (draft.currentRole !== undefined) {
    maybe(
      'currentRole',
      true,
      textEqual(existing.currentRole, draft.currentRole),
      previewValue(existing.currentRole),
      previewValue(draft.currentRole),
    );
  }
  if (draft.industry !== undefined) {
    maybe(
      'industry',
      true,
      textEqual(existing.industry, draft.industry),
      previewValue(existing.industry),
      previewValue(draft.industry),
    );
  }
  if (draft.education !== undefined) {
    maybe(
      'education',
      true,
      textEqual(existing.education, draft.education),
      previewValue(existing.education),
      previewValue(draft.education),
    );
  }
  if (draft.goals !== undefined) {
    maybe(
      'goals',
      true,
      textEqual(existing.goals, draft.goals),
      previewValue(existing.goals),
      previewValue(draft.goals),
    );
  }
  if (draft.skills !== undefined) {
    maybe(
      'skills',
      draft.skills.length > 0 || (existing.skills?.length ?? 0) > 0,
      listsEqual(existing.skills, draft.skills),
      previewValue(existing.skills),
      previewValue(draft.skills),
    );
  }
  if (draft.projects !== undefined) {
    maybe(
      'projects',
      draft.projects.length > 0 || (existing.projects?.length ?? 0) > 0,
      listsEqual(existing.projects, draft.projects),
      previewValue(existing.projects),
      previewValue(draft.projects),
    );
  }
  if (draft.achievements !== undefined) {
    maybe(
      'achievements',
      draft.achievements.length > 0 || (existing.achievements?.length ?? 0) > 0,
      listsEqual(existing.achievements, draft.achievements),
      previewValue(existing.achievements),
      previewValue(draft.achievements),
    );
  }
  if (draft.experiences !== undefined) {
    maybe(
      'experiences',
      draft.experiences.length > 0 || (existing.experiences?.length ?? 0) > 0,
      listsEqual(existing.experiences, draft.experiences),
      previewValue(existing.experiences),
      previewValue(draft.experiences),
    );
  }
  if (draft.certifications !== undefined) {
    maybe(
      'certifications',
      draft.certifications.length > 0 || (existing.certifications?.length ?? 0) > 0,
      listsEqual(existing.certifications, draft.certifications),
      previewValue(existing.certifications),
      previewValue(draft.certifications),
    );
  }
  if (draft.languages !== undefined) {
    maybe(
      'languages',
      draft.languages.length > 0 || (existing.languages?.length ?? 0) > 0,
      listsEqual(existing.languages, draft.languages),
      previewValue(existing.languages),
      previewValue(draft.languages),
    );
  }
  if (draft.links !== undefined) {
    maybe(
      'links',
      draft.links.length > 0 || (existing.links?.length ?? 0) > 0,
      listsEqual(existing.links, draft.links),
      previewValue(existing.links),
      previewValue(draft.links),
    );
  }

  return conflicts;
}

function toImportResponse(
  row: ResumeImportRow,
  options?: { readonly providerLabel?: string | null },
): ResumeImportResponse {
  return {
    id: row.id,
    status: row.status,
    originalFilename: row.originalFilename,
    contentType: row.contentType,
    byteSize: row.byteSize,
    extractedTextLength: row.extractedTextLength,
    hasExtractedText: Boolean(row.extractedText && row.extractedText.length > 0),
    structuredDraft: (row.structuredDraft as ResumeStructuredDraftBody | null) ?? null,
    failureCode: row.failureCode,
    failureMessage: row.failureMessage,
    aiConsentAt: row.aiConsentAt?.toISOString() ?? null,
    analyzedAt: row.analyzedAt?.toISOString() ?? null,
    savedAt: row.savedAt?.toISOString() ?? null,
    discardedAt: row.discardedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    providerLabel: options?.providerLabel ?? null,
  };
}

function draftFromExtraction(draft: ExtractedResumeDraft): ResumeStructuredDraft {
  return {
    professionalSummary: draft.professionalSummary,
    currentRole: draft.currentRole,
    industry: draft.industry,
    skills: [...draft.skills],
    experiences: draft.experiences.map((experience) => ({ ...experience })),
    projects: draft.projects.map((project) => ({ ...project })),
    achievements: [...draft.achievements],
    education: draft.education,
    certifications: [...draft.certifications],
    languages: draft.languages.map((language) => ({ ...language })),
    links: draft.links.map((link) => ({ ...link })),
    goals: draft.goals,
    sourceNotes: [...draft.sourceNotes],
  };
}

function mapExtractError(error: DocumentExtractError): ApiError {
  switch (error.code) {
    case 'empty':
    case 'unsupported':
    case 'malformed':
    case 'password_protected':
    case 'unreadable':
    case 'too_large_text':
      return new ApiError('BAD_REQUEST', error.message);
    case 'oversized':
      return new ApiError('PAYLOAD_TOO_LARGE', error.message);
    default:
      return new ApiError('BAD_REQUEST', 'Unable to process the uploaded document.');
  }
}

export class ResumeImportService {
  constructor(private readonly deps: ResumeImportServiceDeps) {}

  private providerLabel(): string {
    return `${this.deps.assistance.textProvider}/${this.deps.assistance.model}`;
  }

  async createFromUpload(userId: string, body: CreateResumeImportBody): Promise<ResumeImportResponse> {
    const imports = new ResumeImportRepository(this.deps.db);
    try {
      await imports.expireStaleForOwner(userId);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }

    let bytes: Buffer;
    try {
      bytes = Buffer.from(body.contentBase64, 'base64');
    } catch {
      throw new ApiError('BAD_REQUEST', 'The uploaded file encoding is invalid.');
    }
    if (!bytes.length) {
      throw new ApiError('BAD_REQUEST', 'The uploaded file is empty.');
    }
    if (bytes.byteLength > this.deps.resumeConfig.maxUploadBytes) {
      throw new ApiError(
        'PAYLOAD_TOO_LARGE',
        `Resume uploads are limited to ${Math.floor(this.deps.resumeConfig.maxUploadBytes / (1024 * 1024))} MB.`,
      );
    }

    let extracted;
    try {
      extracted = await extractResumeDocumentText({
        filename: body.filename,
        declaredMimeType: body.declaredMimeType,
        bytes,
        maxBytes: this.deps.resumeConfig.maxUploadBytes,
        maxExtractedTextChars: this.deps.resumeConfig.maxExtractedTextChars,
        maxDocxExpandedBytes: this.deps.resumeConfig.maxDocxExpandedBytes,
      });
    } catch (error) {
      if (error instanceof DocumentExtractError) {
        throw mapExtractError(error);
      }
      throw new ApiError('BAD_REQUEST', 'Unable to process the uploaded document.');
    }

    const expiresAt = new Date(
      Date.now() + this.deps.resumeConfig.importTtlHours * 60 * 60 * 1000,
    );

    try {
      const row = await imports.createExtracted({
        userId,
        originalFilename: body.filename.slice(0, 255),
        contentType: extracted.contentType,
        byteSize: bytes.byteLength,
        extractedText: extracted.text,
        expiresAt,
      });
      return toImportResponse(row, { providerLabel: this.providerLabel() });
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async getForUser(userId: string, importId: string): Promise<ResumeImportResponse> {
    const imports = new ResumeImportRepository(this.deps.db);
    try {
      await imports.expireStaleForOwner(userId);
      const row = await imports.findByOwnerAndId(userId, importId);
      if (!row) {
        throw new ApiError('NOT_FOUND', 'Resume import not found.');
      }
      return toImportResponse(row, { providerLabel: this.providerLabel() });
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async getPendingForUser(userId: string): Promise<ResumeImportResponse | null> {
    const imports = new ResumeImportRepository(this.deps.db);
    try {
      await imports.expireStaleForOwner(userId);
      const row = await imports.findLatestActiveForOwner(userId);
      if (!row) {
        return null;
      }
      return toImportResponse(row, { providerLabel: this.providerLabel() });
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async analyze(
    userId: string,
    importId: string,
  ): Promise<{ import: ResumeImportResponse; conflicts: ProfileConflict[] }> {
    if (!this.deps.assistance.enabled || !this.deps.assistance.openaiApiKey) {
      throw new ApiError(
        'DEPENDENCY_UNAVAILABLE',
        'AI resume analysis is not configured on the server.',
      );
    }

    const imports = new ResumeImportRepository(this.deps.db);
    const profiles = new ProfessionalProfileRepository(this.deps.db);

    let row: ResumeImportRow | null;
    try {
      await imports.expireStaleForOwner(userId);
      row = await imports.findByOwnerAndId(userId, importId);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }

    if (!row) {
      throw new ApiError('NOT_FOUND', 'Resume import not found.');
    }
    if (row.status === 'discarded' || row.status === 'saved') {
      throw new ApiError('CONFLICT', 'This resume import is no longer active.');
    }
    // M54: already-analyzed imports must not trigger another paid extraction.
    if (row.status === 'analyzed' && row.structuredDraft) {
      try {
        const existing = await profiles.findByOwner(userId);
        const conflicts = detectProfileConflicts(
          existing,
          row.structuredDraft as ResumeStructuredDraftBody,
        );
        return {
          import: toImportResponse(row, { providerLabel: this.providerLabel() }),
          conflicts,
        };
      } catch (error) {
        throw mapDatabaseErrorToApi(error);
      }
    }
    if (!row.extractedText) {
      throw new ApiError('CONFLICT', 'Extracted resume text is no longer available for analysis.');
    }

    const consentAt = new Date();
    const operationId = randomUUID();

    try {
      const requestTimeoutMs = Math.max(this.deps.assistance.requestTimeoutMs, 45_000);
      const provider =
        this.deps.metering && this.deps.admission && this.deps.modelRouter
          ? createRoutedEntitledTextProvider({
              router: this.deps.modelRouter,
              routingOperation: 'resume_extraction',
              provider: this.deps.assistance.textProvider,
              apiKey: this.deps.assistance.openaiApiKey!,
              fallbackModel: this.deps.assistance.model,
              requestTimeoutMs,
              metering: this.deps.metering,
              admission: this.deps.admission,
              defaultFeature: 'resume_extraction',
              defaultOperation: 'structured_extraction',
              featureFlags: this.deps.featureFlags,
              featureFlagKey: 'resume_ai_analysis',
            })
          : createTextModelProvider({
              provider: this.deps.assistance.textProvider,
              apiKey: this.deps.assistance.openaiApiKey!,
              model: this.deps.assistance.model,
              requestTimeoutMs,
            });
      const extracted = await runWithAiUsageAttributionAsync(
        {
          userId,
          feature: 'resume_extraction',
          operation: 'structured_extraction',
          correlationId: operationId,
        },
        () =>
          extractResumeFactsWithProvider(provider, {
            resumeText: row.extractedText!,
            maxOutputTokens: Math.min(this.deps.assistance.maxOutputTokens, 2_500),
            timeoutMs: Math.max(this.deps.assistance.requestTimeoutMs, 45_000),
            operationId: `${operationId}:resume`,
          }),
      );
      const draft = draftFromExtraction(extracted);
      const updated = await imports.markAnalyzed(userId, importId, draft, consentAt);
      if (!updated) {
        throw new ApiError('CONFLICT', 'Unable to store the analyzed resume draft.');
      }
      const existing = await profiles.findByOwner(userId);
      const conflicts = detectProfileConflicts(
        existing,
        draft as ResumeStructuredDraftBody,
      );
      return {
        import: toImportResponse(updated, { providerLabel: this.providerLabel() }),
        conflicts,
      };
    } catch (error) {
      if (error instanceof ApiError) {
        // Preserve M38 entitlement/quota denials (and other ApiErrors) as-is.
        throw error;
      }
      const message = isAiProviderError(error)
        ? error.category === 'rate_limited' || error.category === 'quota_exceeded'
          ? 'AI provider rate limit or quota reached. Try again later.'
          : error.category === 'timeout'
            ? 'Resume analysis timed out. Try again.'
            : error.category === 'cancelled'
              ? 'Resume analysis was canceled.'
              : 'Unable to analyze the resume with the AI provider.'
        : 'Unable to analyze the resume with the AI provider.';
      try {
        await imports.markFailed(
          userId,
          importId,
          isAiProviderError(error) ? error.category : 'analysis_failed',
          message,
        );
      } catch {
        // Prefer the original analysis error.
      }
      if (
        isAiProviderError(error) &&
        (error.category === 'rate_limited' || error.category === 'quota_exceeded')
      ) {
        throw new ApiError('RATE_LIMITED', message);
      }
      throw new ApiError('DEPENDENCY_UNAVAILABLE', message);
    }
  }

  async updateDraft(
    userId: string,
    importId: string,
    draft: ResumeStructuredDraftBody,
  ): Promise<{ import: ResumeImportResponse; conflicts: ProfileConflict[] }> {
    const imports = new ResumeImportRepository(this.deps.db);
    const profiles = new ProfessionalProfileRepository(this.deps.db);
    try {
      const updated = await imports.updateDraft(userId, importId, draft);
      if (!updated) {
        throw new ApiError('NOT_FOUND', 'Analyzed resume import not found.');
      }
      const existing = await profiles.findByOwner(userId);
      return {
        import: toImportResponse(updated, { providerLabel: this.providerLabel() }),
        conflicts: detectProfileConflicts(existing, draft),
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async confirm(
    userId: string,
    importId: string,
    body: ConfirmResumeImportBody,
  ): Promise<{
    import: ResumeImportResponse;
    profileSaved: boolean;
    conflicts?: ProfileConflict[];
  }> {
    const imports = new ResumeImportRepository(this.deps.db);
    const profiles = new ProfessionalProfileRepository(this.deps.db);

    let row: ResumeImportRow | null;
    try {
      row = await imports.findByOwnerAndId(userId, importId);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
    if (!row || row.status !== 'analyzed') {
      throw new ApiError('CONFLICT', 'Confirm is only available for analyzed resume imports.');
    }

    let existing: UserProfessionalProfileRow | null;
    try {
      existing = await profiles.findByOwner(userId);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }

    const conflicts = detectProfileConflicts(existing, body.draft);
    const accepted = new Set(body.acceptedOverwriteFields ?? []);
    const unresolved = conflicts.filter((conflict) => !accepted.has(conflict.field));
    if (unresolved.length > 0) {
      return {
        import: toImportResponse(row, { providerLabel: this.providerLabel() }),
        profileSaved: false,
        conflicts: unresolved,
      };
    }

    try {
      await profiles.upsertForOwner(userId, {
        professionalSummary: body.draft.professionalSummary,
        currentRole: body.draft.currentRole,
        industry: body.draft.industry,
        skills: body.draft.skills,
        projects: body.draft.projects,
        achievements: body.draft.achievements,
        education: body.draft.education,
        goals: body.draft.goals,
        experiences: body.draft.experiences,
        certifications: body.draft.certifications,
        languages: body.draft.languages,
        links: body.draft.links,
        // Never flip personalization as a side effect of resume save.
      });
      const saved = await imports.markSaved(userId, importId);
      if (!saved) {
        throw new ApiError('CONFLICT', 'Unable to finalize the resume import.');
      }
      return {
        import: toImportResponse(saved, { providerLabel: this.providerLabel() }),
        profileSaved: true,
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async discard(userId: string, importId: string): Promise<{ discarded: boolean }> {
    const imports = new ResumeImportRepository(this.deps.db);
    try {
      const row = await imports.discard(userId, importId);
      if (!row) {
        // Match GET-by-id semantics: do not confirm existence of another account's import.
        throw new ApiError('NOT_FOUND', 'Resume import not found.');
      }
      return { discarded: true };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }
}
