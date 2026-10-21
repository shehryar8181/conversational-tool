import { useState } from 'react';

import {
  ASSISTANCE_INPUT_LANGUAGE_PRESETS,
  ASSISTANCE_LANGUAGE_PRESETS,
} from '@project/realtime/browser';
import { Badge, Button, Card, CardContent } from '@project/ui';

import type { DesktopLanguageBarrierSnapshot } from '../../../../shared/types/language-barrier-types.js';

const LANGUAGE_LABELS: Record<string, string> = {
  auto: 'Automatic',
  en: 'English',
  ur: 'Urdu',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  ar: 'Arabic',
  hi: 'Hindi',
  zh: 'Chinese',
};

const COMPREHENSION_OPTIONS = ASSISTANCE_LANGUAGE_PRESETS.filter((value) => value !== 'same');
const REPLY_OPTIONS = COMPREHENSION_OPTIONS;

function labelFor(code: string): string {
  return LANGUAGE_LABELS[code] ?? code;
}

export interface LanguageBarrierPanelProps {
  readonly snapshot: DesktopLanguageBarrierSnapshot;
  readonly busy: boolean;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onStop: () => void;
  readonly onSourceLanguageChange: (language: string) => void;
  readonly onComprehensionLanguageChange: (language: string) => void;
  readonly onReplyLanguageChange: (language: string) => void;
  readonly onTranslateLatest: () => void;
  readonly onRetry: (segmentId: string) => void;
  readonly onSuggestReply: (instruction: string, segmentId?: string | null) => void;
  readonly onClearSuggestedReply: () => void;
  readonly onCopyText: (text: string) => void;
}

/**
 * Compact bilingual strip for Language Barrier Assistance (M33).
 * Keeps original speech, translation, and suggested replies clearly labeled.
 */
export function LanguageBarrierPanel({
  snapshot,
  busy,
  onPause,
  onResume,
  onStop,
  onSourceLanguageChange,
  onComprehensionLanguageChange,
  onReplyLanguageChange,
  onTranslateLatest,
  onRetry,
  onSuggestReply,
  onClearSuggestedReply,
  onCopyText,
}: LanguageBarrierPanelProps) {
  const [instruction, setInstruction] = useState('Suggest a polite reply.');
  const latest = snapshot.translations[0] ?? null;
  const translating = snapshot.phase === 'translating' || snapshot.phase === 'suggesting';

  if (!snapshot.enabled) {
    return null;
  }

  return (
    <Card className="cue-rise shrink-0" data-testid="language-barrier-panel">
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="status" aria-live="polite">
          <Badge variant={snapshot.paused ? 'outline' : 'default'}>
            {snapshot.paused ? 'Translation paused' : 'Language barrier'}
          </Badge>
          <Badge variant="secondary">
            {labelFor(snapshot.sourceLanguage)} → {labelFor(snapshot.comprehensionLanguage)}
          </Badge>
          {snapshot.phase === 'translating' ? <Badge variant="outline">Translating…</Badge> : null}
          {snapshot.phase === 'suggesting' ? (
            <Badge variant="outline">Suggesting reply…</Badge>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-foreground">Expect to hear</span>
            <select
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={snapshot.sourceLanguage}
              onChange={(event) => onSourceLanguageChange(event.target.value)}
              aria-label="Expected speaker language"
            >
              {ASSISTANCE_INPUT_LANGUAGE_PRESETS.map((language) => (
                <option key={language} value={language}>
                  {labelFor(language)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-foreground">Understand in</span>
            <select
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={snapshot.comprehensionLanguage}
              onChange={(event) => onComprehensionLanguageChange(event.target.value)}
              aria-label="Comprehension language"
            >
              {COMPREHENSION_OPTIONS.map((language) => (
                <option key={language} value={language}>
                  {labelFor(language)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-foreground">Reply in</span>
            <select
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={snapshot.replyLanguage}
              onChange={(event) => onReplyLanguageChange(event.target.value)}
              aria-label="Suggested reply language"
            >
              {REPLY_OPTIONS.map((language) => (
                <option key={language} value={language}>
                  {labelFor(language)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {snapshot.paused ? (
            <Button type="button" size="sm" variant="secondary" onClick={onResume} disabled={busy}>
              Resume translation
            </Button>
          ) : (
            <Button type="button" size="sm" variant="secondary" onClick={onPause} disabled={busy}>
              Pause translation
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onTranslateLatest}
            disabled={busy || translating}
          >
            Translate latest
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onStop}>
            Stop assistance
          </Button>
        </div>

        {snapshot.errorMessage ? (
          <p className="text-xs text-destructive" role="alert">
            {snapshot.errorMessage}
          </p>
        ) : null}

        {latest ? (
          <div className="flex flex-col gap-2 rounded-md border bg-muted/20 px-3 py-2">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Original (recognized speech)
              </p>
              <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-foreground">
                {latest.originalText}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Translation ({labelFor(latest.targetLanguage)})
                {latest.status === 'pending' ? ' — pending' : null}
                {latest.status === 'failed' ? ' — failed' : null}
              </p>
              {latest.translatedText ? (
                <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-foreground">
                  {latest.translatedText}
                </p>
              ) : latest.status === 'pending' ? (
                <p className="text-sm italic text-muted-foreground">Translating…</p>
              ) : (
                <p className="text-sm text-muted-foreground">No translation yet.</p>
              )}
              {latest.ambiguityNote ? (
                <p className="mt-1 text-xs text-muted-foreground" dir="auto">
                  Note: {latest.ambiguityNote}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {latest.translatedText ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onCopyText(latest.translatedText!)}
                >
                  Copy translation
                </Button>
              ) : null}
              {latest.status === 'failed' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onRetry(latest.segmentId)}
                >
                  Retry
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground" role="status">
            Finalized speech will appear here with a separate translation. Partial transcripts are
            not translated automatically.
          </p>
        )}

        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-foreground">Suggested reply instruction</span>
            <input
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              aria-label="Suggested reply instruction"
              maxLength={1_500}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => onSuggestReply(instruction, latest?.segmentId)}
              disabled={busy || translating || !latest?.originalText}
            >
              Suggest reply
            </Button>
            {snapshot.suggestedReply ? (
              <Button type="button" size="sm" variant="ghost" onClick={onClearSuggestedReply}>
                Clear suggestion
              </Button>
            ) : null}
          </div>
        </div>

        {snapshot.suggestedReply ? (
          <div
            className="flex flex-col gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2"
            data-testid="language-barrier-suggested-reply"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Suggested reply (generated — not a translation)
            </p>
            <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-foreground">
              {snapshot.suggestedReply.replyText}
            </p>
            {snapshot.suggestedReply.explanationText ? (
              <p dir="auto" className="text-xs text-muted-foreground">
                {snapshot.suggestedReply.explanationText}
              </p>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onCopyText(snapshot.suggestedReply!.replyText)}
            >
              Copy suggested reply
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
