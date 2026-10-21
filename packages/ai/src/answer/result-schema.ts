import { z } from 'zod';

/** Ceiling for a single validated answer (complex architecture answers need headroom). */
export const MAX_ANSWER_CHARS = 4_000;

/**
 * Soft parse ceiling: providers occasionally return slightly over-budget answers.
 * We accept then truncate in normalizeAnswerResult instead of failing as unusable.
 */
export const MAX_ANSWER_CHARS_PARSE = MAX_ANSWER_CHARS * 2;

export const answerModelResultSchema = z
  .object({
    answerText: z.string().min(1).max(MAX_ANSWER_CHARS_PARSE),
    responseLanguage: z.union([z.string().min(2).max(32), z.null()]),
    requiresPersonalization: z.boolean(),
  })
  .strict();

export type AnswerModelResult = z.infer<typeof answerModelResultSchema>;

/** Strict Structured Outputs schema — all properties listed in `required`. */
export const ANSWER_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answerText', 'responseLanguage', 'requiresPersonalization'],
  properties: {
    answerText: { type: 'string' },
    responseLanguage: { type: ['string', 'null'] },
    requiresPersonalization: { type: 'boolean' },
  },
} as const;

export function normalizeAnswerResult(value: AnswerModelResult): {
  answerText: string;
  responseLanguage?: string;
  requiresPersonalization: boolean;
} {
  return {
    answerText: value.answerText.trim().slice(0, MAX_ANSWER_CHARS),
    responseLanguage: value.responseLanguage ?? undefined,
    requiresPersonalization: value.requiresPersonalization,
  };
}

/**
 * Recover a usable answer payload when the provider truncates mid-JSON
 * (common under tight max_output_tokens). Returns null when recovery is unsafe.
 */
export function recoverTruncatedAnswerPayload(rawText: string): AnswerModelResult | null {
  const keyMatch = /"answerText"\s*:\s*"/.exec(rawText);
  if (!keyMatch || keyMatch.index === undefined) {
    return null;
  }

  let i = keyMatch.index + keyMatch[0].length;
  let out = '';
  while (i < rawText.length) {
    const ch = rawText[i];
    if (ch === '\\' && i + 1 < rawText.length) {
      const next = rawText[i + 1];
      if (next === 'n') {
        out += '\n';
        i += 2;
        continue;
      }
      if (next === 'r') {
        out += '\r';
        i += 2;
        continue;
      }
      if (next === 't') {
        out += '\t';
        i += 2;
        continue;
      }
      if (next === '"' || next === '\\' || next === '/') {
        out += next;
        i += 2;
        continue;
      }
      if (next === 'u' && i + 5 < rawText.length) {
        const hex = rawText.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCharCode(Number.parseInt(hex, 16));
          i += 6;
          continue;
        }
      }
      out += next;
      i += 2;
      continue;
    }
    if (ch === '"') {
      break;
    }
    out += ch;
    i += 1;
  }

  const answerText = out.trim();
  // Require a meaningful fragment so empty/garbage recoveries stay unusable.
  if (answerText.length < 40) {
    return null;
  }

  let responseLanguage: string | null = null;
  const langMatch = /"responseLanguage"\s*:\s*(null|"([^"\\]*)")/.exec(rawText);
  if (langMatch) {
    responseLanguage = langMatch[1] === 'null' ? null : (langMatch[2] ?? null);
    if (responseLanguage !== null && (responseLanguage.length < 2 || responseLanguage.length > 32)) {
      responseLanguage = null;
    }
  }

  let requiresPersonalization = false;
  const persMatch = /"requiresPersonalization"\s*:\s*(true|false)/.exec(rawText);
  if (persMatch?.[1] === 'true') {
    requiresPersonalization = true;
  }

  return {
    answerText: answerText.slice(0, MAX_ANSWER_CHARS_PARSE),
    responseLanguage,
    requiresPersonalization,
  };
}
