/**
 * Builds the visible active-utterance string for the transcription panel.
 * Authoritative segment state stays in transcription snapshot; this is display-only.
 */
export function buildActiveTranscriptionDisplay(options: {
  readonly segments: readonly { readonly text: string }[];
  readonly partialText: string | null | undefined;
  readonly turnStartSegmentIndex?: number;
}): string {
  const start = Math.max(0, options.turnStartSegmentIndex ?? 0);
  const turnSegments = options.segments.slice(start);
  const body = turnSegments
    .map((segment) => segment.text.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const partial = options.partialText?.trim() ?? '';
  if (!partial) {
    return body;
  }
  if (!body) {
    return partial;
  }
  return `${body} ${partial}`;
}
