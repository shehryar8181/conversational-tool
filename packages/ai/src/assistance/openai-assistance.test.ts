import { describe, expect, it, vi } from 'vitest';

import { FakeAnswerEngine } from '../answer/fake-answer-engine.js';
import { FakeQuestionDetectionService } from '../detection/fake-detection.js';
import { createAiProviderError } from '../provider/errors.js';
import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import { assistanceModelResultSchema, normalizeAssistanceResult } from './result-schema.js';
import { FakeConversationAssistanceService } from './fake-assistance.js';
import {
  createConversationAssistanceService,
  createOpenAiAssistanceService,
} from './openai-assistance.js';
import { buildAssistanceInput, buildAssistanceInstructions } from './prompt.js';

describe('assistance result schema', () => {
  it('accepts a valid suggestion', () => {
    const parsed = assistanceModelResultSchema.parse({
      shouldSuggest: true,
      triggerType: 'question',
      suggestedReply: 'Yes, I can help with that.',
      responseLanguage: 'en',
      requiresPersonalization: false,
    });
    expect(normalizeAssistanceResult(parsed).suggestedReply).toContain('help');
  });

  it('rejects fabricated suggestions when shouldSuggest is false', () => {
    const parsed = assistanceModelResultSchema.safeParse({
      shouldSuggest: false,
      triggerType: 'none',
      suggestedReply: 'still inventing',
      requiresPersonalization: false,
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects contradictory triggerType', () => {
    const parsed = assistanceModelResultSchema.safeParse({
      shouldSuggest: true,
      triggerType: 'none',
      suggestedReply: 'hello',
      requiresPersonalization: false,
    });
    expect(parsed.success).toBe(false);
  });
});

describe('prompt construction', () => {
  it('keeps transcript content out of system instructions', () => {
    const instructions = buildAssistanceInstructions();
    expect(instructions).toMatch(/untrusted/i);
    expect(instructions).not.toContain('secret password');

    const input = buildAssistanceInput({
      requestId: '00000000-0000-4000-8000-000000000001',
      automatic: true,
      conversationMode: 'interview',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 'seg-1',
          text: 'What is your greatest strength?',
          language: 'en',
          finalizedAtMs: Date.now(),
        },
      ],
    });
    expect(input).toContain('What is your greatest strength?');
    expect(input).toContain('Mode: interview');
  });
});

describe('FakeConversationAssistanceService', () => {
  it('skips automatic non-questions and suggests for questions', async () => {
    const service = new FakeConversationAssistanceService();
    const skip = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000001',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 'a',
          text: 'The weather is nice today.',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(skip.shouldSuggest).toBe(false);

    const suggest = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000002',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'ur',
      segments: [
        {
          segmentId: 'b',
          text: 'Can you explain your approach?',
          language: 'en',
          finalizedAtMs: 2,
        },
      ],
    });
    expect(suggest.shouldSuggest).toBe(true);
    expect(suggest.triggerType).toBe('question');
    expect(suggest.responseLanguage).toBe('ur');
    expect(suggest.questionId).toBeTruthy();
    expect(suggest.sourceQuestionText).toContain('approach');
  });

  it('uses placeholders instead of inventing personal experience', async () => {
    const service = new FakeConversationAssistanceService();
    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000003',
      automatic: false,
      conversationMode: 'interview',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 'c',
          text: 'Tell me about your background and experience.',
          language: 'en',
          finalizedAtMs: 3,
        },
      ],
    });
    expect(result.requiresPersonalization).toBe(true);
    expect(result.suggestedReply).toMatch(/\[describe a relevant project\]/);
  });

  it('fails on empty context', async () => {
    const service = new FakeConversationAssistanceService();
    await expect(
      service.generate({
        requestId: '00000000-0000-4000-8000-000000000004',
        automatic: false,
        conversationMode: 'general',
        responseStyle: 'concise',
        outputLanguage: 'same',
        segments: [],
      }),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_INSUFFICIENT_CONTEXT' });
  });

  it('honors abort during a delayed generation (Phase 8 resource control)', async () => {
    const service = new FakeConversationAssistanceService();
    service.delayMs = 200;
    const controller = new AbortController();
    const pending = service.generate({
      requestId: '00000000-0000-4000-8000-000000000005',
      automatic: false,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      abortSignal: controller.signal,
      segments: [
        {
          segmentId: 'd',
          text: 'What is a mutex?',
          finalizedAtMs: 4,
        },
      ],
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'ASSISTANCE_CANCELLED' });
  });
});

