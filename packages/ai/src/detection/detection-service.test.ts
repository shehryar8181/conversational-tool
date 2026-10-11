import { describe, expect, it } from 'vitest';

import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import { createQuestionDetectionService } from './detection-service.js';
import { FakeQuestionDetectionService } from './fake-detection.js';
import { buildDetectionInput, buildDetectionInstructions } from './prompt.js';
import {
  QUESTION_DETECTION_JSON_SCHEMA,
  questionDetectionModelResultSchema,
} from './result-schema.js';

describe('detection prompt', () => {
  it('frames automatic evaluation to accept clear questions and skip statements', () => {
    const automatic = buildDetectionInput({
      requestId: '00000000-0000-4000-8000-0000000000aa',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [{ segmentId: 'seg-1', text: 'What is JavaScript?', finalizedAtMs: 1 }],
    });
    expect(automatic).toContain('automatic_evaluation');
    expect(automatic).toContain('finished question or request');
    expect(automatic).toContain('unfinished question fragment');
    expect(automatic).toContain('ordinary finished statement');
    expect(buildDetectionInstructions()).toMatch(/utteranceCompleteness/i);
  });
});

describe('question detection schema', () => {
  it('rejects fabricated question text when complete but not suggesting', () => {
    const parsed = questionDetectionModelResultSchema.safeParse({
      shouldSuggest: false,
      triggerType: 'none',
      questionText: 'still inventing',
      sourceSegmentId: null,
      responseLanguage: 'en',
      utteranceCompleteness: 'complete',
    });
    expect(parsed.success).toBe(false);
  });

  it('allows provisional question text for incomplete utterances', () => {
    const parsed = questionDetectionModelResultSchema.safeParse({
      shouldSuggest: false,
      triggerType: 'none',
      questionText: 'What would happen if',
      sourceSegmentId: 's1',
      responseLanguage: 'en',
      utteranceCompleteness: 'incomplete',
    });
    expect(parsed.success).toBe(true);
  });

  it('requires every property key for OpenAI strict Structured Outputs', () => {
    const propertyKeys = Object.keys(QUESTION_DETECTION_JSON_SCHEMA.properties).sort();
    const requiredKeys = [...QUESTION_DETECTION_JSON_SCHEMA.required].sort();
    expect(requiredKeys).toEqual(propertyKeys);
  });
});

describe('FakeQuestionDetectionService', () => {
  it('skips automatic non-questions', async () => {
    const service = new FakeQuestionDetectionService();
    const result = await service.detect({
      requestId: '00000000-0000-4000-8000-000000000001',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [{ segmentId: 'a', text: 'The weather is nice today.', finalizedAtMs: 1 }],
    });
    expect(result.shouldSuggest).toBe(false);
    expect(result.questionText).toBe('');
  });

  it('detects questions', async () => {
    const service = new FakeQuestionDetectionService();
    const result = await service.detect({
      requestId: '00000000-0000-4000-8000-000000000002',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 'b',
          text: 'What is authentication?',
          language: 'en',
          finalizedAtMs: 2,
        },
      ],
    });
    expect(result.shouldSuggest).toBe(true);
    expect(result.triggerType).toBe('question');
    expect(result.questionText).toContain('authentication');
  });
});

describe('createQuestionDetectionService', () => {
  it('uses the M16 text provider', async () => {
    const textProvider = new FakeTextModelProvider();
    textProvider.responseText = JSON.stringify({
      shouldSuggest: true,
      triggerType: 'question',
      questionText: 'What is next?',
      sourceSegmentId: 's1',
      responseLanguage: 'en',
      utteranceCompleteness: 'complete',
    });
    const service = createQuestionDetectionService({
      textProvider,
      maxOutputTokens: 120,
    });
    const result = await service.detect({
      requestId: '00000000-0000-4000-8000-000000000003',
      automatic: true,
      conversationMode: 'meeting',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [{ segmentId: 's1', text: 'What is next?', finalizedAtMs: 1 }],
    });
    expect(result.shouldSuggest).toBe(true);
    expect(result.sourceSegmentId).toBe('s1');
    expect(textProvider.lastRequest?.operationId).toContain(':detect');
  });

  it('drops unknown sourceSegmentId values', async () => {
    const textProvider = new FakeTextModelProvider();
    textProvider.responseText = JSON.stringify({
      shouldSuggest: true,
      triggerType: 'question',
      questionText: 'Why?',
      sourceSegmentId: 'not-real',
      responseLanguage: null,
      utteranceCompleteness: 'complete',
    });
    const service = createQuestionDetectionService({
      textProvider,
      maxOutputTokens: 120,
    });
    const result = await service.detect({
      requestId: '00000000-0000-4000-8000-000000000004',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [{ segmentId: 's1', text: 'Why?', finalizedAtMs: 1 }],
    });
    expect(result.sourceSegmentId).toBeUndefined();
  });
});
