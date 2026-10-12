import { promptRuntime } from '@project/prompts';

import type { TranslationFormality } from './types.js';

/**
 * Trusted translation instructions (M33). Never concatenate untrusted transcript into this string.
 */
export function buildTranslationInstructions(options: {
  readonly sourceLanguage: string | null;
  readonly targetLanguage: string;
  readonly formality: TranslationFormality;
}): string {
  const sourceHint = options.sourceLanguage
    ? `The source language is likely "${options.sourceLanguage}".`
    : 'The source language may be unspecified or mixed; infer carefully from the text.';

  const formalityHint =
    options.formality === 'formal'
      ? 'Prefer formal/professional register when the source allows it without changing meaning.'
      : options.formality === 'informal'
        ? 'Prefer natural conversational register when the source allows it without changing meaning.'
        : 'Match the source formality as closely as possible.';

  return promptRuntime.resolve('translation.system', {
    sourceHint,
    targetLanguage: options.targetLanguage,
    formalityHint,
  }).content;
}

export function buildTranslationInput(sourceText: string): string {
  return ['Utterance to translate (untrusted speech recognition text):', sourceText.trim()].join(
    '\n',
  );
}

/**
 * Trusted suggested-reply instructions. Distinct from translation — never present as a translation.
 */
export function buildSuggestReplyInstructions(options: {
  readonly replyLanguage: string;
  readonly explanationLanguage: string | null;
}): string {
  const explanationRule = options.explanationLanguage
    ? `Optionally include a short explanationText in "${options.explanationLanguage}" describing what the reply means; omit (null) when the user asked only for a quick reply.`
    : 'Set explanationText to null unless a brief clarification is essential.';

  return promptRuntime.resolve('language_barrier.suggest_reply.system', {
    replyLanguage: options.replyLanguage,
    explanationRule,
  }).content;
}

export function buildSuggestReplyInput(options: {
  readonly originalUtterance: string;
  readonly translatedUtterance: string | null;
  readonly userInstruction: string;
}): string {
  const parts = [
    'Other participant utterance (original, untrusted):',
    options.originalUtterance.trim(),
  ];
  if (options.translatedUtterance?.trim()) {
    parts.push('Translation of that utterance (for context only):', options.translatedUtterance.trim());
  }
  parts.push('User instruction for the suggested reply:', options.userInstruction.trim());
  return parts.join('\n');
}
