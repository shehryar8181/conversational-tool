import { randomUUID } from 'node:crypto';

import type { ScreenCaptureSourceKind } from '../../shared/types/screen-capture-types.js';
import { SCREEN_CAPTURE_MAX_LABEL_LENGTH } from './screen-capture-limits.js';

const SOURCE_ID_PATTERN = /^(screen|window):\d+:\d+$/;

export function isValidScreenCaptureSourceId(sourceId: unknown): sourceId is string {
  return typeof sourceId === 'string' && SOURCE_ID_PATTERN.test(sourceId) && sourceId.length <= 64;
}

export function sourceKindFromId(sourceId: string): ScreenCaptureSourceKind | null {
  if (!isValidScreenCaptureSourceId(sourceId)) {
    return null;
  }
  return sourceId.startsWith('screen:') ? 'screen' : 'window';
}

/** Strip control characters and truncate; never invent a label. */
export function sanitizeCaptureSourceLabel(raw: string, kind: ScreenCaptureSourceKind): string {
  const cleaned = Array.from(raw, (char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : char;
  })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return kind === 'screen' ? 'Screen' : 'Window';
  }
  if (cleaned.length <= SCREEN_CAPTURE_MAX_LABEL_LENGTH) {
    return cleaned;
  }
  return `${cleaned.slice(0, SCREEN_CAPTURE_MAX_LABEL_LENGTH - 1)}…`;
}

export function createCaptureOperationId(): string {
  return randomUUID();
}
