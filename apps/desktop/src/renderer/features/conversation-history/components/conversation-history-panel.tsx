import { useState } from 'react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  EmptyState,
  Input,
  Separator,
  Stack,
} from '@project/ui';

import type { ConversationHistorySessionDetail } from '../../../../shared/types/conversation-history-types.js';
import type { DesktopConversationHistoryApi } from '../state/use-desktop-conversation-history.js';

export interface ConversationHistoryPanelProps {
  readonly history: DesktopConversationHistoryApi;
  readonly onBack: () => void;
}

function formatTimestamp(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleString();
}

function modeLabel(mode: string | null | undefined): string {
  if (!mode) {
    return 'General';
  }
  return mode.replace(/_/g, ' ');
}

function HistoryDetail({
  session,
  onBackToList,
  onDelete,
  deleting,
}: {
  readonly session: ConversationHistorySessionDetail;
  readonly onBackToList: () => void;
  readonly onDelete: () => void;
  readonly deleting: boolean;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <Stack gap="md" className="min-h-0 flex-1">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Button type="button" variant="ghost" size="sm" onClick={onBackToList}>
            Back to list
          </Button>
          <h2 className="mt-1 truncate text-base font-semibold text-foreground">{session.title}</h2>
          <p className="text-xs text-muted-foreground">
            {formatTimestamp(session.lastActivityAt)} · {modeLabel(session.conversationMode)} ·{' '}
            {session.turnCount} turn{session.turnCount === 1 ? '' : 's'}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            <Badge variant="outline">Read-only history</Badge>
            <Badge variant="secondary">{session.status}</Badge>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {confirmDelete ? (
            <>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={deleting}
                data-testid="conversation-history-confirm-delete"
                onClick={onDelete}
              >
                {deleting ? 'Deleting…' : 'Confirm delete'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="conversation-history-delete"
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
          )}
        </div>
      </div>

      <Alert>
        <AlertTitle>Historical record</AlertTitle>
        <AlertDescription>
          This view does not resume the conversation or send content to AI providers. Screenshots
          and audio from the original session are not stored in history.
        </AlertDescription>
      </Alert>

      <div className="cue-surface min-h-0 flex-1 overflow-auto">
        <div className="space-y-3 p-3" data-testid="conversation-history-detail">
          {session.turns.length === 0 ? (
            <EmptyState
              title="No saved turns"
              description="This conversation has no finalized question and answer pairs."
            />
          ) : (
            session.turns.map((turn) => (
              <article
                key={turn.id}
                className="space-y-2 rounded-xl border border-border bg-foreground/[0.03] p-3"
                data-testid="conversation-history-turn"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>Turn {turn.turnIndex + 1}</span>
                  <span>·</span>
                  <span>{modeLabel(turn.conversationMode)}</span>
                  <span>·</span>
                  <span>{formatTimestamp(turn.completedAt)}</span>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    You
                  </p>
                  <p dir="auto" className="whitespace-pre-wrap text-sm text-foreground">
                    {turn.questionText}
                  </p>
                </div>
                <Separator />
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Assistant
                  </p>
                  {turn.answerText ? (
                    <p dir="auto" className="whitespace-pre-wrap text-sm text-foreground">
                      {turn.answerText}
                    </p>
                  ) : (
                    <p className="text-sm italic text-muted-foreground">No saved answer.</p>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </Stack>
  );
}

export function ConversationHistoryPanel({ history, onBack }: ConversationHistoryPanelProps) {
  const showDetail = Boolean(history.selectedSessionId);

  return (
    <section
      className="cue-rise flex h-full min-h-0 flex-col gap-3"
      aria-label="Conversation history"
      data-testid="conversation-history-panel"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold tracking-[-0.02em] text-foreground">
            Conversation history
          </h1>
          <p className="text-xs text-muted-foreground">
            Browse finalized past conversations without changing your active session.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onBack}>
          Back to assistant
        </Button>
      </div>

      {showDetail && history.detail ? (
        <HistoryDetail
          session={history.detail}
          deleting={history.deleting}
          onBackToList={history.clearSelection}
          onDelete={() => {
            if (history.selectedSessionId) {
              void history.deleteSession(history.selectedSessionId);
            }
          }}
        />
      ) : (
        <Stack gap="md" className="min-h-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={history.searchInput}
              onChange={(event) => history.setSearchInput(event.target.value)}
              placeholder="Search titles and questions…"
              aria-label="Search conversation history"
              data-testid="conversation-history-search"
              className="max-w-sm"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void history.refresh()}
              disabled={history.phase === 'loading'}
            >
              Refresh
            </Button>
          </div>

          {history.phase === 'error' ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to load history</AlertTitle>
              <AlertDescription>
                {history.errorMessage ?? 'Something went wrong.'}
                <div className="mt-2">
                  <Button type="button" size="sm" onClick={() => void history.refresh()}>
                    Retry
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          ) : null}

          {history.detailPhase === 'error' ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to open conversation</AlertTitle>
              <AlertDescription>{history.detailError}</AlertDescription>
            </Alert>
          ) : null}

          {history.phase === 'loading' && history.sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Loading conversations…</p>
          ) : null}

          {history.phase === 'ready' && history.sessions.length === 0 ? (
            <EmptyState
              title={history.activeQuery ? 'No matching conversations' : 'No conversations yet'}
              description={
                history.activeQuery
                  ? 'Try a different search term.'
                  : 'Completed answers from your sessions will appear here.'
              }
            />
          ) : (
            <div className="cue-surface min-h-0 flex-1 overflow-auto p-1">
              <ul className="flex flex-col gap-0.5" data-testid="conversation-history-list">
                {history.sessions.map((session) => (
                  <li key={session.id}>
                    <button
                      type="button"
                      className="flex w-full flex-col items-start gap-1 rounded-[0.875rem] px-3 py-2.5 text-left transition-colors hover:bg-primary/10"
                      data-testid="conversation-history-item"
                      onClick={() => void history.openSession(session.id)}
                    >
                      <span className="line-clamp-2 text-sm font-medium text-foreground">
                        {session.title}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatTimestamp(session.lastActivityAt)} ·{' '}
                        {modeLabel(session.conversationMode)} · {session.turnCount} turn
                        {session.turnCount === 1 ? '' : 's'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {history.totalPages > 1 ? (
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={history.page <= 1 || history.phase === 'loading'}
                onClick={() => history.goToPage(history.page - 1)}
              >
                Previous
              </Button>
              <p className="text-xs text-muted-foreground">
                Page {history.page} of {history.totalPages}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={history.page >= history.totalPages || history.phase === 'loading'}
                onClick={() => history.goToPage(history.page + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </Stack>
      )}
    </section>
  );
}
