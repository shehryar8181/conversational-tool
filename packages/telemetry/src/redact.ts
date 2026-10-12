/**
 * Central privacy-aware redaction for logs, errors, traces, and report payloads (M51).
 * Defense in depth — callers must still avoid logging sensitive content.
 */

/** URL-safe placeholder (avoids percent-encoding surprises in query strings). */
const REDACTED = 'REDACTED';

const SENSITIVE_KEY_PATTERN =
  /^(password|passwd|pwd|secret|token|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|authorization|cookie|set-cookie|session|credential|private[_-]?key|signing|dsn|connection[_-]?string|database[_-]?url|redis[_-]?url|smtp[_-]?url|bearer)$/i;

const SENSITIVE_SUBSTRING_PATTERN =
  /(password|passwd|secret|token|api[_-]?key|authorization|cookie|credential|private[_-]?key|bearer|session[_-]?token|refresh[_-]?token|access[_-]?token|verification[_-]?token|reset[_-]?token)/i;

const SENSITIVE_VALUE_PATTERN =
  /\b(sk-[A-Za-z0-9]{16,}|Bearer\s+[A-Za-z0-9._-]+|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/i;

/** Field names that often carry user content and must never be logged wholesale. */
const CONTENT_KEY_PATTERN =
  /^(prompt|prompts|answer|answers|transcript|transcripts|audio|screenshot|image|resume|extracted[_-]?text|body|html|text|content|artifact[_-]?json|variables[_-]?json|message[_-]?body|rendered[_-]?prompt)$/i;

const MAX_DEPTH = 6;
const MAX_KEYS = 40;
const MAX_STRING = 500;

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(key) || CONTENT_KEY_PATTERN.test(key);
}

export function redactString(value: string): string {
  if (value.length > MAX_STRING) {
    return `${value.slice(0, MAX_STRING)}…`;
  }
  if (SENSITIVE_VALUE_PATTERN.test(value)) {
    return REDACTED;
  }
  return value;
}

/**
 * Redact sensitive query parameters from a URL string.
 * Returns the original string if it is not a parseable URL.
 */
export function redactUrl(raw: string): string {
  try {
    const url = new URL(raw);
    for (const key of [...url.searchParams.keys()]) {
      if (SENSITIVE_SUBSTRING_PATTERN.test(key) || isSensitiveKey(key)) {
        url.searchParams.set(key, REDACTED);
      }
    }
    // Strip userinfo credentials if present.
    url.username = '';
    url.password = '';
    return url.toString();
  } catch {
    if (SENSITIVE_VALUE_PATTERN.test(raw) || /[?&](token|key|secret|password)=/i.test(raw)) {
      return REDACTED;
    }
    return redactString(raw);
  }
}

export type JsonLike =
  | null
  | undefined
  | string
  | number
  | boolean
  | JsonLike[]
  | { readonly [key: string]: JsonLike };

/**
 * Deep-redact a value for structured logging / error reporting.
 * Never throws — malformed input becomes a safe placeholder.
 */
export function redactValue(input: unknown, depth = 0): JsonLike {
  try {
    if (input === null || input === undefined) {
      return input ?? null;
    }
    if (depth >= MAX_DEPTH) {
      return '[Truncated]';
    }
    if (typeof input === 'string') {
      if (/^https?:\/\//i.test(input) || input.includes('://')) {
        return redactUrl(input);
      }
      return redactString(input);
    }
    if (typeof input === 'number' || typeof input === 'boolean') {
      return input;
    }
    if (typeof input === 'bigint') {
      return input.toString();
    }
    if (input instanceof Error) {
      return {
        name: input.name,
        message: redactString(sanitizeErrorMessage(input.message)),
      };
    }
    if (Array.isArray(input)) {
      return input.slice(0, MAX_KEYS).map((item) => redactValue(item, depth + 1));
    }
    if (typeof input === 'object') {
      const out: Record<string, JsonLike> = {};
      let count = 0;
      for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
        if (count >= MAX_KEYS) {
          out._truncated = true;
          break;
        }
        if (isSensitiveKey(key) || SENSITIVE_SUBSTRING_PATTERN.test(key)) {
          out[key] = REDACTED;
        } else {
          out[key] = redactValue(value, depth + 1);
        }
        count += 1;
      }
      return out;
    }
    return String(input);
  } catch {
    return '[Unserializable]';
  }
}

export function sanitizeErrorMessage(message: string): string {
  if (SENSITIVE_VALUE_PATTERN.test(message) || SENSITIVE_SUBSTRING_PATTERN.test(message)) {
    return 'An unexpected error occurred.';
  }
  return redactString(message);
}

export function redactFields(
  fields: Record<string, unknown> | undefined,
): Record<string, string | number | boolean | null> | undefined {
  if (!fields) {
    return undefined;
  }
  const redacted = redactValue(fields);
  if (!redacted || typeof redacted !== 'object' || Array.isArray(redacted)) {
    return undefined;
  }
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(redacted)) {
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    } else {
      // Nested objects become JSON strings (already redacted) with a bound.
      try {
        out[key] = redactString(JSON.stringify(value));
      } catch {
        out[key] = '[Unserializable]';
      }
    }
  }
  return out;
}

export const REDACTION_PLACEHOLDER = REDACTED;
