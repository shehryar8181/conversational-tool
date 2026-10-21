/** Aligned with M17 answer question / context bounds. */
export const LOGICAL_QUESTION_MAX_CHARS = 1_500;
export const LOGICAL_QUESTION_MAX_CONTEXT_SEGMENTS = 12;

export interface LogicalQuestionSegment {
  readonly segmentId: string;
  readonly text: string;
}

export interface ResolvedLogicalQuestion {
  readonly questionText: string;
  readonly overLimit: boolean;
  readonly questionCharCount: number;
  readonly usedAssembledTurn: boolean;
}

const NEW_QUESTION_START =
  /^(?:how|what|why|when|where|who|which|can you|could you|would you|please|explain|describe|design|compare|walk me through|tell me)\b/i;

const CONTINUATION_START =
  /^(?:and|but|so|also|or|including|plus|then|with|without|especially|specifically|what about|how about|and also|as well)\b/i;

/**
 * A later finalized utterance is a new question, not more of an incomplete turn.
 * Prefix revisions and explicit continuations stay on the current turn.
 */
export function isUnrelatedNewQuestion(previous: string, next: string): boolean {
  const prev = previous.trim().replace(/\s+/g, ' ');
  const nxt = next.trim().replace(/\s+/g, ' ');
  if (!prev || !nxt) {
    return false;
  }
  const prevKey = prev.toLowerCase();
  const nextKey = nxt.toLowerCase();
  if (prevKey === nextKey || prevKey.startsWith(nextKey) || nextKey.startsWith(prevKey)) {
    return false;
  }
  if (CONTINUATION_START.test(nxt)) {
    return false;
  }
  const previousEnded = /[.?!]["']?$/.test(prev);
  const nextIsQuestion = NEW_QUESTION_START.test(nxt) || /\?\s*$/.test(nxt);
  if (previousEnded && nextIsQuestion) {
    return true;
  }
  return NEW_QUESTION_START.test(nxt) && /\?\s*$/.test(nxt) && prev.split(/\s+/).length >= 8;
}

/**
 * Prefer the chronological current-turn assembly when detection returns only a suffix.
 * Never silently slice the prefix to fit — callers must handle overLimit explicitly.
 */
export function resolveSourceQuestionText(options: {
  readonly detectedQuestionText: string;
  readonly segments: readonly LogicalQuestionSegment[];
  readonly currentTurnSegmentIds?: readonly string[];
  readonly maxChars?: number;
}): ResolvedLogicalQuestion {
  const maxChars = options.maxChars ?? LOGICAL_QUESTION_MAX_CHARS;
  const turnIds = options.currentTurnSegmentIds;
  const turnSegments =
    turnIds && turnIds.length > 0
      ? options.segments.filter((segment) => turnIds.includes(segment.segmentId))
      : [];

  const sourceSegments =
    turnSegments.length > 0
      ? turnSegments
      : options.segments.length > 0
        ? [options.segments[options.segments.length - 1]!]
        : [];

  const assembled = sourceSegments
    .map((segment) => segment.text.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const detected = options.detectedQuestionText.trim().replace(/\s+/g, ' ');
  let chosen = detected;
  let usedAssembledTurn = false;

  if (turnSegments.length >= 2) {
    const assembledLower = assembled.toLowerCase();
    const detectedLower = detected.toLowerCase();
    if (
      !detected ||
      assembledLower.endsWith(detectedLower) ||
      assembledLower.includes(detectedLower) ||
      detected.length < Math.floor(assembled.length * 0.65)
    ) {
      chosen = assembled;
      usedAssembledTurn = true;
    }
  } else if (!detected) {
    chosen = assembled;
    usedAssembledTurn = Boolean(assembled);
  }

  if (chosen.length > maxChars) {
    return {
      questionText: '',
      overLimit: true,
      questionCharCount: chosen.length,
      usedAssembledTurn,
    };
  }

  return {
    questionText: chosen,
    overLimit: false,
    questionCharCount: chosen.length,
    usedAssembledTurn,
  };
}

/**
 * Keep the full current logical turn; drop older context before touching the question.
 */
export function selectAssistanceContextSegments<T extends LogicalQuestionSegment>(
  segments: readonly T[],
  currentTurnSegmentIds: readonly string[] | undefined,
  maxSegments: number = LOGICAL_QUESTION_MAX_CONTEXT_SEGMENTS,
): T[] {
  const limit = Math.max(1, maxSegments);
  if (!currentTurnSegmentIds?.length) {
    return segments.slice(-limit);
  }

  const turnIdSet = new Set(currentTurnSegmentIds);
  const turn = segments.filter((segment) => turnIdSet.has(segment.segmentId));
  if (turn.length >= limit) {
    // Prefer preserving the start of the current question over older context.
    return turn.slice(0, limit);
  }

  const older = segments.filter((segment) => !turnIdSet.has(segment.segmentId));
  const olderBudget = limit - turn.length;
  return [...older.slice(-olderBudget), ...turn];
}
