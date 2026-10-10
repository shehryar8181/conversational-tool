/**
 * Live smoke: M17 answer generation through the OpenAI adapter + schemas.
 * Does not log transcript/answer content or credentials.
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import {
  createAnswerEngine,
  createQuestionDetectionService,
  createTextModelProvider,
} from '../packages/ai/dist/index.js';

config({ path: resolve(process.cwd(), '.env') });

const apiKey = process.env.OPENAI_API_KEY?.trim();
const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4.1-nano';

if (!apiKey) {
  console.log(JSON.stringify({ ok: false, reason: 'missing_openai_api_key' }));
  process.exit(1);
}

const textProvider = createTextModelProvider({
  provider: 'openai',
  apiKey,
  model,
  requestTimeoutMs: 20_000,
});

const detection = createQuestionDetectionService({
  textProvider,
  maxOutputTokens: 200,
});
const answers = createAnswerEngine({
  textProvider,
  maxOutputTokens: 400,
});

const segments = [
  {
    segmentId: 'seg-js-1',
    text: 'What is JavaScript?',
    language: 'en',
    finalizedAtMs: Date.now(),
  },
];

const requestId = randomUUID();
const started = Date.now();

try {
  const detected = await detection.detect({
    requestId,
    automatic: false,
    conversationMode: 'general',
    responseStyle: 'concise',
    outputLanguage: 'same',
    segments,
  });

  if (!detected.shouldSuggest || !detected.questionText) {
    console.log(
      JSON.stringify({
        ok: false,
        stage: 'detection',
        shouldSuggest: detected.shouldSuggest,
        triggerType: detected.triggerType,
        questionLength: detected.questionText.length,
        durationMs: Date.now() - started,
      }),
    );
    process.exit(1);
  }

  const answer = await answers.generate({
    requestId,
    questionId: randomUUID(),
    questionText: detected.questionText,
    triggerType: detected.triggerType === 'none' ? 'question' : detected.triggerType,
    conversationMode: 'general',
    responseStyle: 'concise',
    outputLanguage: 'same',
    languageHint: detected.responseLanguage ?? 'en',
    segments,
  });

  console.log(
    JSON.stringify({
      ok: true,
      model,
      triggerType: detected.triggerType,
      questionLength: detected.questionText.length,
      answerLength: answer.answerText.length,
      requiresPersonalization: answer.requiresPersonalization,
      responseLanguage: answer.responseLanguage ?? null,
      durationMs: Date.now() - started,
    }),
  );
} catch (error) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  const category =
    error && typeof error === 'object' && 'category' in error ? error.category : undefined;
  const diagnostics =
    error && typeof error === 'object' && 'cause' in error && error.cause
      ? error.cause.diagnostics
      : error?.diagnostics;
  console.log(
    JSON.stringify({
      ok: false,
      stage: 'exception',
      code,
      category,
      providerStatus: diagnostics?.status,
      providerCode: diagnostics?.code,
      providerParam: diagnostics?.param,
      durationMs: Date.now() - started,
    }),
  );
  process.exit(1);
}
