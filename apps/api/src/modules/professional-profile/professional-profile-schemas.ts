import { z } from 'zod';

/** Preserve meaningful Unicode/whitespace; reject control characters other than tab/newline. */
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

export const PROFESSIONAL_PROFILE_BOUNDS = {
  summaryMax: 1_200,
  roleMax: 120,
  industryMax: 120,
  skillMax: 80,
  skillsMax: 20,
  projectTitleMax: 120,
  projectDescriptionMax: 500,
  projectsMax: 10,
  achievementMax: 400,
  achievementsMax: 10,
  educationMax: 600,
  goalsMax: 600,
} as const;

const skillSchema = profileText(PROFESSIONAL_PROFILE_BOUNDS.skillMax)
  .transform((value) => value.trim())
  .refine((value) => value.length > 0, 'Skill entries cannot be empty.');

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

const achievementSchema = profileText(PROFESSIONAL_PROFILE_BOUNDS.achievementMax)
  .transform((value) => value.trim())
  .refine((value) => value.length > 0, 'Achievement entries cannot be empty.');

export const upsertProfessionalProfileSchema = z
  .object({
    professionalSummary: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.summaryMax),
    currentRole: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.roleMax),
    industry: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.industryMax),
    skills: z.array(skillSchema).max(PROFESSIONAL_PROFILE_BOUNDS.skillsMax).optional(),
    projects: z.array(projectSchema).max(PROFESSIONAL_PROFILE_BOUNDS.projectsMax).optional(),
    achievements: z
      .array(achievementSchema)
      .max(PROFESSIONAL_PROFILE_BOUNDS.achievementsMax)
      .optional(),
    education: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.educationMax),
    goals: optionalNullableText(PROFESSIONAL_PROFILE_BOUNDS.goalsMax),
    personalizationEnabled: z.boolean().optional(),
  })
  .strict();

export type UpsertProfessionalProfileBody = z.infer<typeof upsertProfessionalProfileSchema>;

export const personalizationPreferenceSchema = z
  .object({
    personalizationEnabled: z.boolean(),
  })
  .strict();

export type PersonalizationPreferenceBody = z.infer<typeof personalizationPreferenceSchema>;

export const professionalProfileResponseSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  professionalSummary: z.string().nullable(),
  currentRole: z.string().nullable(),
  industry: z.string().nullable(),
  skills: z.array(z.string()),
  projects: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
    }),
  ),
  achievements: z.array(z.string()),
  education: z.string().nullable(),
  goals: z.string().nullable(),
  personalizationEnabled: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type ProfessionalProfileResponse = z.infer<typeof professionalProfileResponseSchema>;

export const professionalProfileAbsenceSchema = z.object({
  profile: z.null(),
  personalizationEnabled: z.literal(false),
});

export type ProfessionalProfileGetResponse =
  { profile: ProfessionalProfileResponse } | z.infer<typeof professionalProfileAbsenceSchema>;
