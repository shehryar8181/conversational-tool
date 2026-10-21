import type { AssistanceTranscriptSegment } from '@project/ai';
import type { AssistanceConfig } from '@project/config';
import type {
  AssistanceConfigurePayload,
  AssistanceConversationMode,
  AssistanceResponseStyle,
} from '@project/realtime';

export interface AssistanceStreamSettings {
  automaticEnabled: boolean;
  disclosureAcknowledged: boolean;
  conversationMode: AssistanceConversationMode;
  responseStyle: AssistanceResponseStyle;
  outputLanguage: string;
  /** Concise live-screen summary for answer grounding (no image bytes). */
  screenContextSummary: string | null;
}

export type AssistanceTurnPhase =
  | 'listening'
  | 'evaluating-completeness'
  | 'awaiting-continuation'
  | 'question-ready'
  | 'ignored'
  | 'failed';

export interface AssistancePendingTurn {
  segmentIds: string[];
  startedAtMs: number;
  lastSegmentAtMs: number;
  provisionalQuestionText: string;
  phase: AssistanceTurnPhase;
}

export interface AssistanceStreamContext {
  readonly streamId: string;
  readonly connectionId: string;
  readonly userId: string;
  settings: AssistanceStreamSettings;
  readonly segments: AssistanceTranscriptSegment[];
  evaluatedSegmentIds: Set<string>;
  activeRequestId: string | null;
  activeAbort: AbortController | null;
  lastAutoCompletedAtMs: number;
  generationTimestamps: number[];
  debounceTimer: NodeJS.Timeout | null;
  continuationTimer: NodeJS.Timeout | null;
  pendingAutoSegmentId: string | null;
  pendingTurn: AssistancePendingTurn | null;
  generationSeq: number;
}

const DEFAULT_SETTINGS: AssistanceStreamSettings = {
  automaticEnabled: false,
  disclosureAcknowledged: false,
  conversationMode: 'general',
  responseStyle: 'concise',
  outputLanguage: 'same',
  screenContextSummary: null,
};

function shouldMergeAssistanceSegments(previous: string, next: string): boolean {
  const a = previous.trim().toLowerCase().replace(/\s+/g, ' ');
  const b = next.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!a || !b || a === b) {
    return Boolean(a && b);
  }
  return a.startsWith(b) || b.startsWith(a);
}

export class AssistanceContextRegistry {
  private readonly byStream = new Map<string, AssistanceStreamContext>();
  private globalActive = 0;

  constructor(private readonly config: AssistanceConfig) {}

  ensure(streamId: string, connectionId: string, userId: string): AssistanceStreamContext {
    const existing = this.byStream.get(streamId);
    if (existing) {
      return existing;
    }
    const created: AssistanceStreamContext = {
      streamId,
      connectionId,
      userId,
      settings: { ...DEFAULT_SETTINGS },
      segments: [],
      evaluatedSegmentIds: new Set(),
      activeRequestId: null,
      activeAbort: null,
      lastAutoCompletedAtMs: 0,
      generationTimestamps: [],
      debounceTimer: null,
      continuationTimer: null,
      pendingAutoSegmentId: null,
      pendingTurn: null,
      generationSeq: 0,
    };
    this.byStream.set(streamId, created);
    return created;
  }

  get(streamId: string): AssistanceStreamContext | undefined {
    return this.byStream.get(streamId);
  }

  getByConnection(connectionId: string): AssistanceStreamContext | undefined {
    for (const entry of this.byStream.values()) {
      if (entry.connectionId === connectionId) {
        return entry;
      }
    }
    return undefined;
  }

  applyConfigure(
    streamId: string,
    payload: AssistanceConfigurePayload,
  ): AssistanceStreamContext | null {
    const entry = this.byStream.get(streamId);
    if (!entry) {
      return null;
    }
    if (payload.automaticEnabled && !payload.disclosureAcknowledged) {
      return null;
    }
    entry.settings = {
      automaticEnabled: payload.automaticEnabled,
      disclosureAcknowledged: payload.disclosureAcknowledged,
      conversationMode: payload.conversationMode,
      responseStyle: payload.responseStyle,
      outputLanguage: payload.outputLanguage,
      screenContextSummary:
        payload.screenContextSummary === undefined
          ? entry.settings.screenContextSummary
          : payload.screenContextSummary.trim()
            ? payload.screenContextSummary.trim().slice(0, 2_500)
            : null,
    };
    return entry;
  }

