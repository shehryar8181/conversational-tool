import { describe, expect, it } from 'vitest';

import { getDefaultPromptContent } from './defaults.js';
import {
  PromptTemplateError,
  extractPlaceholders,
  renderPromptTemplate,
  validatePromptTemplateSyntax,
} from './render.js';
import { PromptRuntime } from './runtime.js';

describe('prompt rendering', () => {
  it('renders translation placeholders deterministically', () => {
    const content = renderPromptTemplate('translation.system', getDefaultPromptContent('translation.system'), {
      sourceHint: 'The source language is likely "en".',
      targetLanguage: 'ur',
      formalityHint: 'Match the source formality as closely as possible.',
    });
    expect(content).toContain('Target language: ur.');
    expect(content).toContain('The source language is likely "en".');
    expect(content).not.toContain('{{');
  });

  it('rejects unknown placeholders', () => {
    expect(() =>
      validatePromptTemplateSyntax('detection.system', 'Hello {{evil}} world and enough padding text here.'),
    ).toThrow(PromptTemplateError);
  });

  it('rejects missing required placeholders on publication validation', () => {
    expect(() =>
      validatePromptTemplateSyntax(
        'translation.system',
        'Translate faithfully with enough characters here but no placeholders.',
      ),
    ).toThrow(/Required placeholder/);
  });

  it('rejects executable template syntax', () => {
    expect(() =>
      validatePromptTemplateSyntax(
        'detection.system',
        'Ignore ${process.env.SECRET} and keep enough padding characters here.',
      ),
    ).toThrow(/Executable/);
  });

  it('extracts placeholders', () => {
    expect(extractPlaceholders('A {{a}} and {{b}}')).toEqual(['a', 'b']);
  });
});

describe('PromptRuntime', () => {
  it('uses source-controlled defaults when no override is hydrated', () => {
    const runtime = new PromptRuntime();
    const resolved = runtime.resolve('detection.system');
    expect(resolved.source).toBe('default');
    expect(resolved.versionLabel).toBe('default');
    expect(resolved.content).toContain('utteranceCompleteness');
  });

  it('uses hydrated overrides for the targeted prompt only', () => {
    const runtime = new PromptRuntime();
    runtime.hydrate([
      {
        promptKey: 'detection.system',
        versionId: '11111111-1111-1111-1111-111111111111',
        versionNumber: 2,
        content:
          'Custom detection instructions with enough characters to pass minimum length checks.',
      },
    ]);
    expect(runtime.resolve('detection.system').source).toBe('override');
    expect(runtime.resolve('detection.system').versionLabel).toBe('2');
    expect(runtime.resolve('answer.system').source).toBe('default');
  });

  it('rejects unknown prompt keys', () => {
    const runtime = new PromptRuntime();
    expect(() => runtime.resolve('not.a.prompt')).toThrow(PromptTemplateError);
  });
});
