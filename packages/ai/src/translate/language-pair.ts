/**
 * Language-pair helpers for M33. Reuses BCP-47-like primary-tag comparison;
 * does not invent a second language catalog.
 */

export function normalizeLanguagePairTag(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed || trimmed === 'auto' || trimmed === 'same') {
    return null;
  }
  return trimmed;
}

/** Compare primary subtags case-insensitively (en-US ≈ en). */
export function sameLanguagePrimary(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const left = normalizeLanguagePairTag(a);
  const right = normalizeLanguagePairTag(b);
  if (!left || !right) {
    return false;
  }
  const leftPrimary = left.split(/[-_]/)[0]!.toLowerCase();
  const rightPrimary = right.split(/[-_]/)[0]!.toLowerCase();
  return leftPrimary === rightPrimary && leftPrimary.length >= 2;
}

export function isConcreteLanguagePreference(value: string | null | undefined): boolean {
  return normalizeLanguagePairTag(value) !== null;
}
