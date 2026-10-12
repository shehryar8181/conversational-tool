import { getOptionalEnv } from './runtime-config.js';

export interface ResumeImportConfig {
  /** Maximum uploaded document size in bytes (default 5 MiB). */
  readonly maxUploadBytes: number;
  /** Maximum extracted text characters retained for analysis. */
  readonly maxExtractedTextChars: number;
  /** Hours until an unfinished import expires and text is cleared. */
  readonly importTtlHours: number;
  /** Soft ceiling for DOCX uncompressed entry expansion (bytes). */
  readonly maxDocxExpandedBytes: number;
}

function parsePositiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} is invalid.`);
  }
  return parsed;
}

/**
 * Resume / CV import limits (M36). Credentials stay in assistance config.
 */
export function loadResumeImportConfig(): ResumeImportConfig {
  const maxUploadBytes = parsePositiveInt(
    getOptionalEnv('RESUME_UPLOAD_MAX_BYTES'),
    5 * 1024 * 1024,
    'RESUME_UPLOAD_MAX_BYTES',
  );
  if (maxUploadBytes < 1024 || maxUploadBytes > 20 * 1024 * 1024) {
    throw new Error('RESUME_UPLOAD_MAX_BYTES must be between 1 KiB and 20 MiB.');
  }

  const maxExtractedTextChars = parsePositiveInt(
    getOptionalEnv('RESUME_EXTRACTED_TEXT_MAX_CHARS'),
    100_000,
    'RESUME_EXTRACTED_TEXT_MAX_CHARS',
  );
  if (maxExtractedTextChars < 1_000 || maxExtractedTextChars > 500_000) {
    throw new Error('RESUME_EXTRACTED_TEXT_MAX_CHARS is out of range.');
  }

  const importTtlHours = parsePositiveInt(
    getOptionalEnv('RESUME_IMPORT_TTL_HOURS'),
    24,
    'RESUME_IMPORT_TTL_HOURS',
  );
  if (importTtlHours < 1 || importTtlHours > 168) {
    throw new Error('RESUME_IMPORT_TTL_HOURS must be between 1 and 168.');
  }

  const maxDocxExpandedBytes = parsePositiveInt(
    getOptionalEnv('RESUME_DOCX_MAX_EXPANDED_BYTES'),
    40 * 1024 * 1024,
    'RESUME_DOCX_MAX_EXPANDED_BYTES',
  );

  return {
    maxUploadBytes,
    maxExtractedTextChars,
    importTtlHours,
    maxDocxExpandedBytes,
  };
}
