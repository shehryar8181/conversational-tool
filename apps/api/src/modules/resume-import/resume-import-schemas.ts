import { z } from 'zod';

import { PROFESSIONAL_PROFILE_BOUNDS } from '../professional-profile/professional-profile-schemas.js';

function sanitizeProfileText(value: string): string {
  return [...value]
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      if (code === 0x09 || code === 0x0a || code === 0x0d) {
        return true;
      }
      return code >= 0x20 && code !== 0x7f;
    })
    .join('');
}

const profileText = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) => sanitizeProfileText(value));

const optionalNullableText = (max: number) => z.union([profileText(max), z.null()]).optional();

const experienceSchema = z
  .object({
    title: profileText(PROFESSIONAL_PROFILE_BOUNDS.roleMax)
      .transform((value) => value.trim())
      .refine((value) => value.length > 0, 'Experience title is required.'),
    employer: profileText(PROFESSIONAL_PROFILE_BOUNDS.roleMax)
      .transform((value) => value.trim())
      .refine((value) => value.length > 0, 'Employer is required.'),
    startDate: optionalNullableText(40),
    endDate: optionalNullableText(40),
    summary: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.projectDescriptionMax),
  })
  .strict();

const languageSchema = z
  .object({
    name: profileText(80)
      .transform((value) => value.trim())
      .refine((value) => value.length > 0, 'Language name is required.'),
    proficiency: optionalNullableText(80),
  })
  .strict();

const linkSchema = z
  .object({
    label: profileText(80)
      .transform((value) => value.trim())
      .refine((value) => value.length > 0, 'Link label is required.'),
    url: profileText(300)
      .transform((value) => value.trim())
      .refine((value) => value.length > 0, 'Link URL is required.'),
  })
  .strict();

const projectSchema = z
  .object({
    title: profileText(PROFESSIONAL_PROFILE_BOUNDS.projectTitleMax)
      .transform((value) => value.trim())
      .refine((value) => value.length > 0, 'Project title is required.'),
    description: profileText(PROFESSIONAL_PROFILE_BOUNDS.projectDescriptionMax)
      .transform((value) => value.trim())
      .refine((value) => value.length > 0, 'Project description is required.'),
  })
  .strict();

export const resumeStructuredDraftSchema = z
  .object({
    professionalSummary: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.summaryMax),
    currentRole: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.roleMax),
    industry: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.industryMax),
    skills: z
      .array(
        profileText(PROFESSIONAL_PROFILE_BOUNDS.skillMax)
          .transform((value) => value.trim())
          .refine((value) => value.length > 0),
      )
      .max(PROFESSIONAL_PROFILE_BOUNDS.skillsMax)
      .optional(),
    experiences: z.array(experienceSchema).max(12).optional(),
    projects: z.array(projectSchema).max(PROFESSIONAL_PROFILE_BOUNDS.projectsMax).optional(),
    achievements: z
      .array(
        profileText(PROFESSIONAL_PROFILE_BOUNDS.achievementMax)
          .transform((value) => value.trim())
          .refine((value) => value.length > 0),
      )
      .max(PROFESSIONAL_PROFILE_BOUNDS.achievementsMax)
      .optional(),
    education: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.educationMax),
    certifications: z
      .array(profileText(200).transform((value) => value.trim()).refine((value) => value.length > 0))
      .max(12)
      .optional(),
    languages: z.array(languageSchema).max(12).optional(),
    links: z.array(linkSchema).max(10).optional(),
    goals: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.goalsMax),
    sourceNotes: z.array(profileText(240).transform((value) => value.trim())).max(20).optional(),
  })
  .strict();

export type ResumeStructuredDraftBody = z.infer<typeof resumeStructuredDraftSchema>;

export const createResumeImportSchema = z
  .object({
    filename: z
      .string()
      .min(1)
      .max(255)
      .transform((value) => value.trim()),
    contentBase64: z.string().min(1).max(12 * 1024 * 1024),
    declaredMimeType: z.string().max(120).optional(),
  })
  .strict();

export type CreateResumeImportBody = z.infer<typeof createResumeImportSchema>;

export const analyzeResumeImportSchema = z
  .object({
    /** Explicit informed consent to send extracted text to the configured AI provider. */
    authorizeProviderAnalysis: z.literal(true),
  })
  .strict();

export type AnalyzeResumeImportBody = z.infer<typeof analyzeResumeImportSchema>;

export const updateResumeImportDraftSchema = z
  .object({
    draft: resumeStructuredDraftSchema,
  })
  .strict();

export type UpdateResumeImportDraftBody = z.infer<typeof updateResumeImportDraftSchema>;

export const confirmResumeImportSchema = z
  .object({
    draft: resumeStructuredDraftSchema,
    /**
     * Field keys the user explicitly accepts overwriting when they differ from the
     * existing saved profile. Required for non-empty conflicting fields.
     */
    acceptedOverwriteFields: z.array(z.string().max(64)).max(32).optional(),
  })
  .strict();

export type ConfirmResumeImportBody = z.infer<typeof confirmResumeImportSchema>;

export const resumeImportResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['extracted', 'analyzed', 'failed', 'discarded', 'saved']),
  originalFilename: z.string(),
  contentType: z.string(),
  byteSize: z.number().int().nonnegative(),
  extractedTextLength: z.number().int().nonnegative(),
  hasExtractedText: z.boolean(),
  structuredDraft: resumeStructuredDraftSchema.nullable(),
  failureCode: z.string().nullable(),
  failureMessage: z.string().nullable(),
  aiConsentAt: z.string().datetime().nullable(),
  analyzedAt: z.string().datetime().nullable(),
  savedAt: z.string().datetime().nullable(),
  discardedAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  providerLabel: z.string().nullable().optional(),
});

export type ResumeImportResponse = z.infer<typeof resumeImportResponseSchema>;

export type ProfileConflictField =
  | 'professionalSummary'
  | 'currentRole'
  | 'industry'
  | 'skills'
  | 'experiences'
  | 'projects'
  | 'achievements'
  | 'education'
  | 'certifications'
  | 'languages'
  | 'links'
  | 'goals';

export interface ProfileConflict {
  readonly field: ProfileConflictField;
  readonly existingPreview: string;
  readonly incomingPreview: string;
}
