import { Buffer } from 'node:buffer';

import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

export type ResumeDocumentKind = 'pdf' | 'docx' | 'txt';

export type DocumentExtractErrorCode =
  | 'empty'
  | 'unsupported'
  | 'oversized'
  | 'malformed'
  | 'password_protected'
  | 'unreadable'
  | 'too_large_text';

export class DocumentExtractError extends Error {
  readonly code: DocumentExtractErrorCode;

  constructor(code: DocumentExtractErrorCode, message: string) {
    super(message);
    this.name = 'DocumentExtractError';
    this.code = code;
  }
}

export interface DocumentExtractResult {
  readonly kind: ResumeDocumentKind;
  readonly contentType: string;
  readonly text: string;
}

const PDF_MAGIC = Buffer.from('%PDF');
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

function extensionOf(filename: string): string {
  const base = filename.trim().toLowerCase();
  const idx = base.lastIndexOf('.');
  return idx >= 0 ? base.slice(idx + 1) : '';
}

function looksLikePdf(bytes: Buffer): boolean {
  return bytes.length >= 4 && bytes.subarray(0, 4).equals(PDF_MAGIC);
}

function looksLikeZip(bytes: Buffer): boolean {
  return bytes.length >= 4 && bytes.subarray(0, 4).equals(ZIP_MAGIC);
}

function detectKind(
  filename: string,
  declaredMimeType: string | undefined,
  bytes: Buffer,
): ResumeDocumentKind {
  const ext = extensionOf(filename);
  if (looksLikePdf(bytes)) {
    if (ext && ext !== 'pdf') {
      throw new DocumentExtractError(
        'unsupported',
        'File content does not match the PDF extension.',
      );
    }
    return 'pdf';
  }
  if (looksLikeZip(bytes) && (ext === 'docx' || declaredMimeType?.includes('wordprocessingml'))) {
    return 'docx';
  }
  if (ext === 'txt' || declaredMimeType === 'text/plain') {
    // Reject binaries pretending to be txt.
    if (looksLikePdf(bytes) || looksLikeZip(bytes)) {
      throw new DocumentExtractError('unsupported', 'Plain-text uploads cannot be binary documents.');
    }
    return 'txt';
  }
  if (ext === 'pdf') {
    throw new DocumentExtractError('malformed', 'PDF signature was not detected.');
  }
  if (ext === 'docx') {
    throw new DocumentExtractError('malformed', 'DOCX/ZIP signature was not detected.');
  }
  if (ext === 'doc' || ext === 'docm' || ext === 'xlsm' || ext === 'pptm') {
    throw new DocumentExtractError(
      'unsupported',
      'Macro-enabled or legacy Office formats are not supported. Use PDF, DOCX, or TXT.',
    );
  }
  throw new DocumentExtractError(
    'unsupported',
    'Unsupported file type. Upload a PDF, DOCX, or plain-text TXT file.',
  );
}

function contentTypeFor(kind: ResumeDocumentKind): string {
  switch (kind) {
    case 'pdf':
      return 'application/pdf';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'txt':
      return 'text/plain';
  }
}

function normalizeExtractedText(raw: string, maxChars: number): string {
  const normalized = raw
    .split('\u0000')
    .join('')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!normalized) {
    throw new DocumentExtractError('empty', 'No readable text was found in the document.');
  }
  if (normalized.length > maxChars) {
    throw new DocumentExtractError(
      'too_large_text',
      'Extracted text exceeds the allowed size. Try a shorter resume.',
    );
  }
  return normalized;
}

/**
 * Soft DOCX zip-bomb check: sum uncompressed sizes from local file headers.
 * Does not extract entries — only reads header metadata.
 */
