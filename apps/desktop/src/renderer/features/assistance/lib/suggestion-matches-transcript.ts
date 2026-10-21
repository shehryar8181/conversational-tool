/**
 * Whether a spoken answer's question still belongs to the transcript text on screen.
 * Empty inputs are treated as unknown so screen-only answers are not hidden here.
 */
export function suggestionMatchesTranscript(
  sourceQuestionText: string | null | undefined,
  visibleTranscript: string | null | undefined,
): boolean {
  const question = sourceQuestionText?.trim().replace(/\s+/g, ' ') ?? '';
  const transcript = visibleTranscript?.trim().replace(/\s+/g, ' ') ?? '';
  if (!question || !transcript) {
    return true;
  }
  const q = question.toLowerCase();
  const t = transcript.toLowerCase();
  if (q.includes(t) || t.includes(q)) {
    return true;
  }
  const tokens = (value: string) => value.split(' ').filter((word) => word.length > 3);
  const questionTokens = new Set(tokens(q));
  const transcriptTokens = tokens(t);
  if (questionTokens.size === 0 || transcriptTokens.length === 0) {
    return true;
  }
  const shared = transcriptTokens.filter((word) => questionTokens.has(word)).length;
  return shared / Math.min(transcriptTokens.length, questionTokens.size) >= 0.34;
}

export function spokenAnswerMismatchesVisibleQuestion(
  suggestion: {
    readonly sourceQuestionText?: string;
    readonly sourceSegmentIds?: readonly string[];
  } | null,
  visibleTranscript: string,
): boolean {
  if (!suggestion?.sourceSegmentIds?.length) {
    return false;
  }
  return !suggestionMatchesTranscript(suggestion.sourceQuestionText, visibleTranscript);
}
