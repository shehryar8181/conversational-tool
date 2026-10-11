import type { BrowserWindow } from 'electron';

import { DESKTOP_EVENT_SCREEN_CHANGE_STATE } from '../../shared/types/desktop-events.js';
import type {
  DesktopScreenChangeEvent,
  DesktopScreenChangeSnapshot,
  ScreenChangeErrorCode,
  ScreenChangeMonitorPhase,
  ScreenChangeReason,
  ScreenChangeStartResult,
  ScreenChangeStopResult,
} from '../../shared/types/screen-change-types.js';
import { INITIAL_SCREEN_CHANGE_SNAPSHOT } from '../../shared/types/screen-change-types.js';
import type { ScreenCaptureSourceKind } from '../../shared/types/screen-capture-types.js';
import { mainLogger } from '../lib/logger.js';
import {
  SCREEN_CHANGE_CONFIRM_SAMPLES,
  SCREEN_CHANGE_GEOMETRY_CHANGE_RATIO,
  SCREEN_CHANGE_MAX_CONSECUTIVE_FAILURES,
  SCREEN_CHANGE_SAMPLE_INTERVAL_MS,
} from './screen-change-constants.js';
import {
  computeFrameDiff,
  DEFAULT_FRAME_DIFF_THRESHOLDS,
  type FrameDiffThresholds,
  type GrayscaleFrame,
} from './screen-change-diff.js';
import {
  sampleSourceForComparison,
  type DesktopCapturerGetSources,
  type ScreenChangeSampleResult,
} from './screen-change-sample.js';

export interface ScreenChangeMonitorDeps {
  readonly getPrimaryWindow: () => BrowserWindow | null;
  readonly getSources?: DesktopCapturerGetSources;
  readonly sampleSource?: (sourceId: string) => Promise<ScreenChangeSampleResult>;
  readonly now?: () => Date;
  readonly intervalMs?: number;
  readonly confirmSamples?: number;
  readonly maxConsecutiveFailures?: number;
  readonly thresholds?: FrameDiffThresholds;
  readonly setTimeoutFn?: typeof setTimeout;
  readonly clearTimeoutFn?: typeof clearTimeout;
}

interface ActiveSession {
  readonly sessionId: number;
  readonly sourceId: string;
  sourceLabel: string;
  sourceKind: ScreenCaptureSourceKind;
  baseline: GrayscaleFrame | null;
  phase: ScreenChangeMonitorPhase;
  lastChange: DesktopScreenChangeEvent | null;
  changeSequence: number;
  consecutiveFailures: number;
  pendingConfirmations: number;
  sampleInFlight: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  errorMessage: string | null;
  errorCode: ScreenChangeErrorCode | null;
}

function geometryChanged(baseline: GrayscaleFrame, current: GrayscaleFrame): boolean {
  const widthDelta = Math.abs(baseline.sourceWidth - current.sourceWidth);
  const heightDelta = Math.abs(baseline.sourceHeight - current.sourceHeight);
  const widthRatio = widthDelta / Math.max(baseline.sourceWidth, 1);
  const heightRatio = heightDelta / Math.max(baseline.sourceHeight, 1);
  return (
    widthRatio >= SCREEN_CHANGE_GEOMETRY_CHANGE_RATIO ||
    heightRatio >= SCREEN_CHANGE_GEOMETRY_CHANGE_RATIO ||
    baseline.width !== current.width ||
    baseline.height !== current.height
  );
}

