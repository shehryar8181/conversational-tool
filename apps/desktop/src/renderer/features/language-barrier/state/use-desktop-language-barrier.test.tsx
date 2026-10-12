import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';
import { INITIAL_TRANSCRIPTION_SNAPSHOT } from '../../../../shared/types/transcription-types.js';
import { useDesktopLanguageBarrier } from './use-desktop-language-barrier.js';

function createApi(overrides?: Partial<DesktopAPI['languageBarrier']>): DesktopAPI {
  return {
    languageBarrier: {
      translate: vi.fn(async () => ({
        ok: true,
        requestId: '11111111-1111-4111-8111-111111111111',
        translationId: '22222222-2222-4222-8222-222222222222',
        originalText: 'How are you?',
        translatedText: 'آپ کیسے ہیں؟',
        sourceLanguage: 'en',
        targetLanguage: 'ur',
        ambiguityNote: null,
        status: 'completed' as const,
      })),
      suggestReply: vi.fn(async () => ({
        ok: true,
        requestId: '33333333-3333-4333-8333-333333333333',
        suggestionId: '44444444-4444-4444-8444-444444444444',
        replyText: 'I am doing well, thank you.',
        explanationText: 'شائستہ جواب',
        replyLanguage: 'en',
      })),
      ...overrides,
    },
  } as unknown as DesktopAPI;
}

function finals(text: string, segmentId = 'seg-1'): DesktopTranscriptionSnapshot {
  return {
    ...INITIAL_TRANSCRIPTION_SNAPSHOT,
    segments: [
      {
        segmentId,
        text,
        revision: 1,
        isFinal: true,
        language: 'en',
      },
    ],
  };
}

