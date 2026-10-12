import { z } from 'zod';

const text = (max: number) => z.string().max(max);

const experienceSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    employer: z.string().trim().min(1).max(120),
    startDate: z.union([text(40), z.null()]).optional(),
    endDate: z.union([text(40), z.null()]).optional(),
    summary: z.union([text(500), z.null()]).optional(),
  })
  .strict();

const languageSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    proficiency: z.union([text(80), z.null()]).optional(),
  })
  .strict();

const linkSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    url: z.string().trim().min(1).max(300),
  })
  .strict();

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
    experiences: z.array(experienceSchema).max(12).optional(),
    certifications: z.array(z.string().trim().min(1).max(200)).max(12).optional(),
    languages: z.array(languageSchema).max(12).optional(),
    links: z.array(linkSchema).max(10).optional(),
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
  experiences: z.array(experienceSchema).default([]),
  certifications: z.array(z.string()).default([]),
  languages: z.array(languageSchema).default([]),
  links: z.array(linkSchema).default([]),
  personalizationEnabled: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const desktopPersonalizationPreferenceSchema = z
  .object({
    personalizationEnabled: z.boolean(),
  })
  .strict();
