import type { RealtimeClientSnapshot } from '@project/realtime';

import type {
  DesktopAuthResult,
  DesktopExternalAuthPath,
  DesktopSignInRequest,
  DesktopAuthSnapshot,
} from './auth-types.js';
import type { AssistanceConfigureRequest, AssistanceRequestRequest } from './assistance-types.js';
import type {
  DesktopAssistanceProtocolMessage,
  DesktopTranscriptionProtocolMessage,
} from './desktop-events.js';
import type {
  TranscriptionAudioChunkRequest,
  TranscriptionStartRequest,
  TranscriptionStopRequest,
} from './transcription-types.js';
import type { DesktopAudioApplicationSource } from './audio-source-types.js';
import type { WindowStateSnapshot } from './window-types.js';
import type {
  ConversationHistoryDeleteResult,
  ConversationHistoryDetailResult,
  ConversationHistoryListRequest,
  ConversationHistoryListResult,
  ConversationHistoryMutationResult,
  EndConversationHistorySessionInput,
  EnsureConversationHistorySessionInput,
  RecordConversationHistoryTurnInput,
  RecordConversationHistoryTurnResult,
} from './conversation-history-types.js';
import type {
  ProfessionalProfileDeleteResult,
  ProfessionalProfileGetResult,
  ProfessionalProfileMutationResult,
  UpsertProfessionalProfileInput,
} from './professional-profile-types.js';
import type {
  ResumeImportConfirmResult,
  ResumeImportDiscardResult,
  ResumeImportMutationResult,
  ResumeImportPendingResult,
  ResumeStructuredDraft,
  UploadResumeImportInput,
} from './resume-import-types.js';
import type {
  ScreenCaptureCaptureRequest,
  ScreenCaptureCaptureResult,
  ScreenCaptureListSourcesResult,
} from './screen-capture-types.js';
import type {
  DesktopScreenChangeSnapshot,
  ScreenChangeGetSnapshotResult,
  ScreenChangeStartRequest,
  ScreenChangeStartResult,
  ScreenChangeStopResult,
} from './screen-change-types.js';
import type {
  ScreenVisionUnderstandRequest,
  ScreenVisionUnderstandResult,
} from './screen-vision-types.js';
import type {
  LanguageBarrierSuggestReplyRequest,
  LanguageBarrierSuggestReplyResult,
  LanguageBarrierTranslateRequest,
  LanguageBarrierTranslateResult,
} from './language-barrier-types.js';
import type {
  DesktopUpdaterActionResult,
  DesktopUpdaterCheckResult,
  DesktopUpdaterSnapshot,
} from './updater-types.js';

export type DesktopRuntimeEnvironment = 'development' | 'packaged';

export interface ApplicationInfo {
  readonly productName: string;
  readonly version: string;
  readonly environment: DesktopRuntimeEnvironment;
}

export interface DesktopWindowControls {
  minimize(): Promise<void>;
  close(): Promise<void>;
  setAlwaysOnTop(enabled: boolean): Promise<WindowStateSnapshot>;
  getState(): Promise<WindowStateSnapshot>;
  onStateChanged(callback: (state: WindowStateSnapshot) => void): () => void;
}

export interface DesktopAuthApi {
  getSnapshot(): Promise<DesktopAuthResult>;
  signIn(request: DesktopSignInRequest): Promise<DesktopAuthResult>;
  signOut(): Promise<DesktopAuthResult>;
  openExternalPath(path: DesktopExternalAuthPath): Promise<{ ok: boolean; message?: string }>;
  onAuthStateChanged(callback: (snapshot: DesktopAuthSnapshot) => void): () => void;
}

export interface DesktopRealtimeApi {
  getSnapshot(): Promise<RealtimeClientSnapshot>;
  start(): Promise<RealtimeClientSnapshot>;
  stop(): Promise<RealtimeClientSnapshot>;
  onStateChanged(callback: (snapshot: RealtimeClientSnapshot) => void): () => void;
}

export interface DesktopTranscriptionApi {
  setMicrophoneAllowed(allowed: boolean): Promise<{ ok: boolean; allowed: boolean }>;
  start(request: TranscriptionStartRequest): Promise<{ ok: boolean; message?: string }>;
  sendAudioChunk(
    request: TranscriptionAudioChunkRequest,
  ): Promise<{ ok: boolean; message?: string }>;
  stop(request: TranscriptionStopRequest): Promise<{ ok: boolean; message?: string }>;
  onProtocolMessage(callback: (message: DesktopTranscriptionProtocolMessage) => void): () => void;
}

export interface DesktopAssistanceApi {
  configure(request: AssistanceConfigureRequest): Promise<{ ok: boolean; message?: string }>;
  request(request: AssistanceRequestRequest): Promise<{ ok: boolean; message?: string }>;
  copyText(text: string): Promise<{ ok: boolean }>;
  onProtocolMessage(callback: (message: DesktopAssistanceProtocolMessage) => void): () => void;
}

