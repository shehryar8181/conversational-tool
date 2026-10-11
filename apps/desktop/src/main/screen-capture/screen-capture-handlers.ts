import { desktopCapturer, type DesktopCapturerSource, type IpcMainInvokeEvent } from 'electron';

import type {
  DesktopScreenCaptureSource,
  ScreenCaptureCaptureRequest,
  ScreenCaptureCaptureResult,
  ScreenCaptureListSourcesResult,
  ScreenCaptureSourceKind,
} from '../../shared/types/screen-capture-types.js';
import { screenCaptureCaptureRequestSchema } from '../../shared/validation/screen-capture-schemas.js';
import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { mainLogger } from '../lib/logger.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import {
  SCREEN_CAPTURE_MAX_DIMENSION,
  SCREEN_CAPTURE_MAX_PIXELS,
  SCREEN_CAPTURE_MAX_PNG_BYTES,
  SCREEN_CAPTURE_MAX_SOURCES,
  SCREEN_CAPTURE_MAX_THUMBNAIL_DATA_URL_LENGTH,
  SCREEN_CAPTURE_THUMBNAIL_SIZE,
} from './screen-capture-limits.js';
import {
  createCaptureOperationId,
  isValidScreenCaptureSourceId,
  sanitizeCaptureSourceLabel,
  sourceKindFromId,
} from './screen-capture-sanitize.js';

export type DesktopCapturerGetSources = (
  options: Electron.SourcesOptions,
) => Promise<readonly DesktopCapturerSource[]>;

export interface ScreenCaptureHandlerDeps {
  readonly getSources?: DesktopCapturerGetSources;
  readonly now?: () => Date;
}

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected screen-capture IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

function mapSourceKind(source: DesktopCapturerSource): ScreenCaptureSourceKind | null {
  const fromId = sourceKindFromId(source.id);
  if (fromId) {
    return fromId;
  }
  // Fallback when platform IDs diverge slightly: trust Electron's id prefix only.
  if (source.id.startsWith('screen:')) {
    return 'screen';
  }
  if (source.id.startsWith('window:')) {
    return 'window';
  }
  return null;
}

function thumbnailDataUrl(source: DesktopCapturerSource): string | null {
  try {
    if (source.thumbnail.isEmpty()) {
      return null;
    }
    const dataUrl = source.thumbnail.toDataURL();
    if (
      typeof dataUrl !== 'string' ||
      !dataUrl.startsWith('data:image/') ||
      dataUrl.length > SCREEN_CAPTURE_MAX_THUMBNAIL_DATA_URL_LENGTH
    ) {
      return null;
    }
    return dataUrl;
  } catch {
    return null;
  }
}

function toListedSource(source: DesktopCapturerSource): DesktopScreenCaptureSource | null {
  if (!isValidScreenCaptureSourceId(source.id)) {
    return null;
  }
  const kind = mapSourceKind(source);
  if (!kind) {
    return null;
  }
  return {
    id: source.id,
    kind,
    label: sanitizeCaptureSourceLabel(source.name, kind),
    thumbnailDataUrl: thumbnailDataUrl(source),
  };
}

