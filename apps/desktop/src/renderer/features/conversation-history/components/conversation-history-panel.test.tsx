import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DesktopConversationHistoryApi } from '../state/use-desktop-conversation-history.js';
import { ConversationHistoryPanel } from './conversation-history-panel.js';

function createHistoryMock(
  overrides: Partial<DesktopConversationHistoryApi> = {},
): DesktopConversationHistoryApi {
  return {
    phase: 'ready',
    sessions: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'How would you design a rate limiter?',
        status: 'ended',
        conversationMode: 'system_design',
        turnCount: 1,
        startedAt: '2026-01-01T00:00:00.000Z',
        endedAt: '2026-01-01T01:00:00.000Z',
        lastActivityAt: '2026-01-01T01:00:00.000Z',
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
    totalPages: 1,
    searchInput: '',
    setSearchInput: vi.fn(),
    activeQuery: '',
    errorMessage: null,
    selectedSessionId: null,
    detail: null,
    detailPhase: 'idle',
    detailError: null,
    deleting: false,
    loadList: vi.fn(),
    openSession: vi.fn(),
    clearSelection: vi.fn(),
    deleteSession: vi.fn(async () => ({ ok: true as const })),
    persistTurn: vi.fn(),
    ensureSession: vi.fn(),
    endHistorySession: vi.fn(),
    goToPage: vi.fn(),
    refresh: vi.fn(),
    ...overrides,
  };
}

describe('ConversationHistoryPanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders the history list without implying the active session ended', () => {
    render(
      <ConversationHistoryPanel history={createHistoryMock()} onBack={vi.fn()} />,
    );

    expect(screen.getByTestId('conversation-history-panel')).toBeInTheDocument();
    expect(screen.getByTestId('conversation-history-list')).toBeInTheDocument();
    expect(screen.getByText(/rate limiter/i)).toBeInTheDocument();
    expect(screen.getByText(/without changing your active session/i)).toBeInTheDocument();
  });

  it('opens a session from the list', () => {
    const openSession = vi.fn();
    render(
      <ConversationHistoryPanel
        history={createHistoryMock({ openSession })}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('conversation-history-item'));
    expect(openSession).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111');
  });

  it('shows read-only detail and requires delete confirmation', () => {
    const deleteSession = vi.fn(async () => ({ ok: true as const }));
    render(
      <ConversationHistoryPanel
        history={createHistoryMock({
          selectedSessionId: '11111111-1111-4111-8111-111111111111',
          detailPhase: 'ready',
          detail: {
            id: '11111111-1111-4111-8111-111111111111',
            title: 'How would you design a rate limiter?',
            status: 'ended',
            conversationMode: 'system_design',
            turnCount: 1,
            startedAt: '2026-01-01T00:00:00.000Z',
            endedAt: '2026-01-01T01:00:00.000Z',
            lastActivityAt: '2026-01-01T01:00:00.000Z',
            turns: [
              {
                id: '22222222-2222-4222-8222-222222222222',
                requestId: '33333333-3333-4333-8333-333333333333',
                turnIndex: 0,
                questionText: 'How would you design a rate limiter?',
                answerText: 'Use a token bucket.',
                conversationMode: 'system_design',
                requestKind: 'assistance',
                triggerType: 'question',
                automatic: true,
                completedAt: '2026-01-01T00:30:00.000Z',
              },
            ],
          },
          deleteSession,
        })}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByText(/read-only history/i)).toBeInTheDocument();
    expect(screen.getByTestId('conversation-history-turn')).toHaveTextContent('token bucket');
    fireEvent.click(screen.getByTestId('conversation-history-delete'));
    fireEvent.click(screen.getByTestId('conversation-history-confirm-delete'));
    expect(deleteSession).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111');
  });
});
