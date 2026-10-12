import { useCallback, useEffect, useRef, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type {
  ConversationHistoryRequestKind,
  ConversationHistorySessionDetail,
  ConversationHistorySessionSummary,
} from '../../../../shared/types/conversation-history-types.js';

const DEFAULT_PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

export type ConversationHistoryPhase = 'idle' | 'loading' | 'ready' | 'error';

export interface PersistHistoryTurnInput {
  readonly sessionId: string;
  readonly requestId: string;
  readonly turnId?: string;
  readonly questionText: string;
  readonly answerText: string;
  readonly conversationMode?: string | null;
  readonly requestKind?: ConversationHistoryRequestKind;
  readonly triggerType?: string | null;
  readonly automatic?: boolean;
}

export interface UseDesktopConversationHistoryOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  /**
   * When false, skip eager list fetches (M53). Persistence helpers still work.
   * Defaults to true for backward-compatible callers/tests.
   */
  readonly listEnabled?: boolean;
}

/**
 * Read-only conversation history browser + fire-and-forget persistence helpers (M31).
 * Does not mutate the active M30 conversation session.
 */
export function useDesktopConversationHistory({
  api,
  authenticated,
  listEnabled = true,
}: UseDesktopConversationHistoryOptions) {
  const [phase, setPhase] = useState<ConversationHistoryPhase>('idle');
  const [sessions, setSessions] = useState<readonly ConversationHistorySessionSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(DEFAULT_PAGE_SIZE);
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ConversationHistorySessionDetail | null>(null);
  const [detailPhase, setDetailPhase] = useState<ConversationHistoryPhase>('idle');
  const [detailError, setDetailError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const requestSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadList = useCallback(
    async (options?: { readonly page?: number; readonly q?: string }) => {
      if (!api || !authenticated) {
        setSessions([]);
        setTotal(0);
        setPhase('idle');
        return;
      }
      const seq = ++requestSeqRef.current;
      const nextPage = options?.page ?? page;
      const nextQuery = options?.q ?? activeQuery;
      setPhase('loading');
      setErrorMessage(null);
      const result = await api.conversationHistory.list({
        page: nextPage,
        pageSize,
        q: nextQuery || undefined,
      });
      if (seq !== requestSeqRef.current) {
        return;
      }
      if (!result.ok || !result.sessions) {
        setPhase('error');
        setErrorMessage(result.message ?? 'Unable to load conversation history.');
        return;
      }
      setSessions(result.sessions);
      setTotal(result.total ?? result.sessions.length);
      setPage(result.page ?? nextPage);
      setPhase('ready');
    },
    [api, authenticated, page, pageSize, activeQuery],
  );

  useEffect(() => {
    if (!authenticated) {
      setSessions([]);
      setTotal(0);
      setDetail(null);
      setSelectedSessionId(null);
      setPhase('idle');
      setDetailPhase('idle');
      return;
    }
    if (!listEnabled) {
      setPhase('idle');
      return;
    }
    void loadList({ page: 1, q: activeQuery });
  }, [authenticated, activeQuery, listEnabled]); // eslint-disable-line react-hooks/exhaustive-deps -- intentional refresh on auth/query/visibility

  useEffect(() => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    searchTimerRef.current = setTimeout(() => {
      setPage(1);
      setActiveQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, [searchInput]);

  const openSession = useCallback(
    async (sessionId: string) => {
      if (!api || !authenticated) {
        return;
      }
      const seq = ++detailSeqRef.current;
      setSelectedSessionId(sessionId);
      setDetailPhase('loading');
      setDetailError(null);
      const result = await api.conversationHistory.get(sessionId);
      if (seq !== detailSeqRef.current) {
        return;
      }
      if (!result.ok || !result.session) {
        setDetail(null);
        setDetailPhase('error');
        setDetailError(result.message ?? 'Unable to load conversation.');
        return;
      }
      setDetail(result.session);
      setDetailPhase('ready');
    },
    [api, authenticated],
  );

  const clearSelection = useCallback(() => {
    detailSeqRef.current += 1;
    setSelectedSessionId(null);
    setDetail(null);
    setDetailPhase('idle');
    setDetailError(null);
  }, []);

  const deleteSession = useCallback(
    async (sessionId: string) => {
      if (!api || !authenticated) {
        return { ok: false as const, message: 'Not signed in.' };
      }
      setDeleting(true);
      try {
        const result = await api.conversationHistory.delete(sessionId);
        if (!result.ok) {
          return { ok: false as const, message: result.message ?? 'Unable to delete conversation.' };
        }
        if (selectedSessionId === sessionId) {
          clearSelection();
        }
        await loadList({ page, q: activeQuery });
        return { ok: true as const };
      } finally {
        setDeleting(false);
      }
    },
    [api, authenticated, selectedSessionId, clearSelection, loadList, page, activeQuery],
  );

  const persistTurn = useCallback(
    (input: PersistHistoryTurnInput) => {
      if (!api || !authenticated) {
        return;
      }
      const questionText = input.questionText.trim();
      const answerText = input.answerText.trim();
      if (!questionText || !answerText) {
        return;
      }
      void api.conversationHistory.recordTurn({
        sessionId: input.sessionId,
        requestId: input.requestId,
        turnId: input.turnId,
        questionText,
        answerText,
        conversationMode: input.conversationMode,
        requestKind: input.requestKind ?? 'assistance',
        triggerType: input.triggerType,
        automatic: input.automatic,
        completedAt: new Date().toISOString(),
      });
    },
    [api, authenticated],
  );

  const ensureSession = useCallback(
    (sessionId: string, conversationMode?: string | null, startedAt?: string) => {
      if (!api || !authenticated || !sessionId) {
        return;
      }
      void api.conversationHistory.ensureSession({
        sessionId,
        conversationMode,
        startedAt,
      });
    },
    [api, authenticated],
  );

  const endHistorySession = useCallback(
    (sessionId: string) => {
      if (!api || !authenticated || !sessionId) {
        return;
      }
      void api.conversationHistory.endSession({
        sessionId,
        endedAt: new Date().toISOString(),
      });
    },
    [api, authenticated],
  );

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const goToPage = useCallback(
    (nextPage: number) => {
      const bounded = Math.min(Math.max(1, nextPage), totalPages);
      setPage(bounded);
      void loadList({ page: bounded, q: activeQuery });
    },
    [loadList, activeQuery, totalPages],
  );

  return {
    phase,
    sessions,
    total,
    page,
    pageSize,
    totalPages,
    searchInput,
    setSearchInput,
    activeQuery,
    errorMessage,
    selectedSessionId,
    detail,
    detailPhase,
    detailError,
    deleting,
    loadList,
    openSession,
    clearSelection,
    deleteSession,
    persistTurn,
    ensureSession,
    endHistorySession,
    goToPage,
    refresh: () => loadList({ page, q: activeQuery }),
  };
}

export type DesktopConversationHistoryApi = ReturnType<typeof useDesktopConversationHistory>;
