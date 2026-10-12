import { describe, expect, it } from 'vitest';

import {
  MEETING_ACTION_ITEMS_INSTRUCTION,
  MEETING_SUMMARY_INSTRUCTION,
} from '@project/realtime';

import {
  buildMeetingModeGuidance,
  classifyMeetingRequestShape,
  isMeetingNotesRequest,
  isMeetingRelevantRequest,
} from './meeting-mode-policy.js';

describe('meeting-mode-policy', () => {
  it('recognizes summary and action-item requests', () => {
    expect(isMeetingNotesRequest('Can you summarize what we discussed?')).toBe(true);
    expect(isMeetingNotesRequest('List the action items with owners')).toBe(true);
    expect(isMeetingNotesRequest('What decisions did we make?')).toBe(true);
    expect(isMeetingNotesRequest('How should I respond to that?')).toBe(false);
  });

  it('classifies meeting request shapes', () => {
    expect(classifyMeetingRequestShape('Summarize the discussion')).toBe('summary');
    expect(classifyMeetingRequestShape('Extract action items and deadlines')).toBe('action_items');
    expect(classifyMeetingRequestShape('What decisions have we agreed?')).toBe('decisions');
    expect(classifyMeetingRequestShape('Help me give a progress update')).toBe('progress_update');
    expect(classifyMeetingRequestShape('How should I respond?')).toBe('suggested_reply');
    expect(classifyMeetingRequestShape('Explain how feature flags work')).toBe('explanation');
  });

  it('builds guidance that forbids inventing decisions and identities', () => {
    const guidance = buildMeetingModeGuidance({
      questionText: 'Summarize the meeting and list action items',
    });
    expect(guidance).toMatch(/Meeting mode policy \(M34\)/);
    expect(guidance).toMatch(/Do NOT apply STAR/i);
    expect(guidance).toMatch(/never invent names/i);
    expect(guidance).toMatch(/proposals from confirmed decisions/i);
    expect(guidance).toMatch(/Never invent the user’s progress/i);
    expect(guidance).toMatch(/meeting notes/i);
    expect(isMeetingRelevantRequest('Summarize the meeting')).toBe(true);
  });

  it('keeps ordinary meeting asks concise and non-notes by default', () => {
    const guidance = buildMeetingModeGuidance({
      questionText: 'How should I weigh in on the timeline concern?',
    });
    expect(guidance).toMatch(/Do not force a full summary/i);
    expect(guidance).toMatch(/contribution|suggested reply|general meeting/i);
  });

  it('exposes canonical UI instruction strings that demand honesty', () => {
    expect(MEETING_SUMMARY_INSTRUCTION).toMatch(/Do not invent/i);
    expect(MEETING_ACTION_ITEMS_INSTRUCTION).toMatch(/no explicit action items/i);
  });

  it('does not invent owners when classifying an ownerless action ask', () => {
    const guidance = buildMeetingModeGuidance({
      questionText: 'What action items came out of this discussion?',
    });
    expect(guidance).toMatch(/action items/i);
    expect(guidance).toMatch(/never invent owners or deadlines/i);
  });
});
