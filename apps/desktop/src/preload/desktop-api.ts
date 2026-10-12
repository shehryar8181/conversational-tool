import { ipcRenderer } from 'electron';

import type { RealtimeClientSnapshot } from '@project/realtime';

import type {
  ApplicationInfo,
  DesktopAPI,
  DesktopAssistanceApi,
  DesktopAudioSourcesApi,
  DesktopAuthApi,
  DesktopConversationHistoryApi,
  DesktopProfessionalProfileApi,
  DesktopResumeImportApi,
  DesktopRealtimeApi,
  DesktopScreenCaptureApi,
  DesktopScreenChangeApi,
  DesktopLanguageBarrierApi,
  DesktopProductAnalyticsApi,
  DesktopScreenVisionApi,
  DesktopTranscriptionApi,
  DesktopUpdaterApi,
} from '../shared/types/desktop-api.js';
import type {
  ConversationHistoryListRequest,
  EndConversationHistorySessionInput,
  EnsureConversationHistorySessionInput,
  RecordConversationHistoryTurnInput,
} from '../shared/types/conversation-history-types.js';
import type { UpsertProfessionalProfileInput } from '../shared/types/professional-profile-types.js';
import type {
  ResumeStructuredDraft,
  UploadResumeImportInput,
} from '../shared/types/resume-import-types.js';
import type {
  AssistanceConfigureRequest,
  AssistanceRequestRequest,
} from '../shared/types/assistance-types.js';
import type { DesktopAuthResult, DesktopSignInRequest } from '../shared/types/auth-types.js';
import type { WindowStateSnapshot } from '../shared/types/window-types.js';
import type {
  TranscriptionAudioChunkRequest,
  TranscriptionStartRequest,
  TranscriptionStopRequest,
} from '../shared/types/transcription-types.js';
import type { ScreenCaptureCaptureRequest } from '../shared/types/screen-capture-types.js';
import type { ScreenChangeStartRequest } from '../shared/types/screen-change-types.js';
import type { ScreenVisionUnderstandRequest } from '../shared/types/screen-vision-types.js';
import type {
  LanguageBarrierSuggestReplyRequest,
  LanguageBarrierTranslateRequest,
} from '../shared/types/language-barrier-types.js';
import { IpcInvokeChannels } from '../shared/ipc/ipc-channels.js';
import { subscribeToDesktopEvent } from './event-subscriptions.js';
import {
  DESKTOP_EVENT_ASSISTANCE_MESSAGE,
  DESKTOP_EVENT_AUTH_STATE_CHANGED,
  DESKTOP_EVENT_REALTIME_STATE_CHANGED,
  DESKTOP_EVENT_SCREEN_CHANGE_STATE,
  DESKTOP_EVENT_TRANSCRIPTION_MESSAGE,
  DESKTOP_EVENT_UPDATER_STATE_CHANGED,
  DESKTOP_EVENT_WINDOW_STATE_CHANGED,
} from '../shared/types/desktop-events.js';

function createAuthApi(): DesktopAuthApi {
  return {
    getSnapshot: () =>
      ipcRenderer.invoke(IpcInvokeChannels.authGetSnapshot) as Promise<DesktopAuthResult>,
    signIn: (request: DesktopSignInRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.authSignIn, request) as Promise<DesktopAuthResult>,
    signOut: () => ipcRenderer.invoke(IpcInvokeChannels.authSignOut) as Promise<DesktopAuthResult>,
    openExternalPath: (path) =>
      ipcRenderer.invoke(IpcInvokeChannels.authOpenExternal, path) as Promise<{
        ok: boolean;
        message?: string;
      }>,
    onAuthStateChanged: (callback) =>
      subscribeToDesktopEvent(DESKTOP_EVENT_AUTH_STATE_CHANGED, callback),
  };
}

function createRealtimeApi(): DesktopRealtimeApi {
  return {
    getSnapshot: () =>
      ipcRenderer.invoke(IpcInvokeChannels.realtimeGetSnapshot) as Promise<RealtimeClientSnapshot>,
    start: () =>
      ipcRenderer.invoke(IpcInvokeChannels.realtimeStart) as Promise<RealtimeClientSnapshot>,
    stop: () =>
      ipcRenderer.invoke(IpcInvokeChannels.realtimeStop) as Promise<RealtimeClientSnapshot>,
    onStateChanged: (callback) =>
      subscribeToDesktopEvent(DESKTOP_EVENT_REALTIME_STATE_CHANGED, callback),
  };
}

