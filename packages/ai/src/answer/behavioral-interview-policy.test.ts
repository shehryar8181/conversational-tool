import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';
import { selectProfileContext, type UserProfileFacts } from './profile-context.js';
import {
  buildBehavioralInterviewGuidance,
  classifyBehavioralCategory,
  hasUsableBehavioralProfileFacts,
  isBehavioralQuestion,
} from './behavioral-interview-policy.js';

const BASE_REQUEST = {
  questionId: '00000000-0000-4000-8000-000000000001',
  requestId: '00000000-0000-4000-8000-000000000002',
  triggerType: 'question' as const,
  responseStyle: 'balanced' as const,
  outputLanguage: 'same' as const,
  segments: [
    {
      segmentId: 's1',
      text: 'Tell me about a time you handled a conflict at work.',
      language: 'en',
      finalizedAtMs: 1,
    },
  ],
};

const RICH_PROFILE: UserProfileFacts = {
  personalizationEnabled: true,
  professionalSummary: 'Backend engineer who owns realtime delivery.',
  currentRole: 'Senior Engineer',
  industry: 'Developer tools',
  skills: ['TypeScript', 'Redis'],
  projects: [
    {
      title: 'Realtime bridge',
      description: 'Led PCM audio relay work and resolved a partner disagreement on framing.',
    },
  ],
  achievements: ['Unblocked a cross-team release by clarifying ownership'],
  education: null,
  goals: null,
};

describe('behavioral interview policy (M20)', () => {
  it('recognizes common behavioral prompts and categories', () => {
    expect(isBehavioralQuestion('Tell me about a time you handled a conflict at work.')).toBe(true);
    expect(classifyBehavioralCategory('Tell me about a time you handled a conflict at work.')).toBe(
      'conflict_collaboration',
    );
    expect(
      classifyBehavioralCategory('Describe a time you took ownership of a challenging project.'),
    ).toBe('leadership_ownership');
    expect(
      classifyBehavioralCategory('Tell me about a mistake you made and what you learned from it.'),
    ).toBe('failure_mistake');
    expect(
      classifyBehavioralCategory('Give me an example of how you handled competing priorities.'),
    ).toBe('prioritization');
  });

  it('does not treat ordinary factual questions as behavioral', () => {
    expect(isBehavioralQuestion('What is the capital of France?')).toBe(false);
    expect(isBehavioralQuestion('Explain how Redis locks work.')).toBe(false);
    expect(isBehavioralQuestion('What is Big-O of binary search?')).toBe(false);
    expect(
      buildBehavioralInterviewGuidance({
        questionText: 'What is the capital of France?',
      }),
    ).toBeNull();
  });

  it('applies STAR guidance only for behavioral questions in behavioral mode', () => {
    const behavioral = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'behavioral_interview',
      questionText: 'Tell me about a time you handled a conflict at work.',
      profileContext: {
        categories: ['projects', 'achievements'],
        lines: [
          'Project (user-provided): Realtime bridge — Led PCM audio relay work.',
          'Achievement/responsibility (user-provided): Unblocked a cross-team release',
        ],
        estimatedChars: 120,
      },
    });
    expect(behavioral).toMatch(/Behavioral interview policy/i);
    expect(behavioral).toMatch(/STAR/i);
    expect(behavioral).toMatch(/Never invent/i);
    expect(behavioral).toMatch(/do not force four visible headings/i);
    expect(behavioral).toMatch(/flexible STAR/i);

    const factualInBehavioralMode = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'behavioral_interview',
      questionText: 'What is the capital of France?',
      segments: [
        {
          segmentId: 's1',
          text: 'What is the capital of France?',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(factualInBehavioralMode).not.toMatch(/Behavioral interview policy/i);
    expect(factualInBehavioralMode).toMatch(/not a personal-experience prompt/i);

    const generalMode = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'general',
      questionText: 'Tell me about a time you handled a conflict at work.',
    });
    expect(generalMode).not.toMatch(/Behavioral interview policy/i);
  });

  it('uses an honest template when personal facts are insufficient', () => {
    const guidance = buildBehavioralInterviewGuidance({
      questionText: 'Tell me about a time you disagreed with a teammate.',
      profileContext: {
        lines: ['Skills (user-provided; not proof of specific project ownership): TypeScript'],
      },
    });
    expect(guidance).toMatch(/Insufficient personal experience/i);
    expect(guidance).toMatch(/\[describe the actual challenge\]/);
    expect(guidance).toMatch(/requiresPersonalization=true/);
    expect(hasUsableBehavioralProfileFacts({ lines: ['Skills (user-provided): TypeScript'] })).toBe(
      false,
    );
  });

  it('grounds STAR guidance in usable profile facts without inventing outcomes', () => {
    const guidance = buildBehavioralInterviewGuidance({
      questionText: 'Describe a challenging project and your role in it.',
      profileContext: {
        lines: [
          'Professional summary (user-provided): Backend engineer',
          'Project (user-provided): Realtime bridge — Built desktop PCM relay',
        ],
      },
    });
    expect(guidance).toMatch(/ground the example only in those facts/i);
    expect(guidance).toMatch(/bracketed placeholder/);
    expect(guidance).not.toMatch(/Insufficient personal experience/);
  });

  it('preserves multi-part behavioral requirements in the prompt', () => {
    const question =
      'Tell me about a time you made a mistake at work, how you fixed it, and what you learned.';
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'behavioral_interview',
      questionText: question,
      segments: [
        {
          segmentId: 's1',
          text: question,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).toContain(question);
    expect(input).toMatch(/STAR/i);
    expect(input).toMatch(/Answer depth tier: explanatory/);
  });

  it('selects background/projects/achievements for behavioral questions when personalization is on', () => {
    const selected = selectProfileContext(
      RICH_PROFILE,
      'Tell me about a time you handled a conflict at work.',
    );
    expect(selected).not.toBeNull();
    expect(selected?.categories).toEqual(
      expect.arrayContaining(['background', 'projects', 'achievements']),
    );
    expect(selected?.lines.some((line) => line.includes('Realtime bridge'))).toBe(true);
    // Skills alone must not be the only usable behavioral evidence path.
    expect(hasUsableBehavioralProfileFacts(selected)).toBe(true);
  });

  it('does not attach profile content when personalization is disabled', () => {
    expect(
      selectProfileContext(
        { ...RICH_PROFILE, personalizationEnabled: false },
        'Tell me about a time you took ownership of a challenging project.',
      ),
    ).toBeNull();
  });

  it('does not treat skills-only profiles as usable behavioral experience', () => {
    const selected = selectProfileContext(
      {
        personalizationEnabled: true,
        skills: ['Leadership', 'Communication'],
        projects: [],
        achievements: [],
      },
      'Describe a time you led a team through a conflict.',
    );
    // Background/projects/achievements categories may be requested, but lines may be skills-only
    // or null if nothing else exists — either way, skills are not proof of leadership.
    if (selected) {
      expect(hasUsableBehavioralProfileFacts(selected)).toBe(false);
    }
    const guidance = buildBehavioralInterviewGuidance({
      questionText: 'Describe a time you led a team through a conflict.',
      profileContext: selected,
    });
    expect(guidance).toMatch(/Insufficient personal experience|Do NOT invent/i);
  });

  it('keeps response-style guidance meaningful alongside STAR policy', () => {
    const concise = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'behavioral_interview',
      responseStyle: 'concise',
      questionText: 'Give me an example of when you took initiative.',
    });
    expect(concise).toMatch(/Style: concise|direct answer first/i);
    expect(concise).toMatch(/Behavioral interview policy/i);
  });
});
