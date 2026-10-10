import {
  ASSISTANCE_CONVERSATION_MODES,
  ASSISTANCE_LANGUAGE_PRESETS,
  ASSISTANCE_RESPONSE_STYLES,
} from '@project/realtime/browser';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Label,
  Stack,
  Switch,
} from '@project/ui';

import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';

const MODE_LABELS: Record<(typeof ASSISTANCE_CONVERSATION_MODES)[number], string> = {
  general: 'General',
  interview: 'Interview',
  meeting: 'Meeting',
  client_call: 'Client call',
  language_support: 'Language support',
};

const STYLE_LABELS: Record<(typeof ASSISTANCE_RESPONSE_STYLES)[number], string> = {
  concise: 'Concise',
  balanced: 'Balanced',
  detailed: 'Detailed',
};

const LANGUAGE_LABELS: Record<string, string> = {
  same: 'Same as conversation',
  en: 'English',
  ur: 'Urdu',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  ar: 'Arabic',
  hi: 'Hindi',
  zh: 'Chinese',
};

export interface LiveAssistancePanelProps {
  readonly assistance: DesktopAssistanceSnapshot;
  readonly transcription: DesktopTranscriptionSnapshot;
  readonly statusLabel: string;
  readonly showDisclosure: boolean;
  readonly busy: boolean;
  readonly onToggleAutomatic: (enabled: boolean) => void;
  readonly onAcknowledgeDisclosure: () => void;
  readonly onCancelDisclosure: () => void;
  readonly onModeChange: (mode: DesktopAssistanceSnapshot['conversationMode']) => void;
  readonly onStyleChange: (style: DesktopAssistanceSnapshot['responseStyle']) => void;
  readonly onLanguageChange: (language: string) => void;
  readonly onSuggest: () => void;
  readonly onCopy: () => void;
  readonly onDismiss: () => void;
}

export function LiveAssistancePanel({
  assistance,
  transcription,
  statusLabel,
  showDisclosure,
  busy,
  onToggleAutomatic,
  onAcknowledgeDisclosure,
  onCancelDisclosure,
  onModeChange,
  onStyleChange,
  onLanguageChange,
  onSuggest,
  onCopy,
  onDismiss,
}: LiveAssistancePanelProps) {
  const canSuggest =
    Boolean(transcription.streamId) &&
    transcription.segments.length > 0 &&
    !busy &&
    assistance.phase !== 'generating' &&
    assistance.phase !== 'evaluating';

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">AI answer assistance</CardTitle>
          <Badge variant="outline" aria-live="polite">
            {statusLabel}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <Stack gap="md">
          {showDisclosure ? (
            <Alert role="alertdialog" aria-label="AI processing disclosure">
              <AlertTitle>AI processing disclosure</AlertTitle>
              <AlertDescription>
                Enabling automatic suggestions sends finalized conversation text to the configured
                AI model to generate reply ideas. This is separate from speech transcription. The
                app never speaks, sends, or types a suggestion into another application.
              </AlertDescription>
              <div className="mt-3 flex gap-2">
                <Button type="button" size="sm" onClick={onAcknowledgeDisclosure}>
                  Enable automatic suggestions
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={onCancelDisclosure}>
                  Cancel
                </Button>
              </div>
            </Alert>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="assistance-auto">Automatic suggestions</Label>
              <p className="text-xs text-muted-foreground">
                Off by default. Uses finalized turns only. Start listening so the setting can sync
                to the server.
              </p>
            </div>
            <Switch
              id="assistance-auto"
              checked={assistance.automaticEnabled}
              onCheckedChange={onToggleAutomatic}
              aria-label="Automatic suggestions"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-foreground">Mode</span>
              <select
                className="rounded-md border bg-background px-2 py-1.5 text-sm"
                value={assistance.conversationMode}
                onChange={(event) =>
                  onModeChange(event.target.value as DesktopAssistanceSnapshot['conversationMode'])
                }
                aria-label="Conversation mode"
              >
                {ASSISTANCE_CONVERSATION_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {MODE_LABELS[mode]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-foreground">Style</span>
              <select
                className="rounded-md border bg-background px-2 py-1.5 text-sm"
                value={assistance.responseStyle}
                onChange={(event) =>
                  onStyleChange(event.target.value as DesktopAssistanceSnapshot['responseStyle'])
                }
                aria-label="Response style"
              >
                {ASSISTANCE_RESPONSE_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {STYLE_LABELS[style]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-foreground">Reply language</span>
              <select
                className="rounded-md border bg-background px-2 py-1.5 text-sm"
                value={assistance.outputLanguage}
                onChange={(event) => onLanguageChange(event.target.value)}
                aria-label="Response language"
              >
                {ASSISTANCE_LANGUAGE_PRESETS.map((language) => (
                  <option key={language} value={language}>
                    {LANGUAGE_LABELS[language] ?? language}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={onSuggest} disabled={!canSuggest}>
              Suggest answer
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onCopy}
              disabled={!assistance.suggestion}
            >
              Copy
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onDismiss}
              disabled={!assistance.suggestion && !assistance.errorMessage}
            >
              Clear
            </Button>
          </div>

          {assistance.errorMessage ? (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Assistance issue</AlertTitle>
              <AlertDescription>{assistance.errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          {assistance.phase === 'skipped' && !assistance.suggestion ? (
            <p className="text-sm text-muted-foreground" role="status">
              No suggestion was needed for the latest turn.
            </p>
          ) : null}

          {!assistance.suggestion &&
          !assistance.errorMessage &&
          assistance.phase !== 'skipped' &&
          assistance.phase !== 'generating' &&
          assistance.phase !== 'evaluating' ? (
            <p className="text-sm text-muted-foreground" role="status">
              Capture a finalized transcript, then request a suggestion or enable automatic mode.
            </p>
          ) : null}

          {assistance.suggestion ? (
            <div
              className="rounded-md border bg-muted/30 p-3"
              role="region"
              aria-label="AI-generated answer"
            >
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="secondary">AI answer</Badge>
                <Badge variant="outline">{assistance.suggestion.triggerType}</Badge>
                {assistance.suggestion.automatic ? (
                  <Badge variant="outline">Automatic</Badge>
                ) : null}
                {assistance.suggestion.requiresPersonalization ? (
                  <Badge variant="outline">Needs your details</Badge>
                ) : null}
                {assistance.suggestion.responseLanguage ? (
                  <span>Language: {assistance.suggestion.responseLanguage}</span>
                ) : null}
              </div>
              {assistance.suggestion.sourceQuestionText ? (
                <p className="mb-2 text-xs text-muted-foreground" aria-label="Source question">
                  For: {assistance.suggestion.sourceQuestionText}
                </p>
              ) : null}
              <p className="whitespace-pre-wrap text-sm text-foreground">
                {assistance.suggestion.suggestedReply}
              </p>
            </div>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