export function createScreenChangeMonitor(deps: ScreenChangeMonitorDeps) {
  const now = deps.now ?? (() => new Date());
  const intervalMs = deps.intervalMs ?? SCREEN_CHANGE_SAMPLE_INTERVAL_MS;
  const confirmSamples = deps.confirmSamples ?? SCREEN_CHANGE_CONFIRM_SAMPLES;
  const maxConsecutiveFailures =
    deps.maxConsecutiveFailures ?? SCREEN_CHANGE_MAX_CONSECUTIVE_FAILURES;
  const thresholds = deps.thresholds ?? DEFAULT_FRAME_DIFF_THRESHOLDS;
  const setTimeoutFn = deps.setTimeoutFn ?? setTimeout;
  const clearTimeoutFn = deps.clearTimeoutFn ?? clearTimeout;
  const sampleSource =
    deps.sampleSource ??
    ((sourceId: string) => sampleSourceForComparison(sourceId, { getSources: deps.getSources }));

  let session: ActiveSession | null = null;
  let nextSessionId = 1;
  /** Retained after stop so fatal failures remain visible until the next explicit start/stop. */
  let lastSnapshot: DesktopScreenChangeSnapshot = { ...INITIAL_SCREEN_CHANGE_SNAPSHOT };

  function buildSessionSnapshot(active: ActiveSession): DesktopScreenChangeSnapshot {
    const monitoring =
      active.phase === 'starting' ||
      active.phase === 'monitoring' ||
      active.phase === 'change_detected';
    return {
      phase: active.phase,
      monitoring,
      sourceId: active.sourceId,
      sourceLabel: active.sourceLabel,
      sourceKind: active.sourceKind,
      lastChange: active.lastChange,
      errorMessage: active.errorMessage,
      errorCode: active.errorCode,
      sessionId: active.sessionId,
    };
  }

  function toSnapshot(): DesktopScreenChangeSnapshot {
    if (!session) {
      return lastSnapshot;
    }
    return buildSessionSnapshot(session);
  }

  function emitSnapshot(): void {
    const snapshot = toSnapshot();
    lastSnapshot = snapshot;
    const window = deps.getPrimaryWindow();
    if (!window || window.isDestroyed() || window.webContents.isDestroyed()) {
      return;
    }
    window.webContents.send(DESKTOP_EVENT_SCREEN_CHANGE_STATE, snapshot);
  }

  function clearTimer(active: ActiveSession): void {
    if (active.timer !== null) {
      clearTimeoutFn(active.timer);
      active.timer = null;
    }
  }

  function stopInternal(options?: {
    readonly phase?: ScreenChangeMonitorPhase;
    readonly errorMessage?: string | null;
    readonly errorCode?: ScreenChangeErrorCode | null;
    readonly emit?: boolean;
    readonly clearHistory?: boolean;
  }): DesktopScreenChangeSnapshot {
    if (!session) {
      if (options?.clearHistory) {
        lastSnapshot = { ...INITIAL_SCREEN_CHANGE_SNAPSHOT, sessionId: lastSnapshot.sessionId };
      } else if (options?.phase || options?.errorMessage !== undefined) {
        lastSnapshot = {
          ...lastSnapshot,
          phase: options.phase ?? lastSnapshot.phase,
          monitoring: false,
          errorMessage:
            options.errorMessage !== undefined ? options.errorMessage : lastSnapshot.errorMessage,
          errorCode: options.errorCode !== undefined ? options.errorCode : lastSnapshot.errorCode,
          lastChange: options.clearHistory ? null : lastSnapshot.lastChange,
        };
      }
      return lastSnapshot;
    }
    const active = session;
    clearTimer(active);
    active.baseline = null;
    active.sampleInFlight = false;
    active.pendingConfirmations = 0;
    active.phase = options?.phase ?? 'stopped';
    active.errorMessage = options?.errorMessage ?? null;
    active.errorCode = options?.errorCode ?? null;
    const snapshot: DesktopScreenChangeSnapshot = {
      ...buildSessionSnapshot(active),
      monitoring: false,
      lastChange: options?.clearHistory ? null : active.lastChange,
    };
    lastSnapshot = snapshot;
    session = null;
    if (options?.emit !== false) {
      const window = deps.getPrimaryWindow();
      if (window && !window.isDestroyed() && !window.webContents.isDestroyed()) {
        window.webContents.send(DESKTOP_EVENT_SCREEN_CHANGE_STATE, snapshot);
      }
    }
    mainLogger.info('Screen change monitoring stopped', {
      sessionId: active.sessionId,
      phase: snapshot.phase,
      code: snapshot.errorCode,
    });
    return snapshot;
  }

  function scheduleNext(active: ActiveSession): void {
    if (session !== active) {
      return;
    }
    clearTimer(active);
    active.timer = setTimeoutFn(() => {
      void runSample(active);
    }, intervalMs);
  }

  function emitChange(
    active: ActiveSession,
    frame: GrayscaleFrame,
    reason: ScreenChangeReason,
    metrics: { changedPixelRatio: number; meanAbsoluteDifference: number },
  ): void {
    active.changeSequence += 1;
    const event: DesktopScreenChangeEvent = {
      sequence: active.changeSequence,
      detectedAt: now().toISOString(),
      sourceId: active.sourceId,
      sourceLabel: active.sourceLabel,
      sourceKind: active.sourceKind,
      reason,
      changedPixelRatio: Number(metrics.changedPixelRatio.toFixed(4)),
      meanAbsoluteDifference: Number(metrics.meanAbsoluteDifference.toFixed(3)),
    };
    active.lastChange = event;
    active.baseline = frame;
    active.pendingConfirmations = 0;
    active.phase = 'change_detected';
    active.errorMessage = null;
    active.errorCode = null;
    mainLogger.info('Screen change detected', {
      sessionId: active.sessionId,
      sequence: event.sequence,
      reason: event.reason,
      changedPixelRatio: event.changedPixelRatio,
      meanAbsoluteDifference: event.meanAbsoluteDifference,
    });
    emitSnapshot();
  }

  async function runSample(active: ActiveSession): Promise<void> {
    if (session !== active || active.sampleInFlight) {
      return;
    }
    active.sampleInFlight = true;
    try {
      const sample = await sampleSource(active.sourceId);
      if (session !== active) {
        return;
      }

      if (!sample.ok) {
        active.consecutiveFailures += 1;
        const fatal =
          sample.code === 'source_unavailable' ||
          sample.code === 'permission_denied' ||
          active.consecutiveFailures >= maxConsecutiveFailures;
        if (fatal) {
          const phase: ScreenChangeMonitorPhase =
            sample.code === 'source_unavailable' ? 'source_unavailable' : 'capture_failed';
          stopInternal({
            phase,
            errorMessage: sample.message,
            errorCode: sample.code,
          });
          return;
        }
        // Recoverable: keep monitoring, do not replace baseline
        active.phase = active.lastChange ? 'change_detected' : 'monitoring';
        scheduleNext(active);
        return;
      }

      active.consecutiveFailures = 0;
      active.sourceLabel = sample.sourceLabel;
      active.sourceKind = sample.sourceKind;

      if (!active.baseline) {
        // Should not happen after successful start, but re-baseline safely
        active.baseline = sample.frame;
        active.phase = 'monitoring';
        active.pendingConfirmations = 0;
        emitSnapshot();
        scheduleNext(active);
        return;
      }

      if (geometryChanged(active.baseline, sample.frame)) {
        emitChange(active, sample.frame, 'geometry_change', {
          changedPixelRatio: 1,
          meanAbsoluteDifference: 255,
        });
        scheduleNext(active);
        return;
      }

      const diff = computeFrameDiff(active.baseline, sample.frame, thresholds);
      if (!diff.compatible) {
        emitChange(active, sample.frame, 'geometry_change', {
          changedPixelRatio: 1,
          meanAbsoluteDifference: 255,
        });
        scheduleNext(active);
        return;
      }

      if (diff.meaningfulChange) {
        active.pendingConfirmations += 1;
        if (active.pendingConfirmations >= confirmSamples) {
          emitChange(active, sample.frame, 'visual_difference', {
            changedPixelRatio: diff.changedPixelRatio,
            meanAbsoluteDifference: diff.meanAbsoluteDifference,
          });
        } else if (active.phase !== 'change_detected') {
          active.phase = 'monitoring';
        }
      } else {
        active.pendingConfirmations = 0;
        if (active.phase === 'change_detected') {
          // Keep last-change status visible until the next distinct change
        } else {
          active.phase = 'monitoring';
        }
      }

      scheduleNext(active);
    } finally {
      if (session === active) {
        active.sampleInFlight = false;
      }
    }
  }

  return {
    getSnapshot(): DesktopScreenChangeSnapshot {
      return toSnapshot();
    },

    async start(sourceId: string): Promise<ScreenChangeStartResult> {
      if (session && (session.phase === 'starting' || session.sampleInFlight)) {
        return {
          ok: false,
          snapshot: toSnapshot(),
          code: 'busy',
          message: 'Screen monitoring is already starting.',
        };
      }

      if (
        session &&
        (session.phase === 'monitoring' || session.phase === 'change_detected') &&
        session.sourceId === sourceId
      ) {
        return {
          ok: false,
          snapshot: toSnapshot(),
          code: 'already_monitoring',
          message: 'Screen monitoring is already active for this source.',
        };
      }

      // Stop any previous session before starting a new one
      if (session) {
        stopInternal({ emit: false });
      }

      const sessionId = nextSessionId;
      nextSessionId += 1;
      const active: ActiveSession = {
        sessionId,
        sourceId,
        sourceLabel: sourceId.startsWith('window:') ? 'Window' : 'Screen',
        sourceKind: sourceId.startsWith('window:') ? 'window' : 'screen',
        baseline: null,
        phase: 'starting',
        lastChange: null,
        changeSequence: 0,
        consecutiveFailures: 0,
        pendingConfirmations: 0,
        sampleInFlight: true,
        timer: null,
        errorMessage: null,
        errorCode: null,
      };
      session = active;
      emitSnapshot();

      const sample = await sampleSource(sourceId);
      if (session !== active) {
        return {
          ok: false,
          snapshot: toSnapshot(),
          code: 'capture_failed',
          message: 'Monitoring was canceled before the baseline was ready.',
        };
      }

      active.sampleInFlight = false;

      if (!sample.ok) {
        const phase: ScreenChangeMonitorPhase =
          sample.code === 'source_unavailable' ? 'source_unavailable' : 'capture_failed';
        const snapshot = stopInternal({
          phase,
          errorMessage: sample.message,
          errorCode: sample.code,
        });
        return {
          ok: false,
          snapshot,
          code: sample.code,
          message: sample.message,
        };
      }

      active.baseline = sample.frame;
      active.sourceLabel = sample.sourceLabel;
      active.sourceKind = sample.sourceKind;
      active.phase = 'monitoring';
      active.errorMessage = null;
      active.errorCode = null;
      // Baseline itself must not emit a change event
      emitSnapshot();
      scheduleNext(active);

      mainLogger.info('Screen change monitoring started', {
        sessionId: active.sessionId,
        sourceKind: active.sourceKind,
        compareWidth: sample.frame.width,
        compareHeight: sample.frame.height,
      });

      return { ok: true, snapshot: toSnapshot() };
    },

    stop(): ScreenChangeStopResult {
      const snapshot = stopInternal({
        phase: 'stopped',
        errorMessage: null,
        errorCode: null,
        clearHistory: true,
      });
      return { ok: true, snapshot };
    },

    /** Called when the owning window closes or the app session resets. */
    dispose(): void {
      stopInternal({
        phase: 'stopped',
        errorMessage: null,
        errorCode: null,
        clearHistory: true,
        emit: false,
      });
      lastSnapshot = { ...INITIAL_SCREEN_CHANGE_SNAPSHOT };
    },

    /** Stop if the active source no longer matches the UI selection. */
    invalidateSource(sourceId: string | null): DesktopScreenChangeSnapshot {
      if (!session) {
        return toSnapshot();
      }
      if (sourceId === null || session.sourceId !== sourceId) {
        return stopInternal({
          phase: 'stopped',
          errorMessage: null,
          errorCode: null,
        });
      }
      return toSnapshot();
    },
  };
}

export type ScreenChangeMonitor = ReturnType<typeof createScreenChangeMonitor>;
