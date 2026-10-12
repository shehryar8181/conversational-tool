/**
 * Release notes must never execute as HTML/JS in the renderer.
 * Strip tags and control characters; bound length.
 */
export function sanitizeReleaseNotes(raw: unknown, maxLength = 4_000): string | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  let text: string;
  if (typeof raw === 'string') {
    text = raw;
  } else if (Array.isArray(raw)) {
    text = raw
      .map((entry) => {
        if (typeof entry === 'string') {
          return entry;
        }
        if (entry && typeof entry === 'object' && 'note' in entry) {
          return String((entry as { note?: unknown }).note ?? '');
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  } else {
    text = String(raw);
  }

  const stripped = stripControlChars(text.replace(/<[^>]*>/g, ''))
    .replace(/\r\n/g, '\n')
    .trim();

  if (!stripped) {
    return null;
  }
  return stripped.length > maxLength ? `${stripped.slice(0, maxLength)}…` : stripped;
}

/** Drop C0 controls except tab, LF, and CR so notes stay plain text. */
function stripControlChars(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (code === 9 || code === 10 || code === 13 || code >= 32) {
      out += ch;
    }
  }
  return out;
}