export function estimateDocxExpandedBytes(bytes: Buffer): number {
  let offset = 0;
  let total = 0;
  let entries = 0;
  const maxEntries = 2_000;
  while (offset + 30 <= bytes.length && entries < maxEntries) {
    if (
      bytes[offset] !== 0x50 ||
      bytes[offset + 1] !== 0x4b ||
      bytes[offset + 2] !== 0x03 ||
      bytes[offset + 3] !== 0x04
    ) {
      break;
    }
    const compressedSize = bytes.readUInt32LE(offset + 18);
    const uncompressedSize = bytes.readUInt32LE(offset + 22);
    const fileNameLength = bytes.readUInt16LE(offset + 26);
    const extraLength = bytes.readUInt16LE(offset + 28);
    total += uncompressedSize;
    entries += 1;
    offset += 30 + fileNameLength + extraLength + compressedSize;
    // Guard against corrupt headers that would loop forever.
    if (compressedSize === 0 && uncompressedSize === 0 && fileNameLength === 0) {
      break;
    }
  }
  return total;
}

async function extractPdf(bytes: Buffer, maxChars: number): Promise<string> {
  const parser = new PDFParse({ data: bytes });
  try {
    const parsed = await parser.getText();
    return normalizeExtractedText(String(parsed.text ?? ''), maxChars);
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    const name = error instanceof Error ? error.name.toLowerCase() : '';
    if (
      message.includes('password') ||
      message.includes('encrypted') ||
      name.includes('password')
    ) {
      throw new DocumentExtractError(
        'password_protected',
        'Password-protected PDFs are not supported.',
      );
    }
    throw new DocumentExtractError('unreadable', 'Unable to read text from this PDF.');
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

async function extractDocx(
  bytes: Buffer,
  maxChars: number,
  maxExpandedBytes: number,
): Promise<string> {
  const expanded = estimateDocxExpandedBytes(bytes);
  if (expanded > maxExpandedBytes) {
    throw new DocumentExtractError(
      'malformed',
      'The DOCX archive expands beyond the allowed size.',
    );
  }
  try {
    const result = await mammoth.extractRawText({ buffer: bytes });
    return normalizeExtractedText(result.value ?? '', maxChars);
  } catch {
    throw new DocumentExtractError('unreadable', 'Unable to read text from this DOCX file.');
  }
}

function extractTxt(bytes: Buffer, maxChars: number): string {
  // Reject NUL-heavy binaries.
  let nulCount = 0;
  for (let i = 0; i < Math.min(bytes.length, 8_192); i += 1) {
    if (bytes[i] === 0) {
      nulCount += 1;
    }
  }
  if (nulCount > 8) {
    throw new DocumentExtractError('malformed', 'The text file appears to be binary.');
  }
  let text: string;
  try {
    text = bytes.toString('utf8');
    if (text.includes('\uFFFD') && bytes.length > 0) {
      text = bytes.toString('latin1');
    }
  } catch {
    throw new DocumentExtractError('unreadable', 'Unable to decode the text file.');
  }
  return normalizeExtractedText(text, maxChars);
}

/**
 * Server-side resume text extraction. Never executes document scripts or follows links.
 * Callers must enforce byte-size limits before invoking.
 */
export async function extractResumeDocumentText(options: {
  readonly filename: string;
  readonly declaredMimeType?: string;
  readonly bytes: Buffer;
  readonly maxBytes: number;
  readonly maxExtractedTextChars: number;
  readonly maxDocxExpandedBytes: number;
}): Promise<DocumentExtractResult> {
  if (!options.bytes.length) {
    throw new DocumentExtractError('empty', 'The uploaded file is empty.');
  }
  if (options.bytes.length > options.maxBytes) {
    throw new DocumentExtractError('oversized', 'The uploaded file exceeds the size limit.');
  }

  const kind = detectKind(options.filename, options.declaredMimeType, options.bytes);
  let text: string;
  switch (kind) {
    case 'pdf':
      text = await extractPdf(options.bytes, options.maxExtractedTextChars);
      break;
    case 'docx':
      text = await extractDocx(
        options.bytes,
        options.maxExtractedTextChars,
        options.maxDocxExpandedBytes,
      );
      break;
    case 'txt':
      text = extractTxt(options.bytes, options.maxExtractedTextChars);
      break;
  }

  return {
    kind,
    contentType: contentTypeFor(kind),
    text,
  };
}