describe('useDesktopLanguageBarrier', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('does not translate when disabled', async () => {
    const api = createApi();
    const { result } = renderHook(() =>
      useDesktopLanguageBarrier({
        api,
        authenticated: true,
        transcriptionSnapshot: finals('How are you?'),
        conversationSessionId: '55555555-5555-4555-8555-555555555555',
        conversationSessionGeneration: 1,
        inputLanguagePreference: 'en',
      }),
    );
    expect(result.current.snapshot.enabled).toBe(false);
    await act(async () => {
      await Promise.resolve();
    });
    expect(api.languageBarrier.translate).not.toHaveBeenCalled();
  });

  it('translates finalized segments when enabled and keeps original separate', async () => {
    const api = createApi();
    const { result, rerender } = renderHook(
      (props: { transcription: DesktopTranscriptionSnapshot }) =>
        useDesktopLanguageBarrier({
          api,
          authenticated: true,
          transcriptionSnapshot: props.transcription,
          conversationSessionId: '55555555-5555-4555-8555-555555555555',
          conversationSessionGeneration: 1,
          inputLanguagePreference: 'en',
        }),
      { initialProps: { transcription: INITIAL_TRANSCRIPTION_SNAPSHOT } },
    );

    act(() => {
      result.current.setEnabled(true);
      result.current.setComprehensionLanguage('ur');
    });

    rerender({ transcription: finals('How are you?') });

    await waitFor(() => {
      expect(api.languageBarrier.translate).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(result.current.snapshot.translations[0]?.translatedText).toBe('آپ کیسے ہیں؟');
    });
    expect(result.current.snapshot.translations[0]?.originalText).toBe('How are you?');
    expect(result.current.snapshot.translations[0]?.originalText).not.toBe(
      result.current.snapshot.translations[0]?.translatedText,
    );
  });

  it('does not translate partial-only updates', async () => {
    const api = createApi();
    const { result, rerender } = renderHook(
      (props: { transcription: DesktopTranscriptionSnapshot }) =>
        useDesktopLanguageBarrier({
          api,
          authenticated: true,
          transcriptionSnapshot: props.transcription,
          conversationSessionId: '55555555-5555-4555-8555-555555555555',
          conversationSessionGeneration: 1,
          inputLanguagePreference: 'en',
        }),
      { initialProps: { transcription: INITIAL_TRANSCRIPTION_SNAPSHOT } },
    );

    act(() => {
      result.current.setEnabled(true);
    });

    rerender({
      transcription: {
        ...INITIAL_TRANSCRIPTION_SNAPSHOT,
        partialText: 'How are',
        segments: [],
      },
    });

    await act(async () => {
      await Promise.resolve();
    });
    expect(api.languageBarrier.translate).not.toHaveBeenCalled();
  });

  it('pause prevents new automatic translations', async () => {
    const api = createApi();
    const { result, rerender } = renderHook(
      (props: { transcription: DesktopTranscriptionSnapshot }) =>
        useDesktopLanguageBarrier({
          api,
          authenticated: true,
          transcriptionSnapshot: props.transcription,
          conversationSessionId: '55555555-5555-4555-8555-555555555555',
          conversationSessionGeneration: 1,
          inputLanguagePreference: 'en',
        }),
      { initialProps: { transcription: INITIAL_TRANSCRIPTION_SNAPSHOT } },
    );

    act(() => {
      result.current.setEnabled(true);
      result.current.setPaused(true);
    });

    rerender({ transcription: finals('Hello there', 'seg-paused') });

    await act(async () => {
      await Promise.resolve();
    });
    expect(api.languageBarrier.translate).not.toHaveBeenCalled();
  });

  it('deduplicates repeated finalization for the same segment and language', async () => {
    const api = createApi();
    const { result, rerender } = renderHook(
      (props: { transcription: DesktopTranscriptionSnapshot }) =>
        useDesktopLanguageBarrier({
          api,
          authenticated: true,
          transcriptionSnapshot: props.transcription,
          conversationSessionId: '55555555-5555-4555-8555-555555555555',
          conversationSessionGeneration: 1,
          inputLanguagePreference: 'en',
        }),
      { initialProps: { transcription: INITIAL_TRANSCRIPTION_SNAPSHOT } },
    );

    act(() => {
      result.current.setEnabled(true);
    });

    const snap = finals('How are you?', 'seg-dup');
    rerender({ transcription: snap });
    await waitFor(() => expect(api.languageBarrier.translate).toHaveBeenCalledTimes(1));
    rerender({ transcription: { ...snap } });
    await act(async () => {
      await Promise.resolve();
    });
    expect(api.languageBarrier.translate).toHaveBeenCalledTimes(1);
  });

  it('suggests a reply only on explicit request and labels it separately', async () => {
    const api = createApi();
    const { result, rerender } = renderHook(
      (props: { transcription: DesktopTranscriptionSnapshot }) =>
        useDesktopLanguageBarrier({
          api,
          authenticated: true,
          transcriptionSnapshot: props.transcription,
          conversationSessionId: '55555555-5555-4555-8555-555555555555',
          conversationSessionGeneration: 1,
          inputLanguagePreference: 'en',
        }),
      { initialProps: { transcription: INITIAL_TRANSCRIPTION_SNAPSHOT } },
    );

    act(() => {
      result.current.setEnabled(true);
    });
    rerender({ transcription: finals('Tell me about yourself.') });
    await waitFor(() => expect(result.current.snapshot.translations[0]?.translatedText).toBeTruthy());

    await act(async () => {
      await result.current.suggestReply('Suggest a polite reply.');
    });

    expect(api.languageBarrier.suggestReply).toHaveBeenCalledTimes(1);
    expect(result.current.snapshot.suggestedReply?.replyText).toBe('I am doing well, thank you.');
    expect(result.current.snapshot.suggestedReply?.replyText).not.toBe(
      result.current.snapshot.translations[0]?.translatedText,
    );
  });

  it('clears translations on session generation change', async () => {
    const api = createApi();
    const { result, rerender } = renderHook(
      (props: { generation: number; transcription: DesktopTranscriptionSnapshot }) =>
        useDesktopLanguageBarrier({
          api,
          authenticated: true,
          transcriptionSnapshot: props.transcription,
          conversationSessionId: '55555555-5555-4555-8555-555555555555',
          conversationSessionGeneration: props.generation,
          inputLanguagePreference: 'en',
        }),
      {
        initialProps: {
          generation: 1,
          transcription: INITIAL_TRANSCRIPTION_SNAPSHOT,
        },
      },
    );

    act(() => {
      result.current.setEnabled(true);
    });
    rerender({ generation: 1, transcription: finals('Hello') });
    await waitFor(() => expect(result.current.snapshot.translations.length).toBeGreaterThan(0));

    // New session clears transcript (M30); generation bump must drop transient translations.
    rerender({ generation: 2, transcription: INITIAL_TRANSCRIPTION_SNAPSHOT });
    await waitFor(() => {
      expect(result.current.snapshot.translations).toHaveLength(0);
    });
  });
});
