import { desktopCapturer, type DesktopCapturerSource } from 'electron';

import type { ScreenCaptureSourceKind } from '../../shared/types/screen-capture-types.js';
import { withScreenCaptureTimeout } from '../screen-capture/screen-capture-timeout.js';
import {
  isValidScreenCaptureSourceId,
  sanitizeCaptureSourceLabel,
  sourceKindFromId,
} from '../screen-capture/screen-capture-sanitize.js';
import {
  SCREEN_CHANGE_SAMPLE_THUMBNAIL_MAX,
  SCREEN_CHANGE_SAMPLE_TIMEOUT_MS,
} from './screen-change-constants.js';
import type { GrayscaleFrame } from './screen-change-diff.js';
import { normalizeNativeImageForCompare } from './screen-change-normalize.js';

export type DesktopCapturerGetSources = (
  options: Electron.SourcesOptions,
) => Promise<readonly DesktopCapturerSource[]>;

export type ScreenChangeSampleFailureCode =
  | 'invalid_selection'
  | 'source_unavailable'
  | 'permission_denied'
  | 'capture_failed'
  | 'empty_image'
  | 'timeout';

export type ScreenChangeSampleResult =
  | {
      readonly ok: true;
      readonly frame: GrayscaleFrame;
      readonly sourceId: string;
      readonly sourceKind: ScreenCaptureSourceKind;
      readonly sourceLabel: string;
    }
  | {
      readonly ok: false;
      readonly code: ScreenChangeSampleFailureCode;
      readonly message: string;
    };

/**
 * Obtain a fresh low-resolution comparison sample for a validated M25 source id.
 * Reuses desktopCapturer.getSources (same Electron capture pathway as M25) with a
 * small thumbnailSize so monitoring does not pull full-resolution preview PNGs.
 */
export async function sampleSourceForComparison(
  sourceId: string,
  deps: {
    readonly getSources?: DesktopCapturerGetSources;
    readonly timeoutMs?: number;
  } = {},
): Promise<ScreenChangeSampleResult> {
  const expectedKind = sourceKindFromId(sourceId);
  if (!expectedKind || !isValidScreenCaptureSourceId(sourceId)) {
    return {
      ok: false,
      code: 'invalid_selection',
      message: 'Select a valid screen or window before monitoring.',
    };
  }

  const getSources = deps.getSources ?? desktopCapturer.getSources.bind(desktopCapturer);
  const timeoutMs = deps.timeoutMs ?? SCREEN_CHANGE_SAMPLE_TIMEOUT_MS;

  try {
    const rawSources = await withScreenCaptureTimeout(
      getSources({
        types: [expectedKind],
        thumbnailSize: {
          width: SCREEN_CHANGE_SAMPLE_THUMBNAIL_MAX,
          height: SCREEN_CHANGE_SAMPLE_THUMBNAIL_MAX,
        },
        fetchWindowIcons: false,
      }),
      timeoutMs,
      'screen-change-sample',
    );

    const match = rawSources.find((source) => source.id === sourceId);
    if (!match) {
      return {
        ok: false,
        code: 'source_unavailable',
        message: 'That screen or window is no longer available. Refresh and choose again.',
      };
    }

    const normalized = normalizeNativeImageForCompare(match.thumbnail);
    if (!normalized.ok) {
      return {
        ok: false,
        code: normalized.reason === 'empty' ? 'empty_image' : 'capture_failed',
        message:
          normalized.reason === 'empty'
            ? 'Monitoring sample returned no image.'
            : 'Unable to prepare the monitoring sample.',
      };
    }

    return {
      ok: true,
      frame: normalized.frame,
      sourceId: match.id,
      sourceKind: expectedKind,
      sourceLabel: sanitizeCaptureSourceLabel(match.name, expectedKind),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/timed out/i.test(message)) {
      return {
        ok: false,
        code: 'timeout',
        message: 'Monitoring sample took too long.',
      };
    }
    const permissionDenied = /denied|permission|not authorized|not allowed/i.test(message);
    return {
      ok: false,
      code: permissionDenied ? 'permission_denied' : 'capture_failed',
      message: permissionDenied
        ? 'Screen capture permission is required. Enable it in system settings, then try again.'
        : 'Unable to sample the selected source.',
    };
  }
}