describe('ConversationAssistanceService orchestration (M15 + M17)', () => {
  it('caps default detection maxOutputTokens below large answer budgets (M54)', async () => {
    const provider = new FakeTextModelProvider();
    provider.responseText = JSON.stringify({
      shouldSuggest: false,
      triggerType: 'none',
      questionText: '',
      sourceSegmentId: null,
      responseLanguage: null,
      utteranceCompleteness: 'not_eligible',
    });
    const service = createConversationAssistanceService({
      textProvider: provider,
      maxOutputTokens: 2_000,
    });

    await service.generate({
      requestId: '00000000-0000-4000-8000-0000000000d1',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-detect-cap',
          text: 'Just a finished statement with no ask.',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });

    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0]?.maxOutputTokens).toBe(384);
    expect(provider.requests[0]?.operationId).toContain(':detect');
  });

  it('detects then generates an answer through separate services', async () => {
    const detection = new FakeQuestionDetectionService();
    const answerEngine = new FakeAnswerEngine();
    const phases: string[] = [];
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 200,
      detectionService: detection,
      answerEngine,
    });

    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000010',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's1',
          text: 'What is the difference between authentication and authorization?',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
      onPhase: (phase) => {
        phases.push(phase);
      },
    });

    expect(result.shouldSuggest).toBe(true);
    expect(result.suggestedReply.length).toBeGreaterThan(0);
    expect(result.questionId).toBeTruthy();
    expect(result.sourceQuestionText).toContain('authentication');
    expect(answerEngine.lastRequest?.questionText).toContain('authentication');
    expect(answerEngine.lastRequest?.profileContext).toBeFalsy();
    expect(phases).toEqual(['evaluating', 'generating']);
  });

  it('attaches selected profile context only when personalization is enabled', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.forceCompleteness = 'complete';
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 200,
      detectionService: detection,
      answerEngine,
    });

    const question = 'What is your professional background?';
    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000011',
      automatic: true,
      conversationMode: 'interview',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's1',
          text: question,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
      profileFacts: {
        personalizationEnabled: true,
        professionalSummary: 'Realtime systems engineer',
        currentRole: 'Senior Engineer',
        skills: ['TypeScript'],
        projects: [],
        achievements: [],
      },
    });

    expect(
      answerEngine.lastRequest?.profileContext?.lines.some((line) =>
        line.includes('Senior Engineer'),
      ),
    ).toBe(true);

    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000012',
      automatic: true,
      conversationMode: 'interview',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's1',
          text: question,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
      profileFacts: {
        personalizationEnabled: false,
        professionalSummary: 'Realtime systems engineer',
        currentRole: 'Senior Engineer',
        skills: [],
        projects: [],
        achievements: [],
      },
    });
    expect(answerEngine.lastRequest?.profileContext).toBeFalsy();
  });

  it('assembles a multi-segment logical question for M17 and covers the full problem', async () => {
    const detection = new FakeQuestionDetectionService();
    // Simulate a detector that only extracted the newest clause.
    detection.forceCompleteness = 'complete';
    const originalDetect = detection.detect.bind(detection);
    detection.detect = async (request) => {
      const result = await originalDetect(request);
      return {
        ...result,
        shouldSuggest: true,
        triggerType: 'question',
        utteranceCompleteness: 'complete',
        questionText: 'and what happens if one payment times out?',
      };
    };
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 900,
      detectionService: detection,
      answerEngine,
    });

    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000020',
      automatic: true,
      conversationMode: 'interview',
      responseStyle: 'concise',
      outputLanguage: 'en',
      currentTurnSegmentIds: ['s1', 's2', 's3'],
      segments: [
        {
          segmentId: 's1',
          text: 'How would you design distributed locking with Redis for payment retries,',
          finalizedAtMs: 1,
        },
        {
          segmentId: 's2',
          text: 'including idempotency keys and exactly-once style guarantees,',
          finalizedAtMs: 2,
        },
        {
          segmentId: 's3',
          text: 'and what happens if one payment times out?',
          finalizedAtMs: 3,
        },
      ],
    });

    expect(result.shouldSuggest).toBe(true);
    expect(answerEngine.lastRequest?.questionText).toContain('distributed locking');
    expect(answerEngine.lastRequest?.questionText).toContain('idempotency keys');
    expect(answerEngine.lastRequest?.questionText).toContain('one payment times out');
    expect(result.sourceQuestionText).toContain('distributed locking');
    expect(result.suggestedReply).toMatch(/idempotency|lock|timeout/i);
    expect(result.suggestedReply).toMatch(/exactly-once|at-least-once|trade-off/i);
  });

  it('skips answer generation when detection says no', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.autoSkip = true;
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 200,
      detectionService: detection,
      answerEngine,
    });

    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000011',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [{ segmentId: 's1', text: 'Just thinking out loud.', finalizedAtMs: 1 }],
    });
    expect(result.shouldSuggest).toBe(false);
    expect(answerEngine.lastRequest).toBeNull();
  });

  it('does not invoke M17 for incomplete automatic turns', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.forceCompleteness = 'incomplete';
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 200,
      detectionService: detection,
      answerEngine,
    });

    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000014',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'What would happen to the rest of the batch if',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(result.shouldSuggest).toBe(false);
    expect(result.utteranceCompleteness).toBe('incomplete');
    expect(answerEngine.lastRequest).toBeNull();
  });

  it('rejects manual answers for unfinished utterances', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.forceCompleteness = 'incomplete';
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 200,
      detectionService: detection,
      answerEngine,
    });

    await expect(
      service.generate({
        requestId: '00000000-0000-4000-8000-000000000015',
        automatic: false,
        conversationMode: 'general',
        responseStyle: 'concise',
        outputLanguage: 'en',
        segments: [
          {
            segmentId: 's1',
            text: 'What would happen to the rest of the batch if',
            finalizedAtMs: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_INSUFFICIENT_CONTEXT' });
    expect(answerEngine.lastRequest).toBeNull();
  });

  it('manual requests still answer when automatic detection would skip', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.autoSkip = true;
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 200,
      detectionService: detection,
      answerEngine,
    });

    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000012',
      automatic: false,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [{ segmentId: 's1', text: 'Please summarize the plan.', finalizedAtMs: 1 }],
    });
    expect(result.shouldSuggest).toBe(true);
    expect(answerEngine.lastRequest?.questionText).toContain('summarize');
  });

  it('uses an explicit meeting instruction as the question text without detection', async () => {
    const detection = new FakeQuestionDetectionService();
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 200,
      detectionService: detection,
      answerEngine,
    });

    const instruction = 'Summarize the available current-meeting discussion.';
    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000042',
      automatic: false,
      conversationMode: 'meeting',
      responseStyle: 'concise',
      outputLanguage: 'en',
      instruction,
      segments: [
        {
          segmentId: 's1',
          text: 'We agreed to ship Tuesday and Ada will own the docs by Friday.',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(result.shouldSuggest).toBe(true);
    expect(result.sourceQuestionText).toBe(instruction);
    expect(answerEngine.lastRequest?.questionText).toBe(instruction);
    expect(answerEngine.lastRequest?.conversationMode).toBe('meeting');
    expect(detection.lastRequest).toBeNull();
  });

  it('maps provider rate limits from the answer engine', async () => {
    const detection = new FakeQuestionDetectionService();
    const answerEngine = new FakeAnswerEngine();
    answerEngine.failWith = createAiProviderError('rate_limited');
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 200,
      detectionService: detection,
      answerEngine,
    });

    await expect(
      service.generate({
        requestId: '00000000-0000-4000-8000-000000000013',
        automatic: true,
        conversationMode: 'general',
        responseStyle: 'concise',
        outputLanguage: 'en',
        segments: [{ segmentId: 's1', text: 'What should we do next?', finalizedAtMs: 1 }],
      }),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_RATE_LIMITED' });
  });
});

