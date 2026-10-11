import { describe, expect, it, vi } from 'vitest';

import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import { createAnswerEngine } from './answer-service.js';
import {
  HUMANIZATION_EVAL_CASES,
  HUMANIZATION_POLICY,
  buildModeHumanizationGuidance,
  buildStyleHumanizationGuidance,
  containsDiscouragedFiller,
  looksOverlyTemplated,
} from './humanization-policy.js';
import { buildAnswerInput, buildAnswerInstructions } from './prompt.js';

describe('humanization policy (M18)', () => {
  it('is embedded in the single answer-generation system instructions', () => {
    const instructions = buildAnswerInstructions();
    expect(instructions).toContain(HUMANIZATION_POLICY.slice(0, 40));
    expect(instructions).toMatch(/avoid empty filler/i);
    expect(instructions).toMatch(/never invent the user's experience/i);
    expect(instructions).toMatch(/untrusted/i);
  });

  it('keeps style guidance conversational and distinct', () => {
    expect(buildStyleHumanizationGuidance('concise')).toMatch(/minimal unnecessary detail/i);
    expect(buildStyleHumanizationGuidance('balanced')).toMatch(/natural conversational length/i);
    expect(buildStyleHumanizationGuidance('detailed')).toMatch(/useful depth/i);
    expect(buildModeHumanizationGuidance('interview')).toMatch(/interview/i);
  });

  it('puts style/mode guidance in the user input, not a second rewrite step', () => {
    const input = buildAnswerInput({
      requestId: '00000000-0000-4000-8000-000000000001',
      questionId: '00000000-0000-4000-8000-000000000002',
      questionText: 'What is HTTP?',
      triggerType: 'question',
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [{ segmentId: 's1', text: 'What is HTTP?', finalizedAtMs: 1 }],
    });
    expect(input).toContain('Style: concise');
    expect(input).toMatch(/do not add a second rewritten draft/i);
    expect(input).toContain('What is HTTP?');
  });

  it('flags discouraged filler and rigid templates without rewriting answers', () => {
    expect(containsDiscouragedFiller('Great question! HTTP is a protocol.')).toBe(true);
    expect(containsDiscouragedFiller('HTTP stands for Hypertext Transfer Protocol.')).toBe(false);
    expect(looksOverlyTemplated('### Answer\n### Details\nShort text')).toBe(true);
    expect(
      looksOverlyTemplated('Authentication verifies identity; authorization checks permissions.'),
    ).toBe(false);
  });

  it('evaluates representative good vs bad mock answers', () => {
    for (const fixture of HUMANIZATION_EVAL_CASES) {
      expect(containsDiscouragedFiller(fixture.goodAnswer)).toBe(false);
      expect(looksOverlyTemplated(fixture.goodAnswer)).toBe(false);
      expect(
        containsDiscouragedFiller(fixture.badAnswer) || looksOverlyTemplated(fixture.badAnswer),
      ).toBe(true);
    }
  });

  it('preserves personal-experience placeholders rather than fabricating history', () => {
    const personal = HUMANIZATION_EVAL_CASES.find((item) => item.id === 'personal-experience');
    expect(personal).toBeTruthy();
    expect(personal!.goodAnswer).toMatch(/\[describe a relevant project\]/);
    expect(personal!.badAnswer).toMatch(/previous company|37%/i);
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