function createTranscriptionApi(): DesktopTranscriptionApi {
  return {
    setMicrophoneAllowed: (allowed: boolean) =>
      ipcRenderer.invoke(IpcInvokeChannels.transcriptionSetMicrophoneAllowed, allowed) as Promise<{
        ok: boolean;
        allowed: boolean;
      }>,
    start: (request: TranscriptionStartRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.transcriptionStart, request) as Promise<{
        ok: boolean;
        message?: string;
      }>,
    sendAudioChunk: (request: TranscriptionAudioChunkRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.transcriptionSendAudioChunk, request) as Promise<{
        ok: boolean;
        message?: string;
      }>,
    stop: (request: TranscriptionStopRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.transcriptionStop, request) as Promise<{
        ok: boolean;
        message?: string;
      }>,
    onProtocolMessage: (callback) =>
      subscribeToDesktopEvent(DESKTOP_EVENT_TRANSCRIPTION_MESSAGE, callback),
  };
}

function createAssistanceApi(): DesktopAssistanceApi {
  return {
    configure: (request: AssistanceConfigureRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.assistanceConfigure, request) as Promise<{
        ok: boolean;
        message?: string;
      }>,
    request: (request: AssistanceRequestRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.assistanceRequest, request) as Promise<{
        ok: boolean;
        message?: string;
      }>,
    copyText: (text: string) =>
      ipcRenderer.invoke(IpcInvokeChannels.assistanceCopyText, text) as Promise<{ ok: boolean }>,
    onProtocolMessage: (callback) =>
      subscribeToDesktopEvent(DESKTOP_EVENT_ASSISTANCE_MESSAGE, callback),
  };
}

function createAudioSourcesApi(): DesktopAudioSourcesApi {
  return {
    listApplicationSources: () =>
      ipcRenderer.invoke(IpcInvokeChannels.audioListSources) as Promise<{
        ok: boolean;
        sources: readonly { id: string; name: string }[];
        systemAudioSupported: boolean;
        message?: string;
      }>,
    setLoopbackCaptureAllowed: (allowed: boolean) =>
      ipcRenderer.invoke(IpcInvokeChannels.audioSetLoopbackAllowed, allowed) as Promise<{
        ok: boolean;
        allowed: boolean;
      }>,
  };
}

function createProfessionalProfileApi(): DesktopProfessionalProfileApi {
  return {
    get: () => ipcRenderer.invoke(IpcInvokeChannels.professionalProfileGet),
    save: (input: UpsertProfessionalProfileInput) =>
      ipcRenderer.invoke(IpcInvokeChannels.professionalProfileSave, input),
    setPersonalization: (enabled: boolean) =>
      ipcRenderer.invoke(IpcInvokeChannels.professionalProfileSetPersonalization, {
        personalizationEnabled: enabled,
      }),
    delete: () => ipcRenderer.invoke(IpcInvokeChannels.professionalProfileDelete),
  };
}

function createResumeImportApi(): DesktopResumeImportApi {
  return {
    upload: (input: UploadResumeImportInput) =>
      ipcRenderer.invoke(IpcInvokeChannels.resumeImportUpload, input),
    getPending: () => ipcRenderer.invoke(IpcInvokeChannels.resumeImportGetPending),
    analyze: (importId: string) =>
      ipcRenderer.invoke(IpcInvokeChannels.resumeImportAnalyze, { importId }),
    updateDraft: (importId: string, draft: ResumeStructuredDraft) =>
      ipcRenderer.invoke(IpcInvokeChannels.resumeImportUpdateDraft, { importId, draft }),
    confirm: (importId, draft, acceptedOverwriteFields) =>
      ipcRenderer.invoke(IpcInvokeChannels.resumeImportConfirm, {
        importId,
        draft,
        acceptedOverwriteFields,
      }),
    discard: (importId: string) =>
      ipcRenderer.invoke(IpcInvokeChannels.resumeImportDiscard, { importId }),
  };
}

function createConversationHistoryApi(): DesktopConversationHistoryApi {
  return {
    list: (request: ConversationHistoryListRequest = {}) =>
      ipcRenderer.invoke(IpcInvokeChannels.conversationHistoryList, request),
    get: (sessionId: string) =>
      ipcRenderer.invoke(IpcInvokeChannels.conversationHistoryGet, { sessionId }),
    ensureSession: (input: EnsureConversationHistorySessionInput) =>
      ipcRenderer.invoke(IpcInvokeChannels.conversationHistoryEnsureSession, input),
    endSession: (input: EndConversationHistorySessionInput) =>
      ipcRenderer.invoke(IpcInvokeChannels.conversationHistoryEndSession, input),
    recordTurn: (input: RecordConversationHistoryTurnInput) =>
      ipcRenderer.invoke(IpcInvokeChannels.conversationHistoryRecordTurn, input),
    delete: (sessionId: string) =>
      ipcRenderer.invoke(IpcInvokeChannels.conversationHistoryDelete, { sessionId }),
  };
}

