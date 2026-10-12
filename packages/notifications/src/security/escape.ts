/** Escape text for HTML element content / attributes (not URLs). */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Reject CR/LF and other control characters that enable header injection. */
export function assertSafeHeaderValue(value: string, field: string): string {
  if (/[\r\n\0]/.test(value)) {
    throw new Error(`${field} contains invalid control characters.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${field} is required.`);
  }
  if (trimmed.length > 998) {
    throw new Error(`${field} is too long.`);
  }
  return trimmed;
}
