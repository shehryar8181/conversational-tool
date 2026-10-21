import { describe, expect, it, vi } from 'vitest';

import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import { evaluateDistributedLockingIdempotencyCoverage } from './answer-completeness-eval.js';
import { createAnswerEngine } from './answer-service.js';
import {
  HUMANIZATION_EVAL_CASES,
  HUMANIZATION_POLICY,
  buildLanguageHumanizationGuidance,
  buildModeHumanizationGuidance,
  buildStyleHumanizationGuidance,
  containsDiscouragedFiller,
  containsRepetitiveCloser,
  looksLikeInventedPersonalHistory,
  looksLikeQuestionRestatement,
  looksOverlyTemplated,
  passesHumanizationHeuristics,
} from './humanization-policy.js';
import { buildAnswerInput, buildAnswerInstructions } from './prompt.js';

describe('humanization policy (M18)', () => {
  it('is embedded in the single answer-generation system instructions', () => {
    const instructions = buildAnswerInstructions();
    expect(instructions).toContain(HUMANIZATION_POLICY.slice(0, 40));
    expect(instructions).toMatch(/avoid empty filler/i);
    expect(instructions).toMatch(/never invent the user's experience/i);
    expect(instructions).toMatch(/never strip required technical depth/i);
    expect(instructions).toMatch(/untrusted/i);
    expect(instructions).toMatch(/do not force english/i);
  });

  it('keeps style and mode guidance conversational and distinct', () => {
    expect(buildStyleHumanizationGuidance('concise')).toMatch(/direct answer first/i);
    expect(buildStyleHumanizationGuidance('balanced')).toMatch(/natural explanation/i);
    expect(buildStyleHumanizationGuidance('detailed')).toMatch(/trade-offs/i);
    expect(buildStyleHumanizationGuidance('concise', 'complex')).toMatch(/dense coverage/i);
    expect(buildModeHumanizationGuidance('interview')).toMatch(/interview/i);
    expect(buildModeHumanizationGuidance('behavioral_interview')).toMatch(/behavioral_interview/i);
    expect(buildModeHumanizationGuidance('behavioral_interview')).toMatch(/STAR/i);
    expect(buildModeHumanizationGuidance('technical_interview')).toMatch(/technical_interview/i);
    expect(buildModeHumanizationGuidance('technical_interview')).toMatch(/mechanisms/i);
    expect(buildModeHumanizationGuidance('system_design')).toMatch(/system_design/i);
    expect(buildModeHumanizationGuidance('system_design')).toMatch(/architecture/i);
    expect(buildModeHumanizationGuidance('coding')).toMatch(/\bcoding\b/i);
    expect(buildModeHumanizationGuidance('coding')).toMatch(/algorithm|fenced code/i);
    expect(buildModeHumanizationGuidance('debugging')).toMatch(/\bdebugging\b/i);
    expect(buildModeHumanizationGuidance('debugging')).toMatch(/root cause|evidence/i);
    expect(buildModeHumanizationGuidance('client_call', 'complex')).toMatch(
      /do not sacrifice correctness/i,
    );
  });

  it('adds reply-language guidance without inventing detection', () => {
    expect(buildLanguageHumanizationGuidance('same', 'ur')).toMatch(/same as conversation/i);
    expect(buildLanguageHumanizationGuidance('same', 'ur')).toMatch(/ur/);
    expect(buildLanguageHumanizationGuidance('same')).toMatch(/do not invent detected-language/i);
    expect(buildLanguageHumanizationGuidance('en')).toMatch(/Reply language preference: en/);
  });

  it('puts style/mode/language guidance in the user input, not a second rewrite step', () => {
    const input = buildAnswerInput({
      requestId: '00000000-0000-4000-8000-000000000001',
      questionId: '00000000-0000-4000-8000-000000000002',
      questionText: 'What is HTTP?',
      triggerType: 'question',
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      languageHint: 'en',
      segments: [{ segmentId: 's1', text: 'What is HTTP?', finalizedAtMs: 1 }],
    });
    expect(input).toContain('Style: concise');
    expect(input).toMatch(/Reply language: same as conversation/i);
    expect(input).toMatch(/do not add a second rewritten draft/i);
    expect(input).toContain('What is HTTP?');
  });

  it('flags discouraged filler, templates, restatements, and closers without rewriting', () => {
    expect(containsDiscouragedFiller('Great question! HTTP is a protocol.')).toBe(true);
    expect(containsDiscouragedFiller('HTTP stands for Hypertext Transfer Protocol.')).toBe(false);
    expect(looksOverlyTemplated('### Answer\n### Details\nShort text')).toBe(true);
    expect(
      looksOverlyTemplated('Authentication verifies identity; authorization checks permissions.'),
    ).toBe(false);
    expect(
      looksLikeQuestionRestatement('So you are asking whether we should cache this? Yes.'),
    ).toBe(true);
    expect(containsRepetitiveCloser('Caching can help. Hope that helps!')).toBe(true);
    expect(
      looksLikeInventedPersonalHistory('At my previous company I led a 40-person migration.'),
    ).toBe(true);
    expect(
      looksLikeInventedPersonalHistory(
        'I can share [describe a relevant project] under a tight deadline.',
      ),
    ).toBe(false);
  });

  it('evaluates representative good vs bad mock answers across styles and languages', () => {
    expect(HUMANIZATION_EVAL_CASES.map((item) => item.id)).toEqual(
      expect.arrayContaining([
        'simple-factual',
        'short-explanation',
        'multi-part-technical',
        'complex-architecture',
        'natural-technical-delivery',
        'personal-experience',
        'uncertainty',
        'ambiguous-assumption',
        'non-english',
        'mixed-language',
      ]),
    );
    for (const fixture of HUMANIZATION_EVAL_CASES) {
      expect(passesHumanizationHeuristics(fixture.goodAnswer)).toBe(true);
      expect(passesHumanizationHeuristics(fixture.badAnswer)).toBe(false);
    }
  });

  it('keeps complex architecture wording natural without dropping correctness limits', () => {
    const complex = HUMANIZATION_EVAL_CASES.find((item) => item.id === 'complex-architecture');
    expect(complex).toBeTruthy();
    expect(passesHumanizationHeuristics(complex!.goodAnswer)).toBe(true);
    const coverage = evaluateDistributedLockingIdempotencyCoverage(complex!.goodAnswer);
    expect(coverage.hit).toEqual(
      expect.arrayContaining([
        'operation_identity',
        'atomic_coordination',
        'lock_expiry_stale_worker',
        'provider_idempotency',
        'guarantee_limits',
      ]),
    );
  });

  it('preserves personal-experience placeholders rather than fabricating history', () => {
    const personal = HUMANIZATION_EVAL_CASES.find((item) => item.id === 'personal-experience');
    expect(personal).toBeTruthy();
    expect(personal!.goodAnswer).toMatch(/\[describe a relevant project\]/);
    expect(looksLikeInventedPersonalHistory(personal!.badAnswer)).toBe(true);
    expect(containsDiscouragedFiller(personal!.badAnswer)).toBe(true);
  });

  it('does not add a second provider call on the default answer path', async () => {
    const textProvider = new FakeTextModelProvider();
    const generate = vi.spyOn(textProvider, 'generate');
    textProvider.responseText = JSON.stringify({
      answerText: 'Authentication verifies who you are; authorization decides what you can do.',
      responseLanguage: 'en',
      requiresPersonalization: false,
    });
    const engine = createAnswerEngine({ textProvider, maxOutputTokens: 200 });
    await engine.generate({
      requestId: '00000000-0000-4000-8000-000000000011',
      questionId: '00000000-0000-4000-8000-000000000012',
      questionText: 'What is the difference between authentication and authorization?',
      triggerType: 'question',
      conversationMode: 'general',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      languageHint: 'en',
      segments: [
        {
          segmentId: 'seg-1',
          text: 'What is the difference between authentication and authorization?',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(textProvider.lastRequest?.instructions).toMatch(/Humanization/i);
    expect(textProvider.lastRequest?.operationId).toContain(':answer');
  });
});
