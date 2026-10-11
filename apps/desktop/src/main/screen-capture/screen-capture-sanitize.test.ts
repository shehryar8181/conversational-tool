import { describe, expect, it } from 'vitest';

import {
  isValidScreenCaptureSourceId,
  sanitizeCaptureSourceLabel,
  sourceKindFromId,
} from './screen-capture-sanitize.js';

describe('screen capture sanitize', () => {
  it('accepts only Electron-style screen/window ids', () => {
    expect(isValidScreenCaptureSourceId('screen:0:0')).toBe(true);
    expect(isValidScreenCaptureSourceId('window:123:0')).toBe(true);
    expect(isValidScreenCaptureSourceId('file:///etc/passwd')).toBe(false);
    expect(isValidScreenCaptureSourceId('window:abc:0')).toBe(false);
  });

  it('maps kind from id', () => {
    expect(sourceKindFromId('screen:1:0')).toBe('screen');
    expect(sourceKindFromId('window:1:0')).toBe('window');
    expect(sourceKindFromId('bad')).toBeNull();
  });

  it('sanitizes labels without exposing control characters', () => {
    expect(sanitizeCaptureSourceLabel('  Secret\nTitle  ', 'window')).toBe('Secret Title');
    expect(sanitizeCaptureSourceLabel('', 'screen')).toBe('Screen');
  });
});