  appendFinalSegment(
    streamId: string,
    segment: AssistanceTranscriptSegment,
  ): AssistanceStreamContext | null {
    const entry = this.byStream.get(streamId);
    if (!entry) {
      return null;
    }
    const text = segment.text.trim().slice(0, this.config.maxSegmentChars);
    if (!text) {
      return entry;
    }
    const existingIndex = entry.segments.findIndex((item) => item.segmentId === segment.segmentId);
    const next: AssistanceTranscriptSegment = {
      segmentId: segment.segmentId,
      text,
      language: segment.language,
      finalizedAtMs: segment.finalizedAtMs,
    };
    if (existingIndex >= 0) {
      entry.segments[existingIndex] = next;
    } else {
      const last = entry.segments[entry.segments.length - 1];
      if (last && shouldMergeAssistanceSegments(last.text, text)) {
        entry.segments[entry.segments.length - 1] = {
          ...next,
          segmentId: last.segmentId,
          language: next.language ?? last.language,
        };
      } else {
        entry.segments.push(next);
      }
    }
    entry.segments.sort((a, b) => a.finalizedAtMs - b.finalizedAtMs);
    while (entry.segments.length > this.config.maxContextSegments) {
      entry.segments.shift();
    }
    return entry;
  }

  beginGeneration(streamId: string, requestId: string): AbortController | null {
    const entry = this.byStream.get(streamId);
    if (!entry) {
      return null;
    }
    if (entry.activeRequestId) {
      return null;
    }
    if (this.globalActive >= this.config.maxGlobalConcurrent) {
      return null;
    }
    const now = Date.now();
    entry.generationTimestamps = entry.generationTimestamps.filter(
      (ts) => now - ts < this.config.generationWindowMs,
    );
    if (entry.generationTimestamps.length >= this.config.maxGenerationsPerWindow) {
      return null;
    }
    const controller = new AbortController();
    entry.activeRequestId = requestId;
    entry.activeAbort = controller;
    entry.generationTimestamps.push(now);
    entry.generationSeq += 1;
    this.globalActive += 1;
    return controller;
  }

  endGeneration(streamId: string, requestId: string): void {
    const entry = this.byStream.get(streamId);
    if (!entry || entry.activeRequestId !== requestId) {
      return;
    }
    entry.activeRequestId = null;
    entry.activeAbort = null;
    this.globalActive = Math.max(0, this.globalActive - 1);
  }

  /** Abort the in-flight generation without clearing pending automatic work. */
  abortActiveGeneration(streamId: string): void {
    const entry = this.byStream.get(streamId);
    if (!entry || !entry.activeRequestId) {
      return;
    }
    const requestId = entry.activeRequestId;
    entry.activeAbort?.abort();
    this.endGeneration(streamId, requestId);
  }

  clearContinuationTimer(streamId: string): void {
    const entry = this.byStream.get(streamId);
    if (!entry?.continuationTimer) {
      return;
    }
    clearTimeout(entry.continuationTimer);
    entry.continuationTimer = null;
  }

  beginPendingTurn(
    streamId: string,
    input: {
      segmentId: string;
      provisionalQuestionText: string;
    },
  ): AssistancePendingTurn | null {
    const entry = this.byStream.get(streamId);
    if (!entry) {
      return null;
    }
    const now = Date.now();
    if (entry.pendingTurn) {
      if (!entry.pendingTurn.segmentIds.includes(input.segmentId)) {
        entry.pendingTurn.segmentIds.push(input.segmentId);
      }
      entry.pendingTurn.lastSegmentAtMs = now;
      entry.pendingTurn.provisionalQuestionText = input.provisionalQuestionText;
      entry.pendingTurn.phase = 'awaiting-continuation';
      return entry.pendingTurn;
    }
    entry.pendingTurn = {
      segmentIds: [input.segmentId],
      startedAtMs: now,
      lastSegmentAtMs: now,
      provisionalQuestionText: input.provisionalQuestionText,
      phase: 'awaiting-continuation',
    };
    return entry.pendingTurn;
  }

  clearPendingTurn(streamId: string, markEvaluated: boolean): void {
    const entry = this.byStream.get(streamId);
    if (!entry) {
      return;
    }
    this.clearContinuationTimer(streamId);
    if (markEvaluated && entry.pendingTurn) {
      for (const segmentId of entry.pendingTurn.segmentIds) {
        entry.evaluatedSegmentIds.add(segmentId);
      }
    }
    entry.pendingTurn = null;
  }

  cancelActive(streamId: string): void {
    const entry = this.byStream.get(streamId);
    if (!entry) {
      return;
    }
    if (entry.debounceTimer) {
      clearTimeout(entry.debounceTimer);
      entry.debounceTimer = null;
    }
    this.clearContinuationTimer(streamId);
    entry.pendingAutoSegmentId = null;
    entry.pendingTurn = null;
    if (entry.activeAbort) {
      entry.activeAbort.abort();
    }
    if (entry.activeRequestId) {
      this.endGeneration(streamId, entry.activeRequestId);
    }
  }

  clear(streamId: string): void {
    this.cancelActive(streamId);
    this.byStream.delete(streamId);
  }

  clearByConnection(connectionId: string): void {
    for (const entry of [...this.byStream.values()]) {
      if (entry.connectionId === connectionId) {
        this.clear(entry.streamId);
      }
    }
  }
}