export function createScreenCaptureHandlers(
  context: DesktopIpcContext,
  deps: ScreenCaptureHandlerDeps = {},
) {
  const getSources = deps.getSources ?? desktopCapturer.getSources.bind(desktopCapturer);
  const now = deps.now ?? (() => new Date());
  let captureInFlight = false;

  return {
    async listSources(event: IpcMainInvokeEvent): Promise<ScreenCaptureListSourcesResult> {
      assertTrusted(event, context);
      try {
        const raw = await getSources({
          types: ['screen', 'window'],
          thumbnailSize: {
            width: SCREEN_CAPTURE_THUMBNAIL_SIZE.width,
            height: SCREEN_CAPTURE_THUMBNAIL_SIZE.height,
          },
          fetchWindowIcons: false,
        });
        const sources = raw
          .map(toListedSource)
          .filter((source): source is DesktopScreenCaptureSource => source !== null)
          .slice(0, SCREEN_CAPTURE_MAX_SOURCES);

        if (sources.length === 0) {
          return {
            ok: false,
            sources: [],
            code: 'no_sources',
            message: 'No screens or windows are available to capture.',
          };
        }

        mainLogger.info('Listed screen capture sources', {
          screenCount: sources.filter((s) => s.kind === 'screen').length,
          windowCount: sources.filter((s) => s.kind === 'window').length,
        });
        return { ok: true, sources };
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        const permissionDenied =
          /denied|permission|not authorized|not allowed/i.test(message) ||
          (process.platform === 'darwin' && /screen/i.test(message));
        mainLogger.error('Screen capture source enumeration failed', {
          reason: permissionDenied ? 'permission_denied' : 'enumeration_failed',
        });
        return {
          ok: false,
          sources: [],
          code: permissionDenied ? 'permission_denied' : 'enumeration_failed',
          message: permissionDenied
            ? 'Screen capture permission is required. Enable it in system settings, then try again.'
            : 'Unable to list capture sources.',
        };
      }
    },

    async captureSource(
      event: IpcMainInvokeEvent,
      raw: unknown,
    ): Promise<ScreenCaptureCaptureResult> {
      assertTrusted(event, context);

      const parsed = screenCaptureCaptureRequestSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          ok: false,
          code: 'invalid_selection',
          message: 'Select a valid screen or window before capturing.',
        };
      }

      const request: ScreenCaptureCaptureRequest = parsed.data;
      const expectedKind = sourceKindFromId(request.sourceId);
      if (!expectedKind) {
        return {
          ok: false,
          code: 'invalid_selection',
          message: 'Select a valid screen or window before capturing.',
        };
      }

      if (captureInFlight) {
        return {
          ok: false,
          code: 'busy',
          message: 'A capture is already in progress.',
        };
      }

      captureInFlight = true;
      try {
        const rawSources = await getSources({
          types: [expectedKind],
          thumbnailSize: {
            width: SCREEN_CAPTURE_MAX_DIMENSION,
            height: SCREEN_CAPTURE_MAX_DIMENSION,
          },
          fetchWindowIcons: false,
        });

        const match = rawSources.find((source) => source.id === request.sourceId);
        if (!match) {
          return {
            ok: false,
            code: 'source_unavailable',
            message: 'That screen or window is no longer available. Refresh and choose again.',
          };
        }

        if (match.thumbnail.isEmpty()) {
          return {
            ok: false,
            code: 'empty_image',
            message: 'Capture returned no image. Try another source.',
          };
        }

        const size = match.thumbnail.getSize();
        if (
          !Number.isFinite(size.width) ||
          !Number.isFinite(size.height) ||
          size.width < 1 ||
          size.height < 1
        ) {
          return {
            ok: false,
            code: 'empty_image',
            message: 'Capture returned invalid image dimensions.',
          };
        }

        if (size.width * size.height > SCREEN_CAPTURE_MAX_PIXELS) {
          return {
            ok: false,
            code: 'image_too_large',
            message: 'Capture exceeds the supported image size limit.',
          };
        }

        let png: Buffer;
        try {
          png = match.thumbnail.toPNG();
        } catch {
          return {
            ok: false,
            code: 'capture_failed',
            message: 'Unable to encode the captured image.',
          };
        }

        if (!png || png.byteLength === 0) {
          return {
            ok: false,
            code: 'empty_image',
            message: 'Capture returned no image. Try another source.',
          };
        }

        if (png.byteLength > SCREEN_CAPTURE_MAX_PNG_BYTES) {
          return {
            ok: false,
            code: 'image_too_large',
            message: 'Capture exceeds the supported image size limit.',
          };
        }

        const kind = mapSourceKind(match) ?? expectedKind;
        const label = sanitizeCaptureSourceLabel(match.name, kind);
        const pngBytes = Uint8Array.from(png);

        mainLogger.info('Screen capture completed', {
          sourceKind: kind,
          width: size.width,
          height: size.height,
          byteLength: pngBytes.byteLength,
        });

        return {
          ok: true,
          image: {
            captureId: createCaptureOperationId(),
            sourceId: match.id,
            sourceKind: kind,
            sourceLabel: label,
            width: size.width,
            height: size.height,
            capturedAt: now().toISOString(),
            mimeType: 'image/png',
            byteLength: pngBytes.byteLength,
            pngBytes,
          },
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        const permissionDenied = /denied|permission|not authorized|not allowed/i.test(message);
        mainLogger.error('Screen capture failed', {
          reason: permissionDenied ? 'permission_denied' : 'capture_failed',
        });
        return {
          ok: false,
          code: permissionDenied ? 'permission_denied' : 'capture_failed',
          message: permissionDenied
            ? 'Screen capture permission is required. Enable it in system settings, then try again.'
            : 'Unable to capture the selected source.',
        };
      } finally {
        captureInFlight = false;
      }
    },
  };
}

export type ScreenCaptureHandlers = ReturnType<typeof createScreenCaptureHandlers>;
