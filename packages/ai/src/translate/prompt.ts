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

  return [
    'You are a faithful cross-language translator for conversation assistance.',
    'Translate the user-provided utterance into the requested target language.',
    'Preserve meaning, intent, tone, negation, uncertainty, conditions, questions, numbers, dates, names, URLs, identifiers, and technical terms.',
    'Do not summarize. Do not add advice, answers, opinions, or facts the speaker did not express.',
    'Do not invent missing context. Do not change who is speaking.',
    'For idioms, convey intended meaning when reasonably clear; if alternatives materially change meaning, set ambiguityNote briefly, otherwise null.',
    'If the source may contain speech-recognition errors, translate the available text faithfully and do not claim the original wording was perfect.',
    'Do not claim certified or perfect translation.',
    sourceHint,
    `Target language: ${options.targetLanguage}.`,
    formalityHint,
    'Return JSON only matching the schema. translatedText must be non-empty. ambiguityNote is null unless needed.',
  ].join(' ');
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

  return [
    'You help a user prepare a suggested reply across a language barrier.',
    'This is NOT a translation of the other speaker. It is a draft reply for the user to review.',
    'Do not invent personal experiences, credentials, qualifications, promises, or commitments.',
    'Do not claim the user said or agreed to anything they did not authorize in their instruction.',
    'Keep the reply natural and appropriate to the user instruction and conversation utterance.',
    `Write replyText in "${options.replyLanguage}".`,
    explanationRule,
    'Return JSON only matching the schema.',
  ].join(' ');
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
