import { describe, expect, it } from 'vitest';

import {
  createAssistanceConfigureMessage,
  createAssistanceErrorMessage,
  createAssistanceRequestMessage,
  createAssistanceSkippedMessage,
  createAssistanceStatusMessage,
  createAssistanceSuggestionMessage,
  parseClientToServerMessage,
  parseServerToClientMessage,
  serializeRealtimeMessage,
} from './serialize.js';

const STREAM_ID = '11111111-1111-4111-8111-111111111111';
const REQUEST_ID = '22222222-2222-4222-8222-222222222222';

describe('assistance protocol', () => {
  it('round-trips configure and request messages', () => {
    const configure = createAssistanceConfigureMessage({
      streamId: STREAM_ID,
      automaticEnabled: true,
      conversationMode: 'interview',
      responseStyle: 'balanced',
      outputLanguage: 'ur',
      disclosureAcknowledged: true,
    });
    const request = createAssistanceRequestMessage({
      streamId: STREAM_ID,
      requestId: REQUEST_ID,
    });
    const meetingNotesRequest = createAssistanceRequestMessage({
      streamId: STREAM_ID,
      requestId: REQUEST_ID,
      instruction: 'Summarize the available current-meeting discussion.',
    });
    for (const message of [configure, request, meetingNotesRequest]) {
      const parsed = parseClientToServerMessage(serializeRealtimeMessage(message));
      expect(parsed.ok).toBe(true);
    }
    expect(meetingNotesRequest.payload.instruction).toMatch(/Summarize/i);
  });

  it('round-trips status, suggestion, skipped, and error messages', () => {
    const messages = [
      createAssistanceStatusMessage({
        streamId: STREAM_ID,
        requestId: REQUEST_ID,
        phase: 'generating',
      }),
      createAssistanceStatusMessage({
        streamId: STREAM_ID,
        requestId: REQUEST_ID,
        phase: 'awaiting_continuation',
      }),
      createAssistanceSuggestionMessage({
        streamId: STREAM_ID,
        requestId: REQUEST_ID,
        suggestionId: '33333333-3333-4333-8333-333333333333',
        sourceSegmentIds: ['seg-1'],
        suggestedReply: 'I can take that next.',
        responseLanguage: 'en',
        triggerType: 'request',
        requiresPersonalization: false,
        automatic: false,
        questionId: '44444444-4444-4444-8444-444444444444',
        sourceQuestionText: 'Can you take that next?',
      }),
      createAssistanceSkippedMessage({
        streamId: STREAM_ID,
        requestId: REQUEST_ID,
        triggerType: 'none',
        automatic: true,
      }),
      createAssistanceErrorMessage('ASSISTANCE_INSUFFICIENT_CONTEXT', {
        streamId: STREAM_ID,
        requestId: REQUEST_ID,
      }),
    ];
    for (const message of messages) {
      const parsed = parseServerToClientMessage(serializeRealtimeMessage(message));
      expect(parsed.ok).toBe(true);
    }
  });

  it('rejects unknown conversation modes', () => {
    const raw = serializeRealtimeMessage(
      createAssistanceConfigureMessage({
        streamId: STREAM_ID,
        automaticEnabled: false,
        conversationMode: 'general',
        responseStyle: 'concise',
        outputLanguage: 'same',
        disclosureAcknowledged: false,
      }),
    );
    const tampered = raw.replace('"general"', '"espionage"');
    const parsed = parseClientToServerMessage(tampered);
    expect(parsed.ok).toBe(false);
  });

  it('accepts configure without screenContextSummary (text answers must not require it)', () => {
    const configure = createAssistanceConfigureMessage({
      streamId: STREAM_ID,
      automaticEnabled: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      disclosureAcknowledged: true,
    });
    expect(configure.payload.screenContextSummary).toBeUndefined();
    const parsed = parseClientToServerMessage(serializeRealtimeMessage(configure));
    expect(parsed.ok).toBe(true);
  });

  it('accepts optional screenContextSummary and empty-string clear', () => {
    const withSummary = createAssistanceConfigureMessage({
      streamId: STREAM_ID,
      automaticEnabled: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      disclosureAcknowledged: true,
      screenContextSummary: 'Visible IDE with a failing test panel.',
    });
    const clearSummary = createAssistanceConfigureMessage({
      streamId: STREAM_ID,
      automaticEnabled: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      disclosureAcknowledged: true,
      screenContextSummary: '',
    });
    for (const message of [withSummary, clearSummary]) {
      const parsed = parseClientToServerMessage(serializeRealtimeMessage(message));
      expect(parsed.ok).toBe(true);
    }
  });
});
