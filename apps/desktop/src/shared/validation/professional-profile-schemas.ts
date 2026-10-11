import { z } from 'zod';

const text = (max: number) => z.string().max(max);

export const desktopUpsertProfessionalProfileSchema = z
  .object({
    professionalSummary: z.union([text(1_200), z.null()]).optional(),
    currentRole: z.union([text(120), z.null()]).optional(),
    industry: z.union([text(120), z.null()]).optional(),
    skills: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    projects: z
      .array(
        z
          .object({
            title: z.string().trim().min(1).max(120),
            description: z.string().trim().min(1).max(500),
          })
          .strict(),
      )
      .max(10)
      .optional(),
    achievements: z.array(z.string().trim().min(1).max(400)).max(10).optional(),
    education: z.union([text(600), z.null()]).optional(),
    goals: z.union([text(600), z.null()]).optional(),
    personalizationEnabled: z.boolean().optional(),
  })
  .strict();

export const desktopProfessionalProfileSchema = z.object({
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
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const desktopPersonalizationPreferenceSchema = z
  .object({
    personalizationEnabled: z.boolean(),
  })
  .strict();
