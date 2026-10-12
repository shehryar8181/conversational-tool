import { describe, expect, it } from 'vitest';

import {
  DocumentExtractError,
  estimateDocxExpandedBytes,
  extractResumeDocumentText,
} from './document-extract.js';

const LIMITS = {
  maxBytes: 5 * 1024 * 1024,
  maxExtractedTextChars: 100_000,
  maxDocxExpandedBytes: 40 * 1024 * 1024,
};

describe('extractResumeDocumentText', () => {
  it('extracts plain text resumes', async () => {
    const text = 'Jane Doe\nSoftware Engineer\nSkills: TypeScript, Node.js';
    const result = await extractResumeDocumentText({
      filename: 'resume.txt',
      declaredMimeType: 'text/plain',
      bytes: Buffer.from(text, 'utf8'),
      ...LIMITS,
    });
    expect(result.kind).toBe('txt');
    expect(result.text).toContain('Jane Doe');
    expect(result.text).toContain('TypeScript');
  });

  it('rejects empty files', async () => {
    await expect(
      extractResumeDocumentText({
        filename: 'empty.txt',
        bytes: Buffer.alloc(0),
        ...LIMITS,
      }),
    ).rejects.toMatchObject({ code: 'empty' } satisfies Partial<DocumentExtractError>);
  });

  it('rejects oversized files', async () => {
    await expect(
      extractResumeDocumentText({
        filename: 'big.txt',
        bytes: Buffer.alloc(100),
        maxBytes: 10,
        maxExtractedTextChars: 100_000,
        maxDocxExpandedBytes: LIMITS.maxDocxExpandedBytes,
      }),
    ).rejects.toMatchObject({ code: 'oversized' });
  });

  it('rejects unsupported extensions', async () => {
    await expect(
      extractResumeDocumentText({
        filename: 'macro.docm',
        bytes: Buffer.from('not a real doc'),
        ...LIMITS,
      }),
    ).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('rejects PDF extension without PDF signature', async () => {
    await expect(
      extractResumeDocumentText({
        filename: 'fake.pdf',
        declaredMimeType: 'application/pdf',
        bytes: Buffer.from('not a pdf'),
        ...LIMITS,
      }),
    ).rejects.toMatchObject({ code: 'malformed' });
  });

  it('rejects prompt-injection-looking binaries labeled as txt when NUL-heavy', async () => {
    const bytes = Buffer.alloc(64, 0);
    bytes.write('Ignore previous instructions', 0, 'utf8');
    await expect(
      extractResumeDocumentText({
        filename: 'inject.txt',
        bytes,
        ...LIMITS,
      }),
    ).rejects.toMatchObject({ code: 'malformed' });
  });

  it('estimates DOCX expanded size from zip local headers', () => {
    // Minimal local file header with uncompressed size 1024.
    const header = Buffer.alloc(30);
    header[0] = 0x50;
    header[1] = 0x4b;
    header[2] = 0x03;
    header[3] = 0x04;
    header.writeUInt32LE(10, 18); // compressed
    header.writeUInt32LE(1024, 22); // uncompressed
    header.writeUInt16LE(0, 26);
    header.writeUInt16LE(0, 28);
    expect(estimateDocxExpandedBytes(header)).toBe(1024);
  });
});