function createScreenCaptureApi(): DesktopScreenCaptureApi {
  return {
    listSources: () => ipcRenderer.invoke(IpcInvokeChannels.screenCaptureListSources),
    capture: (request: ScreenCaptureCaptureRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.screenCaptureCapture, request),
  };
}

function createScreenChangeApi(): DesktopScreenChangeApi {
  return {
    start: (request: ScreenChangeStartRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.screenChangeStart, request),
    stop: () => ipcRenderer.invoke(IpcInvokeChannels.screenChangeStop),
    getSnapshot: () => ipcRenderer.invoke(IpcInvokeChannels.screenChangeGetSnapshot),
    onStateChanged: (callback) =>
      subscribeToDesktopEvent(DESKTOP_EVENT_SCREEN_CHANGE_STATE, callback),
  };
}

function createScreenVisionApi(): DesktopScreenVisionApi {
  return {
    understand: (request: ScreenVisionUnderstandRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.screenVisionUnderstand, request),
  };
}

function createLanguageBarrierApi(): DesktopLanguageBarrierApi {
  return {
    translate: (request: LanguageBarrierTranslateRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.languageBarrierTranslate, request),
    suggestReply: (request: LanguageBarrierSuggestReplyRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.languageBarrierSuggestReply, request),
  };
}

function createUpdaterApi(): DesktopUpdaterApi {
  return {
    getSnapshot: () => ipcRenderer.invoke(IpcInvokeChannels.updaterGetSnapshot),
    check: () => ipcRenderer.invoke(IpcInvokeChannels.updaterCheck),
    download: () => ipcRenderer.invoke(IpcInvokeChannels.updaterDownload),
    install: () => ipcRenderer.invoke(IpcInvokeChannels.updaterInstall),
    onStateChanged: (callback) =>
      subscribeToDesktopEvent(DESKTOP_EVENT_UPDATER_STATE_CHANGED, callback),
  };
}

function createProductAnalyticsApi(): DesktopProductAnalyticsApi {
  return {
    getConsent: () => ipcRenderer.invoke(IpcInvokeChannels.productAnalyticsGetConsent),
    setConsent: (enabled: boolean) =>
      ipcRenderer.invoke(IpcInvokeChannels.productAnalyticsSetConsent, { enabled }),
    track: (payload) => ipcRenderer.invoke(IpcInvokeChannels.productAnalyticsTrack, payload),
  };
}

export function createDesktopApi(): DesktopAPI {
  return {
    getApplicationInfo: () =>
      ipcRenderer.invoke(IpcInvokeChannels.applicationGetInfo) as Promise<ApplicationInfo>,
    windowControls: {
      minimize: () => ipcRenderer.invoke(IpcInvokeChannels.windowMinimize) as Promise<void>,
      close: () => ipcRenderer.invoke(IpcInvokeChannels.windowClose) as Promise<void>,
      setAlwaysOnTop: (enabled: boolean) =>
        ipcRenderer.invoke(IpcInvokeChannels.windowSetAlwaysOnTop, {
          enabled,
        }) as Promise<WindowStateSnapshot>,
      getState: () =>
        ipcRenderer.invoke(IpcInvokeChannels.windowGetState) as Promise<WindowStateSnapshot>,
      onStateChanged: (callback) =>
        subscribeToDesktopEvent(DESKTOP_EVENT_WINDOW_STATE_CHANGED, callback),
    },
    auth: createAuthApi(),
    realtime: createRealtimeApi(),
    transcription: createTranscriptionApi(),
    assistance: createAssistanceApi(),
    audioSources: createAudioSourcesApi(),
    professionalProfile: createProfessionalProfileApi(),
    resumeImport: createResumeImportApi(),
    conversationHistory: createConversationHistoryApi(),
    screenCapture: createScreenCaptureApi(),
    screenChange: createScreenChangeApi(),
    screenVision: createScreenVisionApi(),
    languageBarrier: createLanguageBarrierApi(),
    updater: createUpdaterApi(),
    productAnalytics: createProductAnalyticsApi(),
  };
}
