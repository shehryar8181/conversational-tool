/**
 * Lightweight incomplete-utterance heuristic for tests and optional fast path.
 * Not English-only rule enforcement for production answers — the model is authoritative.
 */

const TRAILING_CONTINUE =
  /\b(if|when|while|because|although|and|or|but|to|for|with|of|the|a|an|that|which|who|whose|than|then|so|as|vs|versus)\s*[.…]?$/i;

export function looksLikeIncompleteUtterance(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }
  if (/\.\.\.$|…$/.test(trimmed)) {
    return true;
  }
  if (TRAILING_CONTINUE.test(trimmed)) {
    return true;
  }
  // Open interrogative without terminal punctuation and very short body.
  if (
    /^(what|why|how|when|where|who|which|can|could|would|should|do|does|did|is|are|was|were)\b/i.test(
      trimmed,
    ) &&
    !/[?;!.]$/.test(trimmed) &&
    trimmed.split(/\s+/).length < 8
  ) {
    return true;
  }
  return false;
}