export interface DesktopAudioSourcesApi {
  listApplicationSources(): Promise<{
    ok: boolean;
    sources: readonly DesktopAudioApplicationSource[];
    systemAudioSupported: boolean;
    message?: string;
  }>;
  setLoopbackCaptureAllowed(allowed: boolean): Promise<{ ok: boolean; allowed: boolean }>;
}

export interface DesktopProfessionalProfileApi {
  get(): Promise<ProfessionalProfileGetResult>;
  save(input: UpsertProfessionalProfileInput): Promise<ProfessionalProfileMutationResult>;
  setPersonalization(enabled: boolean): Promise<ProfessionalProfileMutationResult>;
  delete(): Promise<ProfessionalProfileDeleteResult>;
}

export interface DesktopResumeImportApi {
  upload(input: UploadResumeImportInput): Promise<ResumeImportMutationResult>;
  getPending(): Promise<ResumeImportPendingResult>;
  analyze(importId: string): Promise<ResumeImportMutationResult>;
  updateDraft(
    importId: string,
    draft: ResumeStructuredDraft,
  ): Promise<ResumeImportMutationResult>;
  confirm(
    importId: string,
    draft: ResumeStructuredDraft,
    acceptedOverwriteFields?: readonly string[],
  ): Promise<ResumeImportConfirmResult>;
  discard(importId: string): Promise<ResumeImportDiscardResult>;
}

export interface DesktopConversationHistoryApi {
  list(request?: ConversationHistoryListRequest): Promise<ConversationHistoryListResult>;
  get(sessionId: string): Promise<ConversationHistoryDetailResult>;
  ensureSession(
    input: EnsureConversationHistorySessionInput,
  ): Promise<ConversationHistoryMutationResult>;
  endSession(input: EndConversationHistorySessionInput): Promise<ConversationHistoryMutationResult>;
  recordTurn(input: RecordConversationHistoryTurnInput): Promise<RecordConversationHistoryTurnResult>;
  delete(sessionId: string): Promise<ConversationHistoryDeleteResult>;
}

export interface DesktopScreenCaptureApi {
  listSources(): Promise<ScreenCaptureListSourcesResult>;
  capture(request: ScreenCaptureCaptureRequest): Promise<ScreenCaptureCaptureResult>;
}

export interface DesktopScreenChangeApi {
  start(request: ScreenChangeStartRequest): Promise<ScreenChangeStartResult>;
  stop(): Promise<ScreenChangeStopResult>;
  getSnapshot(): Promise<ScreenChangeGetSnapshotResult>;
  onStateChanged(callback: (snapshot: DesktopScreenChangeSnapshot) => void): () => void;
}

export interface DesktopScreenVisionApi {
  understand(request: ScreenVisionUnderstandRequest): Promise<ScreenVisionUnderstandResult>;
}

export interface DesktopLanguageBarrierApi {
  translate(request: LanguageBarrierTranslateRequest): Promise<LanguageBarrierTranslateResult>;
  suggestReply(
    request: LanguageBarrierSuggestReplyRequest,
  ): Promise<LanguageBarrierSuggestReplyResult>;
}

export interface DesktopUpdaterApi {
  getSnapshot(): Promise<DesktopUpdaterSnapshot>;
  check(): Promise<DesktopUpdaterCheckResult>;
  download(): Promise<DesktopUpdaterActionResult>;
  install(): Promise<DesktopUpdaterActionResult>;
  onStateChanged(callback: (snapshot: DesktopUpdaterSnapshot) => void): () => void;
}

export interface DesktopProductAnalyticsApi {
  getConsent(): Promise<{ ok: true; enabled: boolean } | { ok: false }>;
  setConsent(
    enabled: boolean,
  ): Promise<{ ok: true; enabled: boolean } | { ok: false; message: string }>;
  track(payload: { events: readonly Record<string, unknown>[] }): Promise<{ ok: boolean }>;
}

export interface DesktopAPI {
  getApplicationInfo(): Promise<ApplicationInfo>;
  windowControls: DesktopWindowControls;
  auth: DesktopAuthApi;
  realtime: DesktopRealtimeApi;
  transcription: DesktopTranscriptionApi;
  assistance: DesktopAssistanceApi;
  audioSources: DesktopAudioSourcesApi;
  professionalProfile: DesktopProfessionalProfileApi;
  resumeImport: DesktopResumeImportApi;
  conversationHistory: DesktopConversationHistoryApi;
  screenCapture: DesktopScreenCaptureApi;
  screenChange: DesktopScreenChangeApi;
  screenVision: DesktopScreenVisionApi;
  languageBarrier: DesktopLanguageBarrierApi;
  updater: DesktopUpdaterApi;
  productAnalytics: DesktopProductAnalyticsApi;
}

declare global {
  interface Window {
    desktopAPI: DesktopAPI;
  }
}

export {};
