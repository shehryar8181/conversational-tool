'use client';

import { Briefcase } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';

import { Button, Card, CardContent, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { FormField } from '../../../components/forms/form-field';
import { PageHeader } from '../../../components/layout/page-header';
import { StatusLabel } from '../../../components/layout/status-label';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { professionalProfileService } from '../services/professional-profile-service';

export function ProfessionalProfilePanel() {
  const [summary, setSummary] = useState('');
  const [currentRole, setCurrentRole] = useState('');
  const [industry, setIndustry] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [education, setEducation] = useState('');
  const [goals, setGoals] = useState('');
  const [personalizationEnabled, setPersonalizationEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const result = await professionalProfileService.get(signal);
      const profile = result.profile;
      setPersonalizationEnabled(result.personalizationEnabled);
      setSummary(profile?.professionalSummary ?? '');
      setCurrentRole(profile?.currentRole ?? '');
      setIndustry(profile?.industry ?? '');
      setSkillsText(profile?.skills.join(', ') ?? '');
      setEducation(profile?.education ?? '');
      setGoals(profile?.goals ?? '');
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(toUserFacingApiMessage(err));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const skills = skillsText
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      const profile = await professionalProfileService.upsert({
        professionalSummary: summary.trim() || null,
        currentRole: currentRole.trim() || null,
        industry: industry.trim() || null,
        skills,
        education: education.trim() || null,
        goals: goals.trim() || null,
      });
      setPersonalizationEnabled(profile.personalizationEnabled);
      setSummary(profile.professionalSummary ?? '');
      setCurrentRole(profile.currentRole ?? '');
      setIndustry(profile.industry ?? '');
      setSkillsText(profile.skills.join(', '));
      setEducation(profile.education ?? '');
      setGoals(profile.goals ?? '');
      setSuccess(
        'Professional profile saved. Personalization remains separate — enable it under Preferences if desired.',
      );
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading professional profile…" />;
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={Briefcase}
        eyebrow="Your account"
        title="Professional profile"
        subtitle="Career context for optional AI personalization. Saving does not enable personalization."
      />
      <p className="text-sm">
        <Link href={routes.account} className="underline">
          Back to account
        </Link>
        {' · '}
        <Link href={routes.accountPreferences} className="underline">
          Preferences
        </Link>
      </p>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {success ? <Banner tone="success">{success}</Banner> : null}

      <div className="flex items-center gap-2 text-sm">
        <span>Personalization:</span>
        <StatusLabel tone={personalizationEnabled ? 'ok' : 'warn'}>
          {personalizationEnabled ? 'On' : 'Off (default)'}
        </StatusLabel>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={onSubmit} noValidate>
            <Stack gap="md">
              <FormField
                label="Professional summary"
                name="professionalSummary"
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
              />
              <FormField
                label="Current role"
                name="currentRole"
                value={currentRole}
                onChange={(event) => setCurrentRole(event.target.value)}
              />
              <FormField
                label="Industry"
                name="industry"
                value={industry}
                onChange={(event) => setIndustry(event.target.value)}
              />
              <FormField
                label="Skills"
                name="skills"
                value={skillsText}
                onChange={(event) => setSkillsText(event.target.value)}
                hint="Comma-separated list."
              />
              <FormField
                label="Education"
                name="education"
                value={education}
                onChange={(event) => setEducation(event.target.value)}
              />
              <FormField
                label="Goals"
                name="goals"
                value={goals}
                onChange={(event) => setGoals(event.target.value)}
              />
              <Button type="submit" disabled={pending}>
                {pending ? 'Saving…' : 'Save profile'}
              </Button>
            </Stack>
          </form>
        </CardContent>
      </Card>
    </Stack>
  );
}
