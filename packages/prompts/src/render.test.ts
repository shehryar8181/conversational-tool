import { describe, expect, it } from 'vitest';

import { getDefaultPromptContent } from './defaults.js';
import { getPromptDefinition } from './registry.js';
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

  it('replaces overrides on re-hydrate (published refresh / sibling process convergence)', () => {
    const runtime = new PromptRuntime();
    runtime.hydrate([
      {
        promptKey: 'answer.system',
        versionId: '11111111-1111-1111-1111-111111111111',
        versionNumber: 1,
        content: `${'x'.repeat(200)} version-one-marker`,
      },
    ]);
    expect(runtime.resolve('answer.system').versionLabel).toBe('1');
    runtime.hydrate([
      {
        promptKey: 'answer.system',
        versionId: '22222222-2222-2222-2222-222222222222',
        versionNumber: 3,
        content: `${'y'.repeat(200)} version-three-marker`,
      },
    ]);
    const resolved = runtime.resolve('answer.system');
    expect(resolved.source).toBe('override');
    expect(resolved.versionLabel).toBe('3');
    expect(resolved.content).toContain('version-three-marker');
    expect(resolved.content).not.toContain('version-one-marker');
  });

  it('clears overrides when hydrate receives an empty active set (restore-default path)', () => {
    const runtime = new PromptRuntime();
    runtime.hydrate([
      {
        promptKey: 'detection.system',
        versionId: '11111111-1111-1111-1111-111111111111',
        versionNumber: 2,
        content: `${'z'.repeat(200)} override-then-cleared`,
      },
    ]);
    runtime.hydrate([]);
    expect(runtime.resolve('detection.system').source).toBe('default');
  });

  it('rejects unknown prompt keys', () => {
    const runtime = new PromptRuntime();
    expect(() => runtime.resolve('not.a.prompt')).toThrow(PromptTemplateError);
  });
});

describe('prompt size contract vs provider instructions', () => {
  it('keeps detection and answer system maxContentChars within provider instruction bounds', () => {
    const providerMaxInstructionsChars = 8_000;
    expect(getPromptDefinition('detection.system').maxContentChars).toBe(
      providerMaxInstructionsChars,
    );
    expect(getPromptDefinition('answer.system').maxContentChars).toBe(
      providerMaxInstructionsChars,
    );
    expect(getDefaultPromptContent('detection.system').length).toBeLessThanOrEqual(
      providerMaxInstructionsChars,
    );
    expect(getDefaultPromptContent('answer.system').length).toBeLessThanOrEqual(
      providerMaxInstructionsChars,
    );
  });

  it('rejects oversized answer.system templates before publish', () => {
    const oversized = `${'a'.repeat(8_001)}`;
    expect(() => validatePromptTemplateSyntax('answer.system', oversized)).toThrow(
      /maxContentChars|CONTENT_TOO_LARGE|exceeds/i,
    );
  });
});
