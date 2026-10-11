export interface ProfessionalProfileProject {
  readonly title: string;
  readonly description: string;
}

export interface ProfessionalProfile {
  readonly id: string;
  readonly userId: string;
  readonly professionalSummary: string | null;
  readonly currentRole: string | null;
  readonly industry: string | null;
  readonly skills: readonly string[];
  readonly projects: readonly ProfessionalProfileProject[];
  readonly achievements: readonly string[];
  readonly education: string | null;
  readonly goals: string | null;
  readonly personalizationEnabled: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ProfessionalProfileDraft {
  readonly professionalSummary: string;
  readonly currentRole: string;
  readonly industry: string;
  readonly skillsText: string;
  readonly projectsText: string;
  readonly achievementsText: string;
  readonly education: string;
  readonly goals: string;
}

export interface UpsertProfessionalProfileInput {
  readonly professionalSummary?: string | null;
  readonly currentRole?: string | null;
  readonly industry?: string | null;
  readonly skills?: readonly string[];
  readonly projects?: readonly ProfessionalProfileProject[];
  readonly achievements?: readonly string[];
  readonly education?: string | null;
  readonly goals?: string | null;
  readonly personalizationEnabled?: boolean;
}

export type ProfessionalProfileGetResult =
  | { ok: true; profile: ProfessionalProfile | null; personalizationEnabled: boolean }
  | { ok: false; message: string };

export type ProfessionalProfileMutationResult =
  | { ok: true; profile: ProfessionalProfile }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

export type ProfessionalProfileDeleteResult =
  { ok: true; deleted: boolean } | { ok: false; message: string };
