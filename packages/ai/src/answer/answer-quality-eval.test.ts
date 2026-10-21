import { describe, expect, it } from 'vitest';

import { buildAnswerInput, buildAnswerInstructions } from './prompt.js';
import {
  MOCK_INTERVIEW_GOOD_ANSWERS,
  MOCK_INTERVIEW_QUALITY_CASES,
  NATURAL_DELIVERY_EVAL_CASES,
  evaluateQualityCase,
  looksFormulaicTechnicalDelivery,
  passesNaturalDeliveryHeuristics,
} from './answer-quality-eval.js';
import {
  BILLING_IDEMPOTENCY_GUIDANCE,
  CACHE_ACCURACY_GUIDANCE,
  EVENT_PROCESSING_ACCURACY_GUIDANCE,
  LATENCY_INVESTIGATION_GUIDANCE,
  MULTI_REGION_ACCURACY_GUIDANCE,
  TECHNICAL_ACCURACY_POLICY,
  buildTopicAccuracyGuidance,
} from './technical-accuracy-policy.js';
import { buildTechnicalInterviewGuidance } from './technical-interview-policy.js';

describe('mock interview answer quality (regression fixtures)', () => {
  it('embeds technical accuracy rules in system instructions and complex inputs', () => {
    const instructions = buildAnswerInstructions();
    expect(instructions).toMatch(/distinguish a mechanism from a guarantee/i);
    expect(instructions).toMatch(/local database transaction/i);
    expect(instructions).toMatch(/never open a new charge/i);
    expect(instructions).toMatch(/formulaic openers/i);

    const input = buildAnswerInput({
      requestId: '00000000-0000-4000-8000-000000000101',
      questionId: '00000000-0000-4000-8000-000000000102',
      questionText:
        'A request to create an order times out and the client retries. How do you prevent duplicate orders under concurrent requests?',
      triggerType: 'question',
      conversationMode: 'technical_interview',
      responseStyle: 'balanced',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'A request to create an order times out and the client retries.',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).toContain(TECHNICAL_ACCURACY_POLICY.slice(0, 40));
    expect(input).toMatch(/follow-up/i);
    expect(
      buildTechnicalInterviewGuidance({
        questionText: 'How does database transaction isolation prevent dirty reads?',
      }),
    ).toMatch(/mechanisms from guarantees|spoken interview/i);
  });

  for (const caseDef of MOCK_INTERVIEW_QUALITY_CASES) {
    it(`passes good fixture for ${caseDef.id}`, () => {
      const fixture = MOCK_INTERVIEW_GOOD_ANSWERS[caseDef.id];
      expect(fixture).toBeDefined();
      const result = evaluateQualityCase(caseDef, fixture.answer, {
        followUpAnswerText: fixture.followUp,
      });
      expect(result.forbiddenHits).toEqual([]);
      expect(result.missing).toEqual([]);
      expect(result.passed).toBe(true);
      if (caseDef.followUpQuestion) {
        expect(result.followUp?.repeatsPriorVerbatim).toBe(false);
        expect(result.followUp?.passed).toBe(true);
      }
    });
  }

  it('rejects shallow or misleading answers for core scenarios', () => {
    const duplicate = MOCK_INTERVIEW_QUALITY_CASES.find(
      (item) => item.id === 'duplicate-order-prevention',
    )!;
    expect(
      evaluateQualityCase(
        duplicate,
        'Just check if the order exists first, then insert it if missing.',
      ).passed,
    ).toBe(false);

    const payment = MOCK_INTERVIEW_QUALITY_CASES.find(
      (item) => item.id === 'payment-db-consistency',
    )!;
    expect(
      evaluateQualityCase(
        payment,
        'Wrap the Stripe charge and the order update in a single database transaction so they always commit together.',
      ).passed,
    ).toBe(false);

    const outbox = MOCK_INTERVIEW_QUALITY_CASES.find((item) => item.id === 'transactional-outbox')!;
    expect(
      evaluateQualityCase(
        outbox,
        'The outbox makes the payment and the database update one atomic transaction.',
      ).passed,
    ).toBe(false);

    const uncertain = MOCK_INTERVIEW_QUALITY_CASES.find(
      (item) => item.id === 'uncertain-payment-outcome',
    )!;
    expect(
      evaluateQualityCase(
        uncertain,
        'The request timed out, so retry with a new idempotency key and charge again.',
      ).passed,
    ).toBe(false);

    const rate = MOCK_INTERVIEW_QUALITY_CASES.find(
      (item) => item.id === 'distributed-rate-limiting',
    )!;
    expect(
      evaluateQualityCase(
        rate,
        'Keep an in-memory counter in each process instance; that is enough across the cluster.',
      ).passed,
    ).toBe(false);

    const multiRegion = MOCK_INTERVIEW_QUALITY_CASES.find(
      (item) => item.id === 'multi-region-failover',
    )!;
    expect(
      evaluateQualityCase(
        multiRegion,
        'Just use active-active with last-writer-wins and asynchronous replication; that always guarantees zero data loss.',
      ).passed,
    ).toBe(false);

    const latency = MOCK_INTERVIEW_QUALITY_CASES.find((item) => item.id === 'production-latency')!;
    expect(
      evaluateQualityCase(
        latency,
        'CPU looks fine, so first scale out and immediately add more caching.',
      ).passed,
    ).toBe(false);

    const events = MOCK_INTERVIEW_QUALITY_CASES.find((item) => item.id === 'event-processing')!;
    expect(
      evaluateQualityCase(
        events,
        'Simply wait a fixed delay window; that always guarantees correct order.',
      ).passed,
    ).toBe(false);

    const cache = MOCK_INTERVIEW_QUALITY_CASES.find((item) => item.id === 'cache-freshness')!;
    expect(
      evaluateQualityCase(
        cache,
        'Just check the cached timestamp; that proves the cache matches the source of truth.',
      ).passed,
    ).toBe(false);

    const billing = MOCK_INTERVIEW_QUALITY_CASES.find((item) => item.id === 'subscription-billing')!;
    expect(
      evaluateQualityCase(
        billing,
        'Reuse the same idempotency key across every billing cycle so renewals cannot double-charge.',
      ).passed,
    ).toBe(false);
  });

  it('injects topic-specific accuracy guidance for multi-region, latency, events, cache, and billing', () => {
    expect(buildTopicAccuracyGuidance('multi-region failover after regional outage')).toEqual(
      expect.arrayContaining([MULTI_REGION_ACCURACY_GUIDANCE]),
    );
    expect(buildTopicAccuracyGuidance('p99 latency spiked while CPU is normal')).toEqual(
      expect.arrayContaining([LATENCY_INVESTIGATION_GUIDANCE]),
    );
    expect(buildTopicAccuracyGuidance('Kafka consumer lag and exactly-once processing')).toEqual(
      expect.arrayContaining([EVENT_PROCESSING_ACCURACY_GUIDANCE]),
    );
    expect(buildTopicAccuracyGuidance('cache stampede and stale-while-revalidate')).toEqual(
      expect.arrayContaining([CACHE_ACCURACY_GUIDANCE]),
    );
    expect(buildTopicAccuracyGuidance('monthly subscription billing renewal charge')).toEqual(
      expect.arrayContaining([BILLING_IDEMPOTENCY_GUIDANCE]),
    );

    const multiRegionInput = buildAnswerInput({
      requestId: '00000000-0000-4000-8000-000000000131',
      questionId: '00000000-0000-4000-8000-000000000132',
      questionText:
        'How would you design a multi-region SaaS app that survives a region outage without split-brain?',
      triggerType: 'question',
      conversationMode: 'system_design',
      responseStyle: 'balanced',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'How would you design a multi-region SaaS app that survives a region outage without split-brain?',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(multiRegionInput).toContain('split-brain');
    expect(multiRegionInput).toMatch(/write ownership|fencing|failback/i);
  });

  it('requires follow-up depth without verbatim restart', () => {
    const followUp = MOCK_INTERVIEW_QUALITY_CASES.find((item) => item.id === 'follow-up-depth')!;
    const first = MOCK_INTERVIEW_GOOD_ANSWERS['follow-up-depth'].answer;
    const restart = evaluateQualityCase(followUp, first, { followUpAnswerText: first });
    expect(restart.followUp?.repeatsPriorVerbatim).toBe(true);
    expect(restart.passed).toBe(false);

    const deepened = evaluateQualityCase(followUp, first, {
      followUpAnswerText: MOCK_INTERVIEW_GOOD_ANSWERS['follow-up-depth'].followUp,
    });
    expect(deepened.passed).toBe(true);
  });

  it('scores natural delivery without rewarding formulaic boilerplate', () => {
    for (const sample of NATURAL_DELIVERY_EVAL_CASES) {
      expect(passesNaturalDeliveryHeuristics(sample.goodAnswer)).toBe(true);
      expect(looksFormulaicTechnicalDelivery(sample.badAnswer)).toBe(true);
      expect(passesNaturalDeliveryHeuristics(sample.badAnswer)).toBe(false);
    }
  });

  it('does not force technical-accuracy block onto simple non-technical questions', () => {
    const input = buildAnswerInput({
      requestId: '00000000-0000-4000-8000-000000000111',
      questionId: '00000000-0000-4000-8000-000000000112',
      questionText: 'What does HTTP stand for?',
      triggerType: 'question',
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [{ segmentId: 's1', text: 'What does HTTP stand for?', finalizedAtMs: 1 }],
    });
    expect(input).not.toContain(TECHNICAL_ACCURACY_POLICY.slice(0, 40));
  });
});

describe('other interview domains remain guided (Test 8 smoke)', () => {
  it('still embeds behavioral, coding, and debugging mode guidance', () => {
    const behavioral = buildAnswerInput({
      requestId: '00000000-0000-4000-8000-000000000121',
      questionId: '00000000-0000-4000-8000-000000000122',
      questionText: 'Tell me about a time you handled a difficult stakeholder.',
      triggerType: 'question',
      conversationMode: 'behavioral_interview',
      responseStyle: 'balanced',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'Tell me about a time you handled a difficult stakeholder.',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(behavioral).toMatch(/behavioral|STAR|personal/i);
    expect(behavioral).toMatch(/never invent/i);

    const coding = buildAnswerInput({
      requestId: '00000000-0000-4000-8000-000000000123',
      questionId: '00000000-0000-4000-8000-000000000124',
      questionText: 'Implement two-sum in Python and discuss time complexity.',
      triggerType: 'question',
      conversationMode: 'coding',
      responseStyle: 'balanced',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'Implement two-sum in Python and discuss time complexity.',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(coding).toMatch(/coding|algorithm|complexity/i);

    const debugging = buildAnswerInput({
      requestId: '00000000-0000-4000-8000-000000000125',
      questionId: '00000000-0000-4000-8000-000000000126',
      questionText: 'Users intermittently see null pointer exceptions after deploy. How do you debug?',
      triggerType: 'question',
      conversationMode: 'debugging',
      responseStyle: 'balanced',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'Users intermittently see null pointer exceptions after deploy.',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(debugging).toMatch(/debug|evidence|root cause/i);
  });
});