describe('OpenAiAssistanceService', () => {
  it('requires an API key', () => {
    expect(() =>
      createOpenAiAssistanceService({
        apiKey: '',
        model: 'gpt-4.1-nano',
        requestTimeoutMs: 1000,
        maxOutputTokens: 200,
      }),
    ).toThrow(/not configured|configured/i);
  });

  it('runs detection then answer through the text provider', async () => {
    const create = vi.fn(
      async (body: { stream?: boolean; text?: { format?: { name?: string } } }) => {
        const name = body.text?.format?.name;
        const payload =
          name === 'question_detection_result'
            ? JSON.stringify({
                shouldSuggest: true,
                triggerType: 'request',
                questionText: 'Could you send the notes?',
                sourceSegmentId: 's1',
                responseLanguage: 'en',
                utteranceCompleteness: 'complete',
              })
            : JSON.stringify({
                answerText: 'I can follow up tomorrow.',
                responseLanguage: 'en',
                requiresPersonalization: false,
              });
        if (body.stream) {
          return (async function* () {
            yield { type: 'response.output_text.delta', delta: payload };
            yield {
              type: 'response.completed',
              response: { id: 'resp_test', model: 'gpt-4.1-nano', output_text: payload },
            };
          })();
        }
        return { output_text: payload };
      },
    );
    const service = createOpenAiAssistanceService({
      apiKey: 'test-key',
      model: 'gpt-4.1-nano',
      requestTimeoutMs: 5_000,
      maxOutputTokens: 200,
      client: { responses: { create } } as never,
    });

    const deltas: string[] = [];
    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000005',
      automatic: false,
      conversationMode: 'meeting',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [{ segmentId: 's1', text: 'Could you send the notes?', finalizedAtMs: 1 }],
      onAnswerDelta: (delta) => {
        deltas.push(delta);
      },
    });
    expect(result.shouldSuggest).toBe(true);
    expect(result.suggestedReply).toContain('follow up');
    expect(create).toHaveBeenCalledTimes(2);
    expect(deltas.join('')).toContain('follow up');
  });

  it('passes behavioral_interview mode into M17 without a second classification call', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.forceCompleteness = 'complete';
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 400,
      detectionService: detection,
      answerEngine,
    });

    const question = 'Tell me about a time you handled competing priorities.';
    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000021',
      automatic: true,
      conversationMode: 'behavioral_interview',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-behavioral',
          text: question,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
      profileFacts: {
        personalizationEnabled: true,
        professionalSummary: 'Engineer who balances delivery and support.',
        currentRole: 'Senior Engineer',
        skills: ['TypeScript'],
        projects: [
          {
            title: 'Support triage',
            description: 'Owned competing incident and feature work in one sprint.',
          },
        ],
        achievements: [],
      },
    });

    expect(detection.lastRequest?.conversationMode).toBe('behavioral_interview');
    expect(answerEngine.lastRequest?.conversationMode).toBe('behavioral_interview');
    expect(answerEngine.lastRequest?.questionText).toContain('competing priorities');
    expect(
      answerEngine.lastRequest?.profileContext?.lines.some((line) =>
        line.includes('Support triage'),
      ),
    ).toBe(true);
  });

  it('passes technical_interview mode into M17 and keeps behavioral mode isolated', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.forceCompleteness = 'complete';
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 400,
      detectionService: detection,
      answerEngine,
    });

    const technicalQuestion = 'What is the difference between SQL and NoSQL databases?';
    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000031',
      automatic: true,
      conversationMode: 'technical_interview',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-technical',
          text: technicalQuestion,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
      profileFacts: {
        personalizationEnabled: false,
        skills: ['PostgreSQL'],
        projects: [],
        achievements: [],
      },
    });

    expect(detection.lastRequest?.conversationMode).toBe('technical_interview');
    expect(answerEngine.lastRequest?.conversationMode).toBe('technical_interview');
    expect(answerEngine.lastRequest?.questionText).toContain('SQL and NoSQL');
    expect(answerEngine.lastRequest?.profileContext).toBeFalsy();

    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000032',
      automatic: false,
      conversationMode: 'behavioral_interview',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-behavioral-2',
          text: 'Tell me about a time you took ownership of a challenging project.',
          language: 'en',
          finalizedAtMs: 2,
        },
      ],
    });

    expect(answerEngine.lastRequest?.conversationMode).toBe('behavioral_interview');
    expect(answerEngine.lastRequest?.questionText).toContain('took ownership');
  });

  it('passes system_design mode into M17 and isolates technical/behavioral policies', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.forceCompleteness = 'complete';
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 900,
      detectionService: detection,
      answerEngine,
    });

    const designQuestion = 'Design a URL shortener.';
    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000041',
      automatic: true,
      conversationMode: 'system_design',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-design',
          text: designQuestion,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
      profileFacts: {
        personalizationEnabled: false,
        skills: ['Redis'],
        projects: [],
        achievements: [],
      },
    });

    expect(detection.lastRequest?.conversationMode).toBe('system_design');
    expect(answerEngine.lastRequest?.conversationMode).toBe('system_design');
    expect(answerEngine.lastRequest?.questionText).toContain('URL shortener');
    expect(answerEngine.lastRequest?.profileContext).toBeFalsy();

    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000042',
      automatic: false,
      conversationMode: 'technical_interview',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-tech-2',
          text: 'Explain how garbage collection works.',
          language: 'en',
          finalizedAtMs: 2,
        },
      ],
    });
    expect(answerEngine.lastRequest?.conversationMode).toBe('technical_interview');
  });

  it('passes coding mode into M17 and isolates prior interview modes', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.forceCompleteness = 'complete';
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 600,
      detectionService: detection,
      answerEngine,
    });

    const codingQuestion = 'Find two numbers in an array that add up to a target.';
    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000051',
      automatic: true,
      conversationMode: 'coding',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-coding',
          text: codingQuestion,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
      profileFacts: {
        personalizationEnabled: false,
        skills: ['Python'],
        projects: [],
        achievements: [],
      },
    });

    expect(detection.lastRequest?.conversationMode).toBe('coding');
    expect(answerEngine.lastRequest?.conversationMode).toBe('coding');
    expect(answerEngine.lastRequest?.questionText).toContain('add up to a target');
    expect(answerEngine.lastRequest?.profileContext).toBeFalsy();

    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000052',
      automatic: false,
      conversationMode: 'system_design',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-design-2',
          text: 'Design a rate limiter.',
          language: 'en',
          finalizedAtMs: 2,
        },
      ],
    });
    expect(answerEngine.lastRequest?.conversationMode).toBe('system_design');
  });

  it('passes debugging mode into M17 and isolates coding mode', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.forceCompleteness = 'complete';
    const answerEngine = new FakeAnswerEngine();
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 600,
      detectionService: detection,
      answerEngine,
    });

    const debugQuestion = 'Explain an IndexError caused by an off-by-one loop.';
    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000061',
      automatic: true,
      conversationMode: 'debugging',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-debug',
          text: debugQuestion,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
      profileFacts: {
        personalizationEnabled: false,
        skills: ['Python'],
        projects: [],
        achievements: [],
      },
    });

    expect(detection.lastRequest?.conversationMode).toBe('debugging');
    expect(answerEngine.lastRequest?.conversationMode).toBe('debugging');
    expect(answerEngine.lastRequest?.questionText).toContain('IndexError');
    expect(answerEngine.lastRequest?.profileContext).toBeFalsy();

    await service.generate({
      requestId: '00000000-0000-4000-8000-000000000062',
      automatic: false,
      conversationMode: 'coding',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 's-coding-2',
          text: 'Reverse a linked list.',
          language: 'en',
          finalizedAtMs: 2,
        },
      ],
    });
    expect(answerEngine.lastRequest?.conversationMode).toBe('coding');
  });

  it('cancels an in-flight answer when abortSignal fires during generation', async () => {
    const detection = new FakeQuestionDetectionService();
    detection.forceCompleteness = 'complete';
    const answerEngine = new FakeAnswerEngine();
    answerEngine.delayMs = 500;
    const service = createConversationAssistanceService({
      textProvider: new FakeTextModelProvider(),
      maxOutputTokens: 200,
      detectionService: detection,
      answerEngine,
    });

    const controller = new AbortController();
    const pending = service.generate({
      requestId: '00000000-0000-4000-8000-000000000070',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      abortSignal: controller.signal,
      segments: [
        {
          segmentId: 's-cancel',
          text: 'What is HTTP?',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    controller.abort();

    await expect(pending).rejects.toMatchObject({ code: 'ASSISTANCE_CANCELLED' });
  });
});
