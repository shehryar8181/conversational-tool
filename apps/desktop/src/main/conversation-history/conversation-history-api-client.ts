import type { DesktopConfig } from '../config/desktop-config.js';
import { getDesktopAuthSession } from '../auth/auth-session.js';
import { mainLogger } from '../lib/logger.js';
import type {
  ConversationHistoryDeleteResult,
  ConversationHistoryDetailResult,
  ConversationHistoryListRequest,
  ConversationHistoryListResult,
  ConversationHistoryMutationResult,
  ConversationHistorySessionDetail,
  ConversationHistorySessionSummary,
  EndConversationHistorySessionInput,
  EnsureConversationHistorySessionInput,
  RecordConversationHistoryTurnInput,
  RecordConversationHistoryTurnResult,
} from '../../shared/types/conversation-history-types.js';

const REQUEST_TIMEOUT_MS = 20_000;

async function apiFetch(
  config: DesktopConfig,
  options: {
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    path: string;
    body?: Record<string, unknown>;
  },
): Promise<{ ok: boolean; status: number; bodyText: string; networkError?: boolean }> {
  const url = `${config.apiOrigin}${options.path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const authSession = getDesktopAuthSession();

  try {
    const headers: Record<string, string> = {
      accept: 'application/json',
      origin: config.authRequestOrigin,
    };
    if (options.body !== undefined) {
      headers['content-type'] = 'application/json';
    }

    const response = await authSession.fetch(url, {
      method: options.method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      credentials: 'include',
    });

    return {
      ok: response.ok,
      status: response.status,
      bodyText: await response.text(),
    };
  } catch (error) {
    mainLogger.warn('Desktop conversation-history request failed', {
      path: options.path,
      reason: error instanceof Error ? error.name : 'unknown',
    });
    return {
      ok: false,
      status: 0,
      bodyText: '',
      networkError: true,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function failureMessage(response: {
  status: number;
  bodyText: string;
  networkError?: boolean;
}): string {
  if (response.networkError) {
    return 'Unable to reach the API. Check that the server is running.';
  }
  if (response.status === 401) {
    return 'Sign in again to view conversation history.';
  }
  if (response.status === 404) {
    return 'Conversation not found.';
  }
  return 'Conversation history request failed.';
}

function parseJson(bodyText: string): unknown {
  try {
    return JSON.parse(bodyText) as unknown;
  } catch {
    return null;
  }
}

export async function listConversationHistory(
  config: DesktopConfig,
  request: ConversationHistoryListRequest,
): Promise<ConversationHistoryListResult> {
  const params = new URLSearchParams();
  if (request.q) {
    params.set('q', request.q);
  }
  if (request.page) {
    params.set('page', String(request.page));
  }
  if (request.pageSize) {
    params.set('pageSize', String(request.pageSize));
  }
  const query = params.toString();
  const response = await apiFetch(config, {
    method: 'GET',
    path: `${config.apiV1Prefix}/me/conversation-history${query ? `?${query}` : ''}`,
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  const payload = parseJson(response.bodyText) as {
    data?: {
      sessions?: ConversationHistorySessionSummary[];
      page?: number;
      pageSize?: number;
      total?: number;
    };
  } | null;
  if (!payload?.data?.sessions) {
    return { ok: false, message: 'Invalid conversation history response.' };
  }
  return {
    ok: true,
    sessions: payload.data.sessions,
    page: payload.data.page,
    pageSize: payload.data.pageSize,
    total: payload.data.total,
  };
}

export async function getConversationHistoryDetail(
  config: DesktopConfig,
  sessionId: string,
): Promise<ConversationHistoryDetailResult> {
  const response = await apiFetch(config, {
    method: 'GET',
    path: `${config.apiV1Prefix}/me/conversation-history/${sessionId}`,
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  const payload = parseJson(response.bodyText) as {
    data?: { session?: ConversationHistorySessionDetail };
  } | null;
  if (!payload?.data?.session) {
    return { ok: false, message: 'Invalid conversation history detail response.' };
  }
  return { ok: true, session: payload.data.session };
}

export async function ensureConversationHistorySession(
  config: DesktopConfig,
  input: EnsureConversationHistorySessionInput,
): Promise<ConversationHistoryMutationResult> {
  const response = await apiFetch(config, {
    method: 'POST',
    path: `${config.apiV1Prefix}/me/conversation-history/sessions`,
    body: {
      sessionId: input.sessionId,
      conversationMode: input.conversationMode ?? undefined,
      startedAt: input.startedAt,
    },
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  const payload = parseJson(response.bodyText) as {
    data?: { session?: ConversationHistorySessionSummary };
  } | null;
  return { ok: true, session: payload?.data?.session };
}

export async function endConversationHistorySession(
  config: DesktopConfig,
  input: EndConversationHistorySessionInput,
): Promise<ConversationHistoryMutationResult> {
  const response = await apiFetch(config, {
    method: 'PATCH',
    path: `${config.apiV1Prefix}/me/conversation-history/${input.sessionId}`,
    body: {
      endedAt: input.endedAt,
    },
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  const payload = parseJson(response.bodyText) as {
    data?: { session?: ConversationHistorySessionSummary };
  } | null;
  return { ok: true, session: payload?.data?.session };
}

export async function recordConversationHistoryTurn(
  config: DesktopConfig,
  input: RecordConversationHistoryTurnInput,
): Promise<RecordConversationHistoryTurnResult> {
  const response = await apiFetch(config, {
    method: 'POST',
    path: `${config.apiV1Prefix}/me/conversation-history/${input.sessionId}/turns`,
    body: {
      requestId: input.requestId,
      turnId: input.turnId,
      questionText: input.questionText,
      answerText: input.answerText,
      conversationMode: input.conversationMode ?? undefined,
      requestKind: input.requestKind,
      triggerType: input.triggerType ?? undefined,
      automatic: input.automatic,
      completedAt: input.completedAt,
    },
  });
  if (!response.ok) {
    mainLogger.warn('Failed to persist conversation history turn', {
      status: response.status,
    });
    return { ok: false, message: failureMessage(response) };
  }
  const payload = parseJson(response.bodyText) as {
    data?: { created?: boolean };
  } | null;
  return { ok: true, created: payload?.data?.created };
}

export async function deleteConversationHistorySession(
  config: DesktopConfig,
  sessionId: string,
): Promise<ConversationHistoryDeleteResult> {
  const response = await apiFetch(config, {
    method: 'DELETE',
    path: `${config.apiV1Prefix}/me/conversation-history/${sessionId}`,
  });
  if (!response.ok) {
    return { ok: false, message: failureMessage(response) };
  }
  return { ok: true, deleted: true };
}
