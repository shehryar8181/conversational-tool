import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Stack,
  Textarea,
} from '@project/ui';

import type { DesktopAuthUser } from '../../../../shared/types/auth-types.js';
import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type { ProfessionalProfileDraft } from '../../../../shared/types/professional-profile-types.js';
import type { ProfileSaveState } from '../state/use-desktop-professional-profile.js';
import { useDesktopResumeImport } from '../state/use-desktop-resume-import.js';
import { ResumeImportSection } from './resume-import-section.js';

export interface ProfessionalProfilePanelProps {
  readonly user: DesktopAuthUser | null;
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  readonly draft: ProfessionalProfileDraft;
  readonly dirty: boolean;
  readonly loading: boolean;
  readonly saveState: ProfileSaveState;
  readonly errorMessage: string | null;
  readonly hasSavedProfile: boolean;
  readonly onChange: (patch: Partial<ProfessionalProfileDraft>) => void;
  readonly onSave: () => void;
  readonly onDiscard: () => void;
  readonly onDelete: () => void;
  readonly onReloadProfile: () => void;
  readonly onBack: () => void;
}

export function ProfessionalProfilePanel({
  user,
  api,
  authenticated,
  draft,
  dirty,
  loading,
  saveState,
  errorMessage,
  hasSavedProfile,
  onChange,
  onSave,
  onDiscard,
  onDelete,
  onReloadProfile,
  onBack,
}: ProfessionalProfilePanelProps) {
  const resumeImport = useDesktopResumeImport({
    api,
    authenticated,
    onAppliedToDraft: (next) => onChange(next),
    onSaved: onReloadProfile,
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <Stack gap="md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Professional profile</h2>
            <p className="text-xs text-muted-foreground">
              Optional context for more relevant AI answers when personalization is enabled in
              Settings.
            </p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={onBack}>
            Back
          </Button>
        </div>

        <ResumeImportSection
          resumeImport={resumeImport}
          draft={draft}
          disabled={loading || saveState === 'saving'}
        />

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Account</CardTitle>
            <CardDescription>
              Identity from your signed-in account (not editable here).
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm">
            <p className="font-medium">{user?.displayName?.trim() || 'Account'}</p>
            <p className="truncate text-muted-foreground">{user?.email}</p>
          </CardContent>
        </Card>

        {!hasSavedProfile && !dirty ? (
          <Alert role="status">
            <AlertTitle>No professional profile yet</AlertTitle>
            <AlertDescription>
              You can use the assistant without a profile. Add facts below only if you want answers
              grounded in your background when personalization is on.
            </AlertDescription>
          </Alert>
        ) : null}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Background</CardTitle>
            <CardDescription>All fields are optional. Do not invent details.</CardDescription>
          </CardHeader>
          <CardContent>
            <Stack gap="sm">
              <div className="grid gap-1">
                <Label htmlFor="profile-summary">Professional summary (optional)</Label>
                <Textarea
                  id="profile-summary"
                  value={draft.professionalSummary}
                  onChange={(event) => onChange({ professionalSummary: event.target.value })}
                  rows={3}
                  maxLength={1200}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
              <div className="grid gap-1 sm:grid-cols-2 sm:gap-3">
                <div className="grid gap-1">
                  <Label htmlFor="profile-role">Current role (optional)</Label>
                  <Input
                    id="profile-role"
                    value={draft.currentRole}
                    onChange={(event) => onChange({ currentRole: event.target.value })}
                    maxLength={120}
                    disabled={loading || saveState === 'saving'}
                  />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="profile-industry">Industry / domain (optional)</Label>
                  <Input
                    id="profile-industry"
                    value={draft.industry}
                    onChange={(event) => onChange({ industry: event.target.value })}
                    maxLength={120}
                    disabled={loading || saveState === 'saving'}
                  />
                </div>
              </div>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Skills, projects, and achievements</CardTitle>
            <CardDescription>
              One skill or achievement per line. Projects use <code>Title | Description</code> per
              line.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Stack gap="sm">
              <div className="grid gap-1">
                <Label htmlFor="profile-skills">Skills (optional, max 20)</Label>
                <Textarea
                  id="profile-skills"
                  value={draft.skillsText}
                  onChange={(event) => onChange({ skillsText: event.target.value })}
                  rows={3}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="profile-projects">Projects / experience (optional, max 10)</Label>
                <Textarea
                  id="profile-projects"
                  value={draft.projectsText}
                  onChange={(event) => onChange({ projectsText: event.target.value })}
                  rows={4}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="profile-achievements">
                  Achievements / responsibilities (optional, max 10)
                </Label>
                <Textarea
                  id="profile-achievements"
                  value={draft.achievementsText}
                  onChange={(event) => onChange({ achievementsText: event.target.value })}
                  rows={3}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Employment, certifications, languages, links</CardTitle>
            <CardDescription>
              Experiences use <code>Employer | Title | start-end | summary</code>. Languages use{' '}
              <code>Name | proficiency</code>. Links use <code>Label | URL</code>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Stack gap="sm">
              <div className="grid gap-1">
                <Label htmlFor="profile-experiences">Employment history (optional)</Label>
                <Textarea
                  id="profile-experiences"
                  value={draft.experiencesText}
                  onChange={(event) => onChange({ experiencesText: event.target.value })}
                  rows={4}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="profile-certifications">Certifications (optional)</Label>
                <Textarea
                  id="profile-certifications"
                  value={draft.certificationsText}
                  onChange={(event) => onChange({ certificationsText: event.target.value })}
                  rows={2}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="profile-languages">Languages (optional)</Label>
                <Textarea
                  id="profile-languages"
                  value={draft.languagesText}
                  onChange={(event) => onChange({ languagesText: event.target.value })}
                  rows={2}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="profile-links">Portfolio / profile links (optional)</Label>
                <Textarea
                  id="profile-links"
                  value={draft.linksText}
                  onChange={(event) => onChange({ linksText: event.target.value })}
                  rows={2}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Education and goals</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="sm">
              <div className="grid gap-1">
                <Label htmlFor="profile-education">Education (optional)</Label>
                <Textarea
                  id="profile-education"
                  value={draft.education}
                  onChange={(event) => onChange({ education: event.target.value })}
                  rows={2}
                  maxLength={600}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="profile-goals">Professional goals (optional)</Label>
                <Textarea
                  id="profile-goals"
                  value={draft.goals}
                  onChange={(event) => onChange({ goals: event.target.value })}
                  rows={2}
                  maxLength={600}
                  disabled={loading || saveState === 'saving'}
                />
              </div>
            </Stack>
          </CardContent>
        </Card>

        {errorMessage ? (
          <p className="text-sm text-destructive" role="alert">
            {errorMessage}
          </p>
        ) : null}
        {saveState === 'saved' && !dirty ? (
          <p className="text-sm text-muted-foreground" role="status">
            Saved.
          </p>
        ) : null}
        {loading ? (
          <p className="text-sm text-muted-foreground" role="status">
            Loading profile…
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2 pb-2">
          <Button
            type="button"
            size="sm"
            onClick={onSave}
            disabled={!dirty || saveState === 'saving' || loading}
          >
            {saveState === 'saving' ? 'Saving…' : 'Save profile'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onDiscard}
            disabled={!dirty || saveState === 'saving'}
          >
            Discard
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => {
              if (
                window.confirm(
                  'Delete your professional profile permanently? This cannot be undone.',
                )
              ) {
                onDelete();
              }
            }}
            disabled={!hasSavedProfile || saveState === 'saving'}
          >
            Delete profile
          </Button>
        </div>
      </Stack>
    </div>
  );
}
