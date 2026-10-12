import { useRef } from 'react';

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
  Label,
  Stack,
} from '@project/ui';

import type { ProfessionalProfileDraft } from '../../../../shared/types/professional-profile-types.js';
import type { useDesktopResumeImport } from '../state/use-desktop-resume-import.js';

type ResumeImportApi = ReturnType<typeof useDesktopResumeImport>;

export interface ResumeImportSectionProps {
  readonly resumeImport: ResumeImportApi;
  readonly draft: ProfessionalProfileDraft;
  readonly disabled?: boolean;
}

export function ResumeImportSection({
  resumeImport,
  draft,
  disabled = false,
}: ResumeImportSectionProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const busy =
    disabled ||
    resumeImport.uiState === 'uploading' ||
    resumeImport.uiState === 'analyzing' ||
    resumeImport.uiState === 'confirming';

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Import resume / CV</CardTitle>
        <CardDescription>
          PDF, DOCX, or TXT up to 5 MB. Upload extracts text on the server only. AI analysis requires
          a separate confirmation and never runs automatically.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Stack gap="sm">
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            aria-label="Choose resume file"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) {
                void resumeImport.uploadFile(file);
              }
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {resumeImport.uiState === 'uploading' ? 'Uploading…' : 'Choose file'}
            </Button>
            {resumeImport.current ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void resumeImport.discard()}
              >
                Discard import
              </Button>
            ) : null}
          </div>

          {resumeImport.current ? (
            <p className="text-xs text-muted-foreground" role="status">
              {resumeImport.current.originalFilename} · {resumeImport.current.status} ·{' '}
              {resumeImport.current.extractedTextLength} characters extracted
              {resumeImport.current.providerLabel
                ? ` · provider ${resumeImport.current.providerLabel}`
                : ''}
            </p>
          ) : null}

          {resumeImport.uiState === 'extracted' || resumeImport.current?.status === 'failed' ? (
            <Alert>
              <AlertTitle>Authorize AI analysis</AlertTitle>
              <AlertDescription>
                <Stack gap="sm">
                  <p>
                    Extracted resume text will be sent to the configured AI provider
                    {resumeImport.current?.providerLabel
                      ? ` (${resumeImport.current.providerLabel})`
                      : ''}{' '}
                    to propose structured professional facts for your review. Uploading alone does
                    not send anything to the provider.
                  </p>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={resumeImport.consentChecked}
                      disabled={busy}
                      onChange={(event) => resumeImport.setConsentChecked(event.target.checked)}
                    />
                    <span>
                      I authorize sending the extracted resume text to the AI provider for analysis.
                    </span>
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || !resumeImport.consentChecked}
                    onClick={() => void resumeImport.analyze()}
                  >
                    {resumeImport.uiState === 'analyzing' ? 'Analyzing…' : 'Analyze with AI'}
                  </Button>
                </Stack>
              </AlertDescription>
            </Alert>
          ) : null}

          {resumeImport.uiState === 'review' ? (
            <Alert>
              <AlertTitle>Review extracted facts</AlertTitle>
              <AlertDescription>
                <Stack gap="sm">
                  <p>
                    Edit the profile fields below, then confirm to save. This does not enable answer
                    personalization — that remains a separate Settings control (off by default).
                  </p>
                  {resumeImport.conflicts.length > 0 ? (
                    <div className="space-y-1 text-xs">
                      <Label>Conflicts with saved profile</Label>
                      <ul className="list-disc pl-4">
                        {resumeImport.conflicts.map((conflict) => (
                          <li key={conflict.field}>
                            <strong>{conflict.field}</strong>: existing “
                            {conflict.existingPreview}” vs incoming “{conflict.incomingPreview}”
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void resumeImport.confirm(draft, resumeImport.conflicts.length > 0)
                      }
                    >
                      {busy
                        ? 'Saving…'
                        : resumeImport.conflicts.length > 0
                          ? 'Confirm and overwrite conflicts'
                          : 'Confirm and save to profile'}
                    </Button>
                  </div>
                </Stack>
              </AlertDescription>
            </Alert>
          ) : null}

          {resumeImport.errorMessage ? (
            <p className="text-sm text-destructive" role="alert">
              {resumeImport.errorMessage}
            </p>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
